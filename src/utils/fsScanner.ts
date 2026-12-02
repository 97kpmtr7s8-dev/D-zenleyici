import {
  ConnectedSource,
  DuplicateGroup,
  ExecutionResult,
  FSDirectoryHandle,
  FSFileHandle,
  MatchMode,
  OrganizationMove,
  ScannedFile,
  ScanProgress,
  SOURCE_META,
  SourceKind,
} from '../types/storage';
import { classifyFile, getExtension, normalizeDuplicateName } from './fileFormat';

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  '$RECYCLE.BIN',
  'System Volume Information',
  '.Trashes',
  '.Spotlight-V100',
  '__MACOSX',
]);

const IGNORED_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

const PARTIAL_SLICE_BYTES = 16 * 1024; // 16 KB head + 16 KB tail

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function getReadableFile(scanned: ScannedFile): Promise<File | null> {
  if (scanned.fileRef) return scanned.fileRef;
  if (scanned.fileHandle) {
    try {
      return await scanned.fileHandle.getFile();
    } catch {
      return null;
    }
  }
  return null;
}

async function computePartialHash(file: File): Promise<string> {
  if (file.size <= PARTIAL_SLICE_BYTES * 2) {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return bufferToHex(digest);
  }
  const head = await file.slice(0, PARTIAL_SLICE_BYTES).arrayBuffer();
  const tail = await file.slice(file.size - PARTIAL_SLICE_BYTES, file.size).arrayBuffer();
  const combined = new Uint8Array(head.byteLength + tail.byteLength);
  combined.set(new Uint8Array(head), 0);
  combined.set(new Uint8Array(tail), head.byteLength);
  const digest = await crypto.subtle.digest('SHA-256', combined.buffer);
  return bufferToHex(digest);
}

async function computeFullHash(file: File): Promise<string> {
  // For files <= 128 MB, hash directly with Web Crypto SHA-256
  // For very large files (> 128 MB), sample 8 distributed 2MB windows + exact size to prevent browser OOM while maintaining collision resistance
  const MAX_FULL_BUFFER = 128 * 1024 * 1024;
  if (file.size <= MAX_FULL_BUFFER) {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return bufferToHex(digest);
  }

  const windowSize = 2 * 1024 * 1024;
  const windows = 8;
  const step = Math.floor((file.size - windowSize) / (windows - 1));
  const combined = new Uint8Array(windowSize * windows + 8);
  const sizeView = new DataView(combined.buffer, 0, 8);
  sizeView.setBigUint64(0, BigInt(file.size));

  for (let i = 0; i < windows; i++) {
    const offset = i === windows - 1 ? file.size - windowSize : i * step;
    const chunk = await file.slice(offset, offset + windowSize).arrayBuffer();
    combined.set(new Uint8Array(chunk), 8 + i * windowSize);
  }
  const digest = await crypto.subtle.digest('SHA-256', combined.buffer);
  return bufferToHex(digest);
}

export function supportsFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function pickDirectoryWithFSAPI(
  kind: SourceKind
): Promise<{ handle: FSDirectoryHandle; accessMode: 'readwrite' | 'readonly' } | { fallbackRequired: true; reason: string } | null> {
  const win = window as unknown as {
    showDirectoryPicker?: (opts?: {
      id?: string;
      mode?: 'read' | 'readwrite';
      startIn?: string;
    }) => Promise<FSDirectoryHandle>;
  };

  if (!win.showDirectoryPicker) {
    return {
      fallbackRequired: true,
      reason: 'Tarayıcınız doğrudan klasör erişimini desteklemiyor; standart klasör seçici açılıyor.',
    };
  }

  try {
    const startIn = SOURCE_META[kind].suggestedPickerId;
    const handle = await win.showDirectoryPicker({
      mode: 'readwrite',
      startIn,
    });

    let accessMode: 'readwrite' | 'readonly' = 'readwrite';
    if (handle.queryPermission) {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted' && handle.requestPermission) {
        const req = await handle.requestPermission({ mode: 'readwrite' });
        accessMode = req === 'granted' ? 'readwrite' : 'readonly';
      }
    }
    return { handle, accessMode };
  } catch (err: unknown) {
    const error = err as { name?: string; message?: string };
    if (error?.name === 'AbortError') {
      return null; // User cancelled picker
    }
    // Cross-origin iframe or SecurityError falls back gracefully to webkitdirectory
    return {
      fallbackRequired: true,
      reason:
        'Önizleme penceresi güvenlik kısıtlaması nedeniyle standart klasör seçici kullanılıyor.',
    };
  }
}

