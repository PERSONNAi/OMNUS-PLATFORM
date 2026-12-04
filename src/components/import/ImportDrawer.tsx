import { useRef, useState, type DragEvent } from "react";
import { importFile, ImportError } from "../../core/importers/importFile";
import { ARTIFACT_INFO, type ArtifactKind } from "../../core/importers/types";
import { usePlatformStore } from "../../core/store/platformStore";

interface FeedbackItem {
  fileName: string;
  ok: boolean;
  message: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImportDrawer() {
  const drawerOpen = usePlatformStore((s) => s.drawerOpen);
  const setDrawerOpen = usePlatformStore((s) => s.setDrawerOpen);
  const artifacts = usePlatformStore((s) => s.artifacts);
  const addArtifact = usePlatformStore((s) => s.addArtifact);
  const removeArtifact = usePlatformStore((s) => s.removeArtifact);
  const clearArtifacts = usePlatformStore((s) => s.clearArtifacts);

  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);

  if (!drawerOpen) return null;

  async function processFiles(files: FileList | File[]) {
    setBusy(true);
    const logs: FeedbackItem[] = [];
    for (const file of Array.from(files)) {
      try {
        const artifact = await importFile(file);
        addArtifact(artifact);
        logs.push({
          fileName: file.name,
          ok: true,
          message: `Reconhecido como “${ARTIFACT_INFO[artifact.kind].label}” (${ARTIFACT_INFO[artifact.kind].module}).`,
        });
      } catch (err) {
        logs.push({
          fileName: file.name,
          ok: false,
          message: err instanceof ImportError ? err.message : "Erro inesperado ao ler o arquivo.",
        });
      }
    }
    setFeedback(logs);
    setBusy(false);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length > 0) {
      void processFiles(e.dataTransfer.files);
    }
  }

  const supportedKinds = Object.keys(ARTIFACT_INFO) as ArtifactKind[];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]" role="dialog" aria-modal="true" aria-label="Importar artefatos locais">
      <div className="w-full max-w-xl bg-[var(--bg)] border-l border-[var(--border-strong)] h-full flex flex-col">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[var(--ink-subtle)]">
              Ingestão local · Zero envio externo
            </div>
            <h2 className="font-serif-editorial text-xl text-[var(--ink)]">Importar artefatos (.json, .jsonl, .csv)</h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="border border-[var(--border)] px-3 py-1.5 font-mono-tech text-xs hover:border-[var(--border-strong)] cursor-pointer"
          >
            Fechar
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`border border-dashed p-8 text-center cursor-pointer transition-colors ${
              dragging ? "border-[var(--border-strong)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".json,.jsonl,.csv"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void processFiles(e.target.files);
                  e.target.value = "";
                }
              }}
            />
            <div className="font-mono-tech text-xs uppercase tracking-widest text-[var(--ink)]">
              {busy ? "Validando arquivos..." : "Arraste arquivos aqui ou clique para selecionar"}
            </div>
            <p className="mt-2 text-xs text-[var(--ink-muted)] max-w-md mx-auto">
              Todo processamento e cálculo de SHA-256 ocorre exclusivamente no navegador. Arquivos binários (`.bin`, `.pt`, `.safetensors`) não são aceitos.
            </p>
          </div>

          {feedback.length > 0 && (
            <div className="space-y-2">
              <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-subtle)]">
                Resultado da importação
              </div>
              {feedback.map((item, i) => (
                <div
                  key={i}
                  className={`border p-3 text-xs ${
                    item.ok ? "border-[var(--border-strong)] bg-[var(--surface-2)]" : "border-dashed border-[var(--border-strong)] bg-[var(--surface)]"
                  }`}
                >
                  <div className="font-mono-tech font-medium text-[var(--ink)]">
                    {item.ok ? "✓" : "✕"} {item.fileName}
                  </div>
                  <div className="mt-1 text-[var(--ink-muted)]">{item.message}</div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-subtle)]">
                Artefatos carregados no navegador ({artifacts.length})
              </span>
              {artifacts.length > 0 && (
                <button
                  type="button"
                  onClick={clearArtifacts}
                  className="font-mono-tech text-[11px] underline text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Limpar tudo
                </button>
              )}
            </div>

            {artifacts.length === 0 ? (
              <div className="border border-[var(--border)] p-4 text-xs text-[var(--ink-subtle)]">
                Nenhum arquivo importado nesta sessão. Os módulos exibem apenas parâmetros planejados e cálculos determinísticos até que artefatos reais sejam carregados.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] border border-[var(--border)]">
                {artifacts.map((a) => (
                  <div key={a.id} className="p-3 bg-[var(--surface)] flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech text-[10px] px-1.5 py-0.5 bg-[var(--accent-bg)] text-[var(--accent-ink)]">
                          ■ MEDIDO
                        </span>
                        <span className="text-xs font-medium text-[var(--ink)] truncate">{a.fileName}</span>
                      </div>
                      <div className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                        {ARTIFACT_INFO[a.kind].label} · {ARTIFACT_INFO[a.kind].module} · {formatBytes(a.fileBytes)}
                      </div>
                      <div className="font-mono-tech text-[10px] text-[var(--ink-subtle)] truncate" title={a.fileSha256}>
                        SHA-256: {a.fileSha256}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeArtifact(a.id)}
                      className="shrink-0 font-mono-tech text-[11px] border border-[var(--border)] px-2 py-1 hover:border-[var(--border-strong)] cursor-pointer"
                    >
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-subtle)]">
              Formatos reconhecidos automaticamente
            </div>
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] text-xs">
              {supportedKinds.map((k) => {
                const info = ARTIFACT_INFO[k];
                return (
                  <div key={k} className="px-3 py-2 flex items-center justify-between gap-2 bg-[var(--surface)]">
                    <div>
                      <span className="font-medium text-[var(--ink)]">{info.label}</span>
                      <span className="ml-2 font-mono-tech text-[11px] text-[var(--ink-muted)]">{info.file}</span>
                    </div>
                    <span className="font-mono-tech text-[10px] uppercase text-[var(--ink-subtle)]">
                      {info.module} · {info.origin}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
