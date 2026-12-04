/**
 * Proveniência: todo valor exibido pela plataforma carrega seu status e sua fonte.
 *
 * - planned  → parâmetro definido (ex.: no notebook), ainda não medido.
 * - measured → lido de um artefato gerado por uma execução real e importado pelo usuário.
 * - derived  → calculado por fórmula a partir de outros valores (a fórmula é sempre exibida).
 * - absent   → não há dado disponível.
 */
export type Status = "planned" | "measured" | "derived" | "absent";

export interface Source {
  /** Descrição curta e legível da origem. */
  label: string;
  /** Referência precisa: célula do notebook, nome do arquivo, campo JSON… */
  ref?: string;
}

export interface Value<T = unknown> {
  value: T | null;
  status: Status;
  source?: Source;
  unit?: string;
  /** Obrigatório para valores "derived". */
  formula?: string;
  note?: string;
}

export const STATUS_LABEL: Record<Status, string> = {
  planned: "Planejado",
  measured: "Medido",
  derived: "Calculado",
  absent: "Ausente",
};

export const STATUS_DESCRIPTION: Record<Status, string> = {
  planned: "Parâmetro definido, ainda não verificado por execução.",
  measured: "Lido de um artefato real importado localmente.",
  derived: "Calculado por fórmula a partir de outros valores.",
  absent: "Nenhum dado disponível.",
};

export function planned<T>(value: T, source: Source, extra: Partial<Value<T>> = {}): Value<T> {
  return { value, status: "planned", source, ...extra };
}

export function measured<T>(value: T, source: Source, extra: Partial<Value<T>> = {}): Value<T> {
  return { value, status: "measured", source, ...extra };
}

export function derived<T>(
  value: T | null,
  formula: string,
  source: Source,
  extra: Partial<Value<T>> = {},
): Value<T> {
  if (value === null) return absent(extra.note ?? "Dados insuficientes para o cálculo.");
  return { value, status: "derived", formula, source, ...extra };
}

export function absent<T = never>(note = "Nenhum dado disponível."): Value<T> {
  return { value: null, status: "absent", note };
}

/** Prefere o valor medido; caso não exista, usa o planejado. */
export function preferMeasured<T>(measuredValue: Value<T> | undefined, plannedValue: Value<T>): Value<T> {
  return measuredValue && measuredValue.status === "measured" ? measuredValue : plannedValue;
}
