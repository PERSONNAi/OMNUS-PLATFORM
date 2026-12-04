import { derived, type Value } from "../provenance/types";
import type { ArchitectureConfig } from "../../registry/planned/poc-0.1";

const CALC_SRC = { label: "Cálculo determinístico · OMNUS", ref: "src/core/calculations/model.ts" };

export interface ParameterBreakdown {
  tokenEmbedding: Value<number>;
  attentionPerLayer: Value<number>;
  swigluPerLayer: Value<number>;
  normsPerLayer: Value<number>;
  finalNorm: Value<number>;
  lmHead: Value<number>;
  total: Value<number>;
  totalMillions: Value<number>;
  headDim: Value<number>;
}

/**
 * Calcula a contagem exata de parâmetros da arquitetura TransformerLM (sem bias, com RMSNorm e SwiGLU).
 */
export function calculateTransformerParams(cfg: ArchitectureConfig): ParameterBreakdown {
  const { vocabSize, nLayer, nHead, nEmbd, intermediateSize, tiedEmbeddings } = cfg;

  const tokenEmbeddingVal = vocabSize * nEmbd;
  // qkv: (nEmbd * 3*nEmbd) + proj: (nEmbd * nEmbd)
  const attnPerLayerVal = 4 * nEmbd * nEmbd;
  // gate_proj + up_proj + down_proj = 3 * nEmbd * intermediateSize
  const swigluPerLayerVal = 3 * nEmbd * intermediateSize;
  // attn_norm + ffn_norm = 2 * nEmbd
  const normsPerLayerVal = 2 * nEmbd;
  const perLayerVal = attnPerLayerVal + swigluPerLayerVal + normsPerLayerVal;
  const finalNormVal = nEmbd;
  const lmHeadVal = tiedEmbeddings ? 0 : vocabSize * nEmbd;
  const totalVal = tokenEmbeddingVal + nLayer * perLayerVal + finalNormVal + lmHeadVal;
  const headDimVal = nEmbd % nHead === 0 ? nEmbd / nHead : null;

  return {
    tokenEmbedding: derived(
      tokenEmbeddingVal,
      `${vocabSize.toLocaleString("pt-BR")} × ${nEmbd.toLocaleString("pt-BR")}`,
      CALC_SRC,
      { unit: "parâmetros" },
    ),
    attentionPerLayer: derived(
      attnPerLayerVal,
      `4 × ${nEmbd}² (QKV 3E² + saída E²)`,
      CALC_SRC,
      { unit: "parâmetros/camada" },
    ),
    swigluPerLayer: derived(
      swigluPerLayerVal,
      `3 × ${nEmbd} × ${intermediateSize} (gate + up + down)`,
      CALC_SRC,
      { unit: "parâmetros/camada" },
    ),
    normsPerLayer: derived(
      normsPerLayerVal,
      `2 × ${nEmbd} (attn_norm + ffn_norm)`,
      CALC_SRC,
      { unit: "parâmetros/camada" },
    ),
    finalNorm: derived(finalNormVal, `${nEmbd}`, CALC_SRC, { unit: "parâmetros" }),
    lmHead: derived(
      lmHeadVal,
      tiedEmbeddings ? "0 (pesos compartilhados com token_embedding)" : `${vocabSize} × ${nEmbd}`,
      CALC_SRC,
      { unit: "parâmetros" },
    ),
    total: derived(
      totalVal,
      `${tokenEmbeddingVal.toLocaleString("pt-BR")} + ${nLayer} × (${attnPerLayerVal.toLocaleString("pt-BR")} + ${swigluPerLayerVal.toLocaleString("pt-BR")} + ${normsPerLayerVal.toLocaleString("pt-BR")}) + ${finalNormVal}`,
      CALC_SRC,
      { unit: "parâmetros" },
    ),
    totalMillions: derived(
      Number((totalVal / 1e6).toFixed(2)),
      `${totalVal.toLocaleString("pt-BR")} / 10⁶`,
      CALC_SRC,
      { unit: "M" },
    ),
    headDim: derived(headDimVal, `${nEmbd} / ${nHead}`, CALC_SRC, {
      unit: "dim",
      note: headDimVal === null ? "n_embd não é divisível por n_head." : undefined,
    }),
  };
}

export interface MemoryEstimates {
  fp32WeightsGiB: Value<number>;
  bf16WeightsGiB: Value<number>;
  mixedAdamWGiB: Value<number>;
}

