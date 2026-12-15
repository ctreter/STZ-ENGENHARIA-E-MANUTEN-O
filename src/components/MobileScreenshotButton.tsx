import { Camera, Check, Download, Loader2, Send, Share2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import html2canvas from 'html2canvas-pro';

interface MobileScreenshotButtonProps {
  filePrefix?: string;
  titleLabel?: string;
  backgroundColor?: string;
  hidden?: boolean;
}

interface CapturedScreenshot {
  file: File;
  previewUrl: string;
  fileName: string;
}

export function MobileScreenshotButton({
  filePrefix = 'stz-tela',
  titleLabel = 'STZ Manutenção — Print da Tela',
  backgroundColor = '#f8fafc',
  hidden = false,
}: MobileScreenshotButtonProps) {
  const [capturing, setCapturing] = useState(false);
  const [captured, setCaptured] = useState<CapturedScreenshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sharedFeedback, setSharedFeedback] = useState(false);

  const canShareFiles = (() => {
    try {
      return (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({
          files: [new File([''], 'print.png', { type: 'image/png' })],
        })
      );
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    return () => {
      if (captured?.previewUrl) {
        URL.revokeObjectURL(captured.previewUrl);
      }
    };
  }, [captured]);

  const closePreview = () => {
    if (captured?.previewUrl) {
      URL.revokeObjectURL(captured.previewUrl);
    }
    setCaptured(null);
    setErrorMsg(null);
    setSharedFeedback(false);
  };

  const handleCaptureAndSend = async () => {
    if (capturing) return;
    setCapturing(true);
    setErrorMsg(null);
    setSharedFeedback(false);

    try {
      const scale = Math.min(window.devicePixelRatio || 2, 2);
      const canvas = await html2canvas(document.body, {
        useCORS: true,
        allowTaint: false,
        logging: false,
        scale,
        backgroundColor,
        x: window.scrollX,
        y: window.scrollY,
        width: window.innerWidth,
        height: window.innerHeight,
        windowWidth: window.innerWidth,
        windowHeight: window.innerHeight,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        ignoreElements: (el) => el.getAttribute?.('data-screenshot-ignore') === 'true',
      });

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), 'image/png', 0.95),
      );

      if (!blob) {
        throw new Error('Não foi possível gerar a imagem da tela.');
      }

      const timestamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      const fileName = `${filePrefix}-${timestamp}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });
      const previewUrl = URL.createObjectURL(blob);

      if (canShareFiles) {
        try {
          await navigator.share({
            title: titleLabel,
            text: titleLabel,
            files: [file],
          });
          URL.revokeObjectURL(previewUrl);
          setCapturing(false);
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            URL.revokeObjectURL(previewUrl);
            setCapturing(false);
            return;
          }
          // Se o navegador (ex: iOS Safari) exigiu gesto síncrono após a captura,
          // abre o preview com o botão de envio direto em 1 toque.
        }
      }

      setCaptured({ file, previewUrl, fileName });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao capturar o print da tela.',
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleDirectShareFromPreview = async () => {
    if (!captured) return;
    setErrorMsg(null);
    try {
      await navigator.share({
        title: titleLabel,
        text: titleLabel,
        files: [captured.file],
      });
      setSharedFeedback(true);
      window.setTimeout(() => {
        closePreview();
      }, 600);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setErrorMsg('Use "Baixar PNG" e anexe a imagem diretamente no WhatsApp.');
    }
  };

  if (hidden) return null;

  return (
    <>
      <button
        type="button"
        onClick={handleCaptureAndSend}
        disabled={capturing}
        data-screenshot-ignore="true"
        aria-label="Tirar print da tela e enviar no WhatsApp"
        title="Tirar print da tela e enviar no WhatsApp"
        className="md:hidden fixed right-3.5 bottom-[calc(0.875rem+env(safe-area-inset-bottom))] z-[55] inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full bg-emerald-700/95 hover:bg-emerald-700 active:scale-95 active:bg-emerald-800 text-white text-xs font-semibold border border-emerald-400/25 shadow-lg backdrop-blur-md transition-transform touch-manipulation select-none cursor-pointer disabled:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
      >
        {capturing ? (
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{capturing ? 'Capturando...' : 'Print · WhatsApp'}</span>
      </button>

      {errorMsg && !captured && (
        <div
          role="alert"
          data-screenshot-ignore="true"
          className="md:hidden fixed right-3.5 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-[56] max-w-[280px] rounded-lg bg-rose-700 text-white text-xs px-3 py-2 shadow-lg flex items-start justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Fechar aviso"
            className="text-white/80 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {captured && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="screenshot-preview-title"
          data-screenshot-ignore="true"
          className="md:hidden fixed inset-0 z-[60] bg-black/75 backdrop-blur-[2px] flex items-end justify-center p-0"
          onClick={closePreview}
        >
          <div
            className="w-full bg-white rounded-t-2xl border-t border-slate-200 shadow-2xl p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3.5 max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3
                  id="screenshot-preview-title"
                  className="text-sm font-bold text-slate-900 truncate"
                >
                  Print da tela pronto
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {canShareFiles
                    ? 'Toque abaixo para compartilhar direto no WhatsApp'
                    : 'Baixe a imagem para anexar no WhatsApp'}
                </p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Fechar prévia do print"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center p-1.5">
              <img
                src={captured.previewUrl}
                alt="Prévia do print da tela"
                className="max-h-[46vh] w-auto object-contain rounded shadow-xs"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-col gap-2">
              {canShareFiles && (
                <button
                  type="button"
                  onClick={handleDirectShareFromPreview}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {sharedFeedback ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Enviado!</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4" />
                      <span>Enviar Print no WhatsApp</span>
                    </>
                  )}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={captured.previewUrl}
                  download={captured.fileName}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar PNG</span>
                </a>
                <a
                  href="https://wa.me/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Abrir WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
