import { INITIAL_STORES } from '../data/initialStores.ts';
import type { StoreAreaRecord } from '../types/store.ts';

export interface StoresApiResponse {
  stores: StoreAreaRecord[];
  lastModified: string;
}

const LOCAL_STORAGE_KEY = 'stz_stores_local_v11';
const PREVIOUS_LOCAL_STORAGE_KEY = 'stz_stores_local_v10';

const INITIAL_BY_NUMERO = new Map(
  INITIAL_STORES.map((s) => [s.numero, s]),
);

const INITIAL_BY_ID = new Map(
  INITIAL_STORES.map((s) => [s.id ?? s.numero, s]),
);

const CADASTRO_UPDATED_NUMEROS = new Set(['1058', '1128', '1137', '1174', '1175', '1178', '1182', '1188']);

function hydrateStoresOpeningDates(
  stores: StoreAreaRecord[],
  refreshUpdatedCatalog = false,
): StoreAreaRecord[] {
  const hydrated = stores.map((store) => {
    const baseline = INITIAL_BY_ID.get(store.id ?? store.numero) ?? INITIAL_BY_NUMERO.get(store.numero);
    if (!baseline) return store;

    let next = store;
    if (!next.dataInauguracao && baseline.dataInauguracao) {
      next = { ...next, dataInauguracao: baseline.dataInauguracao };
    }
    if (refreshUpdatedCatalog && CADASTRO_UPDATED_NUMEROS.has(store.numero)) {
      next = {
        ...next,
        gerenteResponsavel: baseline.gerenteResponsavel,
        endereco: baseline.endereco,
        cep: baseline.cep,
      };
    }
    return next;
  });

  if (refreshUpdatedCatalog) {
    const existingKeys = new Set(hydrated.map((s) => s.id ?? s.numero));
    for (const baseline of INITIAL_STORES) {
      const key = baseline.id ?? baseline.numero;
      if (!existingKeys.has(key)) {
        hydrated.push({ ...baseline });
      }
    }
    hydrated.sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }));
  }

  return hydrated;
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

function getBaselineLocalDb(): StoresApiResponse {
  return {
    stores: INITIAL_STORES.map((item) => ({ ...item })),
    lastModified: new Date().toISOString(),
  };
}

function readLocalDb(): StoresApiResponse {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const prevRaw = window.localStorage.getItem(PREVIOUS_LOCAL_STORAGE_KEY);
      if (prevRaw) {
        const prevParsed = JSON.parse(prevRaw) as StoresApiResponse;
        if (prevParsed && Array.isArray(prevParsed.stores) && prevParsed.stores.length > 0) {
          const migrated: StoresApiResponse = {
            stores: hydrateStoresOpeningDates(prevParsed.stores, true),
            lastModified: prevParsed.lastModified || new Date().toISOString(),
          };
          window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(migrated));
          return migrated;
        }
      }
      const baseline = getBaselineLocalDb();
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(baseline));
      return baseline;
    }
    const parsed = JSON.parse(raw) as StoresApiResponse;
    if (parsed && Array.isArray(parsed.stores) && parsed.stores.length > 0) {
      return {
        ...parsed,
        stores: hydrateStoresOpeningDates(parsed.stores),
      };
    }
  } catch {
    // ignore storage errors
  }
  return getBaselineLocalDb();
}

function writeLocalDb(db: StoresApiResponse): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchStores(): Promise<StoresApiResponse> {
  try {
    const res = await fetch('/api/stores');
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as Partial<StoresApiResponse>;
      if (Array.isArray(data.stores) && data.stores.length > 0) {
        const result: StoresApiResponse = {
          stores: hydrateStoresOpeningDates(data.stores),
          lastModified: data.lastModified || new Date().toISOString(),
        };
        writeLocalDb(result);
        return result;
      }
    }
  } catch {
    // Fallback to local catalog when API is unreachable
  }
  return readLocalDb();
}

class ApiValidationError extends Error {}

