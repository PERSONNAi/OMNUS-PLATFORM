import { CheckRow } from "../../components/data/CheckRow";
import { DataTable, type Column } from "../../components/data/DataTable";
import { EmptyState } from "../../components/data/EmptyState";
import { MetricCard } from "../../components/data/MetricCard";
import { ProvenanceBadge } from "../../components/data/ProvenanceBadge";
import { ModuleHeader, SectionTitle } from "../../components/layout/ModuleHeader";
import { runIntegrityChecks } from "../../core/checks/integrity";
import {
  buildAuditReport,
  downloadTextFile,
  formatAuditReportMarkdown,
  VALIDATION_CHECKLIST_ITEMS,
} from "../../core/export/report";
import { ARTIFACT_INFO, type ArtifactKind } from "../../core/importers/types";
import { absent, measured } from "../../core/provenance/types";
import type { EvaluationRow } from "../../core/schemas/artifacts";
import { getLatestArtifact, usePlatformStore } from "../../core/store/platformStore";
import { PrefrontalGlyph } from "../../design/Glyphs";

const EVAL_COLS: Column<EvaluationRow>[] = [
  { key: "bench", header: "Benchmark", render: (r) => <span className="font-mono-tech text-xs font-medium">{r.benchmark}</span> },
  { key: "metric", header: "Métrica", render: (r) => <span className="font-mono-tech text-xs">{r.metric}</span> },
  { key: "val", header: "Valor medido", align: "right", render: (r) => r.value.toLocaleString("pt-BR", { maximumFractionDigits: 4 }) },
  { key: "split", header: "Divisão / Passo", render: (r) => <span className="font-mono-tech text-xs text-[var(--ink-muted)]">{[r.split, r.step !== undefined ? `step ${r.step}` : null].filter(Boolean).join(" · ") || "—"}</span> },
  { key: "notes", header: "Observações", render: (r) => <span className="text-xs text-[var(--ink-muted)]">{r.notes ?? "—"}</span> },
];

