import { LineChart } from "../../components/charts/LineChart";
import { CheckRow } from "../../components/data/CheckRow";
import { DataTable, type Column } from "../../components/data/DataTable";
import { EmptyState } from "../../components/data/EmptyState";
import { MetricCard } from "../../components/data/MetricCard";
import { ProvenanceBadge } from "../../components/data/ProvenanceBadge";
import { ModuleHeader, SectionTitle } from "../../components/layout/ModuleHeader";
import { calculateTrainingBudget, calculateTransformerParams } from "../../core/calculations/model";
import { runIntegrityChecks } from "../../core/checks/integrity";
import { measured, preferMeasured, type Value } from "../../core/provenance/types";
import { getLatestArtifact, usePlatformStore } from "../../core/store/platformStore";
import { CerebellumGlyph } from "../../design/Glyphs";
import {
  architectureConfig,
  plannedArchitecture,
  plannedTokenizer,
  plannedTraining,
  trainingNumbers,
} from "../../registry/planned/poc-0.1";

interface ParamRow {
  component: string;
  perLayerOrScope: string;
  count: Value<number>;
}

const PARAM_COLS: Column<ParamRow>[] = [
  { key: "comp", header: "Componente", render: (r) => <span className="font-medium text-xs">{r.component}</span> },
  { key: "scope", header: "Escopo / Fórmula", render: (r) => <span className="font-mono-tech text-xs text-[var(--ink-muted)]">{r.perLayerOrScope}</span> },
  {
    key: "val",
    header: "Parâmetros",
    align: "right",
    render: (r) => (
      <span className="font-mono-tech text-xs">{r.count.value !== null ? r.count.value.toLocaleString("pt-BR") : "—"}</span>
    ),
  },
];

