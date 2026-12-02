import {
  ArrowLeftRight,
  Banknote,
  Calculator,
  Coins,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';

export type DashboardTabId = 'dollars' | 'investments' | 'crypto' | 'pix' | 'simulator';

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
  { id: 'dollars', label: 'Dólares', Icon: Banknote },
  { id: 'investments', label: 'Inversiones', Icon: TrendingUp },
  { id: 'crypto', label: 'Cripto', Icon: Coins },
  { id: 'pix', label: 'PIX', Icon: ArrowLeftRight },
  { id: 'simulator', label: 'Simulador', Icon: Calculator },
];

export function DashboardTabs({ activeTab, onSelectTab }: DashboardTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Secciones del panel"
      className="flex items-center gap-1 overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/90 p-1"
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
            className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 sm:flex-1 sm:px-3 ${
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
