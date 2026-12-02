import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FolderPlus,
  Info,
  Loader2,
  Menu,
  X,
} from 'lucide-react';
import {
  ConnectedSource,
  DuplicateGroup,
  MatchMode,
  OrganizationMove,
  OrganizeScheme,
  ScannedFile,
  ScanProgress,
  SmartSelectRule,
  SOURCE_META,
  SourceKind,
  ViewTab,
} from './types/storage';
import {
  analyzeDuplicates,
  deleteFilesOnDisk,
  organizeFilesOnDisk,
  pickDirectoryWithFSAPI,
  scanDirectoryHandle,
  scanDroppedDataTransfer,
  scanFileList,
} from './utils/fsScanner';
import { buildOrganizationPlan, formatBytes } from './utils/fileFormat';
import { Sidebar } from './components/Sidebar';
import { OverviewView } from './components/OverviewView';
import { DuplicatesView } from './components/DuplicatesView';
import { OrganizerView } from './components/OrganizerView';
import { FilesView } from './components/FilesView';
import { FileInspector } from './components/FileInspector';
import { ActionModal, ModalState } from './components/ActionModal';

interface ToastMessage {
  id: number;
  tone: 'info' | 'success' | 'warning';
  text: string;
}

const TAB_TITLES: Record<ViewTab, string> = {
  overview: 'Genel Bakış',
  duplicates: 'Aynı Dosyalar',
  organizer: 'Klasör Düzenleyici',
  files: 'Tüm Dosyalar',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('overview');
  const [darkMode, setDarkMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [sources, setSources] = useState<ConnectedSource[]>([]);
  const [files, setFiles] = useState<ScannedFile[]>([]);
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[]>([]);
  const [matchMode, setMatchMode] = useState<MatchMode>('exact_sha256');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [organizeScheme, setOrganizeScheme] = useState<OrganizeScheme>('by_category');
  const [organizeTargetSource, setOrganizeTargetSource] = useState<string | 'all'>('all');

  const [inspectedFile, setInspectedFile] = useState<ScannedFile | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [isExecuting, setIsExecuting] = useState(false);

  const [progress, setProgress] = useState<ScanProgress>({
    active: false,
    phase: 'done',
    message: '',
    processed: 0,
    total: 0,
  });

  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Hidden directory input for webkitdirectory fallback
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSourceKindRef = useRef<SourceKind>('custom');

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    if (fallbackInputRef.current) {
      fallbackInputRef.current.setAttribute('webkitdirectory', '');
      fallbackInputRef.current.setAttribute('directory', '');
    }
  }, []);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now();
    setToast({ id, tone, text });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 5500);
  }, []);

  const runDuplicateAnalysis = useCallback(
    async (targetFiles: ScannedFile[], mode: MatchMode) => {
      if (targetFiles.length === 0) {
        setDuplicateGroups([]);
        setSelectedIds(new Set());
        return;
      }
      const { groups, updatedFiles } = await analyzeDuplicates(
        targetFiles,
        mode,
        (p) => setProgress(p)
      );
      setFiles(updatedFiles);
      setDuplicateGroups(groups);
      setSelectedIds(new Set());
    },
    []
  );

  const ingestScannedResult = useCallback(
    async (result: { source: ConnectedSource; files: ScannedFile[] }) => {
      if (result.files.length === 0) {
        showToast(
          `"${result.source.rootName}" klasöründe okunabilir dosya bulunamadı.`,
          'warning'
        );
        return;
      }

      const nextSources = [...sources, result.source];
      const nextFiles = [...files, ...result.files];
      setSources(nextSources);
      setFiles(nextFiles);

      showToast(
        `${result.source.label} eklendi (${result.files.length.toLocaleString('tr-TR')} dosya). Aynı dosyalar eşleştiriliyor...`,
        'success'
      );

      await runDuplicateAnalysis(nextFiles, matchMode);
    },
    [sources, files, matchMode, runDuplicateAnalysis, showToast]
  );

  const handleAddSource = useCallback(
    async (kind: SourceKind) => {
      pendingSourceKindRef.current = kind;
      const picked = await pickDirectoryWithFSAPI(kind);

      if (picked === null) {
        return; // User cancelled picker
      }

      if ('fallbackRequired' in picked) {
        // Trigger standard webkitdirectory input
        if (fallbackInputRef.current) {
          fallbackInputRef.current.value = '';
          fallbackInputRef.current.click();
        }
        return;
      }

      setProgress({
        active: true,
        phase: 'reading',
        message: `"${picked.handle.name}" taranıyor...`,
        processed: 0,
        total: 0,
      });

      try {
        const scanned = await scanDirectoryHandle(
          picked.handle,
          kind,
          picked.accessMode,
          undefined,
          (count, currentPath) => {
            setProgress({
              active: true,
              phase: 'reading',
              message: `${count.toLocaleString('tr-TR')} dosya okundu (${currentPath})`,
              processed: count,
              total: 0,
            });
          }
        );
        await ingestScannedResult(scanned);
      } catch {
        setProgress({ active: false, phase: 'done', message: '', processed: 0, total: 0 });
        showToast('Klasör taranırken bir hata oluştu.', 'warning');
      }
    },
    [ingestScannedResult, showToast]
  );

  const handleFallbackInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const kind = pendingSourceKindRef.current;
    setProgress({
      active: true,
      phase: 'reading',
      message: `${SOURCE_META[kind].label} dosyaları hazırlanıyor...`,
      processed: 0,
      total: fileList.length,
    });

    const scanned = scanFileList(fileList, kind);
    if (scanned) {
      await ingestScannedResult(scanned);
    } else {
      setProgress({ active: false, phase: 'done', message: '', processed: 0, total: 0 });
    }
  };

  const handleDropFiles = useCallback(
    async (dt: DataTransfer, kind: SourceKind) => {
      setProgress({
        active: true,
        phase: 'reading',
        message: 'Sürüklenen klasör okunuyor...',
        processed: 0,
        total: 0,
      });
      try {
        const scanned = await scanDroppedDataTransfer(dt, kind);
        if (scanned) {
          await ingestScannedResult(scanned);
        } else {
          setProgress({ active: false, phase: 'done', message: '', processed: 0, total: 0 });
          showToast('Bırakılan öğelerde okunabilir dosya bulunamadı.', 'warning');
        }
      } catch {
        setProgress({ active: false, phase: 'done', message: '', processed: 0, total: 0 });
        showToast('Sürüklenen klasör okunamadı.', 'warning');
      }
    },
    [ingestScannedResult, showToast]
  );

  const handleRemoveSource = useCallback(
    async (sourceId: string) => {
      const removed = sources.find((s) => s.id === sourceId);
      const nextSources = sources.filter((s) => s.id !== sourceId);
      const nextFiles = files.filter((f) => f.sourceId !== sourceId);
      setSources(nextSources);
      setFiles(nextFiles);
      if (organizeTargetSource === sourceId) setOrganizeTargetSource('all');
      if (inspectedFile?.sourceId === sourceId) setInspectedFile(null);

      if (removed) {
        showToast(`${removed.label} çalışma alanından çıkarıldı.`, 'info');
      }
      await runDuplicateAnalysis(nextFiles, matchMode);
    },
    [sources, files, organizeTargetSource, inspectedFile, matchMode, runDuplicateAnalysis, showToast]
  );

  const handleChangeMatchMode = useCallback(
    async (nextMode: MatchMode) => {
      setMatchMode(nextMode);
      await runDuplicateAnalysis(files, nextMode);
    },
    [files, runDuplicateAnalysis]
  );

  const handleToggleFile = useCallback((fileId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  }, []);

  const handleApplySmartRule = useCallback(
    (rule: SmartSelectRule) => {
      if (rule === 'clear') {
        setSelectedIds(new Set());
        return;
      }

      const next = new Set<string>();
      for (const group of duplicateGroups) {
        if (group.files.length < 2) continue;
        let keeper: ScannedFile = group.files[0];

        if (rule === 'keep_oldest') {
          keeper = [...group.files].sort((a, b) => a.lastModified - b.lastModified)[0];
        } else if (rule === 'keep_newest') {
          keeper = [...group.files].sort((a, b) => b.lastModified - a.lastModified)[0];
        } else if (rule === 'keep_external') {
          const ext = group.files.find((f) => f.sourceKind === 'external_drive');
          keeper = ext ?? group.files[0];
        } else if (rule === 'keep_hard_disk') {
          const hdd = group.files.find((f) => f.sourceKind === 'hard_disk');
          keeper = hdd ?? group.files[0];
        } else if (rule === 'select_downloads') {
          // Only mark files inside Downloads if there is at least one copy outside Downloads (or keep oldest in Downloads)
          const nonDownloads = group.files.filter((f) => f.sourceKind !== 'downloads');
          const inDownloads = group.files.filter((f) => f.sourceKind === 'downloads');
          if (inDownloads.length === 0) continue;
          if (nonDownloads.length > 0) {
            for (const f of inDownloads) next.add(f.id);
          } else {
            const sortedDl = [...inDownloads].sort((a, b) => a.lastModified - b.lastModified);
            for (const f of sortedDl.slice(1)) next.add(f.id);
          }
          continue;
        }

        for (const f of group.files) {
          if (f.id !== keeper.id) next.add(f.id);
        }
      }

      setSelectedIds(next);
    },
    [duplicateGroups]
  );

  const selectedFiles = useMemo(() => {
    const out: ScannedFile[] = [];
    for (const f of files) {
      if (selectedIds.has(f.id)) out.push(f);
    }
    return out;
  }, [files, selectedIds]);

  const allSelectedGroupsCount = useMemo(() => {
    let count = 0;
    for (const g of duplicateGroups) {
      if (g.files.length > 0 && g.files.every((f) => selectedIds.has(f.id))) {
        count++;
      }
    }
    return count;
  }, [duplicateGroups, selectedIds]);

  const handleConfirmDelete = async (targetFiles: ScannedFile[]) => {
    setIsExecuting(true);
    try {
      const directFiles = targetFiles.filter((f) => Boolean(f.parentHandle));
      const readOnlyFiles = targetFiles.filter((f) => !f.parentHandle);

      let deletedIds = new Set<string>();
      let reclaimed = 0;
      let failedCount = 0;

      if (directFiles.length > 0) {
        const { result, deletedIds: dIds } = await deleteFilesOnDisk(directFiles);
        deletedIds = dIds;
        reclaimed = result.reclaimedBytes;
        failedCount = result.failed;
      }

      if (deletedIds.size > 0) {
        const remainingFiles = files.filter((f) => !deletedIds.has(f.id));
        const nextSources = sources.map((s) => {
          const sFiles = remainingFiles.filter((f) => f.sourceId === s.id);
          return {
            ...s,
            fileCount: sFiles.length,
            totalBytes: sFiles.reduce((a, f) => a + f.size, 0),
          };
        });
        setSources(nextSources);
        setFiles(remainingFiles);
        if (inspectedFile && deletedIds.has(inspectedFile.id)) {
          setInspectedFile(null);
        }
        await runDuplicateAnalysis(remainingFiles, matchMode);
        showToast(
          `${deletedIds.size} dosya diskten kalıcı olarak silindi (${formatBytes(reclaimed)} alan açıldı)${
            failedCount > 0 ? `, ${failedCount} dosya silinemedi` : ''
          }.`,
          failedCount > 0 ? 'warning' : 'success'
        );
      }

      if (readOnlyFiles.length > 0) {
        setModal({
          type: 'export_script',
          mode: 'delete',
          files: readOnlyFiles,
          notice:
            'Bu konum salt okunur modda tarandığı için doğrudan diskten silinemedi. Aşağıdaki temizlik betiğini indirip çalıştırarak seçili kopyaları güvenle silebilirsiniz.',
        });
      } else {
        setModal(null);
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const handleConfirmOrganize = async (moves: OrganizationMove[]) => {
    setIsExecuting(true);
    try {
      const directMoves = moves.filter(
        (m) => m.source.accessMode === 'readwrite' && Boolean(m.source.rootHandle)
      );
      const readOnlyMoves = moves.filter(
        (m) => !(m.source.accessMode === 'readwrite' && Boolean(m.source.rootHandle))
      );

      if (directMoves.length > 0) {
        const { result, updatedFileMap } = await organizeFilesOnDisk(directMoves);
        if (updatedFileMap.size > 0) {
          const nextFiles = files.map((f) => {
            const upd = updatedFileMap.get(f.id);
            if (!upd) return f;
            return {
              ...f,
              name: upd.name,
              folderPath: upd.folderPath,
              relativePath: upd.relativePath,
              parentHandle: upd.parentHandle,
              fileHandle: upd.fileHandle,
            };
          });
          setFiles(nextFiles);
          await runDuplicateAnalysis(nextFiles, matchMode);
        }
        showToast(
          `${result.succeeded} dosya hedef kategori klasörlerine taşındı${
            result.failed > 0 ? `, ${result.failed} dosya taşınamadı` : ''
          }.`,
          result.failed > 0 ? 'warning' : 'success'
        );
      }

      if (readOnlyMoves.length > 0) {
        setModal({
          type: 'export_script',
          mode: 'organize',
          moves: readOnlyMoves,
          notice:
            'Seçili konum salt okunur modda tarandığı için düzenleme betiği oluşturuldu. İndirip çalıştırdığınızda tüm klasörler oluşturulup dosyalar güvenle taşınacaktır.',
        });
      } else {
        setModal(null);
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const wastedBytes = useMemo(
    () => duplicateGroups.reduce((a, g) => a + g.wastedBytes, 0),
    [duplicateGroups]
  );

  const unorganizedCount = useMemo(() => {
    const plan = buildOrganizationPlan(files, sources, organizeScheme, 'all');
    return plan.filter((m) => !m.alreadyOrganized).length;
  }, [files, sources, organizeScheme]);

  const inspectedDuplicateGroup = useMemo(() => {
    if (!inspectedFile) return null;
    return duplicateGroups.find((g) => g.files.some((f) => f.id === inspectedFile.id)) ?? null;
  }, [inspectedFile, duplicateGroups]);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Hidden webkitdirectory fallback input */}
      <input
        ref={fallbackInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFallbackInputChange}
      />

      {/* Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        sources={sources}
        duplicateGroupCount={duplicateGroups.length}
        wastedBytes={wastedBytes}
        unorganizedCount={unorganizedCount}
        totalFilesCount={files.length}
        onAddSource={handleAddSource}
        onRemoveSource={handleRemoveSource}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary CTA on right */}
        <header className="h-14 sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menüyü aç"
              className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Konum izi" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                Çalışma Alanı
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {TAB_TITLES[activeTab]}
              </span>
            </nav>
          </div>

          <button
            type="button"
            onClick={() => handleAddSource('custom')}
            disabled={progress.active}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-4 h-4" />
            Klasör veya Disk Ekle
          </button>
        </header>

        {/* Active Scan / SHA-256 Hashing Progress Strip */}
        {progress.active && (
          <div className="bg-blue-50 dark:bg-blue-950/50 border-b border-blue-200 dark:border-blue-900 px-4 sm:px-6 lg:px-8 py-2.5">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 text-xs text-blue-900 dark:text-blue-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700 dark:text-blue-400 shrink-0" />
                <span className="truncate font-medium">{progress.message}</span>
              </div>
              {progress.total > 0 && (
                <span className="font-mono tabular-nums shrink-0">
                  %{Math.min(100, Math.round((progress.processed / progress.total) * 100))}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Toast Feedback Banner */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 shadow-lg flex items-start gap-3 text-xs">
            {toast.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            )}
            <p className="text-slate-800 dark:text-slate-200 leading-relaxed flex-1">
              {toast.text}
            </p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Bildirimi kapat"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              sources={sources}
              files={files}
              duplicateGroups={duplicateGroups}
              unorganizedCount={unorganizedCount}
              onAddSource={handleAddSource}
              onDropFiles={handleDropFiles}
              onNavigate={setActiveTab}
              onRescanDuplicates={() => runDuplicateAnalysis(files, matchMode)}
              isScanning={progress.active}
            />
          )}

          {activeTab === 'duplicates' && (
            <DuplicatesView
              sources={sources}
              duplicateGroups={duplicateGroups}
              matchMode={matchMode}
              onChangeMatchMode={handleChangeMatchMode}
              selectedIds={selectedIds}
              onToggleFile={handleToggleFile}
              onApplySmartRule={handleApplySmartRule}
              onInspectFile={setInspectedFile}
              onRequestDelete={() =>
                setModal({
                  type: 'confirm_delete',
                  files: selectedFiles,
                  allSelectedGroupsCount,
                })
              }
              onRequestExportScript={() =>
                setModal({
                  type: 'export_script',
                  mode: 'delete',
                  files: selectedFiles,
                })
              }
              onAddSource={handleAddSource}
              isScanning={progress.active}
            />
          )}

          {activeTab === 'organizer' && (
            <OrganizerView
              sources={sources}
              files={files}
              scheme={organizeScheme}
              onChangeScheme={setOrganizeScheme}
              targetSourceId={organizeTargetSource}
              onChangeTargetSource={setOrganizeTargetSource}
              onApplyOrganize={(moves) =>
                setModal({
                  type: 'confirm_organize',
                  moves,
                })
              }
              onExportOrganizeScript={(moves) =>
                setModal({
                  type: 'export_script',
                  mode: 'organize',
                  moves,
                })
              }
              onAddSource={handleAddSource}
              isExecuting={isExecuting}
            />
          )}

          {activeTab === 'files' && (
            <FilesView
              sources={sources}
              files={files}
              duplicateGroups={duplicateGroups}
              onInspectFile={setInspectedFile}
              onAddSource={handleAddSource}
            />
          )}
        </main>
      </div>

      {/* File Inspector Slide-Over */}
      <FileInspector
        file={inspectedFile}
        duplicateGroup={inspectedDuplicateGroup}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleFile}
        onClose={() => setInspectedFile(null)}
      />

      {/* Confirmation & Script Modals */}
      <ActionModal
        modal={modal}
        sources={sources}
        onClose={() => setModal(null)}
        onConfirmDelete={handleConfirmDelete}
        onConfirmOrganize={handleConfirmOrganize}
        isExecuting={isExecuting}
      />
    </div>
  );
}