export function CerebellumPage() {
  const artifacts = usePlatformStore((s) => s.artifacts);
  const tokenizer = getLatestArtifact(artifacts, "tokenizer");
  const metrics = getLatestArtifact(artifacts, "training_metrics");
  const checks = runIntegrityChecks(artifacts).filter((c) => c.module === "CEREBELLUM");

  const params = calculateTransformerParams(architectureConfig);
  const totalParams = params.total.value ?? 0;
  const budget = calculateTrainingBudget(trainingNumbers, totalParams);

  const tokSrc = tokenizer ? { label: tokenizer.fileName, ref: tokenizer.importedAt } : undefined;

  const breakdownRows: ParamRow[] = [
    { component: "Token Embedding", perLayerOrScope: params.tokenEmbedding.formula ?? "", count: params.tokenEmbedding },
    {
      component: `Causal Self-Attention (×${architectureConfig.nLayer})`,
      perLayerOrScope: params.attentionPerLayer.formula ?? "",
      count: {
        ...params.attentionPerLayer,
        value: (params.attentionPerLayer.value ?? 0) * architectureConfig.nLayer,
      },
    },
    {
      component: `FFN SwiGLU (×${architectureConfig.nLayer})`,
      perLayerOrScope: params.swigluPerLayer.formula ?? "",
      count: {
        ...params.swigluPerLayer,
        value: (params.swigluPerLayer.value ?? 0) * architectureConfig.nLayer,
      },
    },
    {
      component: `RMSNorm camadas (×${architectureConfig.nLayer}) + final`,
      perLayerOrScope: `${params.normsPerLayer.formula ?? ""} × ${architectureConfig.nLayer} + ${architectureConfig.nEmbd}`,
      count: {
        ...params.normsPerLayer,
        value: (params.normsPerLayer.value ?? 0) * architectureConfig.nLayer + (params.finalNorm.value ?? 0),
      },
    },
    { component: "Cabeça de Linguagem (lm_head)", perLayerOrScope: params.lmHead.formula ?? "", count: params.lmHead },
    { component: "Total da Arquitetura", perLayerOrScope: "Soma exata verificada", count: params.total },
  ];

  const recentMetrics = metrics ? metrics.data.rows.slice(-10).reverse() : [];

  return (
    <div className="space-y-10">
      <ModuleHeader
        index="04"
        code="CEREBELLUM"
        title="Tokenização, Arquitetura e Monitoramento do Treinamento"
        subtitle="Leitura passiva de tokenizers BPE, decomposição exata da arquitetura TransformerLM e curvas de treinamento importadas. Nenhum treinamento é executado aqui."
        glyph={<CerebellumGlyph className="w-5 h-5" />}
      />

      <section>
        <SectionTitle
          title="Tokenizer BPE"
          description="Comparação entre especificação planejada e resumo extraído de tokenizer.json."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Tamanho do vocabulário"
            data={preferMeasured(
              tokenizer ? measured(tokenizer.data.vocabSize, tokSrc!, { unit: "tokens" }) : undefined,
              plannedTokenizer.vocabSize,
            )}
          />
          <MetricCard
            label="Tipo de modelo"
            data={preferMeasured(tokenizer ? measured(tokenizer.data.modelType, tokSrc!) : undefined, plannedTokenizer.type)}
          />
          <MetricCard
            label="Tokens especiais"
            data={
              tokenizer
                ? measured(
                    tokenizer.data.specialTokens.map((t) => `${t.content}(${t.id})`).join(" "),
                    tokSrc!,
                  )
                : plannedTokenizer.specialTokens
            }
          />
          <MetricCard
            label="Regras de merge / SHA-256"
            data={
              tokenizer
                ? measured(
                    tokenizer.data.mergesCount !== null
                      ? `${tokenizer.data.mergesCount.toLocaleString("pt-BR")} merges`
                      : tokenizer.fileSha256.slice(0, 16),
                    tokSrc!,
                  )
                : { value: null, status: "absent", note: "Importe tokenizer.json para medir merges e SHA-256." }
            }
          />
        </div>
      </section>

      <section>
        <SectionTitle
          title="Arquitetura TransformerLM (somente leitura)"
          description="Hiperparâmetros transcritos da PoC 0.1 e contagem determinística de parâmetros."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
          <MetricCard label="Parâmetros totais" data={params.total} />
          <MetricCard label="Camadas (n_layer)" data={plannedArchitecture.nLayer} />
          <MetricCard label="Dimensão interna / Cabeças" data={{ ...plannedArchitecture.nEmbd, value: `${architectureConfig.nEmbd} / ${architectureConfig.nHead} (${params.headDim.value}d)` }} />
          <MetricCard label="Codificação posicional" data={plannedArchitecture.positionalEncoding} />
        </div>

        <DataTable columns={PARAM_COLS} rows={breakdownRows} rowKey={(r) => r.component} />
      </section>

      <section>
        <SectionTitle
          title="Orçamento de treinamento planejado"
          description="Valores declarados no notebook (treinamento ainda não iniciado)."
          right={<ProvenanceBadge status="planned" />}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard label="Tokens por passo" data={budget.tokensPerStep} />
          <MetricCard label="Tokens totais (4.884 passos)" data={budget.totalPlannedTokens} />
          <MetricCard label="Épocas efetivas (sobre 20M)" data={budget.effectiveEpochs} />
          <MetricCard label="Cobertura do SCHEDULE_TOKENS" data={budget.scheduleCoveragePct} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          <MetricCard label="LR máximo / mínimo" data={{ ...plannedTraining.lrMax, value: `${plannedTraining.lrMax.value} → ${plannedTraining.lrMin.value}` }} />
          <MetricCard label="Warmup" data={plannedTraining.warmupSteps} />
          <MetricCard label="Estado declarado" data={plannedTraining.status} />
        </div>
      </section>

      <section>
        <SectionTitle
          title="Monitoramento de métricas (loss, LR, grad_norm)"
          description="Gráfico renderizado exclusivamente com registros reais importados em CSV ou JSON."
        />
        {metrics ? (
          <div className="space-y-4">
            <LineChart table={metrics.data} />
            <DataTable
              columns={metrics.data.columns.map((col) => ({
                key: col,
                header: col,
                align: "right" as const,
                render: (row: Record<string, number>) => {
                  const v = row[col];
                  return v !== undefined ? v.toLocaleString("pt-BR", { maximumFractionDigits: 6 }) : "—";
                },
              }))}
              rows={recentMetrics}
              rowKey={(r) => String(r.step)}
            />
          </div>
        ) : (
          <EmptyState
            title="Treinamento não iniciado · Sem métricas para plotar"
            description="Nenhum gráfico de exemplo ou curva sintética é exibido. Quando uma execução no OMNUS-LAB exportar métricas (com coluna step), importe o CSV/JSON aqui."
            expectedFile="metrics.csv ou metrics.json (exigido: coluna step)"
          />
        )}
      </section>

      <section>
        <SectionTitle title="Verificações de consistência · CEREBELLUM" />
        <div className="space-y-2.5">
          {checks.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </div>
      </section>
    </div>
  );
}
