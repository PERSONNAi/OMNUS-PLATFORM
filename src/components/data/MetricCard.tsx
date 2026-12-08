import type { Value } from "../../core/provenance/types";
import { ProvenanceBadge } from "./ProvenanceBadge";

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return "Sem dados medidos";
  if (typeof val === "number") return val.toLocaleString("pt-BR");
  if (typeof val === "boolean") return val ? "Sim" : "Não";
  if (Array.isArray(val)) return val.join(", ");
  return String(val);
}

const CARD_BORDER = {
  measured: "prov-measured",
  planned: "prov-planned",
  derived: "prov-derived",
  absent: "prov-absent",
} as const;

export function MetricCard({
  label,
  data,
  monoValue = true,
}: {
  label: string;
  data: Value<unknown>;
  monoValue?: boolean;
}) {
  return (
    <div className={`border p-4 bg-[var(--surface)] flex flex-col justify-between gap-3 ${CARD_BORDER[data.status]}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)] leading-snug">{label}</span>
        <ProvenanceBadge status={data.status} />
      </div>

      <div>
        <div
          className={`${monoValue ? "font-mono-tech" : "font-serif-editorial"} ${
            data.status === "absent"
              ? "text-sm text-[var(--ink-subtle)] italic"
              : "text-xl font-medium text-[var(--ink)] break-words"
          }`}
        >
          {formatValue(data.value)}
          {data.value !== null && data.unit && (
            <span className="ml-1.5 text-xs font-normal text-[var(--ink-muted)]">{data.unit}</span>
          )}
        </div>

        {data.formula && (
          <div className="mt-1.5 font-mono-tech text-[11px] text-[var(--ink-muted)] border-t border-[var(--border)] pt-1.5">
            f = {data.formula}
          </div>
        )}

        {data.note && <p className="mt-1.5 text-xs text-[var(--ink-subtle)] leading-relaxed">{data.note}</p>}
      </div>

      {data.source && (
        <div className="text-[11px] text-[var(--ink-subtle)] border-t border-[var(--border)] pt-2 truncate" title={`${data.source.label}${data.source.ref ? ` · ${data.source.ref}` : ""}`}>
          Fonte: {data.source.label}
          {data.source.ref ? ` · ${data.source.ref}` : ""}
        </div>
      )}
    </div>
  );
}
