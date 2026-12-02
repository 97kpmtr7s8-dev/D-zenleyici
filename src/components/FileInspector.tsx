import React, { useEffect, useState } from 'react';
import { CheckSquare, Copy, FileText, Square, X } from 'lucide-react';
import { CATEGORY_META, DuplicateGroup, ScannedFile } from '../types/storage';
import { formatBytes, formatDate } from '../utils/fileFormat';

interface FileInspectorProps {
  file: ScannedFile | null;
  duplicateGroup: DuplicateGroup | null;
  selectedIds: Set<string>;
  onToggleSelect: (fileId: string) => void;
  onClose: () => void;
}

export const FileInspector: React.FC<FileInspectorProps> = ({
  file,
  duplicateGroup,
  selectedIds,
  onToggleSelect,
  onClose,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [textSnippet, setTextSnippet] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setPreviewUrl(null);
    setTextSnippet(null);
    setCopiedHash(false);

    if (!file) return;

    async function loadPreview() {
      const fObj =
        file!.fileRef ?? (file!.fileHandle ? await file!.fileHandle.getFile().catch(() => null) : null);
      if (!fObj || !active) return;

      if (file!.category === 'images' || file!.category === 'audio' || file!.category === 'videos') {
        objectUrl = URL.createObjectURL(fObj);
        if (active) setPreviewUrl(objectUrl);
      } else if (
        file!.category === 'code' ||
        ['txt', 'md', 'csv', 'json', 'xml', 'log', 'yaml', 'yml'].includes(file!.extension)
      ) {
        try {
          const text = await fObj.slice(0, 6000).text();
          if (active) setTextSnippet(text);
        } catch {
          // ignore preview error
        }
      }
    }

    loadPreview();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  if (!file) return null;

  const isSelected = selectedIds.has(file.id);

  const handleCopyHash = async () => {
    if (!file.fullHash) return;
    try {
      await navigator.clipboard.writeText(file.fullHash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/35 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside className="relative z-10 w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
              {file.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {file.sourceLabel} · {CATEGORY_META[file.category].label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="İnceleme panelini kapat"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Preview Slot */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden">
            {file.category === 'images' && previewUrl ? (
              <img
                src={previewUrl}
                alt={file.name}
                referrerPolicy="no-referrer"
                className="w-full max-h-60 object-contain bg-slate-100 dark:bg-slate-950"
              />
            ) : file.category === 'videos' && previewUrl ? (
              <video
                src={previewUrl}
                controls
                className="w-full max-h-60 bg-black"
              />
            ) : file.category === 'audio' && previewUrl ? (
              <div className="p-4">
                <audio src={previewUrl} controls className="w-full" />
              </div>
            ) : textSnippet !== null ? (
              <pre className="p-4 text-[11px] font-mono text-slate-700 dark:text-slate-300 max-h-56 overflow-auto whitespace-pre-wrap break-all">
                {textSnippet || '(Boş dosya)'}
              </pre>
            ) : (
              <div className="p-8 text-center">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  .{file.extension || 'dosya'} için tarayıcı önizlemesi yok
                </p>
              </div>
            )}
          </div>

          {/* Metadata Table */}
          <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Konum</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100 text-right">
                {file.sourceLabel}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400 shrink-0">Göreli Yol</dt>
              <dd className="font-mono text-slate-800 dark:text-slate-200 text-right break-all">
                {file.relativePath}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Boyut</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 text-right">
                {formatBytes(file.size)} ({file.size.toLocaleString('tr-TR')} bayt)
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Son Değişiklik</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 text-right">
                {formatDate(file.lastModified)}
              </dd>
            </div>
            {file.fullHash && (
              <div className="py-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">SHA-256 Parmak İzi</dt>
                  <button
                    type="button"
                    onClick={handleCopyHash}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedHash ? 'Kopyalandı' : 'Kopyala'}
                  </button>
                </div>
                <dd className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all bg-slate-50 dark:bg-slate-950 p-2 rounded border border-slate-200 dark:border-slate-800">
                  {file.fullHash}
                </dd>
              </div>
            )}
          </dl>

          {/* Duplicate Siblings */}
          {duplicateGroup && (
            <div className="space-y-2.5">
              <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                Eşleşen Diğer Kopyalar ({duplicateGroup.files.length})
              </h3>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {duplicateGroup.files.map((sibling) => {
                  const sibSelected = selectedIds.has(sibling.id);
                  const isCurrent = sibling.id === file.id;
                  return (
                    <li
                      key={sibling.id}
                      className={`p-2.5 flex items-center justify-between gap-2 text-xs ${
                        isCurrent ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {sibling.sourceLabel}
                        </div>
                        <div
                          className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate"
                          title={sibling.relativePath}
                        >
                          {sibling.relativePath}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleSelect(sibling.id)}
                        className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                          sibSelected
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {sibSelected ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Footer Action */}
        {duplicateGroup && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onToggleSelect(file.id)}
              className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors ${
                isSelected
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                  : 'bg-red-600 text-white hover:bg-red-700'
              }`}
            >
              {isSelected ? 'Silme Listesinden Çıkar' : 'Bu Kopyayı Silmek İçin İşaretle'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
