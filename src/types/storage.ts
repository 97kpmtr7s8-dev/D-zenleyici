export type SourceKind =
  | 'hard_disk'
  | 'downloads'
  | 'desktop'
  | 'external_drive'
  | 'custom';

export type AccessMode = 'readwrite' | 'readonly';

export type CategoryKey =
  | 'documents'
  | 'images'
  | 'videos'
  | 'audio'
  | 'archives'
  | 'installers'
  | 'code'
  | 'other';

export type ViewTab = 'overview' | 'duplicates' | 'organizer' | 'files';

export type MatchMode = 'exact_sha256' | 'name_pattern';

export type OrganizeScheme = 'by_category' | 'by_category_date';

export type SmartSelectRule =
  | 'keep_oldest'
  | 'keep_newest'
  | 'keep_external'
  | 'keep_hard_disk'
  | 'select_downloads'
  | 'clear';

// Extended File System Access API interfaces for strict TS compatibility
export interface FSFileHandle extends FileSystemFileHandle {
  getFile(): Promise<File>;
  createWritable(): Promise<FileSystemWritableFileStream>;
}

export interface FSDirectoryHandle extends FileSystemDirectoryHandle {
  entries(): AsyncIterableIterator<[string, FSFileHandle | FSDirectoryHandle]>;
  getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FSDirectoryHandle>;
  getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FSFileHandle>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  queryPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
}

export interface ConnectedSource {
  id: string;
  kind: SourceKind;
  label: string;
  rootName: string;
  accessMode: AccessMode;
  rootHandle?: FSDirectoryHandle;
  fileCount: number;
  totalBytes: number;
  scannedAt: number;
}

export interface ScannedFile {
  id: string;
  sourceId: string;
  sourceKind: SourceKind;
  sourceLabel: string;
  name: string;
  extension: string;
  relativePath: string; // path relative to source root, e.g. "Faturalar/2026/ekim.pdf"
  folderPath: string; // parent folder relative to source root, e.g. "Faturalar/2026" or ""
  size: number;
  lastModified: number;
  mimeType: string;
  category: CategoryKey;
  fileRef?: File;
  fileHandle?: FSFileHandle;
  parentHandle?: FSDirectoryHandle;
  partialHash?: string;
  fullHash?: string;
  normalizedBaseName: string;
}

export interface DuplicateGroup {
  id: string;
  key: string; // SHA-256 hash or normalized name key
  matchType: MatchMode;
  fileSize: number;
  wastedBytes: number;
  files: ScannedFile[];
  isCrossSource: boolean;
  sourceKinds: SourceKind[];
  sourceLabels: string[];
  category: CategoryKey;
}

export interface OrganizationMove {
  file: ScannedFile;
  source: ConnectedSource;
  targetFolder: string; // e.g. "Belgeler" or "Görseller/2026-11"
  targetRelativePath: string; // e.g. "Belgeler/fatura.pdf"
  alreadyOrganized: boolean;
}

export interface ScanProgress {
  active: boolean;
  phase: 'reading' | 'size_group' | 'partial_hash' | 'full_hash' | 'done';
  message: string;
  processed: number;
  total: number;
}

export interface ExecutionResult {
  action: 'delete' | 'organize';
  succeeded: number;
  failed: number;
  reclaimedBytes: number;
  errors: string[];
  usedScriptFallback: boolean;
}

export const SOURCE_META: Record<
  SourceKind,
  { label: string; shortLabel: string; description: string; suggestedPickerId: string }
> = {
  hard_disk: {
    label: 'Sabit Disk',
    shortLabel: 'Sabit Disk',
    description: 'Yerel disk sürücüleri (C:, D:) veya ana çalışma klasörleri',
    suggestedPickerId: 'documents',
  },
  downloads: {
    label: 'İndirilenler',
    shortLabel: 'İndirilenler',
    description: 'Tarayıcıdan indirilen belgeler, arşivler ve kurulum dosyaları',
    suggestedPickerId: 'downloads',
  },
  desktop: {
    label: 'Masaüstü',
    shortLabel: 'Masaüstü',
    description: 'Dağınık masaüstü dosyaları, ekran görüntüleri ve kısayollar',
    suggestedPickerId: 'desktop',
  },
  external_drive: {
    label: 'Harici Bellek',
    shortLabel: 'Harici Bellek',
    description: 'USB flash bellek, taşınabilir SSD/HDD ve SD kart yedekleri',
    suggestedPickerId: 'documents',
  },
  custom: {
    label: 'Özel Klasör',
    shortLabel: 'Özel Klasör',
    description: 'Arşiv, fotoğraf albümü veya proje klasörleri',
    suggestedPickerId: 'documents',
  },
};

export const CATEGORY_META: Record<
  CategoryKey,
  { label: string; folderName: string; colorClass: string; barColor: string }
> = {
  documents: {
    label: 'Belgeler',
    folderName: 'Belgeler',
    colorClass: 'text-blue-700 dark:text-blue-400',
    barColor: '#2563eb',
  },
  images: {
    label: 'Görseller',
    folderName: 'Görseller',
    colorClass: 'text-teal-700 dark:text-teal-400',
    barColor: '#0d9488',
  },
  videos: {
    label: 'Videolar',
    folderName: 'Videolar',
    colorClass: 'text-amber-700 dark:text-amber-400',
    barColor: '#d97706',
  },
  audio: {
    label: 'Ses ve Müzik',
    folderName: 'Ses ve Müzik',
    colorClass: 'text-rose-700 dark:text-rose-400',
    barColor: '#e11d48',
  },
  archives: {
    label: 'Arşivler',
    folderName: 'Arşivler',
    colorClass: 'text-slate-700 dark:text-slate-300',
    barColor: '#475569',
  },
  installers: {
    label: 'Kurulum Dosyaları',
    folderName: 'Kurulum Dosyaları',
    colorClass: 'text-orange-700 dark:text-orange-400',
    barColor: '#ea580c',
  },
  code: {
    label: 'Kod ve Veri',
    folderName: 'Kod ve Veri',
    colorClass: 'text-indigo-700 dark:text-indigo-400',
    barColor: '#4f46e5',
  },
  other: {
    label: 'Diğer Dosyalar',
    folderName: 'Diğer Dosyalar',
    colorClass: 'text-slate-500 dark:text-slate-400',
    barColor: '#94a3b8',
  },
};