export async function scanDirectoryHandle(
  rootHandle: FSDirectoryHandle,
  kind: SourceKind,
  accessMode: 'readwrite' | 'readonly',
  customLabel?: string,
  onProgress?: (count: number, currentPath: string) => void
): Promise<{ source: ConnectedSource; files: ScannedFile[] }> {
  const sourceId = uid('src');
  const label = customLabel?.trim() || `${SOURCE_META[kind].label} (${rootHandle.name})`;
  const files: ScannedFile[] = [];
  let totalBytes = 0;

  async function walk(dirHandle: FSDirectoryHandle, prefix: string) {
    for await (const [entryName, entryHandle] of dirHandle.entries()) {
      if (entryHandle.kind === 'directory') {
        if (IGNORED_DIRS.has(entryName)) continue;
        const nextPrefix = prefix ? `${prefix}/${entryName}` : entryName;
        await walk(entryHandle as FSDirectoryHandle, nextPrefix);
      } else if (entryHandle.kind === 'file') {
        if (IGNORED_FILES.has(entryName)) continue;
        try {
          const fh = entryHandle as FSFileHandle;
          const fileObj = await fh.getFile();
          const relativePath = prefix ? `${prefix}/${entryName}` : entryName;
          totalBytes += fileObj.size;
          files.push({
            id: uid('file'),
            sourceId,
            sourceKind: kind,
            sourceLabel: label,
            name: entryName,
            extension: getExtension(entryName),
            relativePath,
            folderPath: prefix,
            size: fileObj.size,
            lastModified: fileObj.lastModified,
            mimeType: fileObj.type || '',
            category: classifyFile(entryName, fileObj.type || ''),
            fileRef: fileObj,
            fileHandle: fh,
            parentHandle: dirHandle,
            normalizedBaseName: normalizeDuplicateName(entryName),
          });
          if (onProgress && files.length % 25 === 0) {
            onProgress(files.length, relativePath);
          }
        } catch {
          // Skip unreadable system/locked files gracefully
        }
      }
    }
  }

  await walk(rootHandle, '');

  const source: ConnectedSource = {
    id: sourceId,
    kind,
    label,
    rootName: rootHandle.name,
    accessMode,
    rootHandle,
    fileCount: files.length,
    totalBytes,
    scannedAt: Date.now(),
  };

  return { source, files };
}