export async function createStore(payload: StoreAreaRecord): Promise<{ store: StoreAreaRecord; lastModified: string }> {
  try {
    const res = await fetch('/api/stores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok && isJsonResponse(res)) {
      return res.json();
    }
    if (res.status >= 400 && res.status < 500 && res.status !== 404 && isJsonResponse(res)) {
      const err = await res.json().catch(() => ({}));
      throw new ApiValidationError(err.error || 'Falha ao cadastrar unidade.');
    }
  } catch (err) {
    if (err instanceof ApiValidationError) {
      throw err;
    }
  }

  const db = readLocalDb();
  const created: StoreAreaRecord = {
    ...payload,
    id: payload.id || `${payload.numero}-${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  const nextStores = [...db.stores, created].sort((a, b) =>
    a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }),
  );
  const lastModified = new Date().toISOString();
  writeLocalDb({ stores: nextStores, lastModified });
  return { store: created, lastModified };
}

export function getStoreKey(store: Pick<StoreAreaRecord, 'id' | 'numero'>): string {
  return store.id ?? store.numero;
}

export async function updateStore(storeKey: string, payload: StoreAreaRecord): Promise<{ store: StoreAreaRecord; lastModified: string }> {
  try {
    const res = await fetch(`/api/stores/${encodeURIComponent(storeKey)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok && isJsonResponse(res)) {
      return res.json();
    }
    if (res.status >= 400 && res.status < 500 && res.status !== 404 && isJsonResponse(res)) {
      const err = await res.json().catch(() => ({}));
      throw new ApiValidationError(err.error || 'Falha ao atualizar unidade.');
    }
  } catch (err) {
    if (err instanceof ApiValidationError) {
      throw err;
    }
  }

  const db = readLocalDb();
  const updated: StoreAreaRecord = { ...payload, updatedAt: new Date().toISOString() };
  const nextStores = db.stores.map((s) => (s.id === storeKey || s.numero === storeKey ? updated : s));
  const lastModified = new Date().toISOString();
  writeLocalDb({ stores: nextStores, lastModified });
  return { store: updated, lastModified };
}

export async function deleteStore(storeKey: string): Promise<{ deleted: string; lastModified: string }> {
  try {
    const res = await fetch(`/api/stores/${encodeURIComponent(storeKey)}`, {
      method: 'DELETE',
    });
    if (res.ok && isJsonResponse(res)) {
      return res.json();
    }
    if (res.status >= 400 && res.status < 500 && res.status !== 404 && isJsonResponse(res)) {
      const err = await res.json().catch(() => ({}));
      throw new ApiValidationError(err.error || 'Falha ao remover unidade.');
    }
  } catch (err) {
    if (err instanceof ApiValidationError) {
      throw err;
    }
  }

  const db = readLocalDb();
  const nextStores = db.stores.filter((s) => s.id !== storeKey && s.numero !== storeKey);
  const lastModified = new Date().toISOString();
  writeLocalDb({ stores: nextStores, lastModified });
  return { deleted: storeKey, lastModified };
}

export async function resetStoresBaseline(): Promise<StoresApiResponse> {
  try {
    const res = await fetch('/api/stores/reset', { method: 'POST' });
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as StoresApiResponse;
      writeLocalDb(data);
      return data;
    }
  } catch {
    // Fallback to local reset
  }

  const baseline = getBaselineLocalDb();
  writeLocalDb(baseline);
  return baseline;
}

export interface FetchCadastroLinkResult {
  ok: boolean;
  requiresAuth?: boolean;
  format?: 'pdf' | 'csv';
  base64?: string;
  csvText?: string;
  resolvedUrl?: string;
  message?: string;
  error?: string;
}

export async function fetchCadastroFromLink(url: string): Promise<FetchCadastroLinkResult> {
  try {
    const res = await fetch('/api/stores/fetch-cadastro-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    if (isJsonResponse(res)) {
      return (await res.json()) as FetchCadastroLinkResult;
    }
  } catch {
    // Backend indisponível
  }
  return {
    ok: false,
    requiresAuth: true,
    message:
      'Não foi possível consultar o link diretamente pelo servidor neste ambiente. Abra o link autenticado no JoinIn e importe o arquivo PDF ou CSV exportado.',
  };
}

