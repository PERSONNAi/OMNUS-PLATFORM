import { useMemo, useState } from "react";
import { CheckRow } from "../../components/data/CheckRow";
import { DataTable, type Column } from "../../components/data/DataTable";
import { EmptyState } from "../../components/data/EmptyState";
import { MetricCard } from "../../components/data/MetricCard";
import { ProvenanceBadge } from "../../components/data/ProvenanceBadge";
import { ModuleHeader, SectionTitle } from "../../components/layout/ModuleHeader";
import { runIntegrityChecks } from "../../core/checks/integrity";
import { measured, preferMeasured } from "../../core/provenance/types";
import { getLatestArtifact, usePlatformStore } from "../../core/store/platformStore";
import { ThalamusGlyph } from "../../design/Glyphs";
import {
  PLANNED_CORPUS_SOURCES,
  type CorpusSourceSpec,
  type SourceAxis,
} from "../../registry/planned/health-corpus";
import { plannedData } from "../../registry/planned/poc-0.1";

const SOURCE_COLS: Column<CorpusSourceSpec>[] = [
  {
    key: "id",
    header: "Fonte",
    render: (r) => (
      <div>
        <div className="font-mono-tech text-xs font-medium">{r.id}</div>
        <div className="text-[11px] text-[var(--ink-subtle)]">{r.domainType}</div>
      </div>
    ),
  },
  { key: "inst", header: "Instituição / Base", render: (r) => <span className="text-xs">{r.institution}</span> },
  { key: "content", header: "Conteúdo e relações clínicas", render: (r) => <span className="text-xs text-[var(--ink-muted)]">{r.clinicalContent}</span> },
  {
    key: "license",
    header: "Licença e cuidado",
    render: (r) => (
      <div className="space-y-1 text-xs">
        <div className="font-mono-tech text-[11px]">{r.licensePolicy}</div>
        <div className="text-[var(--ink-subtle)]">{r.pipelineCare}</div>
        {r.requiresPerDocLicenseCheck && (
          <span className="inline-block border border-dashed border-[var(--border-strong)] px-1.5 py-0.5 font-mono-tech text-[10px]">
            Filtro por documento
          </span>
        )}
      </div>
    ),
  },
];

