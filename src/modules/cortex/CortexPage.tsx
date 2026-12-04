import { CheckRow } from "../../components/data/CheckRow";
import { DataTable, type Column } from "../../components/data/DataTable";
import { EmptyState } from "../../components/data/EmptyState";
import { MetricCard } from "../../components/data/MetricCard";
import { ProvenanceBadge } from "../../components/data/ProvenanceBadge";
import { SectionTitle, ModuleHeader } from "../../components/layout/ModuleHeader";
import { calculateMemoryEstimatesGiB, calculateTransformerParams } from "../../core/calculations/model";
import { runIntegrityChecks } from "../../core/checks/integrity";
import { measured } from "../../core/provenance/types";
import { getLatestArtifact, usePlatformStore } from "../../core/store/platformStore";
import { CortexGlyph } from "../../design/Glyphs";
import {
  ECOSYSTEM_ENVIRONMENTS,
  GOVERNANCE_RULES,
  REPOSITORY_MAP,
  type EcosystemItem,
  type RepositoryBoundary,
} from "../../registry/planned/health-corpus";
import { architectureConfig, plannedCompute, plannedStorage } from "../../registry/planned/poc-0.1";

const ENV_COLS: Column<EcosystemItem>[] = [
  { key: "env", header: "Ambiente", render: (r) => <span className="font-mono-tech font-medium">{r.environment}</span> },
  { key: "role", header: "Responsabilidade", render: (r) => r.role },
  { key: "scope", header: "Escopo na plataforma", render: (r) => <span className="text-xs text-[var(--ink-muted)]">{r.scope}</span> },
];

const REPO_COLS: Column<RepositoryBoundary>[] = [
  { key: "name", header: "Repositório", render: (r) => <span className="font-mono-tech font-medium">{r.fullName}</span> },
  { key: "resp", header: "Responsabilidade", render: (r) => r.responsibility },
  { key: "policy", header: "Regra nesta plataforma", render: (r) => <span className="text-xs text-[var(--ink-muted)]">{r.platformPolicy}</span> },
];

export function CortexPage() {
  const artifacts = usePlatformStore((s) => s.artifacts);
  const gpuDiag = getLatestArtifact(artifacts, "gpu_diagnostics");
  const params = calculateTransformerParams(architectureConfig);
  const memory = calculateMemoryEstimatesGiB(params.total.value ?? 0);
  const checks = runIntegrityChecks(artifacts).filter((c) => c.module === "CORTEX");

  const gpuSource = gpuDiag ? { label: gpuDiag.fileName, ref: gpuDiag.importedAt } : undefined;

  return (
    <div className="space-y-10">
      <ModuleHeader
        index="01"
        code="CORTEX"
        title="Infraestrutura, Governança e Capacidade Computacional"
        subtitle="Segregação de ambientes e repositórios, políticas científicas e orçamento de memória frente ao hardware de pesquisa."
        glyph={<CortexGlyph className="w-5 h-5" />}
      />

      <section>
        <SectionTitle
          title="Capacidade computacional e estimativas de memória"
          description="Comparação entre a GPU declarada na PoC 0.1, estimativas calculadas por fórmula e diagnósticos reais importados."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard
            label="GPU alvo"
            data={
              gpuDiag
                ? measured(gpuDiag.data.gpu_name, gpuSource!)
                : plannedCompute.gpu
            }
          />
          <MetricCard
            label="Memória da GPU"
            data={
              gpuDiag
                ? measured(gpuDiag.data.total_memory_gib, gpuSource!, { unit: "GiB" })
                : plannedCompute.gpuMemoryGB
            }
          />
          <MetricCard label="Pesos BF16 (sem otimizador)" data={memory.bf16WeightsGiB} />
          <MetricCard label="Treino misto (pesos + grad + AdamW)" data={memory.mixedAdamWGiB} />
        </div>

        <div className="mt-4">
          {gpuDiag ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <MetricCard
                label="Memória livre medida"
                data={
                  gpuDiag.data.free_memory_gib !== undefined
                    ? measured(gpuDiag.data.free_memory_gib, gpuSource!, { unit: "GiB" })
                    : { value: null, status: "absent", note: "Campo free_memory_gib ausente no JSON." }
                }
              />
              <MetricCard
                label="Memória alocada PyTorch"
                data={
                  gpuDiag.data.allocated_memory_gib !== undefined
                    ? measured(gpuDiag.data.allocated_memory_gib, gpuSource!, { unit: "GiB" })
                    : { value: null, status: "absent", note: "Campo allocated_memory_gib ausente no JSON." }
                }
              />
              <MetricCard label="Pesos FP32 (referência)" data={memory.fp32WeightsGiB} />
            </div>
          ) : (
            <EmptyState
              title="Nenhum diagnóstico real de GPU importado"
              description="Os valores acima refletem apenas a especificação planejada da NVIDIA L4 e cálculos teóricos de memória. Importe o relatório JSON gerado no Colab para registrar medições reais."
              expectedFile="gpu_diagnostics.json"
            />
          )}
        </div>
      </section>

      <section>
        <SectionTitle
          title="Arquitetura de ambientes e fronteiras de repositórios"
          description="Divisão estrita entre interface, dados, experimentos e modelo científico."
        />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <DataTable columns={ENV_COLS} rows={ECOSYSTEM_ENVIRONMENTS} rowKey={(r) => r.environment} />
          <DataTable columns={REPO_COLS} rows={REPOSITORY_MAP} rowKey={(r) => r.fullName} />
        </div>
      </section>

      <section>
        <SectionTitle
          title="Governança científica e restrições operacionais"
          description="Regras ativas para evitar mistura de dados sintéticos, vazamento de dados pessoais ou alterações no modelo."
        />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {GOVERNANCE_RULES.map((rule) => (
            <div key={rule.id} className="border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
              <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[var(--ink-subtle)]">
                Política ativa
              </div>
              <h3 className="text-sm font-medium text-[var(--ink)]">{rule.title}</h3>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{rule.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle
          title="Diretórios declarados no Google Drive (PoC 0.1)"
          right={<ProvenanceBadge status="planned" />}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <MetricCard label="Raiz declarada para artefatos da PoC" data={plannedStorage.pocRoot} />
          <MetricCard label="Raiz declarada para execução (RUN_NAME)" data={plannedStorage.runRoot} />
        </div>
      </section>

      <section>
        <SectionTitle title="Verificações do módulo CORTEX" />
        <div className="space-y-2.5">
          {checks.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </div>
      </section>
    </div>
  );
}