export async function syncStoresBatch(stores: StoreAreaRecord[]): Promise<StoresApiResponse> {
  try {
    const res = await fetch('/api/stores/sync-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stores }),
    });
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as StoresApiResponse;
      writeLocalDb(data);
      return data;
    }
    if (res.status >= 400 && res.status < 500 && res.status !== 404 && isJsonResponse(res)) {
      const err = await res.json().catch(() => ({}));
      throw new ApiValidationError(err.error || 'Falha ao salvar atualização em lote.');
    }
  } catch (err) {
    if (err instanceof ApiValidationError) {
      throw err;
    }
  }

  const sorted = [...stores].sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }));
  const payload: StoresApiResponse = {
    stores: sorted,
    lastModified: new Date().toISOString(),
  };
  writeLocalDb(payload);
  return payload;
}

export function formatArea(val: number | null | undefined, includeUnit = false): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const formatted = val.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return includeUnit ? `${formatted} m²` : formatted;
}

export function formatCount(val: number | null | undefined, includeUnit = false): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const formatted = Math.round(val).toLocaleString('pt-BR');
  return includeUnit ? `${formatted} un.` : formatted;
}

export function getStoreAcTotal(
  store: Pick<StoreAreaRecord, 'acSplit' | 'acSplitaoSelf' | 'acFancoil' | 'acVrf'>,
): number | null {
  const vals = [store.acSplit, store.acSplitaoSelf, store.acFancoil, store.acVrf];
  if (vals.every((v) => v === null || v === undefined)) return null;
  return (store.acSplit ?? 0) + (store.acSplitaoSelf ?? 0) + (store.acFancoil ?? 0) + (store.acVrf ?? 0);
}

