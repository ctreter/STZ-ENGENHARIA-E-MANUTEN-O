import type { StoreAreaRecord, TipoLoja } from '../types/store.ts';

export const JOININ_CADASTRO_URL =
  'https://redirect.joinin.com.br/r/homepages/interactive-media/29?account_uuid=fc9b104f-d15b-4544-a8ca-6f9f65f1b89c';

export interface ParsedCadastroRow {
  numero: string;
  lojaNome: string;
  endereco: string;
  bairro: string;
  cep: string;
  cidade: string;
  estado: string;
  regiao: string;
  gerenteResponsavel?: string;
  ramal: string;
  telComerciais: string;
  regionalResponsavel: string;
  tipoLoja: TipoLoja;
  abreDom: string;
  horarioSemana: string;
  horarioSabado: string;
  horarioDomingo: string;
  cnpj: string;
}

export interface FieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface StoreUpdatePreview {
  numero: string;
  nome: string;
  changes: FieldChange[];
  updatedRecord: StoreAreaRecord;
}

export interface CadastroDiffResult {
  totalParsedRows: number;
  createdStores: StoreAreaRecord[];
  updatedStores: StoreUpdatePreview[];
  mergedStores: StoreAreaRecord[];
}

function normalizeCmp(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isErrorToken(value: string): boolean {
  const upper = value.trim().toUpperCase();
  return (
    !upper ||
    upper === '#N/A' ||
    upper === '#REF!' ||
    upper === '#VALUE!' ||
    upper === '#NAME?' ||
    upper === '#DIV/0!' ||
    upper === 'N/D' ||
    upper === 'NULL' ||
    upper === 'UNDEFINED'
  );
}

export function isValidCnpj(cnpj: string): boolean {
  const digits = cnpj.replace(/\D/g, '');
  if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) return false;

  const calc = (base: string, weights: number[]) => {
    const sum = base.split('').reduce((acc, d, i) => acc + Number(d) * weights[i], 0);
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const d1 = calc(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return Number(digits[12]) === d1 && Number(digits[13]) === d2;
}

function formatCnpj(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 14) return raw.replace(/\s+/g, ' ').trim();
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
}

function formatCep(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return raw.replace(/\./g, '').trim();
}

function formatTimeToken(raw: string): string {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return raw.trim();
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function formatTimeRange(openRaw: string, closeRaw: string, isClosedSunday = false): string {
  if (
    isClosedSunday &&
    (!openRaw || openRaw.startsWith('0:00') || openRaw.startsWith('00:00')) &&
    (!closeRaw || closeRaw.startsWith('0:00') || closeRaw.startsWith('00:00'))
  ) {
    return 'Fechado';
  }
  const open = formatTimeToken(openRaw);
  const close = formatTimeToken(closeRaw);
  if (!open && !close) return '';
  return `${open} - ${close}`;
}

function normalizeTipoLoja(raw: string): TipoLoja {
  const upper = raw.trim().toUpperCase();
  if (upper.includes('RUA')) return 'RUA';
  if (upper === 'CD') return 'CD';
  if (upper.includes('ESCRIT')) return 'ESCRITÓRIO';
  return 'SHOPPING';
}

function normalizeRowCells(cells: string[]): ParsedCadastroRow | null {
  if (cells.length < 21) return null;
  const numero = cells[0].trim();
  if (!/^\d{3,5}$/.test(numero)) return null;

  const rawLoja = cells[1].replace(/\s+/g, ' ').trim();
  const lojaNome = rawLoja.replace(new RegExp(`\\s*-\\s*${numero}$`), '').trim() || rawLoja;
  const endereco = cells[2].replace(/\s+/g, ' ').trim();
  const bairro = cells[3].replace(/\s+/g, ' ').trim();
  const cep = formatCep(cells[4]);
  const cidade = cells[5].replace(/\s+/g, ' ').trim().toUpperCase();
  const estado = cells[6].trim().toUpperCase().slice(0, 2);
  const regiao = cells[7].replace(/\s+/g, ' ').trim().toUpperCase();

  const rawGerente = cells[8].replace(/\s+/g, ' ').trim();
  const gerenteResponsavel = isErrorToken(rawGerente) ? undefined : rawGerente;

  const ramal = cells[9].replace(/\s+/g, ' ').replace(/\|\s*/g, '| ').replace(/\s*\|/g, ' |').trim();
  const telComerciais = cells[10].replace(/\s+/g, ' ').trim();
  const regionalResponsavel = cells[11].replace(/\s+/g, ' ').trim();
  const tipoLoja = normalizeTipoLoja(cells[12]);

  const abreDomUpper = cells[13].trim().toUpperCase();
  const abreDom = abreDomUpper === 'NÃO' || abreDomUpper === 'NAO' ? 'NÃO' : 'SIM';

  const horarioSemana = formatTimeRange(cells[14], cells[15]);
  const horarioSabado = formatTimeRange(cells[16], cells[17]);
  const horarioDomingo = formatTimeRange(cells[18], cells[19], abreDom === 'NÃO');
  const cnpj = formatCnpj(cells[20]);

  return {
    numero,
    lojaNome,
    endereco,
    bairro,
    cep,
    cidade,
    estado,
    regiao,
    gerenteResponsavel,
    ramal,
    telComerciais,
    regionalResponsavel,
    tipoLoja,
    abreDom,
    horarioSemana,
    horarioSabado,
    horarioDomingo,
    cnpj,
  };
}

function mapColumnsFromHeader(headerRow: string[]): number[] | null {
  const norm = headerRow.map((h) => normalizeCmp(h));
  const codeIdx = norm.findIndex((h) => h.includes('codigo') || h === 'loja - codigo');
  const cnpjIdx = norm.findIndex((h) => h.includes('cnpj'));
  if (codeIdx === -1 || cnpjIdx === -1 || norm.length < 20) return null;

  const findCol = (pred: (h: string) => boolean, fallback: number) => {
    const idx = norm.findIndex(pred);
    return idx >= 0 ? idx : fallback;
  };

  return [
    codeIdx,
    findCol((h) => h === 'loja', 1),
    findCol((h) => h.includes('endereco'), 2),
    findCol((h) => h.includes('bairro'), 3),
    findCol((h) => h === 'cep', 4),
    findCol((h) => h.includes('cidade'), 5),
    findCol((h) => h.includes('estado') || h === 'uf', 6),
    findCol((h) => h.includes('regiao'), 7),
    findCol((h) => h.includes('gerente'), 8),
    findCol((h) => h.includes('ramal'), 9),
    findCol((h) => h.includes('tel'), 10),
    findCol((h) => h.includes('regional'), 11),
    findCol((h) => h.includes('ponto de venda') || h.includes('tipo'), 12),
    findCol((h) => h.includes('abre dom'), 13),
    findCol((h) => h.includes('abre') && h.includes('semana'), 14),
    findCol((h) => h.includes('fecha') && h.includes('semana'), 15),
    findCol((h) => h.includes('abre') && h.includes('sabado'), 16),
    findCol((h) => h.includes('fecha') && h.includes('sabado'), 17),
    findCol((h) => h.includes('abre') && h.includes('domingo'), 18),
    findCol((h) => h.includes('fecha') && h.includes('domingo'), 19),
    cnpjIdx,
  ];
}

export async function parseCadastroPdf(fileBuffer: ArrayBuffer): Promise<ParsedCadastroRow[]> {
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(fileBuffer) }).promise;
  const allRows: Array<Array<{ x: number; text: string }>> = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const pageRows: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];

    for (const rawItem of content.items) {
      const item = rawItem as { str?: string; transform?: number[] };
      const text = (item.str ?? '').trim();
      if (!text || !item.transform) continue;
      const x = item.transform[4];
      const y = item.transform[5];

      let targetRow = pageRows.find((r) => Math.abs(r.y - y) < 2.2);
      if (!targetRow) {
        targetRow = { y, items: [] };
        pageRows.push(targetRow);
      }
      targetRow.items.push({ x, text });
    }

    pageRows.sort((a, b) => b.y - a.y);
    for (const row of pageRows) {
      row.items.sort((a, b) => a.x - b.x);
      allRows.push(row.items);
    }
  }

  let colMap: number[] | null = null;
  const fullRowAnchors: number[][] = Array.from({ length: 21 }, () => []);

  for (const row of allRows) {
    const texts = row.map((item) => item.text);
    const detected = mapColumnsFromHeader(texts);
    if (detected) {
      colMap = detected;
      continue;
    }
    if (colMap && row.length === 21 && /^\d{3,5}$/.test(row[0].text.trim())) {
      row.forEach((item, idx) => fullRowAnchors[idx].push(item.x));
    }
  }

  if (!colMap) {
    throw new Error('Não foi possível localizar o cabeçalho da tabela de lojas no PDF enviado.');
  }

  const anchorMeans = fullRowAnchors.map((xs) =>
    xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : null,
  );

  const parsed: ParsedCadastroRow[] = [];
  const seenNumeros = new Set<string>();

  for (const row of allRows) {
    const texts = row.map((item) => item.text);
    if (mapColumnsFromHeader(texts)) continue;
    if (row.length === 0 || !/^\d{3,5}$/.test(row[0].text.trim())) continue;

    let alignedCells: string[];
    if (row.length === 21) {
      alignedCells = colMap.map((idx) => texts[idx] ?? '');
    } else if (anchorMeans.every((v) => v !== null)) {
      const buckets: string[][] = Array.from({ length: 21 }, () => []);
      for (const item of row) {
        let bestCol = 0;
        let bestDist = Infinity;
        for (let c = 0; c < 21; c++) {
          const dist = Math.abs(item.x - (anchorMeans[c] as number));
          if (dist < bestDist) {
            bestDist = dist;
            bestCol = c;
          }
        }
        buckets[bestCol].push(item.text);
      }
      const rawAligned = buckets.map((b) => b.join(' ').trim());
      alignedCells = colMap.map((idx) => rawAligned[idx] ?? '');
    } else {
      continue;
    }

    const normalized = normalizeRowCells(alignedCells);
    if (normalized && !seenNumeros.has(normalized.numero)) {
      seenNumeros.add(normalized.numero);
      parsed.push(normalized);
    }
  }

  if (parsed.length === 0) {
    throw new Error('Nenhuma loja válida foi encontrada no PDF selecionado.');
  }

  return parsed;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCadastroCsv(csvText: string): ParsedCadastroRow[] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('Arquivo CSV vazio ou sem linhas suficientes.');
  }

  const sample = lines.slice(0, 5).join('\n');
  const delimiter =
    (sample.match(/\t/g)?.length ?? 0) > 10
      ? '\t'
      : (sample.match(/;/g)?.length ?? 0) > (sample.match(/,/g)?.length ?? 0)
        ? ';'
        : ',';

  let headerIdx = -1;
  let colMap: number[] | null = null;

  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const cells = splitDelimitedLine(lines[i], delimiter);
    const detected = mapColumnsFromHeader(cells);
    if (detected) {
      headerIdx = i;
      colMap = detected;
      break;
    }
  }

  if (headerIdx === -1 || !colMap) {
    throw new Error('Cabeçalho padrão de cadastro de lojas não encontrado no CSV.');
  }

  const parsed: ParsedCadastroRow[] = [];
  const seenNumeros = new Set<string>();

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const rawCells = splitDelimitedLine(lines[i], delimiter);
    const aligned = colMap.map((idx) => rawCells[idx] ?? '');
    const normalized = normalizeRowCells(aligned);
    if (normalized && !seenNumeros.has(normalized.numero)) {
      seenNumeros.add(normalized.numero);
      parsed.push(normalized);
    }
  }

  if (parsed.length === 0) {
    throw new Error('Nenhuma loja válida foi encontrada no arquivo CSV.');
  }

  return parsed;
}

