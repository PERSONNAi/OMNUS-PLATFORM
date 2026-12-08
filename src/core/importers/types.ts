import type {
  CorpusSampleSummary,
  DataManifest,
  EvaluationRow,
  GpuDiagnostics,
  MetricsTable,
  TokenMeta,
  TokenizerSummary,
} from "../schemas/artifacts";

export type ArtifactKind =
  | "data_manifest"
  | "token_meta_train"
  | "token_meta_val"
  | "tokenizer"
  | "gpu_diagnostics"
  | "training_metrics"
  | "evaluation"
  | "corpus_documents";

interface Base<K extends ArtifactKind, D> {
  id: string;
  kind: K;
  fileName: string;
  fileBytes: number;
  /** SHA-256 do arquivo importado, calculado localmente. */
  fileSha256: string;
  importedAt: string;
  data: D;
}

export type ImportedArtifact =
  | Base<"data_manifest", DataManifest>
  | Base<"token_meta_train", TokenMeta>
  | Base<"token_meta_val", TokenMeta>
  | Base<"tokenizer", TokenizerSummary>
  | Base<"gpu_diagnostics", GpuDiagnostics>
  | Base<"training_metrics", MetricsTable>
  | Base<"evaluation", EvaluationRow[]>
  | Base<"corpus_documents", CorpusSampleSummary>;

export type ArtifactOf<K extends ArtifactKind> = Extract<ImportedArtifact, { kind: K }>;

export const ARTIFACT_INFO: Record<
  ArtifactKind,
  { label: string; file: string; origin: "notebook" | "proposto"; module: string }
> = {
  data_manifest: { label: "Manifesto do dataset", file: "data_manifest.json", origin: "notebook", module: "THALAMUS" },
  token_meta_train: { label: "Metadados de tokens · treino", file: "train_meta.json", origin: "notebook", module: "HIPPOCAMPUS" },
  token_meta_val: { label: "Metadados de tokens · validação", file: "val_meta.json", origin: "notebook", module: "HIPPOCAMPUS" },
  tokenizer: { label: "Tokenizer", file: "tokenizer.json", origin: "notebook", module: "CEREBELLUM" },
  corpus_documents: { label: "Amostra / shard do corpus (JSONL)", file: "*.jsonl (schema_documento.json)", origin: "notebook", module: "HIPPOCAMPUS" },
  gpu_diagnostics: { label: "Diagnóstico de GPU", file: "gpu_diagnostics.json", origin: "proposto", module: "CORTEX" },
  training_metrics: { label: "Métricas de treinamento", file: "metrics.csv / .json", origin: "proposto", module: "CEREBELLUM" },
  evaluation: { label: "Resultados de avaliação", file: "evaluation.csv / .json", origin: "proposto", module: "PREFRONTAL" },
};

/** Tipos que só podem existir uma vez (a nova importação substitui a anterior). */
export const SINGLETON_KINDS: ArtifactKind[] = [
  "data_manifest",
  "token_meta_train",
  "token_meta_val",
  "tokenizer",
  "gpu_diagnostics",
];
