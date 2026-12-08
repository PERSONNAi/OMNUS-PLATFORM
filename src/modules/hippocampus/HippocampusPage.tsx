import { useMemo } from "react";
import { LineageDiagram } from "../../components/charts/LineageDiagram";
import { CheckRow } from "../../components/data/CheckRow";
import { DataTable, type Column } from "../../components/data/DataTable";
import { EmptyState } from "../../components/data/EmptyState";
import { MetricCard } from "../../components/data/MetricCard";
import { ProvenanceBadge } from "../../components/data/ProvenanceBadge";
import { ModuleHeader, SectionTitle } from "../../components/layout/ModuleHeader";
import { runIntegrityChecks } from "../../core/checks/integrity";
import { derived, measured } from "../../core/provenance/types";
import type { CorpusSampleRow } from "../../core/schemas/artifacts";
import { getLatestArtifact, usePlatformStore } from "../../core/store/platformStore";
import { HippocampusGlyph } from "../../design/Glyphs";
import {
  PLANNED_DOMAIN_ADJUSTMENTS,
  PLANNED_PIPELINE_STAGES,
  type DomainFilterAdjustment,
  type PipelineStageSpec,
} from "../../registry/planned/health-corpus";
import { plannedData } from "../../registry/planned/poc-0.1";

const STAGE_COLS: Column<PipelineStageSpec>[] = [
  { key: "step", header: "#", render: (r) => <span className="font-mono-tech text-xs">0{r.step}</span> },
  { key: "name", header: "Etapa", render: (r) => <span className="font-medium text-xs">{r.name}</span> },
  { key: "desc", header: "Especificação planejada", render: (r) => <span className="text-xs text-[var(--ink-muted)]">{r.description}</span> },
];

const ADJ_COLS: Column<DomainFilterAdjustment>[] = [
  { key: "rule", header: "Regra", render: (r) => <span className="font-mono-tech text-xs">{r.rule}</span> },
  { key: "std", header: "Comportamento padrão", render: (r) => <span className="text-xs text-[var(--ink-muted)]">{r.standardBehavior}</span> },
  { key: "adj", header: "Ajuste para Saúde PT-BR", render: (r) => <span className="text-xs">{r.healthAdjustment}</span> },
];

const SAMPLE_COLS: Column<CorpusSampleRow>[] = [
  {
    key: "id",
    header: "Documento",
    render: (r) => (
      <div className="space-y-0.5">
        <div className="font-mono-tech text-[11px]">{r.id}</div>
        <div className="text-[11px] text-[var(--ink-subtle)]">
          {r.source} · {r.license} · {r.docSubtype ?? r.domainType}
        </div>
      </div>
    ),
  },
  {
    key: "meta",
    header: "Metadados clínicos",
    render: (r) => (
      <div className="text-[11px] space-y-0.5 font-mono-tech">
        <div>CID: {r.cidCodes.length > 0 ? r.cidCodes.join(", ") : "—"}</div>
        <div className="text-[var(--ink-muted)]">
          DCB: {r.activeIngredients.length > 0 ? r.activeIngredients.join(", ") : "—"}
        </div>
        <div className="text-[var(--ink-subtle)]">
          Seções: {r.clinicalSections.length} · Tokens: {r.nTokens ?? "—"}
        </div>
      </div>
    ),
  },
  {
    key: "snippet",
    header: "Trecho normalizado",
    render: (r) => <p className="text-xs text-[var(--ink-muted)] max-w-md leading-relaxed">{r.snippet}</p>,
  },
];

