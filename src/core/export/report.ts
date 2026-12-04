import { ARTIFACT_INFO, type ImportedArtifact } from "../importers/types";
import { findArtifact, runIntegrityChecks, type IntegrityCheck } from "../checks/integrity";
import { calculateMemoryEstimatesGiB, calculateTrainingBudget, calculateTransformerParams } from "../calculations/model";
import { architectureConfig, POC, trainingNumbers } from "../../registry/planned/poc-0.1";

export interface ValidationChecklistItem {
  id: string;
  group: "Governança" | "Dados" | "Arquitetura" | "Avaliação";
  label: string;
}

export const VALIDATION_CHECKLIST_ITEMS: ValidationChecklistItem[] = [
  { id: "gov-license", group: "Governança", label: "Licenciamento comercial confirmado para todas as fontes selecionadas (sem CC BY-NC / ND)" },
  { id: "gov-lgpd", group: "Governança", label: "Anonimização e ausência de PII/PHI auditadas nos extratos textuais" },
  { id: "data-manifest", group: "Dados", label: "Manifesto do dataset (data_manifest.json) importado com revisão travada (commit SHA)" },
  { id: "data-shards", group: "Dados", label: "Metadados de treino e validação verificados com SHA-256 consistente" },
  { id: "arch-pos", group: "Arquitetura", label: "Decisão registrada sobre codificação posicional (RoPE / embedding posicional) no OMNUS-LAB" },
  { id: "arch-sched", group: "Arquitetura", label: "Alinhamento entre SCHEDULE_TOKENS e orçamento real de tokens de treino revisado" },
  { id: "eval-decontam", group: "Avaliação", label: "Descontaminação de 13-gramas executada contra benchmarks alvo antes da avaliação" },
  { id: "eval-metrics", group: "Avaliação", label: "Resultados de avaliação e curvas de treinamento reais importados e conferidos" },
];

export interface AuditReport {
  generatedAt: string;
  platformVersion: string;
  team: string;
  pocId: string;
  disclaimer: string;
  importedArtifacts: {
    kind: string;
    label: string;
    fileName: string;
    fileBytes: number;
    fileSha256: string;
    importedAt: string;
    status: "MEDIDO";
  }[];
  calculatedSummary: {
    totalParameters: number;
    tokensPerStep: number;
    totalPlannedTokens: number;
    mixedAdamWMemoryGiB: number | null;
  };
  integrityChecks: IntegrityCheck[];
  checklist: {
    id: string;
    group: string;
    label: string;
    checked: boolean;
    note: string;
  }[];
  evaluationRowsCount: number;
}

export function buildAuditReport(input: {
  artifacts: ImportedArtifact[];
  checklist: Record<string, boolean>;
  checklistNotes: Record<string, string>;
}): AuditReport {
  const params = calculateTransformerParams(architectureConfig);
  const totalParams = params.total.value ?? 0;
  const mem = calculateMemoryEstimatesGiB(totalParams);
  const budget = calculateTrainingBudget(trainingNumbers, totalParams);
  const checks = runIntegrityChecks(input.artifacts);
  const evaluation = findArtifact(input.artifacts, "evaluation");

  return {
    generatedAt: new Date().toISOString(),
    platformVersion: "0.1.0",
    team: "QUINTAESSÊNCIA",
    pocId: POC.id,
    disclaimer:
      "Relatório gerado localmente pela OMNUS Scientific Research Platform. Ferramenta de pesquisa científica; não realiza diagnóstico nem prescrição médica.",
    importedArtifacts: input.artifacts.map((a) => ({
      kind: a.kind,
      label: ARTIFACT_INFO[a.kind].label,
      fileName: a.fileName,
      fileBytes: a.fileBytes,
      fileSha256: a.fileSha256,
      importedAt: a.importedAt,
      status: "MEDIDO",
    })),
    calculatedSummary: {
      totalParameters: totalParams,
      tokensPerStep: budget.tokensPerStep.value ?? 0,
      totalPlannedTokens: budget.totalPlannedTokens.value ?? 0,
      mixedAdamWMemoryGiB: mem.mixedAdamWGiB.value,
    },
    integrityChecks: checks,
    checklist: VALIDATION_CHECKLIST_ITEMS.map((item) => ({
      ...item,
      checked: Boolean(input.checklist[item.id]),
      note: input.checklistNotes[item.id] ?? "",
    })),
    evaluationRowsCount: evaluation ? evaluation.data.length : 0,
  };
}

export function formatAuditReportMarkdown(report: AuditReport): string {
  const lines: string[] = [
    `# Relatório de Auditoria Científica — OMNUS v${report.platformVersion}`,
    "",
    `- **Equipe:** ${report.team}`,
    `- **PoC de referência:** \`${report.pocId}\``,
    `- **Gerado em:** ${report.generatedAt}`,
    `- **Aviso:** ${report.disclaimer}`,
    "",
    "## 1. Artefatos Reais Importados (Status: MEDIDO)",
    "",
  ];

  if (report.importedArtifacts.length === 0) {
    lines.push("_Nenhum artefato importado até o momento._");
  } else {
    lines.push("| Tipo | Arquivo | Tamanho (bytes) | SHA-256 | Importado em |");
    lines.push("| :--- | :--- | ---: | :--- | :--- |");
    for (const a of report.importedArtifacts) {
      lines.push(`| ${a.label} | \`${a.fileName}\` | ${a.fileBytes} | \`${a.fileSha256}\` | ${a.importedAt} |`);
    }
  }

  lines.push(
    "",
    "## 2. Resumo Calculado da Arquitetura PoC 0.1 (Status: CALCULADO)",
    "",
    `- **Parâmetros totais:** ${report.calculatedSummary.totalParameters.toLocaleString("pt-BR")}`,
    `- **Tokens por passo:** ${report.calculatedSummary.tokensPerStep.toLocaleString("pt-BR")}`,
    `- **Tokens planejados no orçamento:** ${report.calculatedSummary.totalPlannedTokens.toLocaleString("pt-BR")}`,
    `- **Memória estimada (pesos + grad + AdamW):** ${report.calculatedSummary.mixedAdamWMemoryGiB ?? "—"} GiB`,
    "",
    "## 3. Verificações de Integridade e Consistência",
    "",
    "| Módulo | Severidade | Base | Verificação | Detalhe |",
    "| :--- | :--- | :--- | :--- | :--- |",
  );

  for (const c of report.integrityChecks) {
    lines.push(`| ${c.module} | ${c.severity.toUpperCase()} | ${c.basis} | ${c.title} | ${c.detail} |`);
  }

  lines.push("", "## 4. Checklist de Validação Científica", "");
  for (const item of report.checklist) {
    const box = item.checked ? "[x]" : "[ ]";
    const note = item.note ? ` — _Nota: ${item.note}_` : "";
    lines.push(`- ${box} **[${item.group}]** ${item.label}${note}`);
  }

  lines.push("", `## 5. Avaliações Importadas`, "", `Linhas registradas: **${report.evaluationRowsCount}**`, "");
  return lines.join("\n");
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
