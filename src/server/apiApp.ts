import express, { type Express } from 'express';
import fs from 'fs';
import path from 'path';
import { INITIAL_STORES } from '../data/initialStores';
import type { StoreAreaRecord, TipoLoja } from '../types/store';

const CURRENT_DATA_VERSION = 11;

interface StoreDatabase {
  dataVersion?: number;
  stores: StoreAreaRecord[];
  lastModified: string;
}

const isServerless = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME,
);

const BUNDLED_DATA_FILE = path.resolve(process.cwd(), 'data', 'stores.json');
const RUNTIME_DATA_DIR = isServerless
  ? path.join('/tmp', 'stz-data')
  : path.resolve(process.cwd(), 'data');
const RUNTIME_DATA_FILE = path.join(RUNTIME_DATA_DIR, 'stores.json');

let memoryFallbackDb: StoreDatabase | null = null;

function getStoreKey(store: Pick<StoreAreaRecord, 'id' | 'numero'>): string {
  return store.id ?? store.numero;
}

function createBaselineDatabase(): StoreDatabase {
  return {
    dataVersion: CURRENT_DATA_VERSION,
    stores: INITIAL_STORES.map((item) => ({ ...item })),
    lastModified: new Date().toISOString(),
  };
}

function readBundledDatabase(): StoreDatabase | null {
  try {
    if (!fs.existsSync(BUNDLED_DATA_FILE)) return null;
    const raw = fs.readFileSync(BUNDLED_DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoreDatabase;
    if (
      parsed &&
      parsed.dataVersion === CURRENT_DATA_VERSION &&
      Array.isArray(parsed.stores)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function ensureDatabase(): StoreDatabase {
  try {
    if (!fs.existsSync(RUNTIME_DATA_DIR)) {
      fs.mkdirSync(RUNTIME_DATA_DIR, { recursive: true });
    }

    if (!fs.existsSync(RUNTIME_DATA_FILE)) {
      const seeded = readBundledDatabase() ?? createBaselineDatabase();
      fs.writeFileSync(RUNTIME_DATA_FILE, JSON.stringify(seeded, null, 2), 'utf-8');
      memoryFallbackDb = seeded;
      return seeded;
    }

    const raw = fs.readFileSync(RUNTIME_DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoreDatabase;
    if (parsed.dataVersion !== CURRENT_DATA_VERSION) {
      const upgraded = createBaselineDatabase();
      fs.writeFileSync(RUNTIME_DATA_FILE, JSON.stringify(upgraded, null, 2), 'utf-8');
      memoryFallbackDb = upgraded;
      return upgraded;
    }

    memoryFallbackDb = parsed;
    return parsed;
  } catch (err) {
    console.warn('Using in-memory store fallback:', err);
    if (!memoryFallbackDb) {
      memoryFallbackDb = readBundledDatabase() ?? createBaselineDatabase();
    }
    return memoryFallbackDb;
  }
}

function saveDatabase(db: StoreDatabase): void {
  const payload: StoreDatabase = { ...db, dataVersion: CURRENT_DATA_VERSION };
  memoryFallbackDb = payload;
  try {
    if (!fs.existsSync(RUNTIME_DATA_DIR)) {
      fs.mkdirSync(RUNTIME_DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(RUNTIME_DATA_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Unable to persist stores.json to disk, keeping in memory:', err);
  }
}

function parseNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

function parseNullableInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

function parseRequiredNumber(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

function normalizeTipoLoja(raw: unknown): TipoLoja {
  const upper = String(raw ?? 'SHOPPING').trim().toUpperCase();
  if (upper === 'RUA') return 'RUA';
  if (upper === 'CD') return 'CD';
  if (upper === 'ESCRITÓRIO' || upper === 'ESCRITORIO') return 'ESCRITÓRIO';
  return 'SHOPPING';
}

function sanitizeStorePayload(
  body: Record<string, unknown>,
  existing?: StoreAreaRecord,
): { data?: StoreAreaRecord; error?: string } {
  const numero = String(existing?.numero ?? body.numero ?? '').trim();
  const nome = String(body.nome ?? '').trim();
  const cidade = String(body.cidade ?? '').trim();
  const estado = String(body.estado ?? '').trim().toUpperCase();
  const cnpj = String(body.cnpj ?? '').trim() || '-';
  const tipoLoja = normalizeTipoLoja(body.tipoLoja);
  const id = existing?.id ?? (body.id ? String(body.id).trim() : undefined);

  if (!numero || numero.length > 20) {
    return { error: 'Número da unidade é obrigatório (máx. 20 caracteres).' };
  }
  if (!nome || nome.length > 120) {
    return { error: 'Nome da unidade é obrigatório (máx. 120 caracteres).' };
  }
  if (!cidade || cidade.length > 80) {
    return { error: 'Cidade é obrigatória.' };
  }
  if (!estado || estado.length !== 2) {
    return { error: 'UF (Estado) deve ter exatamente 2 letras.' };
  }

  const areaTotal = parseRequiredNumber(body.areaTotal);
  const areaVendas = parseRequiredNumber(body.areaVendas);

  const record: StoreAreaRecord = {
    ...(id ? { id } : {}),
    numero,
    nome,
    cidade,
    estado,
    endereco: body.endereco ? String(body.endereco).trim().slice(0, 240) : undefined,
    bairro: body.bairro ? String(body.bairro).trim().slice(0, 120) : undefined,
    cep: body.cep ? String(body.cep).trim().slice(0, 20) : undefined,
    regiao: body.regiao ? String(body.regiao).trim().slice(0, 60) : undefined,
    cnpj,
    dataInauguracao: body.dataInauguracao ? String(body.dataInauguracao).trim().slice(0, 20) : undefined,
    tipoLoja,
    gerenteResponsavel: body.gerenteResponsavel ? String(body.gerenteResponsavel).trim().slice(0, 120) : undefined,
    ramal: body.ramal ? String(body.ramal).trim().slice(0, 40) : undefined,
    telComerciais: body.telComerciais ? String(body.telComerciais).trim().slice(0, 80) : undefined,
    regionalResponsavel: body.regionalResponsavel ? String(body.regionalResponsavel).trim().slice(0, 100) : undefined,
    abreDom: body.abreDom ? String(body.abreDom).trim().slice(0, 10) : undefined,
    horarioSemana: body.horarioSemana ? String(body.horarioSemana).trim().slice(0, 40) : undefined,
    horarioSabado: body.horarioSabado ? String(body.horarioSabado).trim().slice(0, 40) : undefined,
    horarioDomingo: body.horarioDomingo ? String(body.horarioDomingo).trim().slice(0, 40) : undefined,
    areaTotal,
    areaVendas,
    copa: parseNullableNumber(body.copa),
    salaTi: parseNullableNumber(body.salaTi),
    salaVm: parseNullableNumber(body.salaVm),
    almox: parseNullableNumber(body.almox),
    casaMaq: parseNullableNumber(body.casaMaq),
    subestacao: parseNullableNumber(body.subestacao),
    deposito: parseNullableNumber(body.deposito),
    sanitFem: parseNullableNumber(body.sanitFem),
    sanitMasc: parseNullableNumber(body.sanitMasc),
    sanitPne: parseNullableNumber(body.sanitPne),
    sanitPneObs: body.sanitPneObs ? String(body.sanitPneObs).trim().slice(0, 60) : undefined,
    areaTecnica: parseNullableNumber(body.areaTecnica),
    areaTerreo: parseNullableNumber(body.areaTerreo),
    areaMezanino: parseNullableNumber(body.areaMezanino),
    area1Pav: parseNullableNumber(body.area1Pav),
    area2Pav: parseNullableNumber(body.area2Pav),
    areaTotalConstruida: parseNullableNumber(body.areaTotalConstruida),
    estacionamento: parseNullableNumber(body.estacionamento),
    estacionamentoObs: body.estacionamentoObs ? String(body.estacionamentoObs).trim().slice(0, 60) : undefined,
    escadaRolante: String(body.escadaRolante ?? '-').trim() || '-',
    escada: String(body.escada ?? '-').trim() || '-',
    elevador: String(body.elevador ?? '-').trim() || '-',
    plataformaPne: String(body.plataformaPne ?? '-').trim() || '-',
    acSplit: parseNullableInt(body.acSplit),
    acSplitaoSelf: parseNullableInt(body.acSplitaoSelf),
    acFancoil: parseNullableInt(body.acFancoil),
    acVrf: parseNullableInt(body.acVrf),
    observacoes: body.observacoes ? String(body.observacoes).trim().slice(0, 500) : undefined,
    updatedBy: body.updatedBy ? String(body.updatedBy).trim().slice(0, 80) : undefined,
    updatedAt: new Date().toISOString(),
  };

  return { data: record };
}

export function createApiApp(): Express {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      runtime: isServerless ? 'vercel-serverless' : 'node',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/stores', (_req, res) => {
    try {
      const db = ensureDatabase();
      res.json({ stores: db.stores, lastModified: db.lastModified });
    } catch (error) {
      console.error('Error reading stores:', error);
      res.status(500).json({ error: 'Erro ao carregar a base consolidada.' });
    }
  });

  app.post('/api/stores', (req, res) => {
    try {
      const db = ensureDatabase();
      const parsed = sanitizeStorePayload(req.body as Record<string, unknown>);
      if (parsed.error || !parsed.data) {
        res.status(400).json({ error: parsed.error ?? 'Dados inválidos.' });
        return;
      }

      const duplicateNum = db.stores.some(
        (s) => s.numero.toLowerCase() === parsed.data!.numero.toLowerCase(),
      );
      if (duplicateNum && !parsed.data.id) {
        parsed.data.id = `${parsed.data.numero}-${Date.now()}`;
      }

      if (parsed.data.id && db.stores.some((s) => getStoreKey(s) === parsed.data!.id)) {
        res.status(409).json({
          error: `Já existe uma unidade cadastrada com o identificador ${parsed.data.id}.`,
        });
        return;
      }

      db.stores.push(parsed.data);
      db.stores.sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }));
      db.lastModified = new Date().toISOString();
      saveDatabase(db);

      res.status(201).json({ store: parsed.data, lastModified: db.lastModified });
    } catch (error) {
      console.error('Error creating store:', error);
      res.status(500).json({ error: 'Erro ao adicionar unidade.' });
    }
  });

  app.put('/api/stores/:id', (req, res) => {
    try {
      const db = ensureDatabase();
      const targetId = decodeURIComponent(req.params.id);
      const index = db.stores.findIndex((s) => s.id === targetId || s.numero === targetId);
      if (index === -1) {
        res.status(404).json({ error: `Unidade ${targetId} não encontrada.` });
        return;
      }

      const parsed = sanitizeStorePayload(req.body as Record<string, unknown>, db.stores[index]);
      if (parsed.error || !parsed.data) {
        res.status(400).json({ error: parsed.error ?? 'Dados inválidos.' });
        return;
      }

      db.stores[index] = parsed.data;
      db.lastModified = new Date().toISOString();
      saveDatabase(db);

      res.json({ store: parsed.data, lastModified: db.lastModified });
    } catch (error) {
      console.error('Error updating store:', error);
      res.status(500).json({ error: 'Erro ao atualizar unidade.' });
    }
  });

  app.delete('/api/stores/:id', (req, res) => {
    try {
      const db = ensureDatabase();
      const targetId = decodeURIComponent(req.params.id);
      const next = db.stores.filter((s) => s.id !== targetId && s.numero !== targetId);
      if (next.length === db.stores.length) {
        res.status(404).json({ error: `Unidade ${targetId} não encontrada.` });
        return;
      }

      db.stores = next;
      db.lastModified = new Date().toISOString();
      saveDatabase(db);

      res.json({ deleted: targetId, lastModified: db.lastModified });
    } catch (error) {
      console.error('Error deleting store:', error);
      res.status(500).json({ error: 'Erro ao remover unidade.' });
    }
  });

  app.post('/api/stores/reset', (_req, res) => {
    try {
      const db = createBaselineDatabase();
      saveDatabase(db);
      res.json({ stores: db.stores, lastModified: db.lastModified });
    } catch (error) {
      console.error('Error resetting stores:', error);
      res.status(500).json({ error: 'Erro ao restaurar base original.' });
    }
  });

  const ALLOWED_SYNC_HOSTS = new Set([
    'redirect.joinin.com.br',
    'joinin.stz.com.br',
    'docs.google.com',
    'sheets.googleapis.com',
  ]);

  function parseAllowedHttpsUrl(rawUrl: string): URL | null {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password) return null;
      if (!ALLOWED_SYNC_HOSTS.has(parsed.hostname.toLowerCase())) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function rewriteGoogleSheetCsvUrl(urlObj: URL): string {
    if (urlObj.hostname.toLowerCase() !== 'docs.google.com') {
      return urlObj.toString();
    }
    const match = urlObj.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (!match) return urlObj.toString();
    const gid = urlObj.searchParams.get('gid');
    const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${match[1]}/export`);
    exportUrl.searchParams.set('format', 'csv');
    if (gid && /^\d+$/.test(gid)) {
      exportUrl.searchParams.set('gid', gid);
    }
    return exportUrl.toString();
  }

  app.post('/api/stores/fetch-cadastro-link', async (req, res) => {
    try {
      const rawUrl = String((req.body as { url?: unknown })?.url ?? '');
      const initialUrl = parseAllowedHttpsUrl(rawUrl);
      if (!initialUrl) {
        res.status(400).json({
          ok: false,
          error: 'Link inválido. Utilize apenas o link oficial do JoinIn ou Google Sheets (HTTPS).',
        });
        return;
      }

      let currentUrl = rewriteGoogleSheetCsvUrl(initialUrl);
      let finalRes: globalThis.Response | null = null;

      for (let hop = 0; hop < 5; hop++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          const upstream = await fetch(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              Accept: 'text/csv,application/pdf,text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
            },
          });

          if (upstream.status >= 300 && upstream.status < 400) {
            const loc = upstream.headers.get('location');
            if (!loc) break;
            const nextParsed = parseAllowedHttpsUrl(new URL(loc, currentUrl).toString());
            if (!nextParsed) {
              res.status(400).json({
                ok: false,
                error: 'O redirecionamento do link aponta para um domínio não autorizado.',
              });
              return;
            }
            currentUrl = rewriteGoogleSheetCsvUrl(nextParsed);
            continue;
          }

          finalRes = upstream;
          break;
        } finally {
          clearTimeout(timeout);
        }
      }

      if (!finalRes) {
        res.status(502).json({ ok: false, error: 'Não foi possível concluir o redirecionamento do link.' });
        return;
      }

      const contentType = (finalRes.headers.get('content-type') || '').toLowerCase();
      const buffer = Buffer.from(await finalRes.arrayBuffer());
      if (buffer.byteLength > 8 * 1024 * 1024) {
        res.status(413).json({ ok: false, error: 'Arquivo retornado excede o limite de 8 MB.' });
        return;
      }

      if (contentType.includes('application/pdf') || buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
        res.json({
          ok: true,
          format: 'pdf',
          base64: buffer.toString('base64'),
          resolvedUrl: currentUrl,
        });
        return;
      }

      const textBody = buffer.toString('utf-8');
      if (
        contentType.includes('text/csv') ||
        contentType.includes('text/tab-separated-values') ||
        (textBody.includes('CNPJ') && textBody.includes('Loja'))
      ) {
        res.json({
          ok: true,
          format: 'csv',
          csvText: textBody,
          resolvedUrl: currentUrl,
        });
        return;
      }

      // JoinIn redireciona para o portal Angular protegido por login corporativo (SSO)
      const isJoininPortal =
        currentUrl.includes('joinin.stz.com.br') ||
        textBody.includes('<ji-app>') ||
        finalRes.status === 401 ||
        finalRes.status === 403;

      if (isJoininPortal) {
        res.json({
          ok: false,
          requiresAuth: true,
          resolvedUrl: currentUrl,
          message:
            'O link do JoinIn exige sessão autenticada da intranet corporativa. Abra o link com seu login, exporte o PDF ou CSV da planilha e importe aqui, ou informe o link direto de exportação da planilha.',
        });
        return;
      }

      res.status(422).json({
        ok: false,
        resolvedUrl: currentUrl,
        error: 'O link respondeu, mas não retornou uma tabela PDF ou CSV de cadastro de lojas.',
      });
    } catch (error) {
      console.error('Error fetching cadastro link:', error);
      res.status(502).json({
        ok: false,
        error: 'Falha ao consultar o link informado. Verifique sua conexão ou importe o PDF/CSV exportado.',
      });
    }
  });

  app.post('/api/stores/sync-batch', (req, res) => {
    try {
      const incoming = (req.body as { stores?: unknown })?.stores;
      if (!Array.isArray(incoming) || incoming.length === 0) {
        res.status(400).json({ error: 'Lista de unidades inválida para sincronização.' });
        return;
      }

      const db = ensureDatabase();
      const existingByKey = new Map(db.stores.map((s) => [getStoreKey(s), s]));
      const sanitizedList: StoreAreaRecord[] = [];
      const seenKeys = new Set<string>();

      for (const rawItem of incoming) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const item = rawItem as Record<string, unknown>;
        const rawKey = String(item.id ?? item.numero ?? '').trim();
        const existing = existingByKey.get(rawKey);
        if (existing && item.updatedBy !== 'Sincronização JoinIn') {
          const key = getStoreKey(existing);
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            sanitizedList.push(existing);
          }
          continue;
        }
        const parsed = sanitizeStorePayload(item, existing);
        if (parsed.error || !parsed.data) {
          res.status(400).json({ error: parsed.error ?? 'Registro de unidade inválido na importação.' });
          return;
        }
        const key = getStoreKey(parsed.data);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          sanitizedList.push(parsed.data);
        }
      }

      sanitizedList.sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }));
      db.stores = sanitizedList;
      db.lastModified = new Date().toISOString();
      saveDatabase(db);

      res.json({ stores: db.stores, lastModified: db.lastModified });
    } catch (error) {
      console.error('Error syncing batch stores:', error);
      res.status(500).json({ error: 'Erro ao salvar atualização cadastral em lote.' });
    }
  });

  return app;
}
