import { ArrowLeftRight, Calculator, Gauge, type LucideIcon } from 'lucide-react';

export type DashboardTabId = 'overview' | 'pix' | 'simulator';

export interface DashboardTabsProps {
  readonly activeTab: DashboardTabId;
  readonly onSelectTab: (tab: DashboardTabId) => void;
}

interface TabDef {
  readonly id: DashboardTabId;
  readonly label: string;
  readonly Icon: LucideIcon;
}

const TABS: readonly TabDef[] = [
  { id: 'overview', label: 'Semáforos', Icon: Gauge },
  { id: 'pix', label: 'PIX', Icon: ArrowLeftRight },
  { id: 'simulator', label: 'Simulador', Icon: Calculator },
];

export function DashboardTabs({ activeTab, onSelectTab }: DashboardTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Secciones del panel"
      className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 p-1"
    >
      {TABS.map(({ id, label, Icon }) => {
        const isSelected = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => {
              onSelectTab(id);
            }}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 sm:px-3 ${
              isSelected
                ? 'bg-slate-800 text-slate-100 shadow-sm'
                : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
