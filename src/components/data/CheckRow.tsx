import type { CheckSeverity, IntegrityCheck } from "../../core/checks/integrity";

const MARK: Record<CheckSeverity, { glyph: string; label: string; style: string }> = {
  ok: { glyph: "✓", label: "Conforme", style: "border-[var(--border-strong)] bg-[var(--accent-bg)] text-[var(--accent-ink)]" },
  aviso: { glyph: "△", label: "Aviso", style: "border-[var(--border-strong)] bg-transparent text-[var(--ink)]" },
  critico: { glyph: "✕", label: "Crítico", style: "border-[var(--border-strong)] border-2 bg-[var(--surface-2)] text-[var(--ink)] font-semibold" },
  pendente: { glyph: "○", label: "Pendente", style: "border-dashed border-[var(--border)] text-[var(--ink-subtle)]" },
};

const BASIS_LABEL: Record<IntegrityCheck["basis"], string> = {
  planned: "Planejado",
  measured: "Medido",
  cross: "Cruzado",
};

export function CheckRow({ check }: { check: IntegrityCheck }) {
  const m = MARK[check.severity];
  return (
    <div className="border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-col sm:flex-row sm:items-start gap-3">
      <div className="flex items-center gap-2 shrink-0 sm:w-44">
        <span className={`inline-flex items-center justify-center w-6 h-6 border font-mono-tech text-xs ${m.style}`} aria-hidden="true">
          {m.glyph}
        </span>
        <div className="flex flex-col">
          <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink)]">{m.label}</span>
          <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-subtle)]">
            {check.module} · {BASIS_LABEL[check.basis]}
          </span>
        </div>
      </div>
      <div className="space-y-1">
        <div className="text-sm font-medium text-[var(--ink)]">{check.title}</div>
        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{check.detail}</p>
      </div>
    </div>
  );
}
