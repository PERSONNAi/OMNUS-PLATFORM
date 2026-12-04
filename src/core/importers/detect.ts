import Papa from "papaparse";
import {
  corpusDocumentSchema,
  dataManifestSchema,
  evaluationRowSchema,
  gpuDiagnosticsSchema,
  hfTokenizerSchema,
  tokenMetaSchema,
  type CorpusDocument,
  type CorpusSampleRow,
  type CorpusSampleSummary,
  type EvaluationRow,
  type MetricsTable,
  type TokenizerSummary,
} from "../schemas/artifacts";
import type { ArtifactKind, ArtifactOf } from "./types";

export class ImportError extends Error {}

export interface RawFile {
  name: string;
  text: string;
  bytes: number;
  sha256: string;
}

type Detected = { [K in ArtifactKind]: Pick<ArtifactOf<K>, "kind" | "data"> }[ArtifactKind];

const MAX_ROWS = 200_000;

/** Detecta o tipo de artefato a partir do conteúdo (e, quando necessário, do nome do arquivo). */
export function detectArtifact(file: RawFile): Detected {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".csv")) return detectCsv(file);
  if (lower.endsWith(".jsonl")) return detectRows(parseJsonl(file.text), file.name);
  if (lower.endsWith(".json")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(file.text);
    } catch {
      throw new ImportError("JSON inválido: não foi possível interpretar o arquivo.");
    }
    return detectJson(parsed, file);
  }
  throw new ImportError("Formato não suportado. Use arquivos .json, .jsonl ou .csv.");
}

function detectJson(parsed: unknown, file: RawFile): Detected {
  if (Array.isArray(parsed)) return detectRows(parsed, file.name);

  const manifest = dataManifestSchema.safeParse(parsed);
  if (manifest.success) return { kind: "data_manifest", data: manifest.data };

  const meta = tokenMetaSchema.safeParse(parsed);
  if (meta.success) {
    const name = file.name.toLowerCase();
    if (/(^|[^a-z])val/.test(name)) return { kind: "token_meta_val", data: meta.data };
    if (/(^|[^a-z])train/.test(name)) return { kind: "token_meta_train", data: meta.data };
    throw new ImportError(
      "Metadados de tokens reconhecidos, mas o nome do arquivo não indica a divisão. " +
        "Renomeie para train_meta.json ou val_meta.json.",
    );
  }

  const tok = hfTokenizerSchema.safeParse(parsed);
  if (tok.success) return { kind: "tokenizer", data: summarizeTokenizer(tok.data, file) };

  const gpu = gpuDiagnosticsSchema.safeParse(parsed);
  if (gpu.success) return { kind: "gpu_diagnostics", data: gpu.data };

  throw new ImportError(
    "Estrutura JSON não reconhecida. Consulte os formatos aceitos em docs/ARTIFACT_SCHEMAS.md.",
  );
}

function summarizeTokenizer(t: ReturnType<typeof hfTokenizerSchema.parse>, file: RawFile): TokenizerSummary {
  const vocab = t.model.vocab ?? {};
  const ids = new Set<number>(Object.values(vocab));
  for (const a of t.added_tokens ?? []) ids.add(a.id);
  return {
    modelType: t.model.type,
    vocabSize: ids.size,
    mergesCount: t.model.merges ? t.model.merges.length : null,
    specialTokens: (t.added_tokens ?? [])
      .filter((a) => a.special !== false)
      .map((a) => ({ id: a.id, content: a.content })),
    preTokenizer: t.pre_tokenizer?.type ?? null,
    decoder: t.decoder?.type ?? null,
    fileSha256: file.sha256,
    fileBytes: file.bytes,
  };
}

function parseJsonl(text: string): unknown[] {
  const out: unknown[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!line) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      throw new ImportError(`JSONL inválido na linha ${i + 1}.`);
    }
  }
  return out;
}

function detectCsv(file: RawFile): Detected {
  const result = Papa.parse<Record<string, unknown>>(file.text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });
  if (result.errors.length > 0 && result.data.length === 0) {
    throw new ImportError(`CSV inválido: ${result.errors[0]?.message ?? "erro desconhecido"}.`);
  }
  return detectRows(result.data, file.name);
}

