import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  buildCadastroDiff,
  JOININ_CADASTRO_URL,
  parseCadastroCsv,
  parseCadastroPdf,
  type CadastroDiffResult,
} from '../services/cadastroSync.ts';
import { fetchCadastroFromLink } from '../services/storeApi.ts';
import type { StoreAreaRecord } from '../types/store.ts';

interface CadastroSyncModalProps {
  isOpen: boolean;
  stores: StoreAreaRecord[];
  onClose: () => void;
  onApplySync: (
    nextStores: StoreAreaRecord[],
    summary: { created: number; updated: number },
  ) => Promise<void>;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function CadastroSyncModal({
  isOpen,
  stores,
  onClose,
  onApplySync,
}: CadastroSyncModalProps) {
  const [sourceUrl, setSourceUrl] = useState(JOININ_CADASTRO_URL);
  const [showCustomUrl, setShowCustomUrl] = useState(false);
  const [fetchingLink, setFetchingLink] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [applying, setApplying] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [diff, setDiff] = useState<CadastroDiffResult | null>(null);
  const [statusNote, setStatusNote] = useState<{
    tone: 'info' | 'warning' | 'error' | 'success';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSourceUrl(JOININ_CADASTRO_URL);
    setShowCustomUrl(false);
    setFetchingLink(false);
    setParsingFile(false);
    setApplying(false);
    setFileName(null);
    setDiff(null);
    setStatusNote(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFetchFromLink = async () => {
    setFetchingLink(true);
    setStatusNote(null);
    setDiff(null);
    setFileName(null);

    try {
      const res = await fetchCadastroFromLink(sourceUrl);
      if (res.ok && res.format === 'pdf' && res.base64) {
        const rows = await parseCadastroPdf(base64ToArrayBuffer(res.base64));
        const computed = buildCadastroDiff(rows, stores);
        setDiff(computed);
        setStatusNote({
          tone: 'success',
          text: `${rows.length} lojas lidas diretamente do link.`,
        });
        return;
      }

      if (res.ok && res.format === 'csv' && res.csvText) {
        const rows = parseCadastroCsv(res.csvText);
        const computed = buildCadastroDiff(rows, stores);
        setDiff(computed);
        setStatusNote({
          tone: 'success',
          text: `${rows.length} lojas lidas diretamente da planilha vinculada.`,
        });
        return;
      }

      if (res.requiresAuth) {
        setStatusNote({
          tone: 'warning',
          text:
            res.message ||
            'O link do JoinIn exige login corporativo. Clique em "Abrir Link no JoinIn", baixe o PDF ou CSV da planilha e importe abaixo.',
        });
        return;
      }

      setStatusNote({
        tone: 'error',
        text: res.error || 'Não foi possível ler os dados diretamente deste link.',
      });
    } catch (err) {
      setStatusNote({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao processar os dados do link.',
      });
    } finally {
      setFetchingLink(false);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setParsingFile(true);
    setStatusNote(null);
    setDiff(null);
    setFileName(file.name);

    try {
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const rows = isPdf
        ? await parseCadastroPdf(await file.arrayBuffer())
        : parseCadastroCsv(await file.text());

      const computed = buildCadastroDiff(rows, stores);
      setDiff(computed);
      setStatusNote({
        tone: 'success',
        text: `${rows.length} unidades processadas de "${file.name}".`,
      });
    } catch (err) {
      setStatusNote({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível ler a tabela de cadastro neste arquivo.',
      });
    } finally {
      setParsingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmApply = async () => {
    if (!diff) return;
    setApplying(true);
    setStatusNote(null);
    try {
      await onApplySync(diff.mergedStores, {
        created: diff.createdStores.length,
        updated: diff.updatedStores.length,
      });
      onClose();
    } catch (err) {
      setStatusNote({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar atualizações no cadastro.',
      });
    } finally {
      setApplying(false);
    }
  };

  const hasChanges = Boolean(
    diff && (diff.createdStores.length > 0 || diff.updatedStores.length > 0),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cadastro-sync-title"
    >
      <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-xl shadow-2xl border border-slate-200 max-h-[92dvh] flex flex-col">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 id="cadastro-sync-title" className="text-base font-bold text-slate-900">
              Atualizar Cadastro de Lojas
            </h2>
            <p className="text-xs text-slate-500">
              Sincronize novas lojas e alterações cadastrais a partir do link oficial do JoinIn
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Bloco 1: Link oficial do JoinIn */}
          <section className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Link2 className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                  <span>Fonte oficial configurada (JoinIn)</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 font-mono break-all">
                  {sourceUrl}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleFetchFromLink}
                disabled={fetchingLink || parsingFile}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetchingLink ? 'animate-spin' : ''}`} />
                <span>{fetchingLink ? 'Consultando link...' : 'Sincronizar pelo Link'}</span>
              </button>

              <a
                href={JOININ_CADASTRO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-orange-600" />
                <span>Abrir Link no JoinIn</span>
              </a>

              <button
                type="button"
                onClick={() => setShowCustomUrl((v) => !v)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 px-2 py-1.5 cursor-pointer"
              >
                {showCustomUrl ? 'Ocultar link alternativo' : 'Usar link direto da planilha'}
              </button>
            </div>

            {showCustomUrl && (
              <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                <label
                  htmlFor="custom-sync-url"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Cole o link direto do Google Sheets aberto dentro do JoinIn (opcional):
                </label>
                <div className="flex gap-2">
                  <input
                    id="custom-sync-url"
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => setSourceUrl(JOININ_CADASTRO_URL)}
                    className="px-2.5 py-2 text-xs text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer shrink-0"
                  >
                    Padrão
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Bloco 2: Importação do arquivo exportado do JoinIn */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-orange-600" />
                <span>Importar arquivo exportado do JoinIn (PDF ou CSV)</span>
              </span>
              {fileName && (
                <span className="text-[11px] font-mono text-slate-500 truncate max-w-[220px]">
                  {fileName}
                </span>
              )}
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleFileChange(dropped);
              }}
              className="rounded-lg border-2 border-dashed border-slate-200 hover:border-orange-400 bg-slate-50/60 px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
            >
              <div className="text-xs text-slate-600">
                <p className="font-medium text-slate-800">
                  No JoinIn, exporte a planilha em PDF ou CSV e selecione aqui
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  As medições técnicas e datas de inauguração existentes são preservadas automaticamente.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.csv,.tsv,.txt,application/pdf,text/csv"
                className="hidden"
                onChange={(e) => {
                  void handleFileChange(e.target.files?.[0]);
                }}
              />
              <button
                type="button"
                disabled={parsingFile || fetchingLink}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:border-orange-500 hover:text-orange-700 rounded-lg transition-colors shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{parsingFile ? 'Lendo arquivo...' : 'Selecionar PDF / CSV'}</span>
              </button>
            </div>
          </section>

          {statusNote && (
            <div
              role={statusNote.tone === 'error' ? 'alert' : 'status'}
              className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${
                statusNote.tone === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : statusNote.tone === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : statusNote.tone === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {statusNote.text}
            </div>
          )}

          {/* Bloco 3: Prévia das alterações detectadas */}
          {diff && (
            <section className="space-y-3 border-t border-slate-200 pt-4">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <span className="block text-[11px] text-slate-500">Lojas no arquivo</span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {diff.totalParsedRows}
                  </span>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2">
                  <span className="block text-[11px] text-emerald-700">Novas lojas</span>
                  <span className="font-mono text-base font-bold text-emerald-800 tabular-nums">
                    {diff.createdStores.length}
                  </span>
                </div>
                <div className="rounded-lg border border-orange-200 bg-orange-50/60 px-3 py-2">
                  <span className="block text-[11px] text-orange-700">Atualizadas</span>
                  <span className="font-mono text-base font-bold text-orange-800 tabular-nums">
                    {diff.updatedStores.length}
                  </span>
                </div>
              </div>

              {!hasChanges ? (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>O cadastro atual já está 100% alinhado com o arquivo lido.</span>
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {diff.createdStores.map((created) => (
                    <div key={`new-${created.numero}`} className="px-3.5 py-2.5 bg-emerald-50/30">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          Loja {created.numero} · {created.nome}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-700">
                          Nova unidade
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {created.cidade}/{created.estado} · Gerente:{' '}
                        {created.gerenteResponsavel || 'Não informado'}
                      </p>
                    </div>
                  ))}

                  {diff.updatedStores.map((upd) => (
                    <div key={`upd-${upd.numero}`} className="px-3.5 py-2.5">
                      <p className="text-xs font-semibold text-slate-900">
                        Loja {upd.numero} · {upd.nome}
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {upd.changes.map((ch) => (
                          <li key={ch.field} className="text-[11px] text-slate-600">
                            <span className="font-medium text-slate-700">{ch.label}:</span>{' '}
                            <span className="line-through text-slate-400">{ch.before}</span>{' '}
                            <span className="text-slate-400">→</span>{' '}
                            <span className="font-medium text-slate-900">{ch.after}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 rounded-lg cursor-pointer"
          >
            Fechar
          </button>
          {hasChanges && (
            <button
              type="button"
              disabled={applying}
              onClick={handleConfirmApply}
              className="min-h-[40px] px-4 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {applying ? 'Aplicando...' : 'Aplicar Atualizações'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
