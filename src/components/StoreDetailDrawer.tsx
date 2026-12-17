import {
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  Camera,
  Clock,
  Download,
  FileText,
  Pencil,
  Send,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getStoreFacades } from '../data/storeFacades.ts';
import { getStoreProjects } from '../data/storeProjects.ts';
import {
  addCustomProject,
  deleteCustomProject,
  listCustomProjects,
  type CustomStoreProject,
} from '../services/projectStorage.ts';
import {
  formatArea,
  formatCount,
  formatPercent,
  getOperatingDuration,
  getStoreAcTotal,
  getStoreKey,
} from '../services/storeApi.ts';
import { MobileBackButton } from './MobileBackButton.tsx';
import {
  ProjectPdfViewerModal,
  type ViewerProjectTarget,
} from './ProjectPdfViewerModal.tsx';
import type { StoreAreaRecord } from '../types/store.ts';

interface StoreDetailDrawerProps {
  store: StoreAreaRecord | null;
  onClose: () => void;
  onEdit: (store: StoreAreaRecord) => void;
  onAddToCompare: (numero: string) => void;
}

function MetricRow({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 border-b border-slate-100 last:border-b-0">
      <span className="text-xs text-slate-600 shrink-0">{label}</span>
      <span
        className={`font-mono text-xs tabular-nums text-right break-words min-w-0 ${
          highlight ? 'font-semibold text-slate-900' : 'text-slate-800'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function TextRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-0.5 sm:gap-4 py-2.5 border-b border-slate-100 last:border-b-0">
      <span className="text-xs text-slate-500 shrink-0">{label}</span>
      <span className="text-xs font-medium text-slate-800 sm:text-right break-words min-w-0">
        {value?.trim() || '—'}
      </span>
    </div>
  );
}

function AccessStatusRow({ label, status }: { label: string; status: string }) {
  const upper = status.trim().toUpperCase();
  const colorClass =
    upper === 'SIM'
      ? 'text-emerald-700 font-semibold'
      : upper === 'SIM*' || upper === '*OBS'
      ? 'text-amber-700 font-semibold'
      : upper === 'NÃO' || upper === 'NAO'
      ? 'text-rose-700 font-semibold'
      : 'text-slate-400';

  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 last:border-b-0">
      <span className="text-xs text-slate-600">{label}</span>
      <span className={`font-mono text-xs ${colorClass}`}>{status || '—'}</span>
    </div>
  );
}

export function StoreDetailDrawer({
  store,
  onClose,
  onEdit,
  onAddToCompare,
}: StoreDetailDrawerProps) {
  const [targetWhatsapp, setTargetWhatsapp] = useState('');
  const [includeExtraDetails, setIncludeExtraDetails] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [zoomedPhoto, setZoomedPhoto] = useState<string | null>(null);
  const [activeProjectPdf, setActiveProjectPdf] = useState<ViewerProjectTarget | null>(null);
  const [customProjects, setCustomProjects] = useState<Array<CustomStoreProject & { objectUrl: string }>>([]);
  const [preloadedPdfFiles, setPreloadedPdfFiles] = useState<Record<string, File>>({});
  const [projectUploadError, setProjectUploadError] = useState<string | null>(null);
  const [uploadingProject, setUploadingProject] = useState(false);
  const [sharingProjectId, setSharingProjectId] = useState<string | null>(null);
  const [downloadedForWhatsappId, setDownloadedForWhatsappId] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const canSharePdf = (() => {
    try {
      return (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({
          files: [new File([''], 'projeto.pdf', { type: 'application/pdf' })],
        })
      );
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    if (!store) return;
    setFailedImages({});
    setZoomedPhoto(null);
    setActiveProjectPdf(null);
    setProjectUploadError(null);
    setPreloadedPdfFiles({});
    setDownloadedForWhatsappId(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    let cancelled = false;
    let activeUrls: string[] = [];

    listCustomProjects(store.numero).then((items) => {
      if (cancelled) return;
      const withUrls = items.map((item) => {
        const objectUrl = URL.createObjectURL(item.blob);
        activeUrls.push(objectUrl);
        return { ...item, objectUrl };
      });
      setCustomProjects(withUrls);
    });

    // Pré-carrega os arquivos PDF do catálogo para manter a ativação de gesto no navigator.share()
    const storeCatalogProjects = getStoreProjects(store.numero);
    if (storeCatalogProjects.length > 0) {
      Promise.all(
        storeCatalogProjects.map(async (proj) => {
          try {
            const res = await fetch(proj.pdfUrl);
            if (!res.ok) return null;
            const blob = await res.blob();
            const file = new File([blob], proj.fileName, { type: 'application/pdf' });
            return [proj.id, file] as const;
          } catch {
            return null;
          }
        }),
      ).then((entries) => {
        if (cancelled) return;
        const map: Record<string, File> = {};
        for (const entry of entries) {
          if (entry) map[entry[0]] = entry[1];
        }
        setPreloadedPdfFiles(map);
      });
    }

    return () => {
      cancelled = true;
      for (const u of activeUrls) {
        URL.revokeObjectURL(u);
      }
      activeUrls = [];
    };
  }, [store?.id, store?.numero]);

  if (!store) return null;

  const storeKey = getStoreKey(store);
  const operatingDuration = getOperatingDuration(store.dataInauguracao);
  const facadePhotos = getStoreFacades(store.numero).filter((src) => !failedImages[src]);
  const catalogProjects = getStoreProjects(store.numero);
  const totalProjectsCount = catalogProjects.length + customProjects.length;

  const triggerPdfDownload = (href: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleSendProjectPdf = async (
    id: string,
    fileName: string,
    downloadHref: string,
    readyFile?: File,
    fallbackFetchUrl?: string,
  ) => {
    setProjectUploadError(null);
    setDownloadedForWhatsappId(null);

    if (canSharePdf) {
      // Se já temos o File pronto, chama navigator.share() no mesmo tick do clique do usuário
      if (readyFile) {
        setSharingProjectId(id);
        try {
          await navigator.share({
            title: fileName,
            files: [readyFile],
          });
          setSharingProjectId(null);
          return;
        } catch (err) {
          setSharingProjectId(null);
          if (err instanceof Error && err.name === 'AbortError') {
            return;
          }
          // Se o navegador/iframe bloqueou navigator.share, baixa o PDF para anexar no WhatsApp
        }
      } else if (fallbackFetchUrl) {
        setSharingProjectId(id);
        try {
          const blob = await (await fetch(fallbackFetchUrl)).blob();
          const pdfFile = new File([blob], fileName, { type: 'application/pdf' });
          await navigator.share({
            title: fileName,
            files: [pdfFile],
          });
          setSharingProjectId(null);
          return;
        } catch (err) {
          setSharingProjectId(null);
          if (err instanceof Error && err.name === 'AbortError') {
            return;
          }
        }
      }
    }

    // Fallback sem link: baixa o arquivo PDF e oferece abertura limpa do WhatsApp para anexá-lo
    triggerPdfDownload(downloadHref, fileName);
    setDownloadedForWhatsappId(id);
  };

  const handleAttachLocalProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setProjectUploadError('Selecione um arquivo em formato PDF.');
      return;
    }
    setProjectUploadError(null);
    setUploadingProject(true);
    try {
      const saved = await addCustomProject(store.numero, file);
      const objectUrl = URL.createObjectURL(saved.blob);
      setCustomProjects((prev) => [...prev, { ...saved, objectUrl }]);
    } catch (err) {
      setProjectUploadError(err instanceof Error ? err.message : 'Erro ao anexar projeto.');
    } finally {
      setUploadingProject(false);
    }
  };

  const handleRemoveCustomProject = async (id: string) => {
    await deleteCustomProject(id);
    setCustomProjects((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.objectUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const composedFullAddress = [
    store.endereco?.trim(),
    store.bairro?.trim() &&
    !store.endereco?.toLowerCase().includes(store.bairro.trim().toLowerCase())
      ? store.bairro.trim()
      : '',
    !store.endereco?.toLowerCase().includes(store.cidade.toLowerCase())
      ? `${store.cidade} - ${store.estado}`
      : '',
    store.cep?.trim() ? `CEP ${store.cep.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const rawLines: Array<string | null> = [
    `*STZ Engenharia e Manutenção — Dados da Loja*`,
    ``,
    `Número da Loja: ${store.numero} (${store.nome})`,
    `CNPJ: ${store.cnpj || 'Não informado'}`,
    store.dataInauguracao
      ? `Inauguração: ${store.dataInauguracao}${operatingDuration ? ` · Tempo de funcionamento: ${operatingDuration.label}` : ''}`
      : null,
    `Endereço Completo: ${composedFullAddress || `${store.cidade} - ${store.estado}`}`,
    ``,
    `*Dados do Gerente da Loja:*`,
    `Gerente Responsável: ${store.gerenteResponsavel?.trim() || 'Não informado'}`,
    `Tel. Comerciais: ${store.telComerciais?.trim() || 'Não informado'}`,
    store.ramal?.trim() ? `Ramal: ${store.ramal.trim()}` : null,
    store.regionalResponsavel?.trim()
      ? `Regional Responsável: ${store.regionalResponsavel.trim()}`
      : null,
  ];

  const acTotal = getStoreAcTotal(store);

  if (includeExtraDetails) {
    rawLines.push(
      ``,
      `*Operação & Áreas:*`,
      `- Tipo: ${store.tipoLoja}${store.regiao ? ` | Região: ${store.regiao}` : ''}`,
      store.horarioSemana ? `- Horário Semana: ${store.horarioSemana}` : null,
      store.horarioSabado ? `- Sábado: ${store.horarioSabado}` : null,
      store.horarioDomingo ? `- Domingo: ${store.horarioDomingo}` : null,
      `- Área Física Total: ${formatArea(store.areaTotal, true)}`,
      `- Área de Vendas: ${formatArea(store.areaVendas, true)}`,
      `- Área Técnica Útil: ${formatArea(store.areaTecnica, true)}`,
      `- Elevador: ${store.elevador} | Plataforma PNE: ${store.plataformaPne}`,
      acTotal !== null
        ? `- Ar Condicionado (${acTotal} un.): Split ${formatCount(store.acSplit)}, Splitão/Self ${formatCount(store.acSplitaoSelf)}, Fancoil ${formatCount(store.acFancoil)}, VRF ${formatCount(store.acVrf)}`
        : null,
    );
  }

  const formattedMessage = rawLines
    .filter((line): line is string => line !== null)
    .join('\n');

  const cleanDigits = targetWhatsapp.replace(/\D/g, '');
  const waPhone = cleanDigits
    ? cleanDigits.startsWith('55')
      ? cleanDigits
      : `55${cleanDigits}`
    : '';
  const whatsappHref = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(formattedMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(formattedMessage)}`;

  const retaguardaSum =
    (store.copa || 0) +
    (store.salaTi || 0) +
    (store.salaVm || 0) +
    (store.almox || 0) +
    (store.casaMaq || 0) +
    (store.subestacao || 0) +
    (store.deposito || 0) +
    (store.sanitFem || 0) +
    (store.sanitMasc || 0) +
    (store.sanitPne || 0);

  return (
    <div
      className="fixed inset-0 z-[45] bg-slate-50 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-store-title"
    >
      {/* Barra superior slim da nova janela da loja */}
      <header className="pt-[env(safe-area-inset-top)] bg-white/95 backdrop-blur-sm border-b border-slate-200 shrink-0">
        <div className="h-14 px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Voltar para a tela anterior"
              className="hidden md:inline-flex items-center gap-1 min-h-[34px] px-2 -ml-1 text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100/80 rounded-md transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>
            <span className="hidden md:inline text-slate-200" aria-hidden="true">|</span>
            <span className="font-mono text-xs sm:text-sm font-bold text-blue-700 truncate">
              Loja {store.numero}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => onEdit(store)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Editar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Conteúdo dedicado rolável na vertical */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0"
      >
        <div className="max-w-2xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-5">
          {/* Título da unidade */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="font-mono font-bold text-blue-700">
                Loja {store.numero}
              </span>
              <span aria-hidden="true">·</span>
              <span>{store.tipoLoja}</span>
              <span aria-hidden="true">·</span>
              <span>
                {store.cidade} / {store.estado}
              </span>
            </div>
            <h2
              id="drawer-store-title"
              className="text-lg sm:text-xl font-bold text-slate-900 break-words leading-snug"
            >
              {store.nome}
            </h2>
          </div>

          {/* 1. FOTO(S) DA FACHADA DA LOJA */}
          <section aria-label="Fotos da fachada da loja" className="space-y-2.5">
            {facadePhotos.length > 0 ? (
              <div className="space-y-3">
                {facadePhotos.map((photoSrc, idx) => (
                  <button
                    key={photoSrc}
                    type="button"
                    onClick={() => setZoomedPhoto(photoSrc)}
                    className="block w-full text-left rounded-lg overflow-hidden border border-slate-200 bg-white shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
                  >
                    <img
                      src={photoSrc}
                      alt={`Fachada da loja ${store.numero} - ${store.nome} (${idx + 1})`}
                      loading="eager"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [photoSrc]: true }))
                      }
                      className="w-full max-h-60 sm:max-h-72 object-cover block"
                    />
                    <div className="px-3 py-1.5 bg-white border-t border-slate-100 flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>
                        {facadePhotos.length > 1
                          ? `Foto ${idx + 1} de ${facadePhotos.length}`
                          : 'Fachada da unidade'}
                      </span>
                      <span>Toque para ampliar</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-dashed border-slate-300 bg-white flex items-center gap-3 text-xs text-slate-500">
                <Camera className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Foto da fachada não disponível no catálogo para esta unidade.</span>
              </div>
            )}
          </section>

          {/* 2. ENVIO AO FORNECEDOR POR WHATSAPP */}
          <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Enviar ao Fornecedor via WhatsApp
              </span>
              <span className="text-[11px] text-slate-500">Inclui gerente</span>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExtraDetails}
                onChange={(e) => setIncludeExtraDetails(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Incluir horários, áreas e AC no envio</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                value={targetWhatsapp}
                onChange={(e) => setTargetWhatsapp(e.target.value)}
                placeholder="WhatsApp destinatário (opcional, DDD)"
                aria-label="WhatsApp do destinatário"
                className="flex-1 h-10 px-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar ao Fornecedor</span>
              </a>
            </div>
          </section>

          {/* 3. CARACTERÍSTICAS DA LOJA — TODAS UMA ABAIXO DA OUTRA */}
          <section className="space-y-4">
            {/* Dados Cadastrais do CNPJ: Data de Inauguração e Tempo de Funcionamento em destaque */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Dados Cadastrais do CNPJ
              </h3>
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      CNPJ da Unidade
                    </span>
                    <span className="mt-0.5 block font-mono text-sm sm:text-base font-bold text-slate-900 tabular-nums">
                      {store.cnpj?.trim() && store.cnpj.trim() !== '-'
                        ? store.cnpj
                        : 'Não informado'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-2.5 py-1 rounded-md tabular-nums">
                    Loja {store.numero} · {store.tipoLoja}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3.5 py-3 flex flex-col justify-between gap-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Data de Inauguração</span>
                    </div>
                    <p className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                      {store.dataInauguracao || 'Não informada'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Registro oficial de abertura
                    </p>
                  </div>

                  <div
                    className={`rounded-lg px-3.5 py-3 flex flex-col justify-between gap-1 border ${
                      operatingDuration
                        ? operatingDuration.isUpcoming
                          ? 'bg-amber-50 border-amber-200 text-amber-950'
                          : 'bg-[#151515] border-neutral-800 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                        operatingDuration
                          ? operatingDuration.isUpcoming
                            ? 'text-amber-700'
                            : 'text-neutral-300'
                          : 'text-slate-500'
                      }`}
                    >
                      <Clock
                        className={`w-3.5 h-3.5 shrink-0 ${
                          operatingDuration && !operatingDuration.isUpcoming
                            ? 'text-emerald-400'
                            : ''
                        }`}
                      />
                      <span>Tempo de Funcionamento</span>
                    </div>
                    <p className="text-base sm:text-lg font-bold tracking-tight tabular-nums leading-snug">
                      {operatingDuration ? operatingDuration.label : '—'}
                    </p>
                    <p
                      className={`text-[11px] font-medium ${
                        operatingDuration
                          ? operatingDuration.isUpcoming
                            ? 'text-amber-700'
                            : 'text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {operatingDuration
                        ? operatingDuration.isUpcoming
                          ? 'Inauguração programada'
                          : 'Em atividade contínua'
                        : 'Informe a data para calcular'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Identificação & Áreas Principais (uma abaixo da outra) */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Identificação e Áreas Principais
              </h3>
              <div className="border border-slate-200 rounded-lg px-4 py-1 bg-white">
                <MetricRow label="Número da Unidade" value={store.numero} highlight />
                <TextRow label="Nome da Unidade" value={store.nome} />
                <MetricRow label="Tipo" value={store.tipoLoja} />
                <MetricRow
                  label="Área Física Total"
                  value={formatArea(store.areaTotal, true)}
                  highlight
                />
                <MetricRow
                  label="Área de Vendas"
                  value={`${formatArea(store.areaVendas, true)} (${formatPercent(store.areaVendas, store.areaTotal)})`}
                  highlight
                />
                <MetricRow
                  label="Área Técnica Útil"
                  value={`${formatArea(store.areaTecnica, true)} (${formatPercent(store.areaTecnica || 0, store.areaTotal)})`}
                  highlight
                />
              </div>
            </div>

            {/* Localização & Contatos da Unidade */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Localização, Gerência e Contatos
              </h3>
              <div className="border border-slate-200 rounded-lg px-4 py-1 bg-white">
                <TextRow label="Endereço" value={store.endereco} />
                <TextRow label="Bairro" value={store.bairro} />
                <TextRow label="Cidade / UF" value={`${store.cidade} / ${store.estado}`} />
                <MetricRow label="CEP" value={store.cep || '—'} />
                <TextRow label="Região" value={store.regiao} />
                <TextRow label="Gerente Responsável" value={store.gerenteResponsavel} />
                <TextRow label="Regional Responsável" value={store.regionalResponsavel} />
                <MetricRow label="Ramal" value={store.ramal || '—'} />
                <TextRow label="Tel. Comerciais" value={store.telComerciais} />
              </div>
            </div>

            {/* Horário de Funcionamento */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Horário de Funcionamento
              </h3>
              <div className="border border-slate-200 rounded-lg px-4 py-1 bg-white">
                <MetricRow label="Abre aos Domingos?" value={store.abreDom || '—'} />
                <MetricRow label="Segunda a Sexta" value={store.horarioSemana || '—'} />
                <MetricRow label="Sábado" value={store.horarioSabado || '—'} />
                <MetricRow label="Domingo" value={store.horarioDomingo || '—'} />
              </div>
            </div>

            {/* PROJETO — Espaço presente em todas as lojas, logo antes da Climatização */}
            <div aria-label="Projeto arquitetônico e técnico da loja">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    PROJETO
                  </h3>
                  <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                    {totalProjectsCount > 0
                      ? `${totalProjectsCount} ${totalProjectsCount === 1 ? 'anexo' : 'anexos'}`
                      : 'Sem anexo'}
                  </span>
                </div>

                <label className="inline-flex items-center gap-1 min-h-[30px] px-2.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" />
                  <span>{uploadingProject ? 'Anexando...' : 'Anexar PDF'}</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleAttachLocalProject}
                    disabled={uploadingProject}
                    className="sr-only"
                  />
                </label>
              </div>

              {projectUploadError && (
                <p className="mb-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                  {projectUploadError}
                </p>
              )}

              {totalProjectsCount > 0 ? (
                <div className="space-y-3">
                  {catalogProjects.map((proj) => {
                    const showAttachBanner = downloadedForWhatsappId === proj.id;
                    const openPdfViewer = () =>
                      setActiveProjectPdf({
                        id: proj.id,
                        title: proj.titulo,
                        fileName: proj.fileName,
                        pdfUrl: proj.pdfUrl,
                        previewImageUrl: proj.previewImageUrl,
                        storeNumero: store.numero,
                      });
                    return (
                      <div
                        key={proj.id}
                        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
                      >
                        {!failedImages[proj.previewImageUrl] ? (
                          <button
                            type="button"
                            onClick={openPdfViewer}
                            aria-label={`Abrir PDF do projeto ${proj.fileName} com zoom`}
                            className="block w-full text-left bg-white hover:bg-slate-50/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 group"
                          >
                            <img
                              src={proj.previewImageUrl}
                              alt={`Projeto anexo - Loja ${store.numero}`}
                              loading="lazy"
                              onError={() =>
                                setFailedImages((prev) => ({
                                  ...prev,
                                  [proj.previewImageUrl]: true,
                                }))
                              }
                              className="w-full max-h-64 object-contain bg-white block p-2"
                            />
                            <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono text-slate-500 group-hover:text-blue-700 transition-colors">
                              <span className="truncate pr-2">{proj.titulo}</span>
                              <span className="inline-flex items-center gap-1 shrink-0">
                                <ZoomIn className="w-3.5 h-3.5" />
                                <span>Clique no PDF para abrir e dar zoom</span>
                              </span>
                            </div>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={openPdfViewer}
                            aria-label={`Abrir PDF do projeto ${proj.fileName} com zoom`}
                            className="w-full p-3.5 flex items-center justify-between gap-2.5 text-left text-xs text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                              <span className="font-medium break-words">{proj.fileName}</span>
                            </div>
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-700 shrink-0">
                              <ZoomIn className="w-3.5 h-3.5" />
                              <span>Abrir · Zoom +/-</span>
                            </span>
                          </button>
                        )}

                        <div className="px-3 py-2.5 bg-slate-50 border-t border-slate-100 space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={sharingProjectId === proj.id}
                              onClick={() =>
                                handleSendProjectPdf(
                                  proj.id,
                                  proj.fileName,
                                  proj.pdfUrl,
                                  preloadedPdfFiles[proj.id],
                                  proj.pdfUrl,
                                )
                              }
                              className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>
                                {sharingProjectId === proj.id
                                  ? 'Preparando PDF...'
                                  : 'Enviar PDF no WhatsApp'}
                              </span>
                            </button>
                            <a
                              href={proj.pdfUrl}
                              download={proj.fileName}
                              aria-label="Baixar PDF do projeto"
                              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-md transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Baixar</span>
                            </a>
                          </div>

                          {showAttachBanner && (
                            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                              <span className="text-emerald-900">
                                PDF baixado ({proj.fileName}). Anexe o arquivo na conversa do WhatsApp:
                              </span>
                              <a
                                href="https://wa.me/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded shrink-0"
                              >
                                <Send className="w-3 h-3" />
                                <span>Abrir WhatsApp</span>
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {customProjects.map((localProj) => {
                    const localPdfFile = new File([localProj.blob], localProj.name, {
                      type: 'application/pdf',
                    });
                    const showAttachBanner = downloadedForWhatsappId === localProj.id;
                    return (
                      <div
                        key={localProj.id}
                        className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setActiveProjectPdf({
                              id: localProj.id,
                              title: localProj.name,
                              fileName: localProj.name,
                              pdfUrl: localProj.objectUrl,
                              storeNumero: store.numero,
                            })
                          }
                          aria-label={`Abrir PDF ${localProj.name} com zoom`}
                          className="w-full flex items-center gap-2.5 text-left rounded-md p-1.5 -m-1.5 hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 group"
                        >
                          <div className="w-9 h-9 rounded-md bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0 text-blue-700">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900 break-words">
                              {localProj.name}
                            </p>
                            <p className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 group-hover:text-blue-700 mt-0.5">
                              <ZoomIn className="w-3 h-3" />
                              <span>Clique no PDF para abrir e dar zoom</span>
                            </p>
                          </div>
                        </button>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={sharingProjectId === localProj.id}
                            onClick={() =>
                              handleSendProjectPdf(
                                localProj.id,
                                localProj.name,
                                localProj.objectUrl,
                                localPdfFile,
                              )
                            }
                            className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Enviar PDF no WhatsApp</span>
                          </button>
                          <a
                            href={localProj.objectUrl}
                            download={localProj.name}
                            aria-label="Baixar PDF"
                            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomProject(localProj.id)}
                            aria-label={`Remover projeto ${localProj.name}`}
                            className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {showAttachBanner && (
                          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <span className="text-emerald-900">
                              PDF baixado ({localProj.name}). Anexe o arquivo na conversa do WhatsApp:
                            </span>
                            <a
                              href="https://wa.me/"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded shrink-0"
                            >
                              <Send className="w-3 h-3" />
                              <span>Abrir WhatsApp</span>
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="border border-dashed border-slate-300 rounded-lg p-4 bg-white space-y-2.5">
                  <div className="flex items-start gap-2.5 text-xs text-slate-500">
                    <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-slate-700">
                        Espaço reservado para Projeto da Loja {store.numero}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Nenhum projeto PDF vinculado ainda no catálogo para esta unidade.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Climatização — Ar Condicionado */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Climatização (Ar Condicionado)
                </h3>
                <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                  Total: {formatCount(acTotal, true)}
                </span>
              </div>
              <div className="border border-slate-200 rounded-lg px-4 py-1 bg-white">
                <MetricRow label="Split" value={formatCount(store.acSplit, true)} />
                <MetricRow label="Splitão / Self" value={formatCount(store.acSplitaoSelf, true)} />
                <MetricRow label="Fancoil" value={formatCount(store.acFancoil, true)} />
                <MetricRow label="VRF" value={formatCount(store.acVrf, true)} />
                <MetricRow
                  label="Total de Equipamentos (AC)"
                  value={formatCount(acTotal, true)}
                  highlight
                />
              </div>
            </div>

            {/* Retaguarda & Áreas Técnicas */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Retaguarda e Ambientes Técnicos
                </h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  Soma: {formatArea(retaguardaSum, true)}
                </span>
              </div>
              <div className="border border-slate-200 rounded-lg px-4 py-1 bg-white">
                <MetricRow label="Copa" value={formatArea(store.copa, true)} />
                <MetricRow label="Sala TI" value={formatArea(store.salaTi, true)} />
                <MetricRow label="Sala VM" value={formatArea(store.salaVm, true)} />
                <MetricRow label="Almoxarifado" value={formatArea(store.almox, true)} />
                <MetricRow label="Casa de Máquinas" value={formatArea(store.casaMaq, true)} />
                <MetricRow label="Subestação" value={formatArea(store.subestacao, true)} />
                <MetricRow label="Depósito" value={formatArea(store.deposito, true)} />
                <MetricRow
                  label="Área Técnica Útil (Registrada)"
                  value={formatArea(store.areaTecnica, true)}
                  highlight
                />
              </div>
            </div>

            {/* Sanitários Retaguarda Loja de Rua */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Sanitários (Retaguarda Loja de Rua)
              </h3>
              <div className="border border-slate-200 rounded-lg px-4 py-1 bg-white">
                <MetricRow label="Sanitário Feminino" value={formatArea(store.sanitFem, true)} />
                <MetricRow label="Sanitário Masculino" value={formatArea(store.sanitMasc, true)} />
                <MetricRow
                  label="Sanitário PNE"
                  value={
                    store.sanitPneObs
                      ? `${store.sanitPne !== null ? formatArea(store.sanitPne, true) : ''} (${store.sanitPneObs})`.trim()
                      : formatArea(store.sanitPne, true)
                  }
                />
              </div>
            </div>

            {/* Distribuição por Pavimentos e Estacionamento */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Totais por Pavimento e Estacionamento
              </h3>
              <div className="border border-slate-200 rounded-lg px-4 py-1 bg-white">
                <MetricRow label="Área Total Térreo" value={formatArea(store.areaTerreo, true)} />
                <MetricRow label="Área Total Mezanino" value={formatArea(store.areaMezanino, true)} />
                <MetricRow label="Área Total 1º Pavimento" value={formatArea(store.area1Pav, true)} />
                <MetricRow label="Área Total 2º Pavimento" value={formatArea(store.area2Pav, true)} />
                <MetricRow
                  label="Área Total Construída"
                  value={formatArea(store.areaTotalConstruida, true)}
                  highlight
                />
                <MetricRow
                  label="Estacionamento"
                  value={
                    store.estacionamentoObs
                      ? store.estacionamentoObs
                      : formatArea(store.estacionamento, true)
                  }
                />
              </div>
            </div>

            {/* Acesso ao Mezanino */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Acesso ao Mezanino e Mobilidade
              </h3>
              <div className="border border-slate-200 rounded-lg px-4 py-1 bg-white">
                <AccessStatusRow label="Escada Rolante" status={store.escadaRolante} />
                <AccessStatusRow label="Escada" status={store.escada} />
                <AccessStatusRow label="Elevador" status={store.elevador} />
                <AccessStatusRow label="Plataforma PNE" status={store.plataformaPne} />
              </div>
            </div>

            {/* Observações e Registro de Alteração */}
            {(store.observacoes || store.updatedAt) && (
              <div className="p-4 bg-white border border-slate-200 rounded-lg space-y-1.5">
                {store.observacoes && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      Observações de Engenharia
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 leading-relaxed break-words">
                      {store.observacoes}
                    </p>
                  </div>
                )}
                {store.updatedAt && (
                  <p className="text-[11px] text-slate-500">
                    Última atualização: {new Date(store.updatedAt).toLocaleString('pt-BR')}
                    {store.updatedBy ? ` · por ${store.updatedBy}` : ''}
                  </p>
                )}
              </div>
            )}

            {/* Ação secundária ao final da ficha */}
            <div className="pt-2 pb-6 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => onAddToCompare(storeKey)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Comparar Unidade</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      <MobileBackButton
        onClick={onClose}
        ariaLabel="Voltar para a tela anterior"
        zIndexClass="z-[46]"
      />

      {/* Modal de ampliação da foto da fachada */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4"
          onClick={() => setZoomedPhoto(null)}
        >
          <div className="fixed top-0 inset-x-0 pt-[env(safe-area-inset-top)] px-3">
            <div className="h-14 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                aria-label="Voltar para a ficha da loja"
                className="hidden md:inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-md bg-white/10 text-xs font-medium text-white/85 hover:text-white hover:bg-white/20 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>
              <span className="md:hidden text-xs font-mono text-white/75">
                Fachada · Loja {store.numero}
              </span>
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                aria-label="Fechar ampliação da foto"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <img
            src={zoomedPhoto}
            alt={`Fachada ampliada da loja ${store.numero}`}
            className="max-w-full max-h-[78vh] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
          <MobileBackButton
            onClick={() => setZoomedPhoto(null)}
            ariaLabel="Voltar para a ficha da loja"
            zIndexClass="z-[52]"
          />
        </div>
      )}

      {/* Visualizador interativo do projeto em PDF com zoom + e - */}
      <ProjectPdfViewerModal
        project={activeProjectPdf}
        onClose={() => setActiveProjectPdf(null)}
      />
    </div>
  );
}