/** Linhas tabulares: métricas de treinamento (coluna `step`) ou avaliações (`benchmark`, `metric`, `value`). */
function detectRows(rows: unknown[], fileName: string): Detected {
  if (rows.length === 0) throw new ImportError("O arquivo não contém linhas de dados.");
  if (rows.length > MAX_ROWS) throw new ImportError(`Arquivo muito grande (máximo ${MAX_ROWS.toLocaleString("pt-BR")} linhas).`);
  const first = rows[0];
  if (typeof first !== "object" || first === null) throw new ImportError("As linhas devem ser objetos com colunas nomeadas.");
  const keys = Object.keys(first);

  if (["benchmark", "metric", "value"].every((k) => keys.includes(k))) {
    const parsed: EvaluationRow[] = [];
    rows.forEach((r, i) => {
      const res = evaluationRowSchema.safeParse(r);
      if (!res.success) throw new ImportError(`Linha ${i + 1} de avaliação inválida (${fileName}).`);
      parsed.push(res.data);
    });
    return { kind: "evaluation", data: parsed };
  }

  if (["id", "text", "source", "license", "lang", "domain_type"].every((k) => keys.includes(k))) {
    const docs: CorpusDocument[] = [];
    rows.forEach((r, i) => {
      const res = corpusDocumentSchema.safeParse(r);
      if (!res.success) {
        throw new ImportError(`Documento ${i + 1} fora de schemas/schema_documento.json (${fileName}).`);
      }
      docs.push(res.data);
    });
    return { kind: "corpus_documents", data: summarizeCorpus(docs) };
  }

  if (keys.includes("step")) return { kind: "training_metrics", data: toMetrics(rows) };

  throw new ImportError(
    "Tabela não reconhecida. Métricas exigem `step`; avaliações exigem `benchmark`, `metric` e `value`; " +
      "documentos do corpus exigem `id`, `text`, `source`, `license`, `lang` e `domain_type`.",
  );
}

const RESTRICTED_LICENSE_PATTERN = /(^|[-_\s])(NC|ND)([-_\s]|$)/i;

function inc(map: Record<string, number>, key: string) {
  map[key] = (map[key] ?? 0) + 1;
}

function avgOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function summarizeCorpus(docs: CorpusDocument[]): CorpusSampleSummary {
  const bySource: Record<string, number> = {};
  const byLicense: Record<string, number> = {};
  const byDomainType: Record<string, number> = {};
  const byLang: Record<string, number> = {};
  const byDocSubtype: Record<string, number> = {};
  const byClinicalSection: Record<string, number> = {};
  const cidSet = new Set<string>();
  const ingredientSet = new Set<string>();
  const nonCommercialSet = new Set<string>();

  const qualityScores: number[] = [];
  const eduScores: number[] = [];
  const medicalScores: number[] = [];
  let totalTokens = 0;
  let docsWithTokens = 0;
  const sampleRows: CorpusSampleRow[] = [];

  for (const doc of docs) {
    inc(bySource, doc.source);
    inc(byLicense, doc.license);
    inc(byDomainType, doc.domain_type);
    inc(byLang, doc.lang);

    if (RESTRICTED_LICENSE_PATTERN.test(doc.license)) {
      nonCommercialSet.add(doc.license);
    }

    if (typeof doc.quality_score === "number") qualityScores.push(doc.quality_score);
    if (typeof doc.edu_score === "number") eduScores.push(doc.edu_score);
    if (typeof doc.medical_density_score === "number") medicalScores.push(doc.medical_density_score);
    if (typeof doc.n_tokens === "number") {
      totalTokens += doc.n_tokens;
      docsWithTokens += 1;
    }

    const meta = doc.medical_metadata;
    if (meta?.doc_subtype) inc(byDocSubtype, meta.doc_subtype);
    for (const cid of meta?.cid_codes ?? []) cidSet.add(cid);
    for (const ing of meta?.active_ingredients ?? []) ingredientSet.add(ing);
    for (const sec of meta?.clinical_sections ?? []) inc(byClinicalSection, sec);

    if (sampleRows.length < 25) {
      const normalized = doc.text.replace(/\s+/g, " ").trim();
      sampleRows.push({
        id: doc.id,
        source: doc.source,
        license: doc.license,
        lang: doc.lang,
        domainType: doc.domain_type,
        docSubtype: meta?.doc_subtype ?? null,
        cidCodes: meta?.cid_codes ?? [],
        activeIngredients: meta?.active_ingredients ?? [],
        clinicalSections: meta?.clinical_sections ?? [],
        qualityScore: doc.quality_score ?? null,
        medicalDensityScore: doc.medical_density_score ?? null,
        nTokens: doc.n_tokens ?? null,
        snippet: normalized.length > 220 ? `${normalized.slice(0, 217)}...` : normalized,
      });
    }
  }

  return {
    totalDocuments: docs.length,
    bySource,
    byLicense,
    byDomainType,
    byLang,
    byDocSubtype,
    byClinicalSection,
    uniqueCidCodesCount: cidSet.size,
    uniqueActiveIngredientsCount: ingredientSet.size,
    avgQualityScore: avgOrNull(qualityScores),
    avgEduScore: avgOrNull(eduScores),
    avgMedicalDensityScore: avgOrNull(medicalScores),
    totalTokensMeasured: docsWithTokens > 0 ? totalTokens : null,
    docsWithTokens,
    nonCommercialLicenses: [...nonCommercialSet],
    sampleRows,
  };
}

function toMetrics(rows: unknown[]): MetricsTable {
  const columns = new Set<string>();
  const out: Record<string, number>[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    const row: Record<string, number> = {};
    for (const [k, v] of Object.entries(r)) {
      const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
      if (Number.isFinite(n)) {
        row[k] = n;
        columns.add(k);
      }
    }
    if (typeof row.step === "number") out.push(row);
  }
  if (out.length === 0) throw new ImportError("Nenhuma linha com `step` numérico foi encontrada.");
  out.sort((a, b) => a.step! - b.step!);
  return { columns: ["step", ...[...columns].filter((c) => c !== "step")], rows: out };
}
