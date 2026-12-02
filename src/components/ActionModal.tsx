import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { ConnectedSource, OrganizationMove, ScannedFile } from '../types/storage';
import {
  formatBytes,
  generateCleanupScript,
  generateOrganizeScript,
  triggerTextDownload,
} from '../utils/fileFormat';

export type ModalState =
  | null
  | {
      type: 'confirm_delete';
      files: ScannedFile[];
      allSelectedGroupsCount: number;
    }
  | {
      type: 'confirm_organize';
      moves: OrganizationMove[];
    }
  | {
      type: 'export_script';
      mode: 'delete' | 'organize';
      files?: ScannedFile[];
      moves?: OrganizationMove[];
      notice?: string;
    };

interface ActionModalProps {
  modal: ModalState;
  sources: ConnectedSource[];
  onClose: () => void;
  onConfirmDelete: (files: ScannedFile[]) => void;
  onConfirmOrganize: (moves: OrganizationMove[]) => void;
  isExecuting: boolean;
}

export const ActionModal: React.FC<ActionModalProps> = ({
  modal,
  sources,
  onClose,
  onConfirmDelete,
  onConfirmOrganize,
  isExecuting,
}) => {
  const [shell, setShell] = useState<'powershell' | 'bash'>('powershell');
  const [copied, setCopied] = useState(false);

  if (!modal) return null;

  if (modal.type === 'confirm_delete') {
    const totalBytes = modal.files.reduce((a, f) => a + f.size, 0);
    const directCount = modal.files.filter((f) => Boolean(f.parentHandle)).length;
    const scriptOnlyCount = modal.files.length - directCount;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={onClose} />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="relative z-10 w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2
              id="delete-modal-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              Seçili Dosyaları Silmeyi Onayla
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 text-sm">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                {modal.files.length}
              </strong>{' '}
              dosya (<strong className="font-mono tabular-nums">{formatBytes(totalBytes)}</strong>) işlenmek üzere seçildi.
            </p>

            {modal.allSelectedGroupsCount > 0 && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {modal.allSelectedGroupsCount} eşleşen gruptaki <strong>tüm kopyaları</strong> seçtiniz. Devam ederseniz bu dosyaların hiç kopyası kalmayabilir.
                </span>
              </div>
            )}

            {directCount > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300">
                <strong>{directCount} dosya</strong> doğrudan diskinizden kalıcı olarak silinecektir. Bu işlem geri alınamaz.
              </div>
            )}

            {scriptOnlyCount > 0 && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                <strong>{scriptOnlyCount} dosya</strong> salt okunur modda tarandığı için listeden çıkarılacak ve bilgisayarınızda tek tıkla çalıştırabileceğiniz PowerShell / Bash temizlik betiği hazırlanacaktır.
              </div>
            )}

            <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {modal.files.slice(0, 50).map((f) => (
                <div key={f.id} className="px-3 py-2 flex items-center justify-between gap-3">
                  <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                    {f.sourceLabel} / {f.relativePath}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">
                    {formatBytes(f.size)}
                  </span>
                </div>
              ))}
              {modal.files.length > 50 && (
                <div className="px-3 py-2 text-slate-500">
                  ...ve {modal.files.length - 50} dosya daha
                </div>
              )}
            </div>
          </div>

          <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isExecuting}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={() => onConfirmDelete(modal.files)}
              disabled={isExecuting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {isExecuting ? 'Siliniyor...' : directCount > 0 ? 'Kalıcı Olarak Sil' : 'Betiği Hazırla'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (modal.type === 'confirm_organize') {
    const actionable = modal.moves.filter((m) => !m.alreadyOrganized);
    const directCount = actionable.filter(
      (m) => m.source.accessMode === 'readwrite' && Boolean(m.source.rootHandle)
    ).length;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={onClose} />
        <div
          role="dialog"
          aria-modal="true"
          className="relative z-10 w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Klasör Düzenlemeyi Onayla
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 text-sm text-slate-600 dark:text-slate-300">
            <p className="leading-relaxed">
              <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                {actionable.length}
              </strong>{' '}
              dosya yeni kategori alt klasörlerine taşınacaktır. Çakışan dosya adları otomatik olarak numaralandırılır, hiçbir veri kaybolmaz.
            </p>
            {directCount === 0 && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs">
                Seçili konumlar salt okunur modda tarandığı için düzenlemeyi bilgisayarınızda çalıştırabileceğiniz hazır PowerShell / Bash betiği oluşturulacaktır.
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isExecuting}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={() => onConfirmOrganize(actionable)}
              disabled={isExecuting}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {isExecuting ? 'Düzenleniyor...' : directCount > 0 ? 'Diskte Uygula' : 'Betiği Oluştur'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Export Script Modal
  const scriptContent =
    modal.mode === 'delete'
      ? generateCleanupScript(modal.files ?? [], sources, shell)
      : generateOrganizeScript(modal.moves ?? [], shell);

  const fileName =
    modal.mode === 'delete'
      ? shell === 'powershell'
        ? 'diskduzen-temizlik.ps1'
        : 'diskduzen-temizlik.sh'
      : shell === 'powershell'
        ? 'diskduzen-duzenle.ps1'
        : 'diskduzen-duzenle.sh';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(scriptContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {modal.mode === 'delete' ? 'Temizlik Betiği' : 'Klasör Düzenleme Betiği'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {modal.notice && (
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-300">
              {modal.notice}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setShell('powershell')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  shell === 'powershell'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Windows PowerShell (.ps1)
              </button>
              <button
                type="button"
                onClick={() => setShell('bash')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  shell === 'bash'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                macOS / Linux Bash (.sh)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Kopyalandı' : 'Kopyala'}
              </button>
              <button
                type="button"
                onClick={() => triggerTextDownload(fileName, scriptContent)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
              >
                <Download className="w-3.5 h-3.5" />
                {fileName} İndir
              </button>
            </div>
          </div>

          <pre className="p-4 rounded-lg bg-slate-950 text-slate-200 font-mono text-[11px] leading-relaxed max-h-72 overflow-auto">
            {scriptContent}
          </pre>
        </div>
      </div>
    </div>
  );
};
