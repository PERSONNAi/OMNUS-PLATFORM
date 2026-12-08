import type { ReactNode } from "react";

export interface Column<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  caption?: string;
}) {
  return (
    <div className="border border-[var(--border)] bg-[var(--surface)] overflow-x-auto">
      <table className="w-full text-left border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-[var(--border-strong)] bg-[var(--surface-2)]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-3.5 py-2.5 text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ink-muted)] whitespace-nowrap ${
                  col.align === "right" ? "text-right" : "text-left"
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {rows.map((row, idx) => (
            <tr key={rowKey(row, idx)} className="hover:bg-[var(--surface-2)] transition-colors">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-3.5 py-2.5 align-top text-[var(--ink)] ${
                    col.align === "right" ? "text-right font-mono-tech" : ""
                  }`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
