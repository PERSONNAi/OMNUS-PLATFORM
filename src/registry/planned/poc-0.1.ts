import { planned, type Source, type Value } from "../../core/provenance/types";

/**
 * Parâmetros PLANEJADOS da Prova de Conceito 0.1 (OMNUS-LAB).
 *
 * Transcritos do notebook do Google Colab (somente leitura) em 02/12/2026.
 * Nada aqui é resultado: são valores declarados no código, antes de qualquer execução.
 * Resultados só entram na plataforma pela importação local de artefatos.
 */

const NB = "Notebook PoC 0.1 · OMNUS-LAB (Colab)";
const cell = (ref: string): Source => ({ label: NB, ref });

const CFG = cell("Célula “Configuração do experimento”");
const ARCH = cell("Célula “ModelConfig”");

export const POC = {
  id: "transformer_ptbr_1b_l4_v1",
  project: "OMNUS",
  version: "0.1",
  labModule: "CORTEX",
  title: "OMNUS — Proof of Concept 0.1",
};

export const plannedStorage = {
  runRoot: planned("/content/drive/MyDrive/transformer_ptbr_1b_l4_v1", cell("Células de configuração do projeto (RUN_NAME)")),
  pocRoot: planned("/content/drive/MyDrive/OMNUS - Proof of Concept — 0.1", cell("Célula de infraestrutura (folders)")),
  localRoot: planned("/content/transformer_ptbr_1b_l4_v1", cell("Células de configuração do projeto (LOCAL)")),
  folders: planned(
    [
      "datasets/raw",
      "datasets/staging",
      "datasets/processed",
      "datasets/curated",
      "datasets/pretraining",
      "datasets/sft",
      "datasets/rl",
      "datasets/evaluation",
      "manifests",
      "models",
      "experiments",
      "reports",
      "exports",
      "notebooks",
    ],
    cell("Célula de infraestrutura (folders)"),
  ),
};

export const plannedCompute = {
  gpu: planned("NVIDIA L4", CFG, { note: "Declarado no comentário “Configuração para GPU L4”." }),
  /** Especificação do fabricante, não medição. */
  gpuMemoryGB: planned(24, { label: "Especificação NVIDIA L4", ref: "24 GB GDDR6" }, { unit: "GB" }),
  seed: planned(42, cell("Célula de importação de bibliotecas (SEED)")),
};

export const plannedData = {
  dataset: planned("HuggingFaceFW/fineweb-2", CFG),
  subset: planned("por_Latn", CFG),
  onlyBrDomains: planned(true, CFG),
  trainTokens: planned(20_000_000, CFG, { unit: "tokens" }),
  valTokens: planned(200_000, CFG, { unit: "tokens" }),
  tokenizerDocs: planned(10_000, CFG, { unit: "documentos" }),
  filters: {
    minChars: planned(300, cell("Função documents()"), { unit: "caracteres" }),
    maxChars: planned(30_000, cell("Função documents()"), { unit: "caracteres" }),
    normalization: planned("Unicode NFC + colapso de espaços", cell("Função normalized_text()")),
    dedup: planned("SHA-256 do texto normalizado", cell("Função documents()")),
    valSplit: planned("1% (int(sha256[:8], 16) % 100 == 0)", cell("Função documents()")),
    shuffleBuffer: planned(2_000, cell("Função documents()"), { unit: "documentos" }),
    scanLimit: planned(2_000_000, cell("Função documents()"), { unit: "documentos" }),
  },
};

export const plannedTokenizer = {
  type: planned("BPE (byte-level)", cell("Fase 2: treinamento do tokenizer BPE")),
  vocabSize: planned(32_000, CFG, { unit: "tokens" }),
  minFrequency: planned(2, cell("Fase 2: treinamento do tokenizer BPE")),
  specialTokens: planned(["<pad>", "<unk>", "<eos>"], cell("Fase 2: treinamento do tokenizer BPE")),
  storage: planned("uint16", cell("Função prepare_tokens()"), { note: "Exige vocabulário ≤ 65.535." }),
};

export interface ArchitectureConfig {
  vocabSize: number;
  blockSize: number;
  nLayer: number;
  nHead: number;
  nEmbd: number;
  intermediateSize: number;
  tiedEmbeddings: boolean;
}

export const plannedArchitecture: Record<keyof ArchitectureConfig, Value<number | boolean>> & {
  components: Value<string[]>;
  positionalEncoding: Value<string>;
} = {
  vocabSize: planned(32_000, ARCH),
  blockSize: planned(512, ARCH, { unit: "tokens" }),
  nLayer: planned(24, ARCH),
  nHead: planned(14, ARCH),
  nEmbd: planned(1792, ARCH),
  intermediateSize: planned(4864, ARCH),
  tiedEmbeddings: planned(true, cell("Classe TransformerLM (lm_head.weight = token_embedding.weight)")),
  components: planned(
    ["RMSNorm (pre-norm)", "Causal Self-Attention (SDPA)", "SwiGLU", "Conexões residuais", "Sem bias nas projeções"],
    cell("Classes RMSNorm, CausalSelfAttention, SwiGLU, TransformerBlock"),
  ),
  positionalEncoding: planned("Não declarada", cell("Classe TransformerLM"), {
    note: "A classe TransformerLM não contém embedding posicional nem RoPE.",
  }),
};

export const architectureConfig: ArchitectureConfig = {
  vocabSize: 32_000,
  blockSize: 512,
  nLayer: 24,
  nHead: 14,
  nEmbd: 1792,
  intermediateSize: 4864,
  tiedEmbeddings: true,
};

export const plannedTraining = {
  seqLen: planned(512, CFG, { unit: "tokens" }),
  microBatch: planned(1, CFG),
  gradAccum: planned(32, CFG),
  maxSteps: planned(4884, CFG, { unit: "passos" }),
  sessionMinutes: planned(60, CFG, { unit: "min" }),
  saveEvery: planned(100, CFG, { unit: "passos" }),
  evalEvery: planned(50, CFG, { unit: "passos" }),
  lrMax: planned(3e-4, CFG),
  lrMin: planned(3e-5, CFG),
  warmupSteps: planned(100, CFG, { unit: "passos" }),
  scheduleTokens: planned(20_000_000_000, CFG, { unit: "tokens" }),
  status: planned("Não iniciado", cell("Notebook completo"), {
    note: "O notebook ainda não contém loop de treinamento.",
  }),
};

export const trainingNumbers = {
  seqLen: 512,
  microBatch: 1,
  gradAccum: 32,
  maxSteps: 4884,
  scheduleTokens: 20_000_000_000,
  trainTokens: 20_000_000,
};
