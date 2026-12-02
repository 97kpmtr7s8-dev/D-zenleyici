import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Eye,
  FolderPlus,
  Search,
} from 'lucide-react';
import {
  CATEGORY_META,
  CategoryKey,
  ConnectedSource,
  DuplicateGroup,
  ScannedFile,
  SourceKind,
} from '../types/storage';
import {
  formatBytes,
  formatDate,
  generateCsvReport,
  triggerTextDownload,
} from '../utils/fileFormat';

interface FilesViewProps {
  sources: ConnectedSource[];
  files: ScannedFile[];
  duplicateGroups: DuplicateGroup[];
  onInspectFile: (file: ScannedFile) => void;
  onAddSource: (kind: SourceKind) => void;
}

type SortKey = 'name' | 'size' | 'lastModified' | 'source';

export const FilesView: React.FC<FilesViewProps> = ({
  sources,
  files,
  duplicateGroups,
  onInspectFile,
  onAddSource,
}) => {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryKey | 'all'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('size');
  const [sortDesc, setSortDesc] = useState(true);

  const duplicateFileIds = useMemo(() => {
    const set = new Set<string>();
    for (const g of duplicateGroups) {
      for (const f of g.files) set.add(f.id);
    }
    return set;
  }, [duplicateGroups]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = files.filter((f) => {
      if (sourceFilter !== 'all' && f.sourceId !== sourceFilter) return false;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (q) {
        return (
          f.name.toLowerCase().includes(q) ||
          f.relativePath.toLowerCase().includes(q) ||
          f.extension.toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'size') cmp = a.size - b.size;
      else if (sortKey === 'lastModified') cmp = a.lastModified - b.lastModified;
      else if (sortKey === 'source') cmp = a.sourceLabel.localeCompare(b.sourceLabel, 'tr');
      else cmp = a.name.localeCompare(b.name, 'tr');
      return sortDesc ? -cmp : cmp;
    });

    return list;
  }, [files, query, sourceFilter, categoryFilter, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(key === 'size' || key === 'lastModified');
    }
  };

  const handleExportCsv = () => {
    const csv = generateCsvReport(filtered);
    triggerTextDownload('diskduzen-dosya-envanteri.csv', csv, 'text/csv;charset=utf-8');
  };

  if (sources.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center max-w-2xl mx-auto mt-6">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Henüz taranan dosya yok
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Tüm dosyalarınızı boyut, tarih ve kategoriye göre sıralamak için en az bir klasör veya sürücü ekleyin.
        </p>
        <button
          type="button"
          onClick={() => onAddSource('hard_disk')}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
        >
          <FolderPlus className="w-4 h-4" />
          Klasör veya Disk Seç
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Tüm Dosyalar Envanteri
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {filtered.length.toLocaleString('tr-TR')} dosya ·{' '}
            {formatBytes(filtered.reduce((a, f) => a + f.size, 0))}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          CSV Raporu İndir
        </button>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Dosya adı, uzantı (pdf, mp4...) veya yol ara..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <select
          aria-label="Konum filtresi"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
        >
          <option value="all">Tüm Konumlar</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Kategori filtresi"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as CategoryKey | 'all')}
          className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
        >
          <option value="all">Tüm Kategoriler</option>
          {(Object.keys(CATEGORY_META) as CategoryKey[]).map((key) => (
            <option key={key} value={key}>
              {CATEGORY_META[key].label}
            </option>
          ))}
        </select>
      </div>

      {/* High-density Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/95 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Dosya Adı ve Yolu
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('source')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Konum
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 font-medium">Kategori</th>
                <th className="py-2.5 px-4 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('size')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    Boyut
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('lastModified')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    Son Değişiklik
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 font-medium text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.slice(0, 400).map((file) => {
                const isDup = duplicateFileIds.has(file.id);
                return (
                  <tr
                    key={file.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 max-w-[340px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {file.name}
                      </div>
                      <div
                        className="font-mono text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5"
                        title={file.relativePath}
                      >
                        {file.folderPath || 'Kök dizin'}
                        {isDup && (
                          <span className="text-amber-700 dark:text-amber-400 font-sans font-medium ml-2">
                            · Aynı kopya var
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {file.sourceLabel}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {CATEGORY_META[file.category].label}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatBytes(file.size)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDate(file.lastModified)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectFile(file)}
                        className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        İncele
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length > 400 && (
            <div className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
              İlk 400 dosya gösteriliyor. Aradığınız dosyayı bulmak için üstteki filtreleri kullanın veya tüm listeyi CSV olarak indirin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
