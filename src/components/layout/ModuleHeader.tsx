import type { ReactNode } from "react";

export function ModuleHeader({
  index,
  code,
  title,
  subtitle,
  glyph,
}: {
  index: string;
  code: string;
  title: string;
  subtitle: string;
  glyph: ReactNode;
}) {
  return (
    <header className="border-b border-[var(--border-strong)] pb-6 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div className="space-y-2">
        <div className="flex items-center gap-2.5 font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[var(--ink-muted)]">
          <span className="inline-flex items-center justify-center text-[var(--ink)]">{glyph}</span>
          <span>Módulo {index}</span>
          <span>/</span>
          <span>{code}</span>
        </div>
        <h1 className="font-serif-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[var(--ink)]">
          {title}
        </h1>
        <p className="text-sm text-[var(--ink-muted)] max-w-3xl leading-relaxed">{subtitle}</p>
      </div>
    </header>
  );
}

export function SectionTitle({
  title,
  description,
  right,
}: {
  title: string;
  description?: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[var(--border)] pb-2.5 mb-4">
      <div>
        <h2 className="font-serif-editorial text-xl text-[var(--ink)]">{title}</h2>
        {description && <p className="text-xs text-[var(--ink-muted)] mt-0.5">{description}</p>}
      </div>
      {right}
    </div>
  );
}
