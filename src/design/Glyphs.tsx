import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function OmnusMark({ className = "w-6 h-6", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={1.25} className={className} {...props}>
      <circle cx="16" cy="16" r="11" />
      <circle cx="16" cy="16" r="4.5" />
      <line x1="16" y1="2" x2="16" y2="30" />
    </svg>
  );
}

/** 01 CORTEX — Círculo concêntrico + eixos ortogonais (infraestrutura e governança). */
export function CortexGlyph({ className = "w-5 h-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} className={className} {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
      <line x1="12" y1="1.5" x2="12" y2="6" />
      <line x1="12" y1="18" x2="12" y2="22.5" />
      <line x1="1.5" y1="12" x2="6" y2="12" />
      <line x1="18" y1="12" x2="22.5" y2="12" />
    </svg>
  );
}

/** 02 THALAMUS — Triângulo inscrito com vetor de entrada (descoberta e roteamento de fontes). */
export function ThalamusGlyph({ className = "w-5 h-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} className={className} {...props}>
      <polygon points="12,3 21,19 3,19" />
      <circle cx="12" cy="14" r="2" />
      <line x1="12" y1="3" x2="12" y2="12" />
    </svg>
  );
}

/** 03 HIPPOCAMPUS — Quadrado dividido com registro em camadas (linhagem e rastreabilidade). */
export function HippocampusGlyph({ className = "w-5 h-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} className={className} {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" />
      <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" />
      <line x1="3.5" y1="14.5" x2="20.5" y2="14.5" />
      <line x1="10" y1="9.5" x2="10" y2="20.5" />
    </svg>
  );
}

/** 04 CEREBELLUM — Hexágono com nós internos (arquitetura e monitoramento). */
export function CerebellumGlyph({ className = "w-5 h-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} className={className} {...props}>
      <polygon points="12,2.5 20,7.25 20,16.75 12,21.5 4,16.75 4,7.25" />
      <line x1="4" y1="7.25" x2="20" y2="16.75" />
      <line x1="20" y1="7.25" x2="4" y2="16.75" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  );
}

/** 05 PREFRONTAL — Losango duplo (integração, validação e síntese). */
export function PrefrontalGlyph({ className = "w-5 h-5", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} className={className} {...props}>
      <polygon points="12,2 22,12 12,22 2,12" />
      <polygon points="12,7 17,12 12,17 7,12" />
    </svg>
  );
}
