import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AirConditioningGuideView } from './components/AirConditioningGuideView.tsx';
import { CadastroSyncModal } from './components/CadastroSyncModal.tsx';
import { FilterToolbar } from './components/FilterToolbar.tsx';
import { HomeLauncherView } from './components/HomeLauncherView.tsx';
import { IndicatorsAnalyticsView } from './components/IndicatorsAnalyticsView.tsx';
import { KpiSummaryStrip } from './components/KpiSummaryStrip.tsx';
import { MobileQrModal } from './components/MobileQrModal.tsx';
import { MobileScreenshotButton } from './components/MobileScreenshotButton.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { StoreComparisonView } from './components/StoreComparisonView.tsx';
import { StoreDataTable } from './components/StoreDataTable.tsx';
import { StoreDetailDrawer } from './components/StoreDetailDrawer.tsx';
import { StoreFormModal } from './components/StoreFormModal.tsx';
import { TopBar } from './components/TopBar.tsx';
import { INITIAL_STORES } from './data/initialStores.ts';
import { hasStoreCatalogProject } from './data/storeProjects.ts';
import {
  exportStoresToCsv,
  fetchStores,
  getOpeningDateTimestamp,
  getOperatingDuration,
  getStoreAcTotal,
  getStoreKey,
  normalizeText,
  resetStoresBaseline,
  syncStoresBatch,
  updateStore,
} from './services/storeApi.ts';
import type {
  ActiveTab,
  ColumnGroupKey,
  FilterState,
  SortDirection,
  SortField,
  StoreAreaRecord,
} from './types/store.ts';

const DEFAULT_FILTERS: FilterState = {
  search: '',
  estado: 'ALL',
  tipoLoja: 'ALL',
  infraFilter: 'all',
};

