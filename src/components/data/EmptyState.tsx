import { usePlatformStore } from "../../core/store/platformStore";

export function EmptyState({
  title,
  description,
  expectedFile,
  showImportButton = true,
}: {
  title: string;
  description: string;
  expectedFile?: string;
  showImportButton?: boolean;
}) {
  const setDrawerOpen = usePlatformStore((s) => s.setDrawerOpen);

  return (
    <div className="border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-subtle)]">
          <span aria-hidden="true">—</span>
          <span>Estado vazio · Ausência de dados medidos</span>
        </div>
        <h3 className="font-serif-editorial text-lg text-[var(--ink)]">{title}</h3>
        <p className="text-sm text-[var(--ink-muted)] leading-relaxed">{description}</p>
        {expectedFile && (
          <p className="font-mono-tech text-xs text-[var(--ink-subtle)] pt-1">
            Artefato esperado: <span className="text-[var(--ink)]">{expectedFile}</span>
          </p>
        )}
      </div>

      {showImportButton && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="shrink-0 border border-[var(--border-strong)] px-3.5 py-2 text-xs font-mono-tech uppercase tracking-wider text-[var(--ink)] hover:bg-[var(--accent-bg)] hover:text-[var(--accent-ink)] transition-colors cursor-pointer"
        >
          Importar arquivo
        </button>
      )}
    </div>
  );
}
