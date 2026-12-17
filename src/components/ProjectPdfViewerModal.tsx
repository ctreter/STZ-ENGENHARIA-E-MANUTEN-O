import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MobileBackButton } from './MobileBackButton.tsx';

export interface ViewerProjectTarget {
  id: string;
  title: string;
  fileName: string;
  pdfUrl: string;
  previewImageUrl?: string;
  storeNumero: string;
}

interface ProjectPdfViewerModalProps {
  project: ViewerProjectTarget | null;
  onClose: () => void;
}

interface PdfPageProxyLike {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (opts: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
    canvas?: HTMLCanvasElement;
  }) => { promise: Promise<void>; cancel: () => void };
}

interface PdfDocumentProxyLike {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPageProxyLike>;
  destroy: () => Promise<void> | void;
}

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6] as const;
const MAX_CANVAS_PIXELS = 14_000_000;
const MAX_CANVAS_SIDE = 4096;

export function ProjectPdfViewerModal({ project, onClose }: ProjectPdfViewerModalProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<PdfDocumentProxyLike | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const prevZoomRef = useRef(1);

  const [zoom, setZoom] = useState(1);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [baseSize, setBaseSize] = useState<{ width: number; height: number } | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [renderingPage, setRenderingPage] = useState(false);
  const [useImageFallback, setUseImageFallback] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const computeFitScale = useCallback((pageWidth: number, pageHeight: number) => {
    const el = viewportRef.current;
    const vw = el ? el.clientWidth : window.innerWidth;
    const vh = el ? el.clientHeight : window.innerHeight - 120;
    const availW = Math.max(240, vw - 24);
    const availH = Math.max(240, vh - 24);
    const nextFit = Math.min(availW / pageWidth, availH / pageHeight);
    return Number.isFinite(nextFit) && nextFit > 0 ? nextFit : 0.5;
  }, []);

  const applyZoomWithAnchor = useCallback((nextZoom: number) => {
    const clamped = Math.min(6, Math.max(0.5, Number(nextZoom.toFixed(2))));
    const container = viewportRef.current;
    if (container) {
      const oldZoom = prevZoomRef.current;
      const ratio = clamped / oldZoom;
      const centerX = container.scrollLeft + container.clientWidth / 2;
      const centerY = container.scrollTop + container.clientHeight / 2;
      prevZoomRef.current = clamped;
      setZoom(clamped);
      requestAnimationFrame(() => {
        if (!viewportRef.current) return;
        viewportRef.current.scrollLeft = Math.max(
          0,
          centerX * ratio - viewportRef.current.clientWidth / 2,
        );
        viewportRef.current.scrollTop = Math.max(
          0,
          centerY * ratio - viewportRef.current.clientHeight / 2,
        );
      });
      return;
    }
    prevZoomRef.current = clamped;
    setZoom(clamped);
  }, []);

  const handleZoomIn = useCallback(() => {
    const nextStep = ZOOM_STEPS.find((step) => step > zoom + 0.01);
    applyZoomWithAnchor(nextStep ?? 6);
  }, [applyZoomWithAnchor, zoom]);

  const handleZoomOut = useCallback(() => {
    const prevStep = [...ZOOM_STEPS].reverse().find((step) => step < zoom - 0.01);
    applyZoomWithAnchor(prevStep ?? 0.5);
  }, [applyZoomWithAnchor, zoom]);

  const handleResetZoom = useCallback(() => {
    prevZoomRef.current = 1;
    setZoom(1);
    if (viewportRef.current) {
      viewportRef.current.scrollLeft = 0;
      viewportRef.current.scrollTop = 0;
    }
  }, []);

  // Carrega documento PDF quando o projeto selecionado muda
  useEffect(() => {
    if (!project) return;

    let cancelled = false;
    const abortController = new AbortController();

    prevZoomRef.current = 1;
    setZoom(1);
    setPageNumber(1);
    setNumPages(0);
    setBaseSize(null);
    setUseImageFallback(false);
    setLoadError(null);
    setLoadingDoc(true);

    const loadDocument = async () => {
      try {
        const [pdfjsLib, workerMod, response] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
          fetch(project.pdfUrl, { signal: abortController.signal }),
        ]);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        if (cancelled) return;

        pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const doc = (await loadingTask.promise) as unknown as PdfDocumentProxyLike;

        if (cancelled) {
          await doc.destroy();
          return;
        }

        if (pdfDocRef.current) {
          await pdfDocRef.current.destroy();
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setLoadingDoc(false);
      } catch (err) {
        if (cancelled || abortController.signal.aborted) return;
        setLoadingDoc(false);
        if (project.previewImageUrl) {
          setUseImageFallback(true);
        } else {
          setLoadError(
            err instanceof Error ? err.message : 'Não foi possível renderizar o PDF.',
          );
        }
      }
    };

    loadDocument();

    return () => {
      cancelled = true;
      abortController.abort();
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
    };
  }, [project]);

  // Calcula dimensões base da página atual e ajusta escala ao viewport
  useEffect(() => {
    const doc = pdfDocRef.current;
    if (!project || !doc || numPages === 0 || useImageFallback) return;

    let cancelled = false;

    const measurePage = async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const unscaled = page.getViewport({ scale: 1 });
        setBaseSize({ width: unscaled.width, height: unscaled.height });
        setFitScale(computeFitScale(unscaled.width, unscaled.height));
      } catch {
        if (cancelled) return;
        if (project.previewImageUrl) {
          setUseImageFallback(true);
        } else {
          setLoadError('Erro ao carregar página do projeto.');
        }
      }
    };

    measurePage();

    const handleResize = () => {
      setBaseSize((curr) => {
        if (!curr) return curr;
        setFitScale(computeFitScale(curr.width, curr.height));
        return curr;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
    };
  }, [project, numPages, pageNumber, useImageFallback, computeFitScale]);

  // Renderiza o canvas vetorial nítido na resolução adequada para o zoom atual
  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!project || !doc || !canvas || !baseSize || numPages === 0 || useImageFallback) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
          renderTaskRef.current = null;
        }

        setRenderingPage(true);
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        let renderScale = fitScale * zoom * dpr;

        const rawW = baseSize.width * renderScale;
        const rawH = baseSize.height * renderScale;
        const sideFactor = Math.min(1, MAX_CANVAS_SIDE / Math.max(1, rawW, rawH));
        const areaFactor = Math.min(1, Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, rawW * rawH)));
        renderScale = renderScale * Math.min(sideFactor, areaFactor);

        const viewport = page.getViewport({ scale: renderScale });
        const targetCanvas = canvasRef.current;
        if (!targetCanvas || cancelled) return;

        const ctx = targetCanvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        targetCanvas.width = Math.max(1, Math.floor(viewport.width));
        targetCanvas.height = Math.max(1, Math.floor(viewport.height));

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);

        const task = page.render({
          canvasContext: ctx,
          viewport,
          canvas: targetCanvas,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) {
          renderTaskRef.current = null;
          setRenderingPage(false);
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name !== 'RenderingCancelledException') {
          setRenderingPage(false);
        }
      }
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
    };
  }, [project, baseSize, fitScale, zoom, pageNumber, numPages, useImageFallback]);

  // Atalhos de teclado: Esc, +, -, 0 e setas de página
  useEffect(() => {
    if (!project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        handleResetZoom();
      } else if (e.key === 'ArrowRight' && numPages > 1 && zoom <= 1) {
        setPageNumber((p) => Math.min(numPages, p + 1));
      } else if (e.key === 'ArrowLeft' && numPages > 1 && zoom <= 1) {
        setPageNumber((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [project, onClose, handleZoomIn, handleZoomOut, handleResetZoom, numPages, zoom]);

  // Ctrl + scroll do mouse para zoom suave no desktop
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (e.deltaY < 0) {
      handleZoomIn();
    } else if (e.deltaY > 0) {
      handleZoomOut();
    }
  };

  // Arrastar com mouse para navegar no projeto quando estiver com zoom
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || zoom <= 1) return;
    const container = viewportRef.current;
    if (!container) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !viewportRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    viewportRef.current.scrollLeft = dragStateRef.current.scrollLeft - dx;
    viewportRef.current.scrollTop = dragStateRef.current.scrollTop - dy;
  };

  const stopDragging = () => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  if (!project) return null;

  const displayWidth = baseSize ? Math.round(baseSize.width * fitScale * zoom) : undefined;
  const displayHeight = baseSize ? Math.round(baseSize.height * fitScale * zoom) : undefined;
  const zoomPercent = Math.round(zoom * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Visualizador de projeto - ${project.fileName}`}
    >
      {/* Barra superior com informações do projeto e controles de zoom + / - */}
      <header className="shrink-0 pt-[env(safe-area-inset-top)] bg-slate-900/95 border-b border-white/10">
        <div className="px-3 sm:px-4 min-h-[56px] py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onClose}
              aria-label="Voltar para a ficha da loja"
              className="hidden md:inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-md bg-white/10 text-xs font-medium text-white/90 hover:text-white hover:bg-white/20 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-blue-400 shrink-0 hidden sm:block" />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                  {project.title || project.fileName}
                </p>
                <p className="font-mono text-[11px] text-slate-400 truncate">
                  Loja {project.storeNumero}
                  {numPages > 1 ? ` · Página ${pageNumber} de ${numPages}` : ''}
                </p>
              </div>
            </div>
          </div>

          {/* Controles de Zoom (- / % / + / Ajustar), paginação e fechar */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {numPages > 1 && !useImageFallback && (
              <div className="inline-flex items-center bg-white/10 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  disabled={pageNumber <= 1}
                  aria-label="Página anterior"
                  className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-md text-white hover:bg-white/15 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-1.5 font-mono text-[11px] text-white tabular-nums">
                  {pageNumber}/{numPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                  disabled={pageNumber >= numPages}
                  aria-label="Próxima página"
                  className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-md text-white hover:bg-white/15 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="inline-flex items-center bg-white/10 rounded-lg p-0.5">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                aria-label="Diminuir zoom"
                title="Diminuir zoom (-)"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md text-white hover:bg-white/20 active:bg-white/25 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleResetZoom}
                aria-label="Restaurar zoom para 100%"
                title="Ajustar à tela (0)"
                className="min-w-[54px] min-h-[36px] px-2 font-mono text-xs font-semibold text-white tabular-nums hover:bg-white/15 rounded-md cursor-pointer"
              >
                {zoomPercent}%
              </button>

              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 6}
                aria-label="Aumentar zoom"
                title="Aumentar zoom (+)"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md text-white hover:bg-white/20 active:bg-white/25 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {zoom !== 1 && (
              <button
                type="button"
                onClick={handleResetZoom}
                aria-label="Ajustar projeto à tela"
                title="Ajustar à tela"
                className="hidden sm:inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-white/10 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Ajustar</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar visualizador do PDF"
              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Área de visualização rolável com pan por arraste e renderização vetorial */}
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onPointerLeave={stopDragging}
        className={`flex-1 min-h-0 overflow-auto relative touch-pan-x touch-pan-y ${
          zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
        <div className="min-w-full min-h-full flex p-3 sm:p-5">
          {loadingDoc && (
            <div className="m-auto flex flex-col items-center gap-2.5 text-slate-300">
              <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
              <span className="text-xs font-mono">Carregando projeto PDF...</span>
            </div>
          )}

          {!loadingDoc && loadError && (
            <div className="m-auto max-w-sm bg-slate-900 border border-rose-500/40 rounded-lg p-4 text-center space-y-2">
              <p className="text-xs font-semibold text-rose-300">
                Não foi possível abrir o PDF no visualizador.
              </p>
              <p className="text-[11px] text-slate-400">{loadError}</p>
            </div>
          )}

          {!loadingDoc && !loadError && useImageFallback && project.previewImageUrl && (
            <div
              className="m-auto bg-white shadow-2xl rounded-sm overflow-hidden transition-[width] duration-100"
              style={{ width: `${Math.round(zoom * 100)}%`, maxWidth: zoom <= 1 ? '100%' : 'none' }}
            >
              <img
                src={project.previewImageUrl}
                alt={`Projeto da loja ${project.storeNumero}`}
                draggable={false}
                className="w-full h-auto block"
              />
            </div>
          )}

          {!loadingDoc && !loadError && !useImageFallback && (
            <div className="m-auto relative bg-white shadow-2xl rounded-sm">
              <canvas
                ref={canvasRef}
                style={
                  displayWidth && displayHeight
                    ? { width: `${displayWidth}px`, height: `${displayHeight}px` }
                    : undefined
                }
                className="block"
              />
              {renderingPage && (
                <div className="fixed bottom-16 right-4 sm:bottom-5 sm:right-5 px-2.5 py-1.5 rounded-md bg-slate-900/90 border border-white/15 flex items-center gap-1.5 text-[11px] font-mono text-slate-200 shadow-lg pointer-events-none">
                  <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
                  <span>Atualizando nitidez...</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <MobileBackButton
        onClick={onClose}
        ariaLabel="Voltar para a ficha da loja"
        zIndexClass="z-[52]"
      />
    </div>
  );
}
