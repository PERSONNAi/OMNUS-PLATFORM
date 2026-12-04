import { useState, type ReactNode } from "react";
import { NavLink } from "react-router";
import {
  CerebellumGlyph,
  CortexGlyph,
  HippocampusGlyph,
  OmnusMark,
  PrefrontalGlyph,
  ThalamusGlyph,
} from "../../design/Glyphs";
import { usePlatformStore } from "../../core/store/platformStore";
import { ImportDrawer } from "../import/ImportDrawer";

const NAV_ITEMS = [
  { to: "/cortex", index: "01", code: "CORTEX", subtitle: "Infraestrutura & Governança", Glyph: CortexGlyph },
  { to: "/thalamus", index: "02", code: "THALAMUS", subtitle: "Fontes & Aquisição", Glyph: ThalamusGlyph },
  { to: "/hippocampus", index: "03", code: "HIPPOCAMPUS", subtitle: "Datasets & Rastreabilidade", Glyph: HippocampusGlyph },
  { to: "/cerebellum", index: "04", code: "CEREBELLUM", subtitle: "Arquitetura & Treinamento", Glyph: CerebellumGlyph },
  { to: "/prefrontal", index: "05", code: "PREFRONTAL", subtitle: "Validação & Relatórios", Glyph: PrefrontalGlyph },
];

export function Shell({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const artifactsCount = usePlatformStore((s) => s.artifacts.length);
  const setDrawerOpen = usePlatformStore((s) => s.setDrawerOpen);
  const theme = usePlatformStore((s) => s.theme);
  const toggleTheme = usePlatformStore((s) => s.toggleTheme);

  const navContent = (
    <nav aria-label="Módulos da plataforma" className="space-y-1">
      {NAV_ITEMS.map(({ to, index, code, subtitle, Glyph }) => (
        <NavLink
          key={to}
          to={to}
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `group flex items-start gap-3 px-3.5 py-3 border transition-colors ${
              isActive
                ? "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--ink)]"
                : "border-transparent text-[var(--ink-muted)] hover:border-[var(--border)] hover:text-[var(--ink)]"
            }`
          }
        >
          <Glyph className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="font-mono-tech text-[11px] tracking-[0.14em] flex items-center gap-2">
              <span className="text-[var(--ink-subtle)]">{index}</span>
              <span className="font-medium text-[var(--ink)]">{code}</span>
            </div>
            <div className="text-xs text-[var(--ink-muted)] truncate mt-0.5">{subtitle}</div>
          </div>
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)] bg-tech-grid">
      {/* Barra superior */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden border border-[var(--border)] px-2.5 py-1 font-mono-tech text-xs cursor-pointer"
              aria-label="Alternar menu"
            >
              {mobileMenuOpen ? "✕" : "☰"}
            </button>
            <div className="flex items-center gap-2.5">
              <OmnusMark className="w-6 h-6" />
              <div>
                <div className="font-mono-tech text-xs tracking-[0.2em] font-medium">OMNUS</div>
                <div className="text-[10px] tracking-[0.12em] uppercase text-[var(--ink-subtle)] hidden sm:block">
                  QUINTAESSÊNCIA · v0.1
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline-block font-mono-tech text-[11px] text-[var(--ink-subtle)] border border-[var(--border)] px-2.5 py-1">
              Processamento local
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="border border-[var(--border)] px-3 py-1.5 font-mono-tech text-[11px] uppercase tracking-wider text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              {theme === "dark" ? "Modo claro" : "Modo escuro"}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="border border-[var(--border-strong)] bg-[var(--accent-bg)] text-[var(--accent-ink)] px-3 py-1.5 font-mono-tech text-[11px] uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer"
            >
              Importar ({artifactsCount})
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[var(--border)] bg-[var(--bg)] px-4 py-3">{navContent}</div>
        )}
      </header>

      {/* Corpo principal */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
        <aside className="hidden lg:flex flex-col justify-between w-68 shrink-0 border-r border-[var(--border)] bg-[var(--bg)]/85 p-5">
          <div className="space-y-6">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[var(--ink-subtle)] mb-3 px-1">
                Arquitetura modular
              </div>
              {navContent}
            </div>

            <div className="border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2 text-[11px]">
              <div className="font-mono-tech uppercase tracking-wider text-[var(--ink-subtle)]">Legenda de proveniência</div>
              <div className="flex items-center justify-between text-[var(--ink)]">
                <span>■ Medido</span>
                <span className="font-mono-tech text-[10px] text-[var(--ink-subtle)]">borda sólida</span>
              </div>
              <div className="flex items-center justify-between text-[var(--ink-muted)]">
                <span>□ Planejado</span>
                <span className="font-mono-tech text-[10px] text-[var(--ink-subtle)]">tracejada</span>
              </div>
              <div className="flex items-center justify-between text-[var(--ink)]">
                <span>∑ Calculado</span>
                <span className="font-mono-tech text-[10px] text-[var(--ink-subtle)]">pontilhada</span>
              </div>
              <div className="flex items-center justify-between text-[var(--ink-subtle)]">
                <span>— Ausente</span>
                <span className="font-mono-tech text-[10px]">sem dados</span>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[var(--ink-subtle)] font-mono-tech pt-6 border-t border-[var(--border)]">
            PoC 0.1 · Somente leitura do LAB
          </div>
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-8 lg:px-10 py-8">{children}</main>
      </div>

      {/* Rodapé institucional */}
      <footer className="border-t border-[var(--border)] bg-[var(--bg)]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[var(--ink-subtle)]">
          <span>
            OMNUS v0.1 · Equipe acadêmica QUINTAESSÊNCIA · Ferramenta de pesquisa científica. Não realiza diagnóstico nem prescrição médica.
          </span>
          <span className="font-mono-tech">Nenhum dado é enviado a servidores externos.</span>
        </div>
      </footer>

      <ImportDrawer />
    </div>
  );
}