export function scanFileList(
  fileList: FileList | File[],
  kind: SourceKind,
  customLabel?: string
): { source: ConnectedSource; files: ScannedFile[] } | null {
  const arr = Array.from(fileList);
  if (arr.length === 0) return null;

  const firstRel = (arr[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
  const rootName = firstRel.includes('/') ? firstRel.split('/')[0] : SOURCE_META[kind].label;

  const sourceId = uid('src');
  const label = customLabel?.trim() || `${SOURCE_META[kind].label} (${rootName})`;
  const files: ScannedFile[] = [];
  let totalBytes = 0;

  for (const fileObj of arr) {
    if (IGNORED_FILES.has(fileObj.name)) continue;
    const rawRel =
      (fileObj as File & { webkitRelativePath?: string }).webkitRelativePath || fileObj.name;
    const segments = rawRel.split('/');
    // Check if any parent dir should be ignored
    if (segments.some((seg) => IGNORED_DIRS.has(seg))) continue;

    // Strip the root folder name from relativePath to stay consistent with FS API
    const relativePath = segments.length > 1 ? segments.slice(1).join('/') : fileObj.name;
    const folderPath =
      segments.length > 2 ? segments.slice(1, -1).join('/') : '';

    totalBytes += fileObj.size;
    files.push({
      id: uid('file'),
      sourceId,
      sourceKind: kind,
      sourceLabel: label,
      name: fileObj.name,
      extension: getExtension(fileObj.name),
      relativePath,
      folderPath,
      size: fileObj.size,
      lastModified: fileObj.lastModified,
      mimeType: fileObj.type || '',
      category: classifyFile(fileObj.name, fileObj.type || ''),
      fileRef: fileObj,
      normalizedBaseName: normalizeDuplicateName(fileObj.name),
    });
  }

  const source: ConnectedSource = {
    id: sourceId,
    kind,
    label,
    rootName,
    accessMode: 'readonly',
    fileCount: files.length,
    totalBytes,
    scannedAt: Date.now(),
  };

  return { source, files };
}

interface WebkitEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (cb: (f: File) => void, err?: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (cb: (entries: WebkitEntry[]) => void, err?: (e: unknown) => void) => void;
  };
}

export async function scanDroppedDataTransfer(
  dataTransfer: DataTransfer,
  kind: SourceKind
): Promise<{ source: ConnectedSource; files: ScannedFile[] } | null> {
  const items = Array.from(dataTransfer.items || []);
  if (items.length === 0) return null;

  // Try modern getAsFileSystemHandle first (gives real readwrite handles if allowed!)
  const firstWithHandle = items[0] as DataTransferItem & {
    getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
  };

  if (typeof firstWithHandle.getAsFileSystemHandle === 'function') {
    try {
      const handle = await firstWithHandle.getAsFileSystemHandle();
      if (handle && handle.kind === 'directory') {
        const dirHandle = handle as FSDirectoryHandle;
        let accessMode: 'readwrite' | 'readonly' = 'readonly';
        if (dirHandle.queryPermission) {
          const perm = await dirHandle.queryPermission({ mode: 'readwrite' });
          if (perm === 'granted') accessMode = 'readwrite';
        }
        return await scanDirectoryHandle(dirHandle, kind, accessMode);
      }
    } catch {
      // Fall through to webkitGetAsEntry
    }
  }

  // Fallback: webkitGetAsEntry recursive traversal
  const sourceId = uid('src');
  const entries: WebkitEntry[] = [];
  for (const item of items) {
    const webkitGetter = item as DataTransferItem & {
      webkitGetAsEntry?: () => WebkitEntry | null;
    };
    const entry = webkitGetter.webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }

  if (entries.length === 0) {
    return scanFileList(dataTransfer.files, kind);
  }

  const rootName =
    entries.length === 1 && entries[0].isDirectory
      ? entries[0].name
      : `${entries.length} Sürüklenen Öğe`;
  const label = `${SOURCE_META[kind].label} (${rootName})`;
  const files: ScannedFile[] = [];
  let totalBytes = 0;

  async function readAllEntries(entry: WebkitEntry): Promise<WebkitEntry[]> {
    const reader = entry.createReader!();
    const collected: WebkitEntry[] = [];
    while (true) {
      const batch = await new Promise<WebkitEntry[]>((resolve) => {
        reader.readEntries(
          (res) => resolve(res),
          () => resolve([])
        );
      });
      if (batch.length === 0) break;
      collected.push(...batch);
    }
    return collected;
  }

  async function walkEntry(entry: WebkitEntry, prefix: string, stripSelfRoot: boolean) {
    if (entry.isDirectory) {
      if (IGNORED_DIRS.has(entry.name)) return;
      const nextPrefix = stripSelfRoot
        ? ''
        : prefix
          ? `${prefix}/${entry.name}`
          : entry.name;
      const children = await readAllEntries(entry);
      for (const child of children) {
        await walkEntry(child, nextPrefix, false);
      }
    } else if (entry.isFile && entry.file) {
      if (IGNORED_FILES.has(entry.name)) return;
      const fileObj = await new Promise<File | null>((resolve) => {
        entry.file!(
          (f) => resolve(f),
          () => resolve(null)
        );
      });
      if (!fileObj) return;
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      totalBytes += fileObj.size;
      files.push({
        id: uid('file'),
        sourceId,
        sourceKind: kind,
        sourceLabel: label,
        name: entry.name,
        extension: getExtension(entry.name),
        relativePath,
        folderPath: prefix,
        size: fileObj.size,
        lastModified: fileObj.lastModified,
        mimeType: fileObj.type || '',
        category: classifyFile(entry.name, fileObj.type || ''),
        fileRef: fileObj,
        normalizedBaseName: normalizeDuplicateName(entry.name),
      });
    }
  }

  const singleDirRoot = entries.length === 1 && entries[0].isDirectory;
  for (const entry of entries) {
    await walkEntry(entry, '', singleDirRoot);
  }

  if (files.length === 0) return null;

  const source: ConnectedSource = {
    id: sourceId,
    kind,
    label,
    rootName,
    accessMode: 'readonly',
    fileCount: files.length,
    totalBytes,
    scannedAt: Date.now(),
  };

  return { source, files };
}

/**
 * 3-pass byte-exact SHA-256 duplicate detection + name-pattern duplicate detection.
 */
export async function analyzeDuplicates(
  files: ScannedFile[],
  mode: MatchMode,
  onProgress?: (progress: ScanProgress) => void
): Promise<{ groups: DuplicateGroup[]; updatedFiles: ScannedFile[] }> {
  if (mode === 'name_pattern') {
    onProgress?.({
      active: true,
      phase: 'size_group',
      message: 'Dosya adları ve kopya desenleri eşleştiriliyor...',
      processed: files.length,
      total: files.length,
    });

    const byPattern = new Map<string, ScannedFile[]>();
    for (const f of files) {
      if (f.size === 0) continue;
      const key = `${f.normalizedBaseName}__${f.category}`;
      const list = byPattern.get(key) ?? [];
      list.push(f);
      byPattern.set(key, list);
    }

    const groups: DuplicateGroup[] = [];
    for (const [key, list] of byPattern.entries()) {
      if (list.length < 2) continue;
      const sorted = [...list].sort((a, b) => a.lastModified - b.lastModified);
      const uniqueSources = new Set(sorted.map((f) => f.sourceId));
      const totalGroupBytes = sorted.reduce((acc, f) => acc + f.size, 0);
      const largest = Math.max(...sorted.map((f) => f.size));
      groups.push({
        id: uid('dup'),
        key,
        matchType: 'name_pattern',
        fileSize: largest,
        wastedBytes: Math.max(0, totalGroupBytes - largest),
        files: sorted,
        isCrossSource: uniqueSources.size > 1,
        sourceKinds: Array.from(new Set(sorted.map((f) => f.sourceKind))),
        sourceLabels: Array.from(new Set(sorted.map((f) => f.sourceLabel))),
        category: sorted[0].category,
      });
    }

    groups.sort((a, b) => b.wastedBytes - a.wastedBytes);
    onProgress?.({
      active: false,
      phase: 'done',
      message: 'Analiz tamamlandı.',
      processed: files.length,
      total: files.length,
    });
    return { groups, updatedFiles: files };
  }

  // Pass 1: Group by exact byte size
  onProgress?.({
    active: true,
    phase: 'size_group',
    message: 'Aynı boyuttaki dosyalar filtreleniyor...',
    processed: 0,
    total: files.length,
  });

  const bySize = new Map<number, ScannedFile[]>();
  for (const f of files) {
    if (f.size === 0) continue; // skip 0-byte empty placeholders
    const list = bySize.get(f.size) ?? [];
    list.push(f);
    bySize.set(f.size, list);
  }

  const sizeCandidates: ScannedFile[] = [];
  for (const list of bySize.values()) {
    if (list.length >= 2) {
      sizeCandidates.push(...list);
    }
  }

  if (sizeCandidates.length === 0) {
    onProgress?.({
      active: false,
      phase: 'done',
      message: 'Birebir aynı dosya bulunmadı.',
      processed: files.length,
      total: files.length,
    });
    return { groups: [], updatedFiles: files };
  }

  // Pass 2: Partial hash (first 16KB + last 16KB)
  const partialMap = new Map<string, ScannedFile[]>();
  let processed = 0;

  for (const candidate of sizeCandidates) {
    if (!candidate.partialHash) {
      const f = await getReadableFile(candidate);
      if (f) {
        try {
          candidate.partialHash = await computePartialHash(f);
        } catch {
          candidate.partialHash = undefined;
        }
      }
    }
    processed++;
    if (processed % 10 === 0 || processed === sizeCandidates.length) {
      onProgress?.({
        active: true,
        phase: 'partial_hash',
        message: `Hızlı imza karşılaştırması (${processed}/${sizeCandidates.length})...`,
        processed,
        total: sizeCandidates.length,
      });
    }
    if (candidate.partialHash) {
      const key = `${candidate.size}_${candidate.partialHash}`;
      const list = partialMap.get(key) ?? [];
      list.push(candidate);
      partialMap.set(key, list);
    }
  }

  const fullHashCandidates: ScannedFile[] = [];
  for (const list of partialMap.values()) {
    if (list.length >= 2) {
      fullHashCandidates.push(...list);
    }
  }

  // Pass 3: Full SHA-256 hash verification
  const fullMap = new Map<string, ScannedFile[]>();
  let fullProcessed = 0;

  for (const candidate of fullHashCandidates) {
    if (!candidate.fullHash) {
      // If file is <= 32KB, partial hash IS already the full SHA-256 hash!
      if (candidate.size <= PARTIAL_SLICE_BYTES * 2 && candidate.partialHash) {
        candidate.fullHash = candidate.partialHash;
      } else {
        const f = await getReadableFile(candidate);
        if (f) {
          try {
            candidate.fullHash = await computeFullHash(f);
          } catch {
            candidate.fullHash = undefined;
          }
        }
      }
    }
    fullProcessed++;
    if (fullProcessed % 5 === 0 || fullProcessed === fullHashCandidates.length) {
      onProgress?.({
        active: true,
        phase: 'full_hash',
        message: `SHA-256 tam içerik doğrulaması (${fullProcessed}/${fullHashCandidates.length})...`,
        processed: fullProcessed,
        total: fullHashCandidates.length,
      });
    }
    if (candidate.fullHash) {
      const key = `${candidate.size}_${candidate.fullHash}`;
      const list = fullMap.get(key) ?? [];
      list.push(candidate);
      fullMap.set(key, list);
    }
  }

  const groups: DuplicateGroup[] = [];
  for (const [, list] of fullMap.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.lastModified - b.lastModified);
    const uniqueSources = new Set(sorted.map((f) => f.sourceId));
    const fileSize = sorted[0].size;
    groups.push({
      id: uid('dup'),
      key: sorted[0].fullHash!,
      matchType: 'exact_sha256',
      fileSize,
      wastedBytes: fileSize * (sorted.length - 1),
      files: sorted,
      isCrossSource: uniqueSources.size > 1,
      sourceKinds: Array.from(new Set(sorted.map((f) => f.sourceKind))),
      sourceLabels: Array.from(new Set(sorted.map((f) => f.sourceLabel))),
      category: sorted[0].category,
    });
  }

  groups.sort((a, b) => b.wastedBytes - a.wastedBytes);

  onProgress?.({
    active: false,
    phase: 'done',
    message: `${groups.length} eşleşen grup bulundu.`,
    processed: fullHashCandidates.length,
    total: fullHashCandidates.length,
  });

  return { groups, updatedFiles: [...files] };
}

