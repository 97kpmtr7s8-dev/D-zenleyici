import React from 'react';
import {
  CopyCheck,
  Download,
  FolderKanban,
  FolderOpen,
  HardDrive,
  LayoutDashboard,
  ListTree,
  Monitor,
  Moon,
  Plus,
  Sun,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import { ConnectedSource, SourceKind, ViewTab } from '../types/storage';
import { formatBytes } from '../utils/fileFormat';

interface SidebarProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  sources: ConnectedSource[];
  duplicateGroupCount: number;
  wastedBytes: number;
  unorganizedCount: number;
  totalFilesCount: number;
  onAddSource: (kind: SourceKind) => void;
  onRemoveSource: (sourceId: string) => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function getSourceIcon(kind: SourceKind, className = 'w-4 h-4') {
  switch (kind) {
    case 'hard_disk':
      return <HardDrive className={className} />;
    case 'downloads':
      return <Download className={className} />;
    case 'desktop':
      return <Monitor className={className} />;
    case 'external_drive':
      return <Usb className={className} />;
    default:
      return <FolderOpen className={className} />;
  }
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  sources,
  duplicateGroupCount,
  wastedBytes,
  unorganizedCount,
  totalFilesCount,
  onAddSource,
  onRemoveSource,
  darkMode,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: {
    id: ViewTab;
    label: string;
    icon: React.ReactNode;
    metric?: string;
  }[] = [
    {
      id: 'overview',
      label: 'Genel Bakış',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'duplicates',
      label: 'Aynı Dosyalar',
      icon: <CopyCheck className="w-4 h-4 shrink-0" />,
      metric: duplicateGroupCount > 0 ? String(duplicateGroupCount) : undefined,
    },
    {
      id: 'organizer',
      label: 'Klasör Düzenleyici',
      icon: <FolderKanban className="w-4 h-4 shrink-0" />,
      metric: unorganizedCount > 0 ? String(unorganizedCount) : undefined,
    },
    {
      id: 'files',
      label: 'Tüm Dosyalar',
      icon: <ListTree className="w-4 h-4 shrink-0" />,
      metric: totalFilesCount > 0 ? String(totalFilesCount) : undefined,
    },
  ];

  const content = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
      {/* Brand Zone — clean single line wordmark */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectTab('overview');
            onCloseMobile();
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 text-left"
        >
          DiskDüzen
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Menüyü kapat"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Ana gezinme" className="px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.metric && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    item.id === 'duplicates' && duplicateGroupCount > 0
                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.metric}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Connected Drives & Folders */}
      <div className="flex-1 overflow-y-auto px-3 pt-4 pb-3 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between px-2 mb-2.5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Bağlı Konumlar ({sources.length})
          </span>
          <button
            type="button"
            onClick={() => onAddSource('custom')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Ekle
          </button>
        </div>

        {sources.length === 0 ? (
          <div className="px-2 py-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Henüz konum eklenmedi. Sabit disk, İndirilenler, Masaüstü veya harici bellek seçerek taramaya başlayın.
          </div>
        ) : (
          <ul className="space-y-1">
            {sources.map((src) => (
              <li
                key={src.id}
                className="group flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 text-slate-500 dark:text-slate-400 shrink-0">
                    {getSourceIcon(src.kind, 'w-4 h-4')}
                  </span>
                  <div className="min-w-0">
                    <p
                      className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate"
                      title={src.label}
                    >
                      {src.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate mt-0.5">
                      {src.fileCount} dosya · {formatBytes(src.totalBytes)}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                      {src.accessMode === 'readwrite' ? 'Doğrudan erişim' : 'Salt okunur + betik'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveSource(src.id)}
                  aria-label={`${src.label} konumunu kaldır`}
                  title="Çalışma alanından çıkar (diskten silmez)"
                  className="opacity-70 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Bottom Summary & Theme Switch */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
        {wastedBytes > 0 && (
          <div className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Kazanılabilir alan
            </div>
            <div className="font-mono text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
              {formatBytes(wastedBytes)}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <span className="flex items-center gap-2">
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {darkMode ? 'Açık Tema' : 'Koyu Tema'}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative w-[280px] max-w-[85vw] h-full z-10">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};
