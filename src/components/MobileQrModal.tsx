import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface MobileQrModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHARED_APP_URL = 'https://ais-pre-cq5iah6ksonzmbxkjxaayl-858612417262.us-east1.run.app';
const DEV_APP_URL = 'https://ais-dev-cq5iah6ksonzmbxkjxaayl-858612417262.us-east1.run.app';

export function MobileQrModal({ isOpen, onClose }: MobileQrModalProps) {
  const [androidQrUrl, setAndroidQrUrl] = useState<string>('');
  const [iphoneQrUrl, setIphoneQrUrl] = useState<string>('');
  const [iphoneUseDev, setIphoneUseDev] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<'android' | 'iphone' | null>(null);

  const currentOrigin =
    typeof window !== 'undefined' &&
    window.location.origin &&
    !window.location.origin.includes('localhost')
      ? window.location.origin
      : DEV_APP_URL;

  const isCustomDeployment =
    currentOrigin !== DEV_APP_URL && currentOrigin !== SHARED_APP_URL;

  const androidTargetUrl = currentOrigin;
  const iphoneTargetUrl = isCustomDeployment
    ? currentOrigin
    : iphoneUseDev
    ? DEV_APP_URL
    : SHARED_APP_URL;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const qrOpts: QRCode.QRCodeToDataURLOptions = {
      width: 360,
      margin: 4,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    };

    Promise.all([
      QRCode.toDataURL(androidTargetUrl, qrOpts),
      QRCode.toDataURL(iphoneTargetUrl, qrOpts),
    ])
      .then(([androidData, iphoneData]) => {
        if (!cancelled) {
          setAndroidQrUrl(androidData);
          setIphoneQrUrl(iphoneData);
        }
      })
      .catch((err) => {
        console.error('Erro ao gerar QR Codes:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, androidTargetUrl, iphoneTargetUrl]);

  useEffect(() => {
    if (!copiedTarget) return;
    const t = window.setTimeout(() => setCopiedTarget(null), 2500);
    return () => window.clearTimeout(t);
  }, [copiedTarget]);

  if (!isOpen) return null;

  const handleCopy = async (target: 'android' | 'iphone', url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedTarget(target);
    } catch {
      // Fallback silencioso se clipboard API estiver bloqueada
    }
  };

  const handleDownload = (dataUrl: string, filename: string) => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 id="qr-modal-title" className="text-sm sm:text-base font-bold text-slate-900">
              Teste Rápido no Celular · Android & iPhone
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de QR Code"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* PARALELO 1: ANDROID */}
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                    Android (Chrome)
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-slate-500">
                    Teste Atual
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Câmera ou Google Lens. Abre direto no navegador Chrome.
                </p>
              </div>

              <div className="flex justify-center p-3 bg-white border border-slate-200 rounded-lg">
                {androidQrUrl ? (
                  <img
                    src={androidQrUrl}
                    alt={`QR Code Android para ${androidTargetUrl}`}
                    className="w-44 h-44 sm:w-48 sm:h-48 object-contain block"
                  />
                ) : (
                  <div className="w-44 h-44 sm:w-48 sm:h-48 bg-slate-100 rounded animate-pulse" />
                )}
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  readOnly
                  value={androidTargetUrl}
                  aria-label="Link Android"
                  className="w-full h-8 px-2 text-[11px] font-mono bg-white border border-slate-200 rounded text-slate-600 select-all focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('android', androidTargetUrl)}
                    className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded cursor-pointer"
                  >
                    {copiedTarget === 'android' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="text-emerald-700">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownload(androidQrUrl, 'stz-engenharia-qr-android.png')
                    }
                    disabled={!androidQrUrl}
                    className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PNG</span>
                  </button>
                </div>
              </div>
            </div>

            {/* PARALELO 2: IPHONE (iOS / SAFARI) */}
            <div className="border border-blue-200 rounded-lg p-4 bg-blue-50/40 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-blue-800">
                    iPhone / iOS (Safari)
                  </span>
                  {!isCustomDeployment && (
                    <button
                      type="button"
                      onClick={() => setIphoneUseDev((v) => !v)}
                      className="font-mono text-[10px] font-semibold text-blue-700 underline cursor-pointer"
                    >
                      {iphoneUseDev ? 'Usar Link Público' : 'Usar Link Dev'}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Aponte a <strong>Câmera do iPhone</strong> e toque no banner do Safari.
                </p>
              </div>

              <div className="flex justify-center p-3 bg-white border border-blue-200 rounded-lg">
                {iphoneQrUrl ? (
                  <img
                    src={iphoneQrUrl}
                    alt={`QR Code iPhone para ${iphoneTargetUrl}`}
                    className="w-44 h-44 sm:w-48 sm:h-48 object-contain block"
                  />
                ) : (
                  <div className="w-44 h-44 sm:w-48 sm:h-48 bg-slate-100 rounded animate-pulse" />
                )}
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  readOnly
                  value={iphoneTargetUrl}
                  aria-label="Link iPhone"
                  className="w-full h-8 px-2 text-[11px] font-mono bg-white border border-blue-200 rounded text-slate-600 select-all focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('iphone', iphoneTargetUrl)}
                    className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded cursor-pointer"
                  >
                    {copiedTarget === 'iphone' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="text-emerald-700">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownload(iphoneQrUrl, 'stz-engenharia-qr-iphone.png')
                    }
                    disabled={!iphoneQrUrl}
                    className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PNG</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-600 leading-snug pt-1 border-t border-blue-100">
                  No iPhone, para fixar como aplicativo: toque em{' '}
                  <strong className="inline-flex items-center gap-0.5 text-slate-800">
                    Compartilhar <Share className="w-3 h-3 inline" />
                  </strong>{' '}
                  → <strong>Adicionar à Tela de Início</strong>.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
            >
              Concluir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