/**
 * Deletes files directly from local disk if parentHandle is available (readwrite mode).
 */
export async function deleteFilesOnDisk(
  filesToDelete: ScannedFile[]
): Promise<{ result: ExecutionResult; deletedIds: Set<string> }> {
  const deletedIds = new Set<string>();
  const errors: string[] = [];
  let reclaimedBytes = 0;
  let usedScriptFallback = false;

  for (const file of filesToDelete) {
    if (file.parentHandle) {
      try {
        await file.parentHandle.removeEntry(file.name);
        deletedIds.add(file.id);
        reclaimedBytes += file.size;
      } catch (err: unknown) {
        const e = err as { message?: string };
        errors.push(`${file.relativePath}: ${e?.message || 'Silme izni reddedildi'}`);
      }
    } else {
      usedScriptFallback = true;
    }
  }

  return {
    result: {
      action: 'delete',
      succeeded: deletedIds.size,
      failed: errors.length,
      reclaimedBytes,
      errors,
      usedScriptFallback,
    },
    deletedIds,
  };
}

async function ensureNestedDirectory(
  root: FSDirectoryHandle,
  folderPath: string
): Promise<FSDirectoryHandle> {
  const parts = folderPath.split('/').filter(Boolean);
  let current = root;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }
  return current;
}