export default function App() {
  const [stores, setStores] = useState<StoreAreaRecord[]>(() => INITIAL_STORES);
  const [lastModified, setLastModified] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('inicio');
  const [tabHistory, setTabHistory] = useState<ActiveTab[]>([]);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [columnGroup, setColumnGroup] = useState<ColumnGroupKey>('geral');
  const [sortField, setSortField] = useState<SortField>('numero');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [selectedStore, setSelectedStore] = useState<StoreAreaRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<StoreAreaRecord | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>(['1085', '1029', '1180']);
  const [confirmReset, setConfirmReset] = useState(false);

  const navigateToTab = useCallback(
    (nextTab: ActiveTab) => {
      if (nextTab === activeTab) return;
      if (nextTab === 'inicio') {
        setTabHistory([]);
      } else {
        setTabHistory((prev) =>
          prev[prev.length - 1] === activeTab ? prev : [...prev, activeTab],
        );
      }
      setActiveTab(nextTab);
      window.scrollTo({ top: 0 });
    },
    [activeTab],
  );

  const handleGoBack = useCallback(() => {
    if (tabHistory.length === 0) {
      setActiveTab('inicio');
    } else {
      const previousTab = tabHistory[tabHistory.length - 1];
      setTabHistory((prev) => prev.slice(0, -1));
      setActiveTab(previousTab);
    }
    window.scrollTo({ top: 0 });
  }, [tabHistory]);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchStores();
      if (data.stores.length > 0) {
        setStores(data.stores);
      }
      setLastModified(data.lastModified);
    } catch {
      setStores((prev) => (prev.length > 0 ? prev : INITIAL_STORES));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = window.setTimeout(() => setFeedbackMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  const handleOpenStoreWindow = useCallback((store: StoreAreaRecord) => {
    setSelectedStore(store);
    try {
      window.history.pushState({ stzStoreWindow: store.numero }, '');
    } catch {
      // ignore history errors in restricted sandboxes
    }
  }, []);

  const handleCloseStoreWindow = useCallback(() => {
    setSelectedStore(null);
    try {
      if (window.history.state && window.history.state.stzStoreWindow) {
        window.history.back();
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setSelectedStore(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    for (const s of stores) {
      if (s.estado) set.add(s.estado);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [stores]);

  const filteredAndSortedStores = useMemo(() => {
    const q = normalizeText(filters.search);

    const filtered = stores.filter((s) => {
      if (filters.estado !== 'ALL' && s.estado !== filters.estado) return false;
      if (filters.tipoLoja !== 'ALL' && s.tipoLoja !== filters.tipoLoja) return false;

      switch (filters.infraFilter) {
        case 'elevador':
          if (!s.elevador.toUpperCase().includes('SIM')) return false;
          break;
        case 'plataformaPne':
          if (!s.plataformaPne.toUpperCase().includes('SIM')) return false;
          break;
        case 'escadaRolante':
          if (!s.escadaRolante.toUpperCase().includes('SIM')) return false;
          break;
        case 'subestacao':
          if (!(s.subestacao && s.subestacao > 0)) return false;
          break;
        case 'casaMaq':
          if (!(s.casaMaq && s.casaMaq > 0)) return false;
          break;
        case 'mezanino':
          if (!(s.areaMezanino && s.areaMezanino > 0)) return false;
          break;
        case 'estacionamento':
          if (!(s.estacionamento && s.estacionamento > 0) && !s.estacionamentoObs) return false;
          break;
        case 'arCondicionado':
          if (!((getStoreAcTotal(s) ?? 0) > 0)) return false;
          break;
        case 'acSplit':
          if (!((s.acSplit ?? 0) > 0)) return false;
          break;
        case 'acSplitaoSelf':
          if (!((s.acSplitaoSelf ?? 0) > 0)) return false;
          break;
        case 'acFancoil':
          if (!((s.acFancoil ?? 0) > 0)) return false;
          break;
        case 'acVrf':
          if (!((s.acVrf ?? 0) > 0)) return false;
          break;
        case 'comProjeto':
          if (!hasStoreCatalogProject(s.numero)) return false;
          break;
        case 'comObs': {
          const hasAnyObs =
            Boolean(s.sanitPneObs) ||
            Boolean(s.estacionamentoObs) ||
            Boolean(s.observacoes) ||
            s.escada.includes('*') ||
            s.elevador.includes('*') ||
            s.plataformaPne.includes('*');
          if (!hasAnyObs) return false;
          break;
        }
      }

      if (!q) return true;

      // Pesquisa rápida abrangente: dados cadastrais + palavras-chave dos indicadores ativos
      const searchableTokens = [
        s.numero,
        s.nome,
        s.cidade,
        s.estado,
        s.endereco || '',
        s.bairro || '',
        s.cep || '',
        s.regiao || '',
        s.cnpj,
        s.dataInauguracao || '',
        getOperatingDuration(s.dataInauguracao)?.label || '',
        s.tipoLoja,
        s.gerenteResponsavel || '',
        s.regionalResponsavel || '',
        s.ramal || '',
        s.telComerciais || '',
        s.observacoes || '',
        s.sanitPneObs || '',
        s.estacionamentoObs || '',
        s.subestacao ? 'subestacao' : '',
        s.casaMaq ? 'casa de maquinas casa maq' : '',
        s.salaTi ? 'sala ti' : '',
        s.salaVm ? 'sala vm' : '',
        s.almox ? 'almoxarifado almox' : '',
        s.deposito ? 'deposito' : '',
        s.areaMezanino ? 'mezanino' : '',
        s.area1Pav ? '1 pavimento' : '',
        s.area2Pav ? '2 pavimento' : '',
        s.estacionamento ? 'estacionamento' : '',
        s.elevador.toUpperCase().includes('SIM') ? 'elevador' : '',
        s.escadaRolante.toUpperCase().includes('SIM') ? 'escada rolante' : '',
        s.plataformaPne.toUpperCase().includes('SIM') ? 'plataforma pne' : '',
        (getStoreAcTotal(s) ?? 0) > 0 ? 'ar condicionado climatizacao' : '',
        (s.acSplit ?? 0) > 0 ? 'split' : '',
        (s.acSplitaoSelf ?? 0) > 0 ? 'splitao self' : '',
        (s.acFancoil ?? 0) > 0 ? 'fancoil' : '',
        (s.acVrf ?? 0) > 0 ? 'vrf' : '',
        hasStoreCatalogProject(s.numero) ? 'projeto planta arquitetonico' : '',
      ];

      return searchableTokens.some((tok) => normalizeText(tok).includes(q));
    });

    return [...filtered].sort((a, b) => {
      if (sortField === 'acTotal') {
        const numA = getStoreAcTotal(a) ?? -1;
        const numB = getStoreAcTotal(b) ?? -1;
        return sortDirection === 'asc' ? numA - numB : numB - numA;
      }

      const valA = a[sortField];
      const valB = b[sortField];

      if (sortField === 'dataInauguracao') {
        const tsA = getOpeningDateTimestamp(a.dataInauguracao);
        const tsB = getOpeningDateTimestamp(b.dataInauguracao);
        if (tsA === null && tsB === null) return 0;
        if (tsA === null) return 1;
        if (tsB === null) return -1;
        return sortDirection === 'asc' ? tsA - tsB : tsB - tsA;
      }

      if (sortField === 'numero') {
        const cmp = a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true });
        return sortDirection === 'asc' ? cmp : -cmp;
      }

      if (
        sortField === 'nome' ||
        sortField === 'cidade' ||
        sortField === 'estado' ||
        sortField === 'tipoLoja'
      ) {
        const cmp = String(valA ?? '').localeCompare(String(valB ?? ''), 'pt-BR');
        return sortDirection === 'asc' ? cmp : -cmp;
      }

      const numA = typeof valA === 'number' ? valA : -1;
      const numB = typeof valB === 'number' ? valB : -1;
      return sortDirection === 'asc' ? numA - numB : numB - numA;
    });
  }, [stores, filters, sortField, sortDirection]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'numero' || field === 'nome' || field === 'cidade' ? 'asc' : 'desc');
    }
  };

  const handleOpenEdit = (store: StoreAreaRecord) => {
    setEditingStore(store);
    setFormOpen(true);
  };

  const handleSaveStore = async (payload: StoreAreaRecord, isEdit: boolean) => {
    if (!isEdit) return;
    const key = getStoreKey(payload);
    const res = await updateStore(key, payload);
    const savedKey = getStoreKey(res.store);
    setStores((prev) =>
      prev.map((item) => (getStoreKey(item) === savedKey ? res.store : item)),
    );
    setLastModified(res.lastModified);
    if (selectedStore && getStoreKey(selectedStore) === savedKey) {
      setSelectedStore(res.store);
    }
    setFeedbackMessage(`Unidade ${res.store.numero} (${res.store.nome}) atualizada.`);
  };

  const handleApplyCadastroSync = async (
    nextStores: StoreAreaRecord[],
    summary: { created: number; updated: number },
  ) => {
    const res = await syncStoresBatch(nextStores);
    setStores(res.stores);
    setLastModified(res.lastModified);
    setFeedbackMessage(
      `Cadastro atualizado: ${summary.updated} loja(s) atualizada(s) e ${summary.created} nova(s) cadastrada(s).`,
    );
  };

  const handleResetBaseline = async () => {
    const res = await resetStoresBaseline();
    setStores(res.stores);
    setLastModified(res.lastModified);
    setConfirmReset(false);
    setSelectedStore(null);
    setFeedbackMessage('Base restaurada para o consolidado original do documento.');
  };

  const handleAddToCompare = (storeKey: string) => {
    setCompareIds((prev) => {
      if (prev.includes(storeKey)) return prev;
      if (prev.length >= 4) return [...prev.slice(1), storeKey];
      return [...prev, storeKey];
    });
    setSelectedStore(null);
    navigateToTab('comparativo');
  };

  if (activeTab === 'inicio') {
    return (
      <>
        {feedbackMessage && (
          <div
            role="status"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 bg-emerald-950/95 border border-emerald-500/40 rounded-lg text-xs font-medium text-emerald-100 shadow-lg flex items-center gap-3 max-w-[92vw]"
          >
            <span>{feedbackMessage}</span>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              className="text-emerald-300 hover:text-white font-semibold cursor-pointer shrink-0"
            >
              Fechar
            </button>
          </div>
        )}

        <HomeLauncherView
          stores={stores}
          statesCount={availableStates.length}
          onNavigate={navigateToTab}
          onOpenCadastroSync={() => setSyncModalOpen(true)}
          onOpenQr={() => setQrOpen(true)}
        />

        <CadastroSyncModal
          isOpen={syncModalOpen}
          stores={stores}
          onClose={() => setSyncModalOpen(false)}
          onApplySync={handleApplyCadastroSync}
        />

        <MobileQrModal isOpen={qrOpen} onClose={() => setQrOpen(false)} />

        <MobileScreenshotButton
          filePrefix="stz-inicio"
          titleLabel="STZ Manutenção — Tela Inicial"
          backgroundColor="#151515"
          hidden={syncModalOpen || qrOpen}
        />

        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 overflow-x-clip">
      <TopBar
        activeTab={activeTab}
        onTabChange={navigateToTab}
        onBack={handleGoBack}
        onOpenQr={() => setQrOpen(true)}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-3 sm:space-y-4 min-w-0">

        {feedbackMessage && (
          <div
            role="status"
            className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs font-medium text-emerald-900 flex items-center justify-between"
          >
            <span>{feedbackMessage}</span>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              className="text-emerald-700 hover:text-emerald-950 font-semibold cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-4 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-4"
          >
            <p className="text-sm text-rose-800">{error}</p>
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Carregando base consolidada">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse"
                />
              ))}
            </div>
            <div className="h-96 bg-white border border-slate-200 rounded-lg animate-pulse" />
          </div>
        ) : (
          <>
            {activeTab === 'base' && (
              <div className="space-y-4">
                <KpiSummaryStrip
                  filteredStores={filteredAndSortedStores}
                  totalStoresCount={stores.length}
                />

                <FilterToolbar
                  filters={filters}
                  onFiltersChange={setFilters}
                  availableStates={availableStates}
                  columnGroup={columnGroup}
                  onColumnGroupChange={setColumnGroup}
                  onExportCsv={() => exportStoresToCsv(filteredAndSortedStores)}
                  onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                />

                <StoreDataTable
                  stores={filteredAndSortedStores}
                  columnGroup={columnGroup}
                  sortField={sortField}
                  sortDirection={sortDirection}
                  onSort={handleSort}
                  onSelectStore={handleOpenStoreWindow}
                  onEditStore={handleOpenEdit}
                  onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                />
              </div>
            )}

            {activeTab === 'indicadores' && (
              <IndicatorsAnalyticsView
                stores={stores}
                onSelectStore={handleOpenStoreWindow}
                onFilterByState={(uf) => {
                  setFilters({ ...DEFAULT_FILTERS, estado: uf });
                  navigateToTab('base');
                }}
              />
            )}

            {activeTab === 'comparativo' && (
              <StoreComparisonView
                stores={stores}
                selectedIds={compareIds}
                onChangeSelectedIds={setCompareIds}
                onSelectStore={handleOpenStoreWindow}
              />
            )}

            {activeTab === 'arCondicionado' && (
              <AirConditioningGuideView
                stores={stores}
                onSelectStore={handleOpenStoreWindow}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>STZ ENGENHARIA E MANUTENÇÃO · Áreas Consolidadas</span>
          <div className="flex items-center gap-3">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar base original ({INITIAL_STORES.length} unidades)</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-amber-800 font-medium">
                  Restaurar os {INITIAL_STORES.length} registros originais do documento?
                </span>
                <button
                  type="button"
                  onClick={handleResetBaseline}
                  className="px-2 py-1 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      </footer>

      <StoreDetailDrawer
        store={selectedStore}
        onClose={handleCloseStoreWindow}
        onEdit={(store) => {
          handleCloseStoreWindow();
          handleOpenEdit(store);
        }}
        onAddToCompare={handleAddToCompare}
      />

      <StoreFormModal
        isOpen={formOpen}
        editingStore={editingStore}
        onClose={() => {
          setFormOpen(false);
          setEditingStore(null);
        }}
        onSubmit={handleSaveStore}
      />

      <MobileQrModal isOpen={qrOpen} onClose={() => setQrOpen(false)} />

      <MobileScreenshotButton
        filePrefix={selectedStore ? `stz-loja-${selectedStore.numero}` : `stz-${activeTab}`}
        titleLabel={
          selectedStore
            ? `STZ Manutenção — Loja ${selectedStore.numero} (${selectedStore.nome})`
            : 'STZ Manutenção — Print da Tela'
        }
        backgroundColor="#f8fafc"
        hidden={formOpen || qrOpen}
      />

      <OfflineIndicator />
    </div>
  );
}