export function formatPercent(part: number, total: number): string {
  if (!total || total <= 0) return '0,0%';
  return `${((part / total) * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface OperatingDurationInfo {
  years: number;
  months: number;
  days: number;
  totalMonths: number;
  isUpcoming: boolean;
  label: string;
  shortLabel: string;
}

export function parseOpeningDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const match = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function getOpeningDateTimestamp(dateStr?: string): number | null {
  const parsed = parseOpeningDate(dateStr);
  return parsed ? parsed.getTime() : null;
}

export function getOperatingDuration(
  dateStr?: string,
  referenceDate = new Date(),
): OperatingDurationInfo | null {
  const openingDate = parseOpeningDate(dateStr);
  if (!openingDate) return null;

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );

  if (openingDate.getTime() > today.getTime()) {
    return {
      years: 0,
      months: 0,
      days: 0,
      totalMonths: 0,
      isUpcoming: true,
      label: 'Inauguração prevista',
      shortLabel: 'Em breve',
    };
  }

  let years = today.getFullYear() - openingDate.getFullYear();
  let months = today.getMonth() - openingDate.getMonth();
  let days = today.getDate() - openingDate.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalMonths = years * 12 + months;
  const yearText = years === 1 ? '1 ano' : `${years} anos`;
  const monthText = months === 1 ? '1 mês' : `${months} meses`;
  const dayText = days === 1 ? '1 dia' : `${days} dias`;

  let label = '';
  let shortLabel = '';

  if (years >= 1 && months > 0) {
    label = `${yearText} e ${monthText}`;
    shortLabel = `${years}a ${months}m`;
  } else if (years >= 1) {
    label = yearText;
    shortLabel = yearText;
  } else if (months >= 1) {
    label = monthText;
    shortLabel = monthText;
  } else if (days === 0) {
    label = 'Inaugurada hoje';
    shortLabel = 'Hoje';
  } else {
    label = dayText;
    shortLabel = `${days}d`;
  }

  return {
    years,
    months,
    days,
    totalMonths,
    isUpcoming: false,
    label,
    shortLabel,
  };
}

export function exportStoresToCsv(stores: StoreAreaRecord[], filename = 'stz-areas-consolidadas.csv'): void {
  const headers = [
    'NÚMERO',
    'NOME',
    'CIDADE',
    'ESTADO',
    'BAIRRO',
    'ENDEREÇO',
    'CEP',
    'REGIÃO',
    'CNPJ',
    'DATA INAUGURAÇÃO',
    'TEMPO DE FUNCIONAMENTO',
    'TIPO UNIDADE',
    'GERENTE RESPONSÁVEL',
    'RAMAL',
    'TEL. COMERCIAIS',
    'REGIONAL RESPONSÁVEL',
    'ABRE DOM?',
    'HORÁRIO SEMANA',
    'HORÁRIO SÁBADO',
    'HORÁRIO DOMINGO',
    'ÁREA FÍSICA TOTAL (m²)',
    'ÁREA DE VENDAS (m²)',
    'COPA (m²)',
    'SALA TI (m²)',
    'SALA VM (m²)',
    'ALMOX. (m²)',
    'CASA MÁQ. (m²)',
    'SUBESTAÇÃO (m²)',
    'DEPÓSITO (m²)',
    'SANIT. FEM. (m²)',
    'SANIT. MASC. (m²)',
    'SAN. PNE (m²)',
    'ÁREA TÉCNICA ÚTIL (m²)',
    'ÁREA TOTAL TÉRREO (m²)',
    'ÁREA TOTAL MEZANINO (m²)',
    'ÁREA TOTAL 1º PAV. (m²)',
    'ÁREA TOTAL 2º PAV. (m²)',
    'ÁREA TOTAL CONSTRUÍDA (m²)',
    'ESTACIONAMENTO (m²)',
    'ESCADA ROLANTE',
    'ESCADA',
    'ELEVADOR',
    'PLATAFORMA PNE',
    'AC SPLIT',
    'AC SPLITÃO/SELF',
    'AC FANCOIL',
    'AC VRF',
    'TOTAL AR CONDICIONADO',
    'OBSERVAÇÕES',
  ];

  const fmtNum = (n: number | null | undefined, obs?: string) => {
    if (obs && (n === null || n === undefined)) return obs;
    if (n === null || n === undefined) return '';
    return n.toFixed(2).replace('.', ',');
  };

  const fmtInt = (n: number | null | undefined) => {
    if (n === null || n === undefined) return '';
    return String(Math.round(n));
  };

  const escapeCsv = (cell: string) => {
    if (cell.includes(';') || cell.includes('"') || cell.includes('\n')) {
      return `"${cell.replace(/"/g, '""')}"`;
    }
    return cell;
  };

  const rows = stores.map((s) =>
    [
      s.numero,
      s.nome,
      s.cidade,
      s.estado,
      s.bairro || '',
      s.endereco || '',
      s.cep || '',
      s.regiao || '',
      s.cnpj,
      s.dataInauguracao || '',
      getOperatingDuration(s.dataInauguracao)?.label || '',
      s.tipoLoja,
      s.gerenteResponsavel || '',
      s.ramal || '',
      s.telComerciais || '',
      s.regionalResponsavel || '',
      s.abreDom || '',
      s.horarioSemana || '',
      s.horarioSabado || '',
      s.horarioDomingo || '',
      fmtNum(s.areaTotal),
      fmtNum(s.areaVendas),
      fmtNum(s.copa),
      fmtNum(s.salaTi),
      fmtNum(s.salaVm),
      fmtNum(s.almox),
      fmtNum(s.casaMaq),
      fmtNum(s.subestacao),
      fmtNum(s.deposito),
      fmtNum(s.sanitFem),
      fmtNum(s.sanitMasc),
      s.sanitPneObs ? s.sanitPneObs : fmtNum(s.sanitPne),
      fmtNum(s.areaTecnica),
      fmtNum(s.areaTerreo),
      fmtNum(s.areaMezanino),
      fmtNum(s.area1Pav),
      fmtNum(s.area2Pav),
      fmtNum(s.areaTotalConstruida),
      s.estacionamentoObs ? s.estacionamentoObs : fmtNum(s.estacionamento),
      s.escadaRolante,
      s.escada,
      s.elevador,
      s.plataformaPne,
      fmtInt(s.acSplit),
      fmtInt(s.acSplitaoSelf),
      fmtInt(s.acFancoil),
      fmtInt(s.acVrf),
      fmtInt(getStoreAcTotal(s)),
      s.observacoes || '',
    ]
      .map((c) => escapeCsv(String(c)))
      .join(';'),
  );

  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(';'), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