export function HippocampusPage() {
  const artifacts = usePlatformStore((s) => s.artifacts);
  const manifest = getLatestArtifact(artifacts, "data_manifest");
  const trainMeta = getLatestArtifact(artifacts, "token_meta_train");
  const valMeta = getLatestArtifact(artifacts, "token_meta_val");
  const evaluation = getLatestArtifact(artifacts, "evaluation");
  const corpusFiles = artifacts.filter((a) => a.kind === "corpus_documents");
  const checks = runIntegrityChecks(artifacts).filter((c) => c.module === "HIPPOCAMPUS");

  const trainSrc = trainMeta ? { label: trainMeta.fileName, ref: trainMeta.importedAt } : undefined;
  const valSrc = valMeta ? { label: valMeta.fileName, ref: valMeta.importedAt } : undefined;

  const corpusRows = useMemo(() => corpusFiles.flatMap((f) => f.data.sampleRows).slice(0, 25), [corpusFiles]);
  const corpusStats = useMemo(() => {
    if (corpusFiles.length === 0) return null;
    let totalDocs = 0;
    let cidMax = 0;
    let dcbMax = 0;
    const medScores: number[] = [];
    const qualScores: number[] = [];
    for (const f of corpusFiles) {
      totalDocs += f.data.totalDocuments;
      cidMax += f.data.uniqueCidCodesCount;
      dcbMax += f.data.uniqueActiveIngredientsCount;
      if (f.data.avgMedicalDensityScore !== null) medScores.push(f.data.avgMedicalDensityScore);
      if (f.data.avgQualityScore !== null) qualScores.push(f.data.avgQualityScore);
    }
    const avg = (xs: number[]) => (xs.length > 0 ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)) : null);
    return {
      totalDocs,
      cidCount: cidMax,
      dcbCount: dcbMax,
      avgMedical: avg(medScores),
      avgQuality: avg(qualScores),
      sourceRef: { label: `${corpusFiles.length} arquivo(s) JSONL`, ref: corpusFiles[0]!.fileName },
    };
  }, [corpusFiles]);

  return (
    <div className="space-y-10">
      <ModuleHeader
        index="03"
        code="HIPPOCAMPUS"
        title="Engenharia, Qualidade e Rastreabilidade dos Datasets"
        subtitle="Linhagem de processamento, controle criptográfico de shards binários (SHA-256) e cobertura clínica das amostras."
        glyph={<HippocampusGlyph className="w-5 h-5" />}
      />

      <section>
        <SectionTitle
          title="Linhagem e estágios de armazenamento"
          description="Transição entre estágios planejados no Drive e evidências reais importadas."
        />
        <LineageDiagram
          hasManifest={Boolean(manifest)}
          hasCorpusSample={corpusFiles.length > 0}
          hasTokenMeta={Boolean(trainMeta || valMeta)}
          hasEvaluation={Boolean(evaluation)}
        />
      </section>

      <section>
        <SectionTitle
          title="Rastreabilidade dos shards tokenizados"
          description="Metadados gerados por prepare_tokens() no OMNUS-LAB. Os binários (.bin) nunca são enviados ao navegador ou Git."
        />
        {trainMeta || valMeta ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Tokens gravados (treino)"
              data={
                trainMeta
                  ? measured(trainMeta.data.tokens, trainSrc!, { unit: "tokens" })
                  : { value: null, status: "absent", note: "train_meta.json não importado." }
              }
            />
            <MetricCard
              label="Tamanho esperado train.bin"
              data={
                trainMeta
                  ? derived(
                      Number(((trainMeta.data.tokens * 2) / (1024 * 1024)).toFixed(2)),
                      "(tokens × 2 bytes uint16) / 1024²",
                      trainSrc!,
                      { unit: "MiB" },
                    )
                  : { value: null, status: "absent" }
              }
            />
            <MetricCard
              label="Tokens gravados (validação)"
              data={
                valMeta
                  ? measured(valMeta.data.tokens, valSrc!, { unit: "tokens" })
                  : { value: null, status: "absent", note: "val_meta.json não importado." }
              }
            />
            <MetricCard
              label="SHA-256 train.bin"
              data={
                trainMeta
                  ? measured(trainMeta.data.sha256, trainSrc!)
                  : { value: null, status: "absent" }
              }
            />
          </div>
        ) : (
          <EmptyState
            title="Metadados de shards não importados"
            description="Importe train_meta.json e val_meta.json para auditar o total exato de tokens empacotados e verificar a correspondência dos hashes SHA-256."
            expectedFile="train_meta.json, val_meta.json"
          />
        )}
      </section>

      <section>
        <SectionTitle
          title="Inspeção de documentos clínicos (JSONL)"
          description="Amostras reais no formato schemas/schema_documento.json."
        />
        {corpusStats ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard label="Documentos analisados" data={measured(corpusStats.totalDocs, corpusStats.sourceRef)} />
              <MetricCard label="Códigos CID distintos" data={measured(corpusStats.cidCount, corpusStats.sourceRef)} />
              <MetricCard label="Princípios ativos (DCB)" data={measured(corpusStats.dcbCount, corpusStats.sourceRef)} />
              <MetricCard
                label="Densidade médica média"
                data={
                  corpusStats.avgMedical !== null
                    ? measured(corpusStats.avgMedical, corpusStats.sourceRef, { unit: "/ 5,0" })
                    : { value: null, status: "absent" }
                }
              />
            </div>
            <DataTable columns={SAMPLE_COLS} rows={corpusRows} rowKey={(r) => r.id} />
          </div>
        ) : (
          <EmptyState
            title="Nenhum lote JSONL inspecionado"
            description="Você pode importar schemas/exemplo_documento_saude.jsonl (presente no repositório) ou amostras reais de 01_extraido / 03_curado."
            expectedFile="*.jsonl"
          />
        )}
      </section>

      <section>
        <SectionTitle
          title="Filtros declarados na PoC 0.1"
          right={<ProvenanceBadge status="planned" />}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard label="Comprimento mínimo" data={plannedData.filters.minChars} />
          <MetricCard label="Comprimento máximo" data={plannedData.filters.maxChars} />
          <MetricCard label="Normalização e deduplicação" data={plannedData.filters.dedup} />
          <MetricCard label="Divisão determinística de validação" data={plannedData.filters.valSplit} />
        </div>
      </section>

      <section>
        <SectionTitle
          title="Pipeline de 9 etapas e ajustes para texto médico"
          description="Especificação planejada em DATASHEET.md e INVENTARIO_FONTES.md."
          right={<ProvenanceBadge status="planned" />}
        />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <DataTable columns={STAGE_COLS} rows={PLANNED_PIPELINE_STAGES.value ?? []} rowKey={(r) => String(r.step)} />
          <DataTable columns={ADJ_COLS} rows={PLANNED_DOMAIN_ADJUSTMENTS.value ?? []} rowKey={(r) => r.rule} />
        </div>
      </section>

      <section>
        <SectionTitle title="Verificações do módulo HIPPOCAMPUS" />
        <div className="space-y-2.5">
          {checks.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </div>
      </section>
    </div>
  );
}
