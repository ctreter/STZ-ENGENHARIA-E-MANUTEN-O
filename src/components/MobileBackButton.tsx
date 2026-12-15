import { ArrowLeft } from 'lucide-react';

interface MobileBackButtonProps {
  onClick: () => void;
  label?: string;
  ariaLabel?: string;
  zIndexClass?: string;
}

export function MobileBackButton({
  onClick,
  label = 'Voltar',
  ariaLabel = 'Voltar para a tela anterior',
  zIndexClass = 'z-40',
}: MobileBackButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-screenshot-ignore="true"
      aria-label={ariaLabel}
      className={`md:hidden fixed left-3.5 bottom-[calc(0.875rem+env(safe-area-inset-bottom))] ${zIndexClass} inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full bg-slate-900/85 backdrop-blur-md text-white text-xs font-semibold border border-white/15 shadow-lg active:scale-95 active:bg-slate-900 transition-transform touch-manipulation select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
    >
      <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
