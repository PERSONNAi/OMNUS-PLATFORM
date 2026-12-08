import { useMemo, useState } from "react";
import type { MetricsTable } from "../../core/schemas/artifacts";

export function LineChart({ table }: { table: MetricsTable }) {
  const metricCols = useMemo(() => table.columns.filter((c) => c !== "step"), [table.columns]);
  const [selectedCol, setSelectedCol] = useState<string>(() => metricCols[0] ?? "step");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activeCol = metricCols.includes(selectedCol) ? selectedCol : metricCols[0];
  const points = useMemo(() => {
    if (!activeCol) return [];
    return table.rows
      .filter((r) => typeof r[activeCol] === "number" && Number.isFinite(r[activeCol]))
      .map((r) => ({ step: r.step!, value: r[activeCol]! }));
  }, [table.rows, activeCol]);

  if (!activeCol || points.length === 0) {
    return (
      <div className="border border-dashed border-[var(--border)] p-6 text-sm text-[var(--ink-muted)]">
        Nenhuma coluna numérica além de <span className="font-mono-tech">step</span> encontrada no arquivo importado.
      </div>
    );
  }

  const width = 760;
  const height = 280;
  const pad = { top: 20, right: 20, bottom: 36, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minX = points[0]!.step;
  const maxX = points[points.length - 1]!.step;
  const spanX = maxX - minX || 1;

  let minY = Math.min(...points.map((p) => p.value));
  let maxY = Math.max(...points.map((p) => p.value));
  if (minY === maxY) {
    minY -= 0.5;
    maxY += 0.5;
  } else {
    const margin = (maxY - minY) * 0.08;
    minY -= margin;
    maxY += margin;
  }
  const spanY = maxY - minY || 1;

  const toX = (s: number) => pad.left + ((s - minX) / spanX) * plotW;
  const toY = (v: number) => pad.top + (1 - (v - minY) / spanY) * plotH;

  const pathD = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${toX(p.step).toFixed(2)} ${toY(p.value).toFixed(2)}`)
    .join(" ");

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * spanY);
  const xTicks =
    points.length <= 1
      ? [minX]
      : [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(minX + t * spanX));

  const activePoint = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];

  return (
    <div className="border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {metricCols.map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => setSelectedCol(col)}
              className={`px-2.5 py-1 border font-mono-tech text-xs cursor-pointer transition-colors ${
                col === activeCol
                  ? "border-[var(--border-strong)] bg-[var(--accent-bg)] text-[var(--accent-ink)]"
                  : "border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--border-strong)]"
              }`}
            >
              {col}
            </button>
          ))}
        </div>

        {activePoint && (
          <div className="font-mono-tech text-xs text-[var(--ink)] flex items-center gap-3">
            <span className="text-[var(--ink-subtle)]">step {activePoint.step.toLocaleString("pt-BR")}</span>
            <span>
              {activeCol}: <strong>{activePoint.value.toLocaleString("pt-BR", { maximumFractionDigits: 6 })}</strong>
            </span>
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[520px] h-auto select-none text-[var(--ink)]"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Grade horizontal */}
          {yTicks.map((tick, i) => {
            const y = toY(tick);
            return (
              <g key={i}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray="2 3"
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill="var(--ink-subtle)"
                  className="font-mono-tech text-[10px]"
                >
                  {tick.toLocaleString("pt-BR", { maximumSignificantDigits: 4 })}
                </text>
              </g>
            );
          })}

          {/* Eixos */}
          <line x1={pad.left} y1={pad.top} x2={pad.left} y2={height - pad.bottom} stroke="var(--border-strong)" strokeWidth={1} />
          <line
            x1={pad.left}
            y1={height - pad.bottom}
            x2={width - pad.right}
            y2={height - pad.bottom}
            stroke="var(--border-strong)"
            strokeWidth={1}
          />

          {/* Ticks X */}
          {xTicks.map((tick, i) => {
            const x = toX(tick);
            return (
              <g key={i}>
                <line x1={x} y1={height - pad.bottom} x2={x} y2={height - pad.bottom + 4} stroke="var(--border-strong)" strokeWidth={1} />
                <text
                  x={x}
                  y={height - pad.bottom + 18}
                  textAnchor="middle"
                  fill="var(--ink-subtle)"
                  className="font-mono-tech text-[10px]"
                >
                  {tick.toLocaleString("pt-BR")}
                </text>
              </g>
            );
          })}

          {/* Série */}
          <path d={pathD} fill="none" stroke="var(--ink)" strokeWidth={1.5} />

          {/* Pontos e áreas de hover */}
          {points.map((p, idx) => {
            const cx = toX(p.step);
            const cy = toY(p.value);
            const isHovered = hoverIdx === idx;
            return (
              <g key={p.step}>
                {isHovered && (
                  <line
                    x1={cx}
                    y1={pad.top}
                    x2={cx}
                    y2={height - pad.bottom}
                    stroke="var(--ink-subtle)"
                    strokeDasharray="2 2"
                    strokeWidth={1}
                  />
                )}
                {(points.length <= 60 || isHovered) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 4 : 2}
                    fill={isHovered ? "var(--ink)" : "var(--bg)"}
                    stroke="var(--ink)"
                    strokeWidth={1.2}
                  />
                )}
                <rect
                  x={cx - plotW / (points.length * 2)}
                  y={pad.top}
                  width={Math.max(8, plotW / points.length)}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
