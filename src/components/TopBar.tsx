import { ArrowLeft, Menu, Plus, QrCode, X } from 'lucide-react';
import { useState } from 'react';
import type { ActiveTab } from '../types/store.ts';
import { MobileBackButton } from './MobileBackButton.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface TopBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onBack: () => void;
  onAddStore: () => void;
  onOpenQr: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'inicio', label: 'Início' },
  { id: 'base', label: 'Infraestrutura' },
  { id: 'arCondicionado', label: 'Ar Condicionado' },
  { id: 'indicadores', label: 'Indicadores' },
  { id: 'comparativo', label: 'Comparativo' },
];

export function TopBar({ activeTab, onTabChange, onBack, onAddStore, onOpenQr }: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const currentLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label ?? 'STZ';

  const handleSelectTab = (tab: ActiveTab) => {
    setMenuOpen(false);
    onTabChange(tab);
  };

  const handleBack = () => {
    setMenuOpen(false);
    onBack();
  };

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-30 pt-[env(safe-area-inset-top)] bg-[#151515] text-white border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Esquerda: Voltar (desktop) + apenas logo pequeno discreto fixo no topo */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Voltar para a tela anterior"
              title="Voltar para a tela anterior"
              className="hidden md:inline-flex items-center gap-1 min-h-[34px] px-2 -ml-1 rounded-md text-xs font-medium text-neutral-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Voltar</span>
            </button>

            <span className="hidden md:inline text-white/15 shrink-0" aria-hidden="true">|</span>

            <button
              type="button"
              onClick={() => handleSelectTab('inicio')}
              aria-label="Ir para o início"
              title="Ir para o início"
              className="inline-flex items-center shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 cursor-pointer"
            >
              <img
                src="/stz-logo-header.png"
                alt="STZ Manutenção"
                className="h-8 sm:h-9 w-auto object-contain select-none"
              />
            </button>

            {/* Mobile: título compacto da seção atual sem repetir nome da marca */}
            <span className="md:hidden text-white/20 shrink-0" aria-hidden="true">/</span>
            <span className="md:hidden text-xs font-medium text-neutral-300 truncate">
              {currentLabel}
            </span>
          </div>

        {/* Desktop: Navegação inline em branco sobre fundo preto */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center flex-wrap gap-x-5 gap-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                  isActive
                    ? 'text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Ações compactas à direita */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton variant="dark" />
          <button
            type="button"
            onClick={onOpenQr}
            title="Testar no celular (QR Code)"
            aria-label="Testar no celular (QR Code)"
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <QrCode className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onAddStore}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 min-h-[38px] text-xs sm:text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 active:bg-orange-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">Nova</span>
            <span className="hidden sm:inline">Nova Unidade</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Fechar menu de seções' : 'Abrir menu de seções'}
            className="md:hidden min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-white/15 text-neutral-200 hover:bg-white/10 cursor-pointer"
          >
            {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Menu vertical retrátil mobile (mantém cabeçalho slim em 56px) */}
      {menuOpen && (
        <nav
          aria-label="Menu de seções mobile"
          className="md:hidden border-t border-white/10 bg-[#1a1a1a] px-3 py-2 space-y-1 shadow-lg"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`w-full text-left px-3 min-h-[42px] rounded-md text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-white/10 text-white'
                    : 'text-neutral-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
              </button>
            );
          })}
        </nav>
      )}
      </header>
      <div
        className="h-[calc(3.5rem+env(safe-area-inset-top))] sm:h-[calc(4rem+env(safe-area-inset-top))] shrink-0"
        aria-hidden="true"
      />
      <MobileBackButton onClick={handleBack} zIndexClass="z-30" />
    </>
  );
}