export function ThalamusPage() {
  const artifacts = usePlatformStore((s) => s.artifacts);
  const manifest = getLatestArtifact(artifacts, "data_manifest");
  const corpusFiles = artifacts.filter((a) => a.kind === "corpus_documents");
  const checks = runIntegrityChecks(artifacts).filter((c) => c.module === "THALAMUS");

  const [axisFilter, setAxisFilter] = useState<"all" | SourceAxis>("all");
  const [query, setQuery] = useState("");

  const sources = useMemo(() => {
    const list = PLANNED_CORPUS_SOURCES.value ?? [];
    const q = query.trim().toLowerCase();
    return list.filter((item) => {
      if (axisFilter !== "all" && item.axis !== axisFilter) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.institution.toLowerCase().includes(q) ||
        item.clinicalContent.toLowerCase().includes(q) ||
        item.licensePolicy.toLowerCase().includes(q)
      );
    });
  }, [axisFilter, query]);

  const mSrc = manifest ? { label: manifest.fileName, ref: manifest.importedAt } : undefined;

  const corpusAggregated = useMemo(() => {
    if (corpusFiles.length === 0) return null;
    const bySource: Record<string, number> = {};
    const byLicense: Record<string, number> = {};
    const byDomain: Record<string, number> = {};
    let total = 0;
    for (const f of corpusFiles) {
      total += f.data.totalDocuments;
      for (const [k, v] of Object.entries(f.data.bySource)) bySource[k] = (bySource[k] ?? 0) + v;
      for (const [k, v] of Object.entries(f.data.byLicense)) byLicense[k] = (byLicense[k] ?? 0) + v;
      for (const [k, v] of Object.entries(f.data.byDomainType)) byDomain[k] = (byDomain[k] ?? 0) + v;
    }
    return { total, bySource, byLicense, byDomain };
  }, [corpusFiles]);

  return (
    <div className="space-y-10">
      <ModuleHeader
        index="02"
        code="THALAMUS"
        title="Descoberta, Aquisição e Dimensionamento das Fontes"
        subtitle="Manifesto da PoC 0.1 (FineWeb-2) e inventário comercial auditável das fontes de saúde em português."
        glyph={<ThalamusGlyph className="w-5 h-5" />}
      />

      <section>
        <SectionTitle
          title="Configuração e manifesto da PoC 0.1"
          description="Quando data_manifest.json é importado, a plataforma sobrepõe os valores medidos e trava a revisão do dataset."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Dataset"
            data={preferMeasured(manifest ? measured(manifest.data.dataset, mSrc!) : undefined, plannedData.dataset)}
          />
          <MetricCard
            label="Subconjunto"
            data={preferMeasured(manifest ? measured(manifest.data.subset, mSrc!) : undefined, plannedData.subset)}
          />
          <MetricCard
            label="Tokens de treino (orçamento)"
            data={preferMeasured(
              manifest ? measured(manifest.data.train_tokens, mSrc!, { unit: "tokens" }) : undefined,
              plannedData.trainTokens,
            )}
          />
          <MetricCard
            label="Revisão travada (commit SHA)"
            data={
              manifest
                ? measured(manifest.data.revision, mSrc!)
                : { value: null, status: "absent", note: "Gerada via HfApi().dataset_info() ao rodar o manifesto." }
            }
          />
        </div>
        {!manifest && (
          <div className="mt-4">
            <EmptyState
              title="Manifesto do dataset ainda não importado"
              description="Os campos acima mostram apenas os valores planejados do notebook. Importe data_manifest.json para registrar a revisão real e os parâmetros congelados."
              expectedFile="data_manifest.json"
            />
          </div>
        )}
      </section>

      <section>
        <SectionTitle
          title="Distribuição das amostras importadas (JSONL)"
          description="Contagens medidas a partir de arquivos reais no padrão schemas/schema_documento.json."
        />
        {corpusAggregated ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">Por fonte</span>
                <ProvenanceBadge status="measured" compact />
              </div>
              <div className="space-y-1 text-xs">
                {Object.entries(corpusAggregated.bySource).map(([k, v]) => (
                  <div key={k} className="flex justify-between font-mono-tech">
                    <span>{k}</span>
                    <span>{v.toLocaleString("pt-BR")}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">Por licença</span>
                <ProvenanceBadge status="measured" compact />
              </div>
              <div className="space-y-1 text-xs">
                {Object.entries(corpusAggregated.byLicense).map(([k, v]) => (
                  <div key={k} className="flex justify-between font-mono-tech">
                    <span>{k}</span>
                    <span>{v.toLocaleString("pt-BR")}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">Por eixo da mistura</span>
                <ProvenanceBadge status="measured" compact />
              </div>
              <div className="space-y-1 text-xs">
                {Object.entries(corpusAggregated.byDomain).map(([k, v]) => (
                  <div key={k} className="flex justify-between font-mono-tech">
                    <span>{k}</span>
                    <span>{v.toLocaleString("pt-BR")}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            title="Nenhuma amostra JSONL do corpus importada"
            description="A proporção real por fonte, licença e eixo será computada quando arquivos JSONL extraídos forem importados localmente."
            expectedFile="*.jsonl (ex.: exemplo_documento_saude.jsonl)"
          />
        )}
      </section>

      <section>
        <SectionTitle
          title="Inventário planejado de fontes · Saúde PT-BR (1B)"
          description="Transcrito de INVENTARIO_FONTES.md. Fontes com cláusula NC/ND são bloqueadas pela política comercial."
          right={<ProvenanceBadge status="planned" />}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "all", label: "Todas (15)" },
              { id: "nucleo_saude", label: "Núcleo Saúde (7)" },
              { id: "base_linguistica", label: "Base Linguística e Raciocínio (8)" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAxisFilter(tab.id as "all" | SourceAxis)}
                className={`px-3 py-1.5 border font-mono-tech text-xs cursor-pointer ${
                  axisFilter === tab.id
                    ? "border-[var(--border-strong)] bg-[var(--accent-bg)] text-[var(--accent-ink)]"
                    : "border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--border-strong)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por fonte, licença ou conteúdo..."
            className="border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--border-strong)] sm:w-72"
          />
        </div>

        <DataTable columns={SOURCE_COLS} rows={sources} rowKey={(r) => r.id} />
      </section>

      <section>
        <SectionTitle title="Verificações do módulo THALAMUS" />
        <div className="space-y-2.5">
          {checks.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </div>
      </section>
    </div>
  );
}
