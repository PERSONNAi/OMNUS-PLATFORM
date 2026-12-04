interface LineageNode {
  id: string;
  folder: string;
  label: string;
  measured: boolean;
}

export function LineageDiagram({
  hasManifest,
  hasCorpusSample,
  hasTokenMeta,
  hasEvaluation,
}: {
  hasManifest: boolean;
  hasCorpusSample: boolean;
  hasTokenMeta: boolean;
  hasEvaluation: boolean;
}) {
  const mainTrack: LineageNode[] = [
    { id: "raw", folder: "datasets/raw", label: "Bruto", measured: hasManifest },
    { id: "staging", folder: "datasets/staging", label: "Triagem", measured: false },
    { id: "processed", folder: "datasets/processed", label: "Processado", measured: hasCorpusSample },
    { id: "curated", folder: "datasets/curated", label: "Curado", measured: hasCorpusSample },
    { id: "pretraining", folder: "datasets/pretraining", label: "Pré-treino", measured: hasTokenMeta },
  ];

  const downstream: LineageNode[] = [
    { id: "sft", folder: "datasets/sft", label: "SFT", measured: false },
    { id: "rl", folder: "datasets/rl", label: "Alinhamento", measured: false },
    { id: "evaluation", folder: "datasets/evaluation", label: "Avaliação", measured: hasEvaluation },
  ];

  return (
    <div className="border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech uppercase tracking-wider text-[var(--ink-subtle)]">
        <span>Fluxo de linhagem · Google Drive (OMNUS)</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 border border-[var(--border-strong)] bg-[var(--accent-bg)]" />
            Com evidência importada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 border border-dashed border-[var(--ink-subtle)]" />
            Planejado
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {mainTrack.map((node, idx) => (
          <div key={node.id} className="relative flex items-stretch">
            <div
              className={`w-full border p-3 ${
                node.measured ? "prov-measured bg-[var(--surface-2)]" : "prov-planned bg-transparent"
              }`}
            >
              <div className="flex items-center justify-between font-mono-tech text-[10px] text-[var(--ink-subtle)]">
                <span>0{idx + 1}</span>
                <span>{node.measured ? "■ MEDIDO" : "□ PLANEJADO"}</span>
              </div>
              <div className="mt-1.5 text-sm font-medium text-[var(--ink)]">{node.label}</div>
              <div className="mt-0.5 font-mono-tech text-[11px] text-[var(--ink-muted)]">{node.folder}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-[var(--border)] pt-4">
        <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-subtle)] mb-2.5">
          Trilhas subsequentes e validação
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {downstream.map((node) => (
            <div
              key={node.id}
              className={`border p-3 ${
                node.measured ? "prov-measured bg-[var(--surface-2)]" : "prov-planned bg-transparent"
              }`}
            >
              <div className="flex items-center justify-between font-mono-tech text-[10px] text-[var(--ink-subtle)]">
                <span>{node.label}</span>
                <span>{node.measured ? "■ MEDIDO" : "□ PLANEJADO"}</span>
              </div>
              <div className="mt-1 font-mono-tech text-[11px] text-[var(--ink-muted)]">{node.folder}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