function shouldKeepExistingCity(existing: StoreAreaRecord, incomingCidade: string): boolean {
  if (!existing.cidade || !incomingCidade) return false;
  const exNorm = normalizeCmp(existing.cidade);
  const inNorm = normalizeCmp(incomingCidade);
  if (exNorm === inNorm) return false;

  const nomeNorm = normalizeCmp(existing.nome);
  const endNorm = normalizeCmp(existing.endereco || '');
  const existingMatchesContext =
    nomeNorm.includes(exNorm.slice(0, Math.min(6, exNorm.length))) || endNorm.includes(exNorm);
  const incomingMatchesContext =
    nomeNorm.includes(inNorm.slice(0, Math.min(6, inNorm.length))) || endNorm.includes(inNorm);

  return existingMatchesContext && !incomingMatchesContext;
}

function shouldKeepExistingBairro(existing: StoreAreaRecord, incomingBairro: string, incomingCidade: string): boolean {
  if (!existing.bairro || !incomingBairro) return false;
  const exNorm = normalizeCmp(existing.bairro);
  const inNorm = normalizeCmp(incomingBairro);
  if (exNorm === inNorm) return false;

  const endNorm = normalizeCmp(existing.endereco || '');
  const existingInEndereco = endNorm.includes(exNorm);
  const incomingEqualsCity = inNorm === normalizeCmp(existing.cidade) || inNorm === normalizeCmp(incomingCidade);

  return existingInEndereco && incomingEqualsCity;
}

