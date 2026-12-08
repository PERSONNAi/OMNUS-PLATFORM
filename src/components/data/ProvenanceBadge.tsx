import { STATUS_DESCRIPTION, STATUS_LABEL, type Status } from "../../core/provenance/types";

const SYMBOL: Record<Status, string> = {
  measured: "■",
  planned: "□",
  derived: "∑",
  absent: "—",
};

const BORDER_CLASS: Record<Status, string> = {
  measured: "prov-measured bg-[var(--accent-bg)] text-[var(--accent-ink)]",
  planned: "prov-planned bg-transparent text-[var(--ink-muted)]",
  derived: "prov-derived bg-[var(--surface-2)] text-[var(--ink)]",
  absent: "prov-absent bg-transparent text-[var(--ink-subtle)]",
};

export function ProvenanceBadge({ status, compact = false }: { status: Status; compact?: boolean }) {
  return (
    <span
      title={STATUS_DESCRIPTION[status]}
      className={`inline-flex items-center gap-1.5 border px-1.5 py-0.5 font-mono-tech text-[10px] uppercase tracking-wider ${BORDER_CLASS[status]}`}
    >
      <span aria-hidden="true">{SYMBOL[status]}</span>
      {!compact && <span>{STATUS_LABEL[status]}</span>}
    </span>
  );
}
