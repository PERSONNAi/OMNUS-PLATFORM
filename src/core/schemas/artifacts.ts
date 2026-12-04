import { z } from "zod";

/**
 * Esquemas dos artefatos aceitos pela importação local.
 * Os formatos marcados como "gerado pelo notebook" correspondem exatamente ao que a
 * PoC 0.1 do OMNUS-LAB grava no Google Drive. Os demais são formatos propostos
 * (ver docs/ARTIFACT_SCHEMAS.md) para que o LAB possa exportar novos resultados.
 */

/** data_manifest.json — gerado pelo notebook. */
export const dataManifestSchema = z.object({
  dataset: z.string(),
  subset: z.string(),
  only_br: z.boolean(),
  train_tokens: z.number().int().nonnegative(),
  val_tokens: z.number().int().nonnegative(),
  tokenizer_docs: z.number().int().nonnegative(),
  vocab: z.number().int().positive(),
  seed: z.number().int(),
  revision: z.string().min(1),
});
export type DataManifest = z.infer<typeof dataManifestSchema>;

/** train_meta.json / val_meta.json — gerados pelo notebook. */
export const tokenMetaSchema = z.object({
  tokens: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/i),
  tokenizer_sha: z.string().regex(/^[0-9a-f]{64}$/i),
});
export type TokenMeta = z.infer<typeof tokenMetaSchema>;

/** tokenizer.json (Hugging Face tokenizers) — gerado pelo notebook. Apenas um resumo é guardado. */
export const hfTokenizerSchema = z.object({
  version: z.string().optional(),
  model: z.looseObject({
    type: z.string(),
    vocab: z.record(z.string(), z.number()).optional(),
    merges: z.array(z.unknown()).optional(),
  }),
  added_tokens: z
    .array(z.looseObject({ id: z.number(), content: z.string(), special: z.boolean().optional() }))
    .optional(),
  pre_tokenizer: z.looseObject({ type: z.string().optional() }).nullable().optional(),
  decoder: z.looseObject({ type: z.string().optional() }).nullable().optional(),
  normalizer: z.unknown().optional(),
});

export interface TokenizerSummary {
  modelType: string;
  vocabSize: number;
  mergesCount: number | null;
  specialTokens: { id: number; content: string }[];
  preTokenizer: string | null;
  decoder: string | null;
  fileSha256: string;
  fileBytes: number;
}

/** Formato proposto: diagnóstico de GPU exportado pelo LAB. */
export const gpuDiagnosticsSchema = z.object({
  gpu_name: z.string(),
  total_memory_gib: z.number().positive(),
  free_memory_gib: z.number().nonnegative().optional(),
  allocated_memory_gib: z.number().nonnegative().optional(),
  measured_at: z.string().optional(),
});
export type GpuDiagnostics = z.infer<typeof gpuDiagnosticsSchema>;

/** Formato proposto: métricas de treinamento (CSV ou JSON). Exige a coluna `step`. */
export interface MetricsTable {
  columns: string[];
  rows: Record<string, number>[];
}

/** Formato proposto: resultados de avaliação (CSV ou JSON). */
export const evaluationRowSchema = z.object({
  benchmark: z.string().min(1),
  metric: z.string().min(1),
  value: z.number(),
  split: z.string().optional(),
  step: z.number().optional(),
  notes: z.string().optional(),
});
export type EvaluationRow = z.infer<typeof evaluationRowSchema>;

/** Documento padronizado do corpus de saúde (schemas/schema_documento.json). */
export const corpusDocumentSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  source: z.string().min(1),
  url: z.string().optional(),
  dump: z.string().optional(),
  license: z.string().min(1),
  lang: z.string().min(1),
  lang_score: z.number().min(0).max(1).optional(),
  secondary_lang: z.string().optional(),
  domain_type: z.string().min(1),
  quality_score: z.number().min(0).max(5).optional(),
  edu_score: z.number().min(0).max(5).optional(),
  medical_density_score: z.number().min(0).max(5).optional(),
  minhash_cluster_size: z.number().int().min(1).optional(),
  n_tokens: z.number().int().nonnegative().optional(),
  medical_metadata: z
    .object({
      doc_subtype: z.string().optional(),
      cid_codes: z.array(z.string()).optional(),
      active_ingredients: z.array(z.string()).optional(),
      clinical_sections: z.array(z.string()).optional(),
    })
    .optional(),
});
export type CorpusDocument = z.infer<typeof corpusDocumentSchema>;

export interface CorpusSampleRow {
  id: string;
  source: string;
  license: string;
  lang: string;
  domainType: string;
  docSubtype: string | null;
  cidCodes: string[];
  activeIngredients: string[];
  clinicalSections: string[];
  qualityScore: number | null;
  medicalDensityScore: number | null;
  nTokens: number | null;
  snippet: string;
}

export interface CorpusSampleSummary {
  totalDocuments: number;
  bySource: Record<string, number>;
  byLicense: Record<string, number>;
  byDomainType: Record<string, number>;
  byLang: Record<string, number>;
  byDocSubtype: Record<string, number>;
  byClinicalSection: Record<string, number>;
  uniqueCidCodesCount: number;
  uniqueActiveIngredientsCount: number;
  avgQualityScore: number | null;
  avgEduScore: number | null;
  avgMedicalDensityScore: number | null;
  totalTokensMeasured: number | null;
  docsWithTokens: number;
  nonCommercialLicenses: string[];
  sampleRows: CorpusSampleRow[];
}
