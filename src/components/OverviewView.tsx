import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CopyCheck,
  FolderKanban,
  FolderPlus,
  HardDrive,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  CATEGORY_META,
  CategoryKey,
  ConnectedSource,
  DuplicateGroup,
  ScannedFile,
  SOURCE_META,
  SourceKind,
  ViewTab,
} from '../types/storage';
import { formatBytes } from '../utils/fileFormat';
import { getSourceIcon } from './Sidebar';

interface OverviewViewProps {
  sources: ConnectedSource[];
  files: ScannedFile[];
  duplicateGroups: DuplicateGroup[];
  unorganizedCount: number;
  onAddSource: (kind: SourceKind) => void;
  onDropFiles: (dt: DataTransfer, kind: SourceKind) => void;
  onNavigate: (tab: ViewTab) => void;
  onRescanDuplicates: () => void;
  isScanning: boolean;
}

const PRIMARY_SLOTS: SourceKind[] = [
  'hard_disk',
  'downloads',
  'desktop',
  'external_drive',
];

export const OverviewView: React.FC<OverviewViewProps> = ({
  sources,
  files,
  duplicateGroups,
  unorganizedCount,
  onAddSource,
  onDropFiles,
  onNavigate,
  onRescanDuplicates,
  isScanning,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [dropTargetKind, setDropTargetKind] = useState<SourceKind>('downloads');

  const totalBytes = useMemo(
    () => files.reduce((acc, f) => acc + f.size, 0),
    [files]
  );

  const wastedBytes = useMemo(
    () => duplicateGroups.reduce((acc, g) => acc + g.wastedBytes, 0),
    [duplicateGroups]
  );

  const crossSourceCount = useMemo(
    () => duplicateGroups.filter((g) => g.isCrossSource).length,
    [duplicateGroups]
  );

  const categoryStats = useMemo(() => {
    const map = new Map<CategoryKey, { count: number; bytes: number }>();
    for (const f of files) {
      const prev = map.get(f.category) ?? { count: 0, bytes: 0 };
      prev.count += 1;
      prev.bytes += f.size;
      map.set(f.category, prev);
    }
    return Array.from(map.entries())
      .map(([key, stat]) => ({
        key,
        ...CATEGORY_META[key],
        ...stat,
        percent: totalBytes > 0 ? (stat.bytes / totalBytes) * 100 : 0,
      }))
      .sort((a, b) => b.bytes - a.bytes);
  }, [files, totalBytes]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer) {
      onDropFiles(e.dataTransfer, dropTargetKind);
    }
  };

  return (
    <div className="space-y-8">
      {/* Intro Heading + KPI Row */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              Disk, klasör ve harici belleklerinizi tek yerden düzenleyin
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Tüm tarama ve SHA-256 içerik eşleştirmesi yalnızca bilgisayarınızda, tarayıcınız içinde gerçekleşir. Dosyalarınız hiçbir sunucuya gönderilmez.
            </p>
          </div>
          {files.length > 0 && (
            <button
              type="button"
              onClick={onRescanDuplicates}
              disabled={isScanning}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
              Yeniden Eşleştir
            </button>
          )}
        </div>

        {/* 4-Column Flat Metric Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Taranan Dosyalar
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {files.length.toLocaleString('tr-TR')}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {formatBytes(totalBytes)}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {sources.length} bağlı konum
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Aynı Dosya Grupları
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {duplicateGroups.length.toLocaleString('tr-TR')}
              </span>
              {crossSourceCount > 0 && (
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  {crossSourceCount} diskler arası
                </span>
              )}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              SHA-256 içerik doğrulamalı
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Kazanılabilir Alan
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {formatBytes(wastedBytes)}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Tekrarlayan kopyalar silindiğinde
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Düzenlenebilir Dosya
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {unorganizedCount.toLocaleString('tr-TR')}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Kategori klasörüne taşınmaya hazır
            </div>
          </div>
        </div>
      </section>

      {/* Quick Connect Source Locations */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Konum ve Sürücü Bağla
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Birden fazla konum seçerek İndirilenler, Masaüstü, Sabit Disk ve Harici Bellek arasındaki aynı dosyaları çapraz eşleştirin.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {PRIMARY_SLOTS.map((kind) => {
            const meta = SOURCE_META[kind];
            const connectedOfKind = sources.filter((s) => s.kind === kind);
            const kindFiles = connectedOfKind.reduce((a, b) => a + b.fileCount, 0);
            const kindBytes = connectedOfKind.reduce((a, b) => a + b.totalBytes, 0);

            return (
              <div
                key={kind}
                className="flex flex-col justify-between p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      {getSourceIcon(kind, 'w-5 h-5')}
                    </span>
                    {connectedOfKind.length > 0 && (
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {connectedOfKind.length} bağlı
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3.5 font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {meta.label}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {meta.description}
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  {connectedOfKind.length > 0 ? (
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 truncate">
                      {kindFiles} dosya · {formatBytes(kindBytes)}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      Bağlı değil
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddSource(kind)}
                    disabled={isScanning}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    {connectedOfKind.length > 0 ? 'Yeni Ekle' : 'Klasör Seç'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Drag & Drop Ingestion Area */}
      <section
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border border-dashed p-6 transition-colors ${
          dragActive
            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Klasörleri veya harici disk dizinlerini doğrudan buraya sürükleyip bırakın
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Sürüklenen klasör aşağıda seçili konum etiketiyle taranır ve diğer bağlı sürücülerle anında eşleştirilir.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="drop-target-select" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Konum türü:
            </label>
            <select
              id="drop-target-select"
              value={dropTargetKind}
              onChange={(e) => setDropTargetKind(e.target.value as SourceKind)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
            >
              <option value="hard_disk">Sabit Disk</option>
              <option value="downloads">İndirilenler</option>
              <option value="desktop">Masaüstü</option>
              <option value="external_drive">Harici Bellek</option>
              <option value="custom">Özel Klasör</option>
            </select>
          </div>
        </div>
      </section>

      {/* Storage Distribution & Next Actions (visible when files exist) */}
      {files.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Storage Breakdown by Category */}
          <div className="lg:col-span-2 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Kategoriye Göre Depolama Dağılımı
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Taranan tüm konumlardaki dosya türleri ve kapladıkları alan
                </p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatBytes(totalBytes)}
              </span>
            </div>

            {/* Segmented Storage Bar */}
            <div className="h-3 w-full rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
              {categoryStats.map((cat) => (
                <div
                  key={cat.key}
                  style={{
                    width: `${Math.max(cat.percent, 0.5)}%`,
                    backgroundColor: cat.barColor,
                  }}
                  title={`${cat.label}: ${formatBytes(cat.bytes)} (%${cat.percent.toFixed(1)})`}
                />
              ))}
            </div>

            {/* Crisp Data List */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {categoryStats.map((cat) => (
                <div
                  key={cat.key}
                  className="py-2.5 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: cat.barColor }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {cat.label}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                      {cat.count.toLocaleString('tr-TR')} dosya
                    </span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      %{cat.percent.toFixed(1).replace('.', ',')}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white w-20 text-right">
                      {formatBytes(cat.bytes)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Actionable Next Steps */}
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Önerilen İşlemler
              </h2>

              <div className="space-y-4 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="pt-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <CopyCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    Aynı Dosyaları Temizle
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {duplicateGroups.length > 0
                      ? `${duplicateGroups.length} grupta tekrarlayan dosyalar bulundu. Gereksiz kopyaları silerek ${formatBytes(wastedBytes)} alan açabilirsiniz.`
                      : 'Taranan konumlarda birebir aynı dosya tespit edilmedi.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('duplicates')}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Eşleşmeleri İncele
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="pt-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FolderKanban className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    Klasörleri Otomatik Düzenle
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {unorganizedCount > 0
                      ? `${unorganizedCount.toLocaleString('tr-TR')} dosya henüz tür veya tarih alt klasörüne ayrılmamış. Masaüstü ve İndirilenler tek tıkla gruplanabilir.`
                      : 'Tüm taranan dosyalar hedef kategori yapısına uygun görünüyor.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('organizer')}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Düzenleme Planını Aç
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="pt-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <HardDrive className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
                    Harici Bellek Eşleştirme
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    USB bellek veya harici diskinizi de ekleyerek bilgisayarınızdaki hangi dosyaların zaten yedeklenmiş olduğunu görün.
                  </p>
                  <button
                    type="button"
                    onClick={() => onAddSource('external_drive')}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Harici Bellek Bağla
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
