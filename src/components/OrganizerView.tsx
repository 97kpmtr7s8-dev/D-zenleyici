import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileCode2,
  FolderKanban,
  FolderPlus,
  Play,
} from 'lucide-react';
import {
  CATEGORY_META,
  CategoryKey,
  ConnectedSource,
  OrganizationMove,
  OrganizeScheme,
  ScannedFile,
  SourceKind,
} from '../types/storage';
import { buildOrganizationPlan, formatBytes } from '../utils/fileFormat';

interface OrganizerViewProps {
  sources: ConnectedSource[];
  files: ScannedFile[];
  scheme: OrganizeScheme;
  onChangeScheme: (scheme: OrganizeScheme) => void;
  targetSourceId: string | 'all';
  onChangeTargetSource: (sourceId: string | 'all') => void;
  onApplyOrganize: (moves: OrganizationMove[]) => void;
  onExportOrganizeScript: (moves: OrganizationMove[]) => void;
  onAddSource: (kind: SourceKind) => void;
  isExecuting: boolean;
}

export const OrganizerView: React.FC<OrganizerViewProps> = ({
  sources,
  files,
  scheme,
  onChangeScheme,
  targetSourceId,
  onChangeTargetSource,
  onApplyOrganize,
  onExportOrganizeScript,
  onAddSource,
  isExecuting,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<CategoryKey | 'all'>('all');
  const [showAlreadyOrganized, setShowAlreadyOrganized] = useState(false);

  const plan = useMemo(
    () => buildOrganizationPlan(files, sources, scheme, targetSourceId),
    [files, sources, scheme, targetSourceId]
  );

  const actionableMoves = useMemo(
    () => plan.filter((m) => !m.alreadyOrganized),
    [plan]
  );

  const visibleMoves = useMemo(() => {
    return plan.filter((m) => {
      if (!showAlreadyOrganized && m.alreadyOrganized) return false;
      if (categoryFilter !== 'all' && m.file.category !== categoryFilter) return false;
      return true;
    });
  }, [plan, showAlreadyOrganized, categoryFilter]);

  const folderSummary = useMemo(() => {
    const map = new Map<string, { category: CategoryKey; count: number; bytes: number }>();
    for (const m of actionableMoves) {
      const prev = map.get(m.targetFolder) ?? {
        category: m.file.category,
        count: 0,
        bytes: 0,
      };
      prev.count += 1;
      prev.bytes += m.file.size;
      map.set(m.targetFolder, prev);
    }
    return Array.from(map.entries())
      .map(([folder, stats]) => ({ folder, ...stats }))
      .sort((a, b) => b.count - a.count);
  }, [actionableMoves]);

  const canDirectWrite = useMemo(
    () => actionableMoves.some((m) => m.source.accessMode === 'readwrite' && m.source.rootHandle),
    [actionableMoves]
  );

  if (sources.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center max-w-2xl mx-auto mt-6">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Düzenlenecek klasör henüz seçilmedi
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          Masaüstü, İndirilenler veya Harici Bellek klasörünüzü bağlayın; dosyalarınız türlerine (Belgeler, Görseller, Videolar, Arşivler vb.) ve tarihlerine göre temiz klasörlere ayrılma planıyla listelensin.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onAddSource('desktop')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            Masaüstü Seç
          </button>
          <button
            type="button"
            onClick={() => onAddSource('downloads')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            İndirilenler Seç
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Klasör Düzenleyici
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Dağınık dosyaları otomatik olarak tür veya tarih bazlı alt klasörlere yerleştirin. Aynı isimli dosyalar asla üzerine yazılmaz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={actionableMoves.length === 0 || isExecuting}
            onClick={() => onExportOrganizeScript(actionableMoves)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <FileCode2 className="w-4 h-4" />
            Düzenleme Betiği İndir
          </button>
          <button
            type="button"
            disabled={actionableMoves.length === 0 || isExecuting}
            onClick={() => onApplyOrganize(actionableMoves)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {canDirectWrite
              ? `Diskte Düzenle (${actionableMoves.length})`
              : `Betik ile Uygula (${actionableMoves.length})`}
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Scheme Segmented Control */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => onChangeScheme('by_category')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                scheme === 'by_category'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Türe Göre (/Belgeler)
            </button>
            <button
              type="button"
              onClick={() => onChangeScheme('by_category_date')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                scheme === 'by_category_date'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Tür + Yıl-Ay (/Görseller/2026-11)
            </button>
          </div>

          {/* Target Source Selector */}
          <select
            aria-label="Hedef konum"
            value={targetSourceId}
            onChange={(e) => onChangeTargetSource(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Tüm Bağlı Konumlar ({sources.length})</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({s.fileCount} dosya)
              </option>
            ))}
          </select>

          {/* Category Filter */}
          <select
            aria-label="Kategori filtresi"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as CategoryKey | 'all')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Tüm Kategoriler</option>
            {(Object.keys(CATEGORY_META) as CategoryKey[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_META[key].label}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showAlreadyOrganized}
            onChange={(e) => setShowAlreadyOrganized(e.target.checked)}
            className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
          />
          Zaten düzenli olanları da göster
        </label>
      </div>

      {/* Folder Target Summary Grid */}
      {folderSummary.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {folderSummary.slice(0, 8).map((item) => (
            <div
              key={item.folder}
              className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FolderKanban className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white truncate">
                    /{item.folder}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                    {item.count} dosya · {formatBytes(item.bytes)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Before -> After Move Plan Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Taşıma Önizlemesi
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {visibleMoves.length.toLocaleString('tr-TR')} satır gösteriliyor
          </span>
        </div>

        {visibleMoves.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
              Seçili konumdaki dosyalar bu şemaya göre zaten düzenli.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Kaynak</th>
                  <th className="py-2.5 px-4 font-medium">Mevcut Konum</th>
                  <th className="py-2.5 px-2 font-medium w-6" aria-hidden="true" />
                  <th className="py-2.5 px-4 font-medium">Hedef Klasör Yolu</th>
                  <th className="py-2.5 px-4 font-medium text-right">Boyut</th>
                  <th className="py-2.5 px-4 font-medium text-right">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {visibleMoves.slice(0, 300).map((m) => (
                  <tr
                    key={m.file.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {m.source.label}
                    </td>
                    <td
                      className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400 max-w-[260px] truncate"
                      title={m.file.relativePath}
                    >
                      {m.file.relativePath}
                    </td>
                    <td className="py-2.5 px-2 text-slate-400">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </td>
                    <td
                      className="py-2.5 px-4 font-mono text-slate-900 dark:text-slate-100 max-w-[280px] truncate"
                      title={m.targetRelativePath}
                    >
                      {m.targetRelativePath}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatBytes(m.file.size)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {m.alreadyOrganized ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Düzenli
                        </span>
                      ) : (
                        <span className="text-blue-700 dark:text-blue-400 font-medium">
                          Taşınacak
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleMoves.length > 300 && (
              <div className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                Performans için ilk 300 satır gösteriliyor. Uygula dediğinizde tüm {actionableMoves.length.toLocaleString('tr-TR')} dosya işlenir.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
