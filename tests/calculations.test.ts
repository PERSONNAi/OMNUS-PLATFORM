import { describe, expect, it } from "vitest";
import {
  calculateMemoryEstimatesGiB,
  calculateTrainingBudget,
  calculateTransformerParams,
} from "../src/core/calculations/model";
import { architectureConfig, trainingNumbers } from "../src/registry/planned/poc-0.1";

describe("cálculos determinísticos da arquitetura PoC 0.1", () => {
  it("calcula exatamente 993.285.888 parâmetros para TransformerLM com pesos compartilhados", () => {
    const params = calculateTransformerParams(architectureConfig);
    expect(params.total.status).toBe("derived");
    expect(params.total.value).toBe(993_285_888);
    expect(params.totalMillions.value).toBe(993.29);
    expect(params.headDim.value).toBe(128);
    expect(params.lmHead.value).toBe(0);
  });

  it("calcula estimativas de memória em GiB coerentes com 993.285.888 parâmetros", () => {
    const mem = calculateMemoryEstimatesGiB(993_285_888);
    expect(mem.fp32WeightsGiB.value).toBeCloseTo(3.7, 2);
    expect(mem.bf16WeightsGiB.value).toBeCloseTo(1.85, 2);
    expect(mem.mixedAdamWGiB.value).toBeCloseTo(14.8, 2);
  });

  it("calcula orçamento de passos, tokens totais, épocas e cobertura do schedule", () => {
    const budget = calculateTrainingBudget(trainingNumbers, 993_285_888);
    expect(budget.tokensPerStep.value).toBe(16_384);
    expect(budget.totalPlannedTokens.value).toBe(80_019_456);
    expect(budget.effectiveEpochs.value).toBeCloseTo(4.001, 3);
    expect(budget.scheduleCoveragePct.value).toBeCloseTo(0.4001, 4);
  });
});
