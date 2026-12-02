import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Eye,
  FileCode2,
  FolderPlus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_META,
  ConnectedSource,
  DuplicateGroup,
  MatchMode,
  ScannedFile,
  SmartSelectRule,
  SourceKind,
} from '../types/storage';
import { formatBytes, formatDate } from '../utils/fileFormat';
import { getSourceIcon } from './Sidebar';

interface DuplicatesViewProps {
  sources: ConnectedSource[];
  duplicateGroups: DuplicateGroup[];
  matchMode: MatchMode;
  onChangeMatchMode: (mode: MatchMode) => void;
  selectedIds: Set<string>;
  onToggleFile: (fileId: string) => void;
  onApplySmartRule: (rule: SmartSelectRule) => void;
  onInspectFile: (file: ScannedFile) => void;
  onRequestDelete: () => void;
  onRequestExportScript: () => void;
  onAddSource: (kind: SourceKind) => void;
  isScanning: boolean;
}

export const DuplicatesView: React.FC<DuplicatesViewProps> = ({
  sources,
  duplicateGroups,
  matchMode,
  onChangeMatchMode,
  selectedIds,
  onToggleFile,
  onApplySmartRule,
  onInspectFile,
  onRequestDelete,
  onRequestExportScript,
  onAddSource,
  isScanning,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'cross_source' | 'same_source'>('all');
  const [minSizeMB, setMinSizeMB] = useState<number>(0);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minBytes = minSizeMB * 1024 * 1024;
    return duplicateGroups.filter((group) => {
      if (scopeFilter === 'cross_source' && !group.isCrossSource) return false;
      if (scopeFilter === 'same_source' && group.isCrossSource) return false;
      if (group.fileSize < minBytes) return false;
      if (q) {
        const hit = group.files.some(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            f.relativePath.toLowerCase().includes(q) ||
            f.sourceLabel.toLowerCase().includes(q)
        );
        if (!hit) return false;
      }
      return true;
    });
  }, [duplicateGroups, scopeFilter, minSizeMB, searchQuery]);

  const selectedStats = useMemo(() => {
    let count = 0;
    let bytes = 0;
    let groupsWithAllSelected = 0;

    for (const group of duplicateGroups) {
      let groupSelected = 0;
      for (const f of group.files) {
        if (selectedIds.has(f.id)) {
          count++;
          bytes += f.size;
          groupSelected++;
        }
      }
      if (groupSelected === group.files.length && group.files.length > 0) {
        groupsWithAllSelected++;
      }
    }
    return { count, bytes, groupsWithAllSelected };
  }, [duplicateGroups, selectedIds]);

  const hasReadWriteSelected = useMemo(() => {
    for (const g of duplicateGroups) {
      for (const f of g.files) {
        if (selectedIds.has(f.id) && f.parentHandle) return true;
      }
    }
    return false;
  }, [duplicateGroups, selectedIds]);

  if (sources.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center max-w-2xl mx-auto mt-6">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Karşılaştırma için henüz konum bağlanmadı
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          İndirilenler, Masaüstü, Sabit Disk veya Harici Bellek klasörlerinizi ekleyerek aynı içerikli dosyaları SHA-256 ile otomatik tespit edin.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onAddSource('downloads')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            İndirilenler Seç
          </button>
          <button
            type="button"
            onClick={() => onAddSource('desktop')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            Masaüstü Seç
          </button>
          <button
            type="button"
            onClick={() => onAddSource('external_drive')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            Harici Bellek Seç
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Match Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Aynı Dosyalar ve Eşleştirme
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {duplicateGroups.length > 0
              ? `${duplicateGroups.length} eşleşen grupta ${formatBytes(
                  duplicateGroups.reduce((a, g) => a + g.wastedBytes, 0)
                )} tekrarlayan veri tespit edildi.`
              : 'Seçili konumlarda tekrarlayan dosya bulunmadı.'}
          </p>
        </div>

        {/* Segmented Match Mode Control */}
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 self-start">
          <button
            type="button"
            disabled={isScanning}
            onClick={() => onChangeMatchMode('exact_sha256')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              matchMode === 'exact_sha256'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Birebir İçerik (SHA-256)
          </button>
          <button
            type="button"
            disabled={isScanning}
            onClick={() => onChangeMatchMode('name_pattern')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              matchMode === 'name_pattern'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Benzer İsim / Kopya Deseni
          </button>
        </div>
      </div>

      {/* Filter & Smart Selection Toolbar */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Dosya adı, klasör yolu veya disk ara..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          {/* Scope Filter + Min Size */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: 'all', label: 'Tümü' },
                  { id: 'cross_source', label: 'Diskler Arası' },
                  { id: 'same_source', label: 'Aynı Konum İçi' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScopeFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    scopeFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Minimum dosya boyutu"
              value={minSizeMB}
              onChange={(e) => setMinSizeMB(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              <option value={0}>Tüm boyutlar</option>
              <option value={1}>1 MB ve üzeri</option>
              <option value={10}>10 MB ve üzeri</option>
              <option value={50}>50 MB ve üzeri</option>
            </select>
          </div>
        </div>

        {/* Smart Auto-Select Rules Row */}
        {duplicateGroups.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                Akıllı seçim:
              </span>
              {(
                [
                  { id: 'keep_oldest', label: 'En Eskisini Koru' },
                  { id: 'keep_newest', label: 'En Yenisini Koru' },
                  { id: 'keep_external', label: 'Harici Belleği Koru' },
                  { id: 'keep_hard_disk', label: 'Sabit Diski Koru' },
                  { id: 'select_downloads', label: 'İndirilenlerdekini Seç' },
                ] as { id: SmartSelectRule; label: string }[]
              ).map((rule) => (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => onApplySmartRule(rule.id)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  {rule.label}
                </button>
              ))}
              {selectedStats.count > 0 && (
                <button
                  type="button"
                  onClick={() => onApplySmartRule('clear')}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                >
                  Seçimi Temizle
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Action Bar when items are selected */}
      {selectedStats.count > 0 && (
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="font-mono tabular-nums">{selectedStats.count}</span> dosya silmek için seçildi
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {formatBytes(selectedStats.bytes)} kazanılacak
              </span>
            </div>
            {selectedStats.groupsWithAllSelected > 0 && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Dikkat: {selectedStats.groupsWithAllSelected} gruptaki tüm kopyalar seçili! En az bir kopyayı korumanız önerilir.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onRequestExportScript}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <FileCode2 className="w-4 h-4" />
              Temizlik Betiği İndir
            </button>
            <button
              type="button"
              onClick={onRequestDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              {hasReadWriteSelected ? 'Diskten Sil' : 'Seçilenleri Temizle'}
            </button>
          </div>
        </div>
      )}

      {/* Duplicate Groups List */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {duplicateGroups.length === 0
              ? 'Taranan konumlarda aynı dosya bulunmadı.'
              : 'Filtre kriterlerinize uyan eşleşen grup yok.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {duplicateGroups.length === 0
              ? 'Farklı bir klasör veya harici bellek ekleyerek çapraz karşılaştırma yapabilirsiniz.'
              : 'Arama metnini veya boyut filtresini sıfırlayıp tekrar deneyin.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => {
            const selectedInGroup = group.files.filter((f) => selectedIds.has(f.id)).length;
            const allSelectedWarning = selectedInGroup === group.files.length;

            return (
              <div
                key={group.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                {/* Group Header — Clean unboxed metadata with typographic separators */}
                <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                    <span className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate max-w-[320px]">
                      {group.files[0].name}
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {group.files.length} kopya
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      Her biri {formatBytes(group.fileSize)}
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {CATEGORY_META[group.category].label}
                    </span>
                    {group.isCrossSource && (
                      <>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="font-medium text-blue-700 dark:text-blue-400">
                          Diskler arası eşleşme ({group.sourceLabels.join(' ↔ ')})
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs shrink-0">
                    {allSelectedWarning && (
                      <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Tüm kopyalar seçili
                      </span>
                    )}
                    <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      Fazlalık: {formatBytes(group.wastedBytes)}
                    </span>
                  </div>
                </div>

                {/* Files Table inside Group */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {group.files.map((file, idx) => {
                    const isSelected = selectedIds.has(file.id);
                    const isOldest = idx === 0;
                    return (
                      <div
                        key={file.id}
                        className={`px-4 py-2.5 flex items-center justify-between gap-4 text-xs transition-colors ${
                          isSelected
                            ? 'bg-red-50/50 dark:bg-red-950/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onToggleFile(file.id)}
                            aria-label={
                              isSelected
                                ? `${file.relativePath} seçimini kaldır`
                                : `${file.relativePath} dosyasını silmek için seç`
                            }
                            className={`p-1 rounded transition-colors shrink-0 ${
                              isSelected
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                            }`}
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                {getSourceIcon(file.sourceKind, 'w-3.5 h-3.5')}
                              </span>
                              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                {file.sourceLabel}
                              </span>
                              <span className="text-slate-400" aria-hidden="true">/</span>
                              <span
                                className="font-mono text-slate-600 dark:text-slate-300 truncate"
                                title={file.relativePath}
                              >
                                {file.relativePath}
                              </span>
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-mono tabular-nums">
                                {formatDate(file.lastModified)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatBytes(file.size)}
                              </span>
                              {isOldest && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                    En eski kopya
                                  </span>
                                </>
                              )}
                              {isSelected && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-red-600 dark:text-red-400 font-medium">
                                    Silinecek
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onInspectFile(file)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          İncele
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