function shouldKeepExistingCnpj(existing: StoreAreaRecord, incomingCnpj: string): boolean {
  if (!incomingCnpj || !isValidCnpj(incomingCnpj)) return true;
  if (!existing.cnpj || !isValidCnpj(existing.cnpj)) return false;

  const branchCode = existing.numero.padStart(4, '0');
  const existingMatchesBranch = existing.cnpj.includes(`/${branchCode}-`);
  const incomingMatchesBranch = incomingCnpj.includes(`/${branchCode}-`);
  return existingMatchesBranch && !incomingMatchesBranch;
}

export function buildCadastroDiff(
  parsedRows: ParsedCadastroRow[],
  currentStores: StoreAreaRecord[],
): CadastroDiffResult {
  const byNumero = new Map<string, StoreAreaRecord[]>();
  for (const store of currentStores) {
    const list = byNumero.get(store.numero) ?? [];
    list.push(store);
    byNumero.set(store.numero, list);
  }

  const parsedByNumero = new Map(parsedRows.map((r) => [r.numero, r]));
  const createdStores: StoreAreaRecord[] = [];
  const updatedStores: StoreUpdatePreview[] = [];

  const mergedStores = currentStores.map((existing) => {
    const row = parsedByNumero.get(existing.numero);
    if (!row) return existing;

    // Preserva CDs/Escritórios caso compartilhem código (ex: 1122)
    if (existing.tipoLoja === 'CD' || existing.tipoLoja === 'ESCRITÓRIO') {
      return existing;
    }

    const next: StoreAreaRecord = { ...existing };
    const changes: FieldChange[] = [];

    const trackChange = (
      field: keyof StoreAreaRecord,
      label: string,
      newVal: string | undefined,
    ) => {
      const oldStr = String(existing[field] ?? '').trim();
      const newStr = String(newVal ?? '').trim();
      if (oldStr !== newStr) {
        changes.push({
          field: String(field),
          label,
          before: oldStr || '—',
          after: newStr || '—',
        });
        (next as unknown as Record<string, unknown>)[String(field)] = newVal;
      }
    };

    if ((existing.gerenteResponsavel ?? '') !== (row.gerenteResponsavel ?? '')) {
      trackChange('gerenteResponsavel', 'Gerente', row.gerenteResponsavel);
    }
    if (row.endereco && (existing.endereco ?? '') !== row.endereco) {
      // Evita regressão óbvia caso a base atual tenha pontuação corrigida idêntica ao texto sem pontuação
      const normOld = normalizeCmp(existing.endereco ?? '').replace(/[^a-z0-9]/g, '');
      const normNew = normalizeCmp(row.endereco).replace(/[^a-z0-9]/g, '');
      if (normOld !== normNew) {
        trackChange('endereco', 'Endereço', row.endereco);
      }
    }
    if (row.bairro && !shouldKeepExistingBairro(existing, row.bairro, row.cidade)) {
      trackChange('bairro', 'Bairro', row.bairro);
    }
    if (row.cep && (existing.cep ?? '') !== row.cep) {
      trackChange('cep', 'CEP', row.cep);
    }
    if (row.cidade && !shouldKeepExistingCity(existing, row.cidade)) {
      trackChange('cidade', 'Cidade', row.cidade);
    }
    if (row.estado && existing.estado !== row.estado) {
      trackChange('estado', 'UF', row.estado);
    }
    if (row.regiao && (existing.regiao ?? '') !== row.regiao) {
      trackChange('regiao', 'Região', row.regiao);
    }
    if (row.telComerciais && (existing.telComerciais ?? '') !== row.telComerciais) {
      trackChange('telComerciais', 'Telefones', row.telComerciais);
    }
    if (row.ramal && (existing.ramal ?? '').replace(/\s+/g, '') !== row.ramal.replace(/\s+/g, '')) {
      trackChange('ramal', 'Ramal', row.ramal);
    }
    if (row.regionalResponsavel && (existing.regionalResponsavel ?? '') !== row.regionalResponsavel) {
      trackChange('regionalResponsavel', 'Regional', row.regionalResponsavel);
    }
    if (existing.tipoLoja !== row.tipoLoja) {
      trackChange('tipoLoja', 'Tipo', row.tipoLoja);
    }
    if (row.abreDom && (existing.abreDom ?? '') !== row.abreDom) {
      trackChange('abreDom', 'Abre Domingo', row.abreDom);
    }
    if (row.horarioSemana && (existing.horarioSemana ?? '') !== row.horarioSemana) {
      trackChange('horarioSemana', 'Horário Semana', row.horarioSemana);
    }
    if (row.horarioSabado && (existing.horarioSabado ?? '') !== row.horarioSabado) {
      trackChange('horarioSabado', 'Horário Sábado', row.horarioSabado);
    }
    if (row.horarioDomingo && (existing.horarioDomingo ?? '') !== row.horarioDomingo) {
      trackChange('horarioDomingo', 'Horário Domingo', row.horarioDomingo);
    }
    if (row.cnpj && !shouldKeepExistingCnpj(existing, row.cnpj) && existing.cnpj !== row.cnpj) {
      trackChange('cnpj', 'CNPJ', row.cnpj);
    }

    if (changes.length > 0) {
      next.updatedAt = new Date().toISOString();
      next.updatedBy = 'Sincronização JoinIn';
      updatedStores.push({
        numero: existing.numero,
        nome: existing.nome,
        changes,
        updatedRecord: next,
      });
      return next;
    }

    return existing;
  });

  for (const row of parsedRows) {
    if (!byNumero.has(row.numero)) {
      const created: StoreAreaRecord = {
        id: row.numero,
        numero: row.numero,
        nome: row.lojaNome,
        cidade: row.cidade,
        estado: row.estado,
        cnpj: row.cnpj || '-',
        endereco: row.endereco || undefined,
        bairro: row.bairro || undefined,
        cep: row.cep || undefined,
        regiao: row.regiao || undefined,
        tipoLoja: row.tipoLoja,
        gerenteResponsavel: row.gerenteResponsavel,
        ramal: row.ramal || undefined,
        telComerciais: row.telComerciais || undefined,
        regionalResponsavel: row.regionalResponsavel || undefined,
        abreDom: row.abreDom,
        horarioSemana: row.horarioSemana || undefined,
        horarioSabado: row.horarioSabado || undefined,
        horarioDomingo: row.horarioDomingo || undefined,
        areaTotal: 0,
        areaVendas: 0,
        copa: null,
        salaTi: null,
        salaVm: null,
        almox: null,
        casaMaq: null,
        subestacao: null,
        deposito: null,
        sanitFem: null,
        sanitMasc: null,
        sanitPne: null,
        areaTecnica: null,
        areaTerreo: null,
        areaMezanino: null,
        area1Pav: null,
        area2Pav: null,
        areaTotalConstruida: null,
        estacionamento: null,
        escadaRolante: '-',
        escada: '-',
        elevador: '-',
        plataformaPne: '-',
        acSplit: null,
        acSplitaoSelf: null,
        acFancoil: null,
        acVrf: null,
        observacoes: 'Unidade incluída via atualização cadastral JoinIn (áreas técnicas pendentes de medição)',
        updatedAt: new Date().toISOString(),
        updatedBy: 'Sincronização JoinIn',
      };
      createdStores.push(created);
      mergedStores.push(created);
    }
  }

  mergedStores.sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }));

  return {
    totalParsedRows: parsedRows.length,
    createdStores,
    updatedStores,
    mergedStores,
  };
}
