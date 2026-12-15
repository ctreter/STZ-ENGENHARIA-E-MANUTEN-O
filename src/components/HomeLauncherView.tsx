import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  QrCode,
  RefreshCw,
  Snowflake,
  Table2,
} from 'lucide-react';
import { getStoreAcTotal } from '../services/storeApi.ts';
import type { ActiveTab, StoreAreaRecord } from '../types/store.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface HomeLauncherViewProps {
  stores: StoreAreaRecord[];
  statesCount: number;
  onNavigate: (tab: ActiveTab) => void;
  onOpenCadastroSync: () => void;
  onOpenQr: () => void;
}

export function HomeLauncherView({
  stores,
  statesCount,
  onNavigate,
  onOpenCadastroSync,
  onOpenQr,
}: HomeLauncherViewProps) {
  const totalAcEquip = stores.reduce((acc, s) => acc + (getStoreAcTotal(s) ?? 0), 0);

  const quickButtons: {
    id: string;
    label: string;
    sublabel: string;
    icon: React.ReactNode;
    onClick: () => void;
    primary?: boolean;
  }[] = [
    {
      id: 'base',
      label: 'Infraestrutura',
      sublabel: `${stores.length} unidades · pesquisa rápida`,
      icon: <Table2 className="w-4 h-4 text-orange-500" />,
      onClick: () => onNavigate('base'),
      primary: true,
    },
    {
      id: 'arCondicionado',
      label: 'Ar Condicionado',
      sublabel: `6 sistemas · ${totalAcEquip} equip. · falhas e manutenção`,
      icon: <Snowflake className="w-4 h-4 text-orange-500" />,
      onClick: () => onNavigate('arCondicionado'),
      primary: true,
    },
    {
      id: 'indicadores',
      label: 'Indicadores',
      sublabel: `${statesCount} UFs · áreas e climatização`,
      icon: <BarChart3 className="w-4 h-4 text-orange-500" />,
      onClick: () => onNavigate('indicadores'),
    },
    {
      id: 'comparativo',
      label: 'Comparativo',
      sublabel: 'Comparar até 4 lojas',
      icon: <ArrowLeftRight className="w-4 h-4 text-orange-500" />,
      onClick: () => onNavigate('comparativo'),
    },
    {
      id: 'atualizarCadastro',
      label: 'Atualizar Cadastro',
      sublabel: 'Sincronizar via JoinIn',
      icon: <RefreshCw className="w-4 h-4 text-orange-500" />,
      onClick: onOpenCadastroSync,
    },
  ];

  return (
    <main className="min-h-screen w-full bg-[#151515] text-white flex flex-col items-center justify-center px-4 sm:px-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:py-10 overflow-x-hidden">
      <div className="w-full max-w-3xl flex flex-col items-center gap-6 sm:gap-9">
        {/* Logo oficial STZ Engenharia e Manutenção integrada perfeitamente ao fundo preto */}
        <div className="flex items-center justify-center">
          <img
            src="/assets/aistudio/stz6_bc926938.png"
            alt="STZ Engenharia e Manutenção"
            className="w-52 sm:w-72 h-auto object-contain select-none [clip-path:inset(4px)]"
          />
        </div>

        {/* Botões de acesso rápido ao menu do aplicativo */}
        <nav
          aria-label="Acesso rápido ao menu"
          className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3"
        >
          {quickButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={btn.onClick}
              className={`group text-left px-4 py-3.5 rounded-lg border transition-all flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                btn.primary
                  ? 'bg-[#1f1f1f] border-orange-500/60 hover:bg-[#272727] hover:border-orange-500'
                  : 'bg-[#1b1b1b] border-white/10 hover:bg-[#242424] hover:border-orange-500/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="p-2 rounded-md bg-white/5 group-hover:bg-orange-500/10 transition-colors shrink-0">
                  {btn.icon}
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-white truncate whitespace-nowrap">
                    {btn.label}
                  </span>
                  <span className="block text-xs text-neutral-400 truncate font-mono tabular-nums">
                    {btn.sublabel}
                  </span>
                </div>
              </div>
              <ArrowRight
                className="w-4 h-4 text-neutral-500 group-hover:text-orange-500 group-hover:translate-x-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </button>
          ))}
        </nav>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <PWAInstallButton variant="dark" />
          <button
            type="button"
            onClick={onOpenQr}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium text-neutral-300 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-orange-500/50 transition-colors cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5 text-orange-400" />
            <span>QR Code · Testar no celular</span>
          </button>
        </div>
      </div>
    </main>
  );
}