const GIB = 1024 ** 3;

export function calculateMemoryEstimatesGiB(totalParams: number): MemoryEstimates {
  return {
    fp32WeightsGiB: derived(
      Number(((totalParams * 4) / GIB).toFixed(2)),
      "(parâmetros × 4 bytes) / 2³⁰",
      CALC_SRC,
      { unit: "GiB", note: "Apenas pesos em FP32, sem gradientes, otimizador ou ativações." },
    ),
    bf16WeightsGiB: derived(
      Number(((totalParams * 2) / GIB).toFixed(2)),
      "(parâmetros × 2 bytes) / 2³⁰",
      CALC_SRC,
      { unit: "GiB", note: "Apenas pesos em BF16, sem gradientes, otimizador ou ativações." },
    ),
    mixedAdamWGiB: derived(
      Number(((totalParams * 16) / GIB).toFixed(2)),
      "(parâmetros × 16 bytes) / 2³⁰ [2B BF16 + 4B mestre FP32 + 2B grad + 8B AdamW m/v]",
      CALC_SRC,
      { unit: "GiB", note: "Estimativa antes das ativações (que dependem de batch, seq_len e gradient checkpointing)." },
    ),
  };
}

export interface TrainingBudgetInput {
  seqLen: number;
  microBatch: number;
  gradAccum: number;
  maxSteps: number;
  scheduleTokens: number;
  trainTokens: number;
}

export interface TrainingBudgetDerived {
  tokensPerStep: Value<number>;
  totalPlannedTokens: Value<number>;
  effectiveEpochs: Value<number>;
  scheduleCoveragePct: Value<number>;
  chinchillaReferenceTokens: Value<number>;
  tokensPerParamRatio: Value<number>;
}

export function calculateTrainingBudget(input: TrainingBudgetInput, totalParams: number): TrainingBudgetDerived {
  const tokensPerStepVal = input.microBatch * input.gradAccum * input.seqLen;
  const totalPlannedTokensVal = input.maxSteps * tokensPerStepVal;
  const effectiveEpochsVal = input.trainTokens > 0 ? totalPlannedTokensVal / input.trainTokens : null;
  const scheduleCoverageVal = input.scheduleTokens > 0 ? (totalPlannedTokensVal / input.scheduleTokens) * 100 : null;
  const chinchillaVal = 20 * totalParams;
  const tokensPerParamVal = totalParams > 0 ? totalPlannedTokensVal / totalParams : null;

  return {
    tokensPerStep: derived(
      tokensPerStepVal,
      `${input.microBatch} × ${input.gradAccum} × ${input.seqLen}`,
      CALC_SRC,
      { unit: "tokens/passo" },
    ),
    totalPlannedTokens: derived(
      totalPlannedTokensVal,
      `${input.maxSteps.toLocaleString("pt-BR")} × ${tokensPerStepVal.toLocaleString("pt-BR")}`,
      CALC_SRC,
      { unit: "tokens" },
    ),
    effectiveEpochs: derived(
      effectiveEpochsVal !== null ? Number(effectiveEpochsVal.toFixed(4)) : null,
      `${totalPlannedTokensVal.toLocaleString("pt-BR")} / ${input.trainTokens.toLocaleString("pt-BR")}`,
      CALC_SRC,
      { unit: "épocas" },
    ),
    scheduleCoveragePct: derived(
      scheduleCoverageVal !== null ? Number(scheduleCoverageVal.toFixed(4)) : null,
      `(${totalPlannedTokensVal.toLocaleString("pt-BR")} / ${input.scheduleTokens.toLocaleString("pt-BR")}) × 100`,
      CALC_SRC,
      { unit: "%" },
    ),
    chinchillaReferenceTokens: derived(
      chinchillaVal,
      `20 × ${totalParams.toLocaleString("pt-BR")}`,
      CALC_SRC,
      { unit: "tokens", note: "Referência aproximada para pré-treino completo (20 tokens por parâmetro)." },
    ),
    tokensPerParamRatio: derived(
      tokensPerParamVal !== null ? Number(tokensPerParamVal.toFixed(4)) : null,
      `${totalPlannedTokensVal.toLocaleString("pt-BR")} / ${totalParams.toLocaleString("pt-BR")}`,
      CALC_SRC,
      { unit: "tokens/parâm." },
    ),
  };
}