export function PrefrontalPage() {
  const artifacts = usePlatformStore((s) => s.artifacts);
  const checklist = usePlatformStore((s) => s.checklist);
  const checklistNotes = usePlatformStore((s) => s.checklistNotes);
  const toggleChecklist = usePlatformStore((s) => s.toggleChecklist);
  const setChecklistNote = usePlatformStore((s) => s.setChecklistNote);

  const checks = runIntegrityChecks(artifacts);
  const evaluation = getLatestArtifact(artifacts, "evaluation");

  const summary = {
    ok: checks.filter((c) => c.severity === "ok").length,
    aviso: checks.filter((c) => c.severity === "aviso").length,
    critico: checks.filter((c) => c.severity === "critico").length,
    pendente: checks.filter((c) => c.severity === "pendente").length,
  };

  const checkedCount = VALIDATION_CHECKLIST_ITEMS.filter((i) => checklist[i.id]).length;

  function handleExportMarkdown() {
    const report = buildAuditReport({ artifacts, checklist, checklistNotes });
    const md = formatAuditReportMarkdown(report);
    downloadTextFile(`omnus-auditoria-${new Date().toISOString().slice(0, 10)}.md`, md, "text/markdown;charset=utf-8");
  }

  function handleExportJson() {
    const report = buildAuditReport({ artifacts, checklist, checklistNotes });
    downloadTextFile(
      `omnus-auditoria-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(report, null, 2),
      "application/json;charset=utf-8",
    );
  }

  return (
    <div className="space-y-10">
      <ModuleHeader
        index="05"
        code="PREFRONTAL"
        title="Integração, Avaliação e Validação Científica"
        subtitle="Consolidação de proveniência, resultados experimentais importados, checklist de governança e exportação de relatório auditável."
        glyph={<PrefrontalGlyph className="w-5 h-5" />}
      />

      <section>
        <SectionTitle
          title="Painel consolidado"
          right={
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="border border-[var(--border-strong)] bg-[var(--accent-bg)] text-[var(--accent-ink)] px-3 py-1.5 font-mono-tech text-[11px] uppercase tracking-wider hover:opacity-90 cursor-pointer"
              >
                Exportar Markdown (.md)
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="border border-[var(--border-strong)] px-3 py-1.5 font-mono-tech text-[11px] uppercase tracking-wider text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
              >
                Exportar JSON (.json)
              </button>
            </div>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Artefatos medidos"
            data={
              artifacts.length > 0
                ? measured(artifacts.length, { label: "Sessão local", ref: "IndexedDB" })
                : absent("Nenhum artefato importado")
            }
          />
          <MetricCard
            label="Verificações conformes"
            data={measured(`${summary.ok} / ${checks.length}`, { label: "Motor de integridade", ref: "src/core/checks" })}
          />
          <MetricCard
            label="Avisos / Críticos"
            data={measured(`${summary.aviso} aviso(s) · ${summary.critico} crítico(s)`, { label: "Motor de integridade" })}
          />
          <MetricCard
            label="Checklist validado"
            data={measured(`${checkedCount} / ${VALIDATION_CHECKLIST_ITEMS.length}`, { label: "Revisão da equipe" })}
          />
        </div>
      </section>

      <section>
        <SectionTitle
          title="Matriz de cobertura de artefatos"
          description="Visão rápida do que já possui evidência local (Medido) versus o que ainda aguarda importação (Ausente)."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(Object.keys(ARTIFACT_INFO) as ArtifactKind[]).map((kind) => {
            const info = ARTIFACT_INFO[kind];
            const found = artifacts.filter((a) => a.kind === kind);
            const has = found.length > 0;
            return (
              <div
                key={kind}
                className={`border p-3.5 bg-[var(--surface)] space-y-2 ${has ? "prov-measured" : "prov-absent"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-subtle)]">
                    {info.module}
                  </span>
                  <ProvenanceBadge status={has ? "measured" : "absent"} compact />
                </div>
                <div className="text-xs font-medium text-[var(--ink)]">{info.label}</div>
                <div className="font-mono-tech text-[11px] text-[var(--ink-muted)] truncate">
                  {has ? found.map((f) => f.fileName).join(", ") : info.file}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle
          title="Avaliações em benchmarks"
          description="Resultados exclusivamente medidos (ex.: Revalida, ENARE, PubMedQA após descontaminação)."
        />
        {evaluation ? (
          <DataTable columns={EVAL_COLS} rows={evaluation.data} rowKey={(r, i) => `${r.benchmark}-${r.metric}-${i}`} />
        ) : (
          <EmptyState
            title="Nenhum resultado de benchmark importado"
            description="A plataforma nunca fabrica notas de avaliação. Importe um arquivo CSV ou JSON com as colunas benchmark, metric e value quando as avaliações forem executadas."
            expectedFile="evaluation.csv ou evaluation.json"
          />
        )}
      </section>

      <section>
        <SectionTitle
          title="Checklist de validação científica"
          description="Todos os itens iniciam desmarcados. A marcação e as notas são salvas localmente no navegador."
        />
        <div className="border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--surface)]">
          {VALIDATION_CHECKLIST_ITEMS.map((item) => {
            const checked = Boolean(checklist[item.id]);
            return (
              <div key={item.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleChecklist(item.id)}
                    className="mt-0.5 w-4 h-4 accent-[var(--ink)] cursor-pointer"
                  />
                  <div>
                    <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-subtle)]">
                      {item.group}
                    </div>
                    <div className="text-sm text-[var(--ink)]">{item.label}</div>
                  </div>
                </label>

                <input
                  type="text"
                  value={checklistNotes[item.id] ?? ""}
                  onChange={(e) => setChecklistNote(item.id, e.target.value)}
                  placeholder="Nota / referência (opcional)..."
                  className="border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--border-strong)] md:w-72"
                />
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle title="Todas as verificações de integridade" />
        <div className="space-y-2.5">
          {checks.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </div>
      </section>
    </div>
  );
}
