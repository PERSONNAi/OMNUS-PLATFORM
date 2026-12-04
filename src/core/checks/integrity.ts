import type { ArtifactKind, ArtifactOf, ImportedArtifact } from "../importers/types";
import { architectureConfig, plannedCompute, plannedTokenizer, trainingNumbers } from "../../registry/planned/poc-0.1";
import {
  calculateMemoryEstimatesGiB,
  calculateTrainingBudget,
  calculateTransformerParams,
} from "../calculations/model";

export type CheckSeverity = "ok" | "aviso" | "critico" | "pendente";

export interface IntegrityCheck {
  id: string;
  module: "CORTEX" | "THALAMUS" | "HIPPOCAMPUS" | "CEREBELLUM" | "PREFRONTAL";
  severity: CheckSeverity;
  title: string;
  detail: string;
  basis: "planned" | "measured" | "cross";
}

export function findArtifact<K extends ArtifactKind>(
  artifacts: ImportedArtifact[],
  kind: K,
): ArtifactOf<K> | undefined {
  for (let i = artifacts.length - 1; i >= 0; i--) {
    const a = artifacts[i];
    if (a && a.kind === kind) return a as ArtifactOf<K>;
  }
  return undefined;
}

export function runIntegrityChecks(artifacts: ImportedArtifact[]): IntegrityCheck[] {
  const manifest = findArtifact(artifacts, "data_manifest");
  const trainMeta = findArtifact(artifacts, "token_meta_train");
  const valMeta = findArtifact(artifacts, "token_meta_val");
  const tokenizer = findArtifact(artifacts, "tokenizer");
  const gpuDiag = findArtifact(artifacts, "gpu_diagnostics");
  const corpusDocs = artifacts.filter((a): a is ArtifactOf<"corpus_documents"> => a.kind === "corpus_documents");

  const params = calculateTransformerParams(architectureConfig);
  const totalParams = params.total.value ?? 0;
  const memory = calculateMemoryEstimatesGiB(totalParams);
  const budget = calculateTrainingBudget(trainingNumbers, totalParams);

  const checks: IntegrityCheck[] = [];

  // 1. Consistência do tokenizer_sha entre treino, validação e tokenizer.json
  if (trainMeta && valMeta) {
    const metaMatch = trainMeta.data.tokenizer_sha === valMeta.data.tokenizer_sha;
    const tokMatch = tokenizer ? trainMeta.data.tokenizer_sha === tokenizer.fileSha256 : true;
    if (metaMatch && tokMatch) {
      checks.push({
        id: "tokenizer-sha-match",
        module: "HIPPOCAMPUS",
        severity: "ok",
        basis: "measured",
        title: "Integridade do tokenizer entre shards",
        detail: tokenizer
          ? "tokenizer_sha de train_meta.json, val_meta.json e o SHA-256 de tokenizer.json coincidem."
          : "tokenizer_sha de train_meta.json e val_meta.json coincidem (tokenizer.json ainda não importado para prova completa).",
      });
    } else {
      checks.push({
        id: "tokenizer-sha-match",
        module: "HIPPOCAMPUS",
        severity: "critico",
        basis: "measured",
        title: "Divergência de tokenizer_sha entre artefatos",
        detail: !metaMatch
          ? "train_meta.json e val_meta.json foram gerados por tokenizers diferentes."
          : "O SHA-256 de tokenizer.json difere do tokenizer_sha registrado em train_meta.json.",
      });
    }
  } else {
    checks.push({
      id: "tokenizer-sha-match",
      module: "HIPPOCAMPUS",
      severity: "pendente",
      basis: "measured",
      title: "Integridade do tokenizer entre shards",
      detail: "Importe train_meta.json e val_meta.json para verificar se ambos compartilham o mesmo tokenizer_sha.",
    });
  }

  // 2. Manifesto vs Metadados de tokens
  if (manifest && (trainMeta || valMeta)) {
    const trainOk = !trainMeta || trainMeta.data.tokens === manifest.data.train_tokens;
    const valOk = !valMeta || valMeta.data.tokens === manifest.data.val_tokens;
    if (trainOk && valOk) {
      checks.push({
        id: "manifest-vs-meta-tokens",
        module: "THALAMUS",
        severity: "ok",
        basis: "measured",
        title: "Contagem de tokens compatível com o manifesto",
        detail: "Os tokens medidos em train_meta/val_meta correspondem ao orçamento registrado em data_manifest.json.",
      });
    } else {
      checks.push({
        id: "manifest-vs-meta-tokens",
        module: "THALAMUS",
        severity: "aviso",
        basis: "measured",
        title: "Diferença entre manifesto e tokens gravados",
        detail: `Manifesto declara ${manifest.data.train_tokens.toLocaleString("pt-BR")} / ${manifest.data.val_tokens.toLocaleString("pt-BR")} tokens; metadados medem ${trainMeta?.data.tokens.toLocaleString("pt-BR") ?? "—"} / ${valMeta?.data.tokens.toLocaleString("pt-BR") ?? "—"}.`,
      });
    }
  } else {
    checks.push({
      id: "manifest-vs-meta-tokens",
      module: "THALAMUS",
      severity: "pendente",
      basis: "measured",
      title: "Contagem de tokens vs data_manifest.json",
      detail: "Importe data_manifest.json junto com train_meta.json ou val_meta.json para comparar o planejado com o medido.",
    });
  }

  // 3. Limite uint16 do vocabulário
  const vocabToCheck = tokenizer ? tokenizer.data.vocabSize : plannedTokenizer.vocabSize.value ?? 0;
  checks.push({
    id: "vocab-uint16-limit",
    module: "CEREBELLUM",
    severity: vocabToCheck <= 65_535 ? "ok" : "critico",
    basis: tokenizer ? "measured" : "planned",
    title: "Compatibilidade do vocabulário com armazenamento uint16",
    detail:
      vocabToCheck <= 65_535
        ? `Vocabulário (${vocabToCheck.toLocaleString("pt-BR")}) cabe em uint16 (limite 65.535).`
        : `Vocabulário (${vocabToCheck.toLocaleString("pt-BR")}) excede o limite de uint16 (65.535).`,
  });

  // 4. Divisibilidade de cabeças de atenção
  const headDim = params.headDim.value;
  checks.push({
    id: "head-dim-divisible",
    module: "CEREBELLUM",
    severity: headDim !== null ? "ok" : "critico",
    basis: "planned",
    title: "Divisibilidade entre n_embd e n_head",
    detail:
      headDim !== null
        ? `n_embd (${architectureConfig.nEmbd}) ÷ n_head (${architectureConfig.nHead}) = ${headDim} dimensões por cabeça.`
        : "n_embd não é divisível por n_head na configuração declarada.",
  });

  // 5. Codificação posicional não declarada
  checks.push({
    id: "positional-encoding-declared",
    module: "CEREBELLUM",
    severity: "aviso",
    basis: "planned",
    title: "Codificação posicional não declarada na arquitetura PoC 0.1",
    detail:
      "A classe TransformerLM transcrita do notebook não declara embedding posicional aprendido nem RoPE; confirmar no OMNUS-LAB antes de treinar.",
  });

  // 6. Cobertura do SCHEDULE_TOKENS
  checks.push({
    id: "lr-schedule-coverage",
    module: "CEREBELLUM",
    severity: "aviso",
    basis: "planned",
    title: "Cobertura do agendamento de taxa de aprendizado",
    detail: `Os ${budget.totalPlannedTokens.value?.toLocaleString("pt-BR") ?? "—"} tokens processados em ${trainingNumbers.maxSteps.toLocaleString("pt-BR")} passos equivalem a ${budget.scheduleCoveragePct.value?.toLocaleString("pt-BR") ?? "—"}% de SCHEDULE_TOKENS (${trainingNumbers.scheduleTokens.toLocaleString("pt-BR")}).`,
  });

  // 7. Razão tokens / parâmetros
  checks.push({
    id: "tokens-to-params-ratio",
    module: "CEREBELLUM",
    severity: "aviso",
    basis: "planned",
    title: "Razão entre volume de tokens e porte do modelo (~1B)",
    detail: `PoC planeja ${trainingNumbers.trainTokens.toLocaleString("pt-BR")} tokens únicos (~${budget.effectiveEpochs.value?.toLocaleString("pt-BR") ?? "—"} épocas = ${budget.tokensPerParamRatio.value?.toLocaleString("pt-BR") ?? "—"} tokens processados/parâmetro) para ${params.totalMillions.value?.toLocaleString("pt-BR") ?? "—"}M parâmetros (referência 20:1 seria ~${((budget.chinchillaReferenceTokens.value ?? 0) / 1e9).toFixed(2)}B tokens).`,
  });

  // 8. Raízes diferentes no Google Drive
  checks.push({
    id: "drive-root-divergence",
    module: "CORTEX",
    severity: "aviso",
    basis: "planned",
    title: "Dois diretórios raiz distintos definidos no notebook PoC 0.1",
    detail:
      "As células iniciais criam pastas em MyDrive/OMNUS - Proof of Concept — 0.1, mas células posteriores apontam ROOT para MyDrive/transformer_ptbr_1b_l4_v1.",
  });

  // 9. Memória estimada vs GPU
  const adamwGiB = memory.mixedAdamWGiB.value ?? 0;
  const targetGiB = gpuDiag ? gpuDiag.data.total_memory_gib : plannedCompute.gpuMemoryGB.value ?? 24;
  checks.push({
    id: "gpu-memory-fit",
    module: "CORTEX",
    severity: adamwGiB < targetGiB * 0.8 ? "ok" : "aviso",
    basis: gpuDiag ? "cross" : "planned",
    title: "Orçamento de memória para treino na GPU",
    detail: `Pesos + gradientes + estados AdamW em precisão mista exigem ~${adamwGiB.toLocaleString("pt-BR")} GiB antes de ativações, frente a ${targetGiB.toLocaleString("pt-BR")} GiB ${gpuDiag ? `(${gpuDiag.data.gpu_name} medida)` : "(L4 planejada)"}; pode exigir gradient checkpointing.`,
  });

  // 10. Conformidade de licenças em amostras do corpus
  if (corpusDocs.length > 0) {
    const blocked = [...new Set(corpusDocs.flatMap((c) => c.data.nonCommercialLicenses))];
    const totalDocs = corpusDocs.reduce((acc, c) => acc + c.data.totalDocuments, 0);
    if (blocked.length === 0) {
      checks.push({
        id: "license-compliance",
        module: "THALAMUS",
        severity: "ok",
        basis: "measured",
        title: "Conformidade comercial das licenças do corpus",
        detail: `${totalDocs.toLocaleString("pt-BR")} documento(s) inspecionado(s) sem cláusulas NC ou ND detectadas.`,
      });
    } else {
      checks.push({
        id: "license-compliance",
        module: "THALAMUS",
        severity: "critico",
        basis: "measured",
        title: "Licenças incompatíveis detectadas no corpus importado",
        detail: `Encontradas licenças restritivas (${blocked.join(", ")}) incompatíveis com a política comercial.`,
      });
    }
  } else {
    checks.push({
      id: "license-compliance",
      module: "THALAMUS",
      severity: "pendente",
      basis: "measured",
      title: "Auditoria de licenças do corpus extraído",
      detail: "Importe um arquivo JSONL padronizado (schemas/schema_documento.json) para auditar licenças em amostras reais.",
    });
  }

  return checks;
}
