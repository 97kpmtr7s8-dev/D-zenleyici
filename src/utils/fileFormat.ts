import {
  CATEGORY_META,
  CategoryKey,
  ConnectedSource,
  OrganizationMove,
  OrganizeScheme,
  ScannedFile,
} from '../types/storage';

const EXT_MAP: Record<CategoryKey, Set<string>> = {
  documents: new Set([
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp',
    'txt', 'rtf', 'csv', 'md', 'pages', 'numbers', 'key', 'epub', 'mobi',
  ]),
  images: new Set([
    'jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'bmp', 'tiff', 'tif',
    'svg', 'ico', 'raw', 'cr2', 'nef', 'arw', 'dng', 'psd', 'ai', 'avif',
  ]),
  videos: new Set([
    'mp4', 'mov', 'mkv', 'avi', 'wmv', 'flv', 'webm', 'm4v', 'mpeg', 'mpg',
    '3gp', 'ts', 'vob',
  ]),
  audio: new Set([
    'mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma', 'opus', 'aiff', 'mid',
  ]),
  archives: new Set([
    'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'tgz', 'zst', 'cab',
  ]),
  installers: new Set([
    'exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage', 'apk', 'ipa', 'iso',
    'img', 'bat', 'cmd',
  ]),
  code: new Set([
    'js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'rs',
    'php', 'rb', 'swift', 'kt', 'html', 'css', 'scss', 'json', 'xml', 'yaml',
    'yml', 'toml', 'sql', 'sh', 'ps1', 'env', 'ipynb',
  ]),
  other: new Set([]),
};

export function getExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === filename.length - 1) return '';
  return filename.slice(lastDot + 1).toLowerCase();
}

export function classifyFile(filename: string, mimeType = ''): CategoryKey {
  const ext = getExtension(filename);
  for (const [cat, exts] of Object.entries(EXT_MAP) as [CategoryKey, Set<string>][]) {
    if (exts.has(ext)) return cat;
  }
  if (mimeType.startsWith('image/')) return 'images';
  if (mimeType.startsWith('video/')) return 'videos';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType.startsWith('text/')) return 'documents';
  return 'other';
}

/**
 * Normalizes filenames like "fatura (1).pdf", "fatura - Kopya.pdf", "fatura_copy.pdf"
 * to "fatura.pdf" for copy-pattern matching.
 */
export function normalizeDuplicateName(filename: string): string {
  const ext = getExtension(filename);
  const base = ext ? filename.slice(0, -(ext.length + 1)) : filename;
  const cleaned = base
    .toLowerCase()
    .replace(/\s*\(\d+\)\s*$/g, '')
    .replace(/\s*-\s*(kopya|copy)(\s*\(\d+\))?\s*$/gi, '')
    .replace(/[_-\s]+(kopya|copy|dup|yedek|backup)\d*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return ext ? `${cleaned}.${ext}` : cleaned;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  const formatted =
    exp === 0
      ? Math.round(val).toString()
      : val >= 100
        ? val.toFixed(0)
        : val >= 10
          ? val.toFixed(1)
          : val.toFixed(2);
  return `${formatted.replace('.', ',')} ${units[exp]}`;
}

export function formatDate(timestamp: number): string {
  if (!timestamp) return '—';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '—';
  }
}