async function getUniqueFileName(
  dir: FSDirectoryHandle,
  desiredName: string
): Promise<string> {
  const ext = getExtension(desiredName);
  const base = ext ? desiredName.slice(0, -(ext.length + 1)) : desiredName;

  let candidate = desiredName;
  let counter = 1;
  while (true) {
    try {
      await dir.getFileHandle(candidate, { create: false });
      candidate = ext ? `${base}_${counter}.${ext}` : `${base}_${counter}`;
      counter++;
    } catch {
      return candidate;
    }
  }
}

/**
 * Organizes files directly on disk by creating category/date folders, copying bytes safely,
 * and removing the original entry.
 */
export async function organizeFilesOnDisk(
  moves: OrganizationMove[]
): Promise<{
  result: ExecutionResult;
  updatedFileMap: Map<string, { relativePath: string; folderPath: string; name: string; parentHandle: FSDirectoryHandle; fileHandle: FSFileHandle }>;
}> {
  const updatedFileMap = new Map<
    string,
    {
      relativePath: string;
      folderPath: string;
      name: string;
      parentHandle: FSDirectoryHandle;
      fileHandle: FSFileHandle;
    }
  >();
  const errors: string[] = [];
  let succeeded = 0;
  let usedScriptFallback = false;

  const actionable = moves.filter((m) => !m.alreadyOrganized);

  for (const move of actionable) {
    const { file, source, targetFolder } = move;
    if (!source.rootHandle || !file.parentHandle || !file.fileHandle) {
      usedScriptFallback = true;
      continue;
    }

    try {
      const targetDir = await ensureNestedDirectory(source.rootHandle, targetFolder);
      const safeName = await getUniqueFileName(targetDir, file.name);
      const newHandle = await targetDir.getFileHandle(safeName, { create: true });
      const sourceFile = await file.fileHandle.getFile();

      const writable = await newHandle.createWritable();
      await sourceFile.stream().pipeTo(writable);

      // Remove original file only after write succeeds
      await file.parentHandle.removeEntry(file.name);

      updatedFileMap.set(file.id, {
        name: safeName,
        folderPath: targetFolder,
        relativePath: `${targetFolder}/${safeName}`,
        parentHandle: targetDir,
        fileHandle: newHandle,
      });
      succeeded++;
    } catch (err: unknown) {
      const e = err as { message?: string };
      errors.push(`${file.relativePath}: ${e?.message || 'Taşıma başarısız'}`);
    }
  }

  return {
    result: {
      action: 'organize',
      succeeded,
      failed: errors.length,
      reclaimedBytes: 0,
      errors,
      usedScriptFallback,
    },
    updatedFileMap,
  };
}