export function formatYearMonth(timestamp: number): string {
  const d = new Date(timestamp || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function buildOrganizationPlan(
  files: ScannedFile[],
  sources: ConnectedSource[],
  scheme: OrganizeScheme,
  targetSourceId: string | 'all'
): OrganizationMove[] {
  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const moves: OrganizationMove[] = [];

  for (const file of files) {
    if (targetSourceId !== 'all' && file.sourceId !== targetSourceId) continue;
    const source = sourceMap.get(file.sourceId);
    if (!source) continue;

    const categoryFolder = CATEGORY_META[file.category].folderName;
    const targetFolder =
      scheme === 'by_category_date'
        ? `${categoryFolder}/${formatYearMonth(file.lastModified)}`
        : categoryFolder;

    const targetRelativePath = `${targetFolder}/${file.name}`;
    const alreadyOrganized =
      file.folderPath.toLowerCase() === targetFolder.toLowerCase();

    moves.push({
      file,
      source,
      targetFolder,
      targetRelativePath,
      alreadyOrganized,
    });
  }

  return moves;
}

function escapePowerShell(str: string): string {
  return str.replace(/'/g, "''");
}

function escapeBash(str: string): string {
  return str.replace(/'/g, "'\\''");
}

export function generateCleanupScript(
  files: ScannedFile[],
  sources: ConnectedSource[],
  shell: 'powershell' | 'bash'
): string {
  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const grouped = new Map<string, ScannedFile[]>();
  for (const f of files) {
    const arr = grouped.get(f.sourceId) ?? [];
    arr.push(f);
    grouped.set(f.sourceId, arr);
  }

  const totalBytes = files.reduce((acc, f) => acc + f.size, 0);

  if (shell === 'powershell') {
    const lines: string[] = [
      '# DiskDüzen — Seçili Aynı Dosyaları Silme Betiği (Windows PowerShell)',
      `# Toplam dosya: ${files.length} | Kazanılacak alan: ${formatBytes(totalBytes)}`,
      '# Kullanım: İlgili ana klasörün içinde PowerShell açın ve bu betiği çalıştırın.',
      '# Önce test etmek için Remove-Item satırlarına -WhatIf ekleyebilirsiniz.',
      '',
    ];

    for (const [sourceId, sFiles] of grouped.entries()) {
      const src = sourceMap.get(sourceId);
      const rootName = src?.rootName ?? 'Klasor';
      lines.push(`# === Kaynak: ${src?.label ?? rootName} (${rootName}) ===`);
      lines.push(`$RootPath = Read-Host 'Lütfen "${escapePowerShell(rootName)}" klasörünün tam yolunu girin (örn: C:\\Users\\Ad\\Downloads)'`);
      for (const f of sFiles) {
        const winRel = f.relativePath.replace(/\//g, '\\');
        lines.push(
          `Remove-Item -LiteralPath (Join-Path $RootPath '${escapePowerShell(winRel)}') -Force -ErrorAction SilentlyContinue`
        );
      }
      lines.push('');
    }
    lines.push("Write-Host 'Temizlik tamamlandı.' -ForegroundColor Green");
    return lines.join('\n');
  } else {
    const lines: string[] = [
      '#!/usr/bin/env bash',
      '# DiskDüzen — Seçili Aynı Dosyaları Silme Betiği (macOS / Linux)',
      `# Toplam dosya: ${files.length} | Kazanılacak alan: ${formatBytes(totalBytes)}`,
      'set -euo pipefail',
      '',
    ];

    for (const [sourceId, sFiles] of grouped.entries()) {
      const src = sourceMap.get(sourceId);
      const rootName = src?.rootName ?? 'Klasor';
      lines.push(`# === Kaynak: ${src?.label ?? rootName} (${rootName}) ===`);
      lines.push(`read -r -p "Lütfen '${escapeBash(rootName)}' klasörünün tam yolunu girin: " ROOT_PATH`);
      for (const f of sFiles) {
        lines.push(`rm -f -- "$ROOT_PATH/${escapeBash(f.relativePath)}"`);
      }
      lines.push('');
    }
    lines.push('echo "Temizlik tamamlandı."');
    return lines.join('\n');
  }
}

export function generateOrganizeScript(
  moves: OrganizationMove[],
  shell: 'powershell' | 'bash'
): string {
  const actionable = moves.filter((m) => !m.alreadyOrganized);
  const grouped = new Map<string, OrganizationMove[]>();
  for (const m of actionable) {
    const arr = grouped.get(m.source.id) ?? [];
    arr.push(m);
    grouped.set(m.source.id, arr);
  }

  if (shell === 'powershell') {
    const lines: string[] = [
      '# DiskDüzen — Klasör Düzenleme Betiği (Windows PowerShell)',
      `# Taşınacak dosya sayısı: ${actionable.length}`,
      '',
    ];
    for (const [, sMoves] of grouped.entries()) {
      const src = sMoves[0].source;
      lines.push(`# === Kaynak: ${src.label} (${src.rootName}) ===`);
      lines.push(
        `$RootPath = Read-Host 'Lütfen "${escapePowerShell(src.rootName)}" klasörünün tam yolunu girin'`
      );
      const uniqueDirs = Array.from(new Set(sMoves.map((m) => m.targetFolder)));
      for (const dir of uniqueDirs) {
        const winDir = dir.replace(/\//g, '\\');
        lines.push(
          `New-Item -ItemType Directory -Path (Join-Path $RootPath '${escapePowerShell(winDir)}') -Force | Out-Null`
        );
      }
      for (const m of sMoves) {
        const srcRel = m.file.relativePath.replace(/\//g, '\\');
        const dstRel = m.targetRelativePath.replace(/\//g, '\\');
        lines.push(
          `Move-Item -LiteralPath (Join-Path $RootPath '${escapePowerShell(srcRel)}') -Destination (Join-Path $RootPath '${escapePowerShell(dstRel)}') -ErrorAction SilentlyContinue`
        );
      }
      lines.push('');
    }
    lines.push("Write-Host 'Düzenleme tamamlandı.' -ForegroundColor Green");
    return lines.join('\n');
  } else {
    const lines: string[] = [
      '#!/usr/bin/env bash',
      '# DiskDüzen — Klasör Düzenleme Betiği (macOS / Linux)',
      `# Taşınacak dosya sayısı: ${actionable.length}`,
      'set -euo pipefail',
      '',
    ];
    for (const [, sMoves] of grouped.entries()) {
      const src = sMoves[0].source;
      lines.push(`# === Kaynak: ${src.label} (${src.rootName}) ===`);
      lines.push(
        `read -r -p "Lütfen '${escapeBash(src.rootName)}' klasörünün tam yolunu girin: " ROOT_PATH`
      );
      const uniqueDirs = Array.from(new Set(sMoves.map((m) => m.targetFolder)));
      for (const dir of uniqueDirs) {
        lines.push(`mkdir -p -- "$ROOT_PATH/${escapeBash(dir)}"`);
      }
      for (const m of sMoves) {
        lines.push(
          `mv -n -- "$ROOT_PATH/${escapeBash(m.file.relativePath)}" "$ROOT_PATH/${escapeBash(m.targetRelativePath)}"`
        );
      }
      lines.push('');
    }
    lines.push('echo "Düzenleme tamamlandı."');
    return lines.join('\n');
  }
}

export function generateCsvReport(files: ScannedFile[]): string {
  const header = [
    'Kaynak',
    'Dosya Adı',
    'Konum',
    'Kategori',
    'Boyut (Bayt)',
    'Boyut',
    'Son Değişiklik',
    'SHA-256',
  ];
  const rows = files.map((f) =>
    [
      f.sourceLabel,
      f.name,
      f.relativePath,
      CATEGORY_META[f.category].label,
      String(f.size),
      formatBytes(f.size),
      formatDate(f.lastModified),
      f.fullHash ?? '',
    ]
      .map((cell) => `"${cell.replace(/"/g, '""')}"`)
      .join(',')
  );
  return '\uFEFF' + [header.join(','), ...rows].join('\n');
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
