import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { detectArtifact, ImportError } from "../src/core/importers/detect";

function loadFixture(relPath: string, nameOverride?: string) {
  const full = resolve(process.cwd(), relPath);
  const text = readFileSync(full, "utf-8");
  return {
    name: nameOverride ?? relPath.split("/").pop()!,
    text,
    bytes: Buffer.byteLength(text, "utf-8"),
    sha256: "0".repeat(64),
  };
}

describe("detecção e validação local de artefatos", () => {
  it("reconhece data_manifest.json", () => {
    const res = detectArtifact(loadFixture("tests/fixtures/data_manifest.synthetic.json"));
    expect(res.kind).toBe("data_manifest");
  });

  it("reconhece train_meta.json e val_meta.json pelo nome do arquivo", () => {
    const train = detectArtifact(loadFixture("tests/fixtures/train_meta.synthetic.json"));
    const val = detectArtifact(loadFixture("tests/fixtures/val_meta.synthetic.json"));
    expect(train.kind).toBe("token_meta_train");
    expect(val.kind).toBe("token_meta_val");
  });

  it("reconhece tokenizer.json e extrai tokens especiais", () => {
    const res = detectArtifact(loadFixture("tests/fixtures/tokenizer.synthetic.json"));
    expect(res.kind).toBe("tokenizer");
    if (res.kind === "tokenizer") {
      expect(res.data.vocabSize).toBe(5);
      expect(res.data.mergesCount).toBe(2);
      expect(res.data.specialTokens).toHaveLength(3);
    }
  });

  it("reconhece gpu_diagnostics.json", () => {
    const res = detectArtifact(loadFixture("tests/fixtures/gpu_diagnostics.synthetic.json"));
    expect(res.kind).toBe("gpu_diagnostics");
  });

  it("reconhece metrics.csv e ordena por step", () => {
    const res = detectArtifact(loadFixture("tests/fixtures/metrics.synthetic.csv"));
    expect(res.kind).toBe("training_metrics");
    if (res.kind === "training_metrics") {
      expect(res.data.columns).toContain("train_loss");
      expect(res.data.rows).toHaveLength(3);
    }
  });

  it("reconhece evaluation.csv", () => {
    const res = detectArtifact(loadFixture("tests/fixtures/evaluation.synthetic.csv"));
    expect(res.kind).toBe("evaluation");
    if (res.kind === "evaluation") {
      expect(res.data).toHaveLength(2);
    }
  });

  it("reconhece corpus JSONL sintético e detecta licença CC-BY-NC", () => {
    const res = detectArtifact(loadFixture("tests/fixtures/corpus.synthetic.jsonl"));
    expect(res.kind).toBe("corpus_documents");
    if (res.kind === "corpus_documents") {
      expect(res.data.totalDocuments).toBe(2);
      expect(res.data.nonCommercialLicenses).toContain("CC-BY-NC-4.0");
    }
  });

  it("reconhece schemas/exemplo_documento_saude.jsonl real do repositório", () => {
    const res = detectArtifact(loadFixture("schemas/exemplo_documento_saude.jsonl"));
    expect(res.kind).toBe("corpus_documents");
    if (res.kind === "corpus_documents") {
      expect(res.data.totalDocuments).toBe(1);
      expect(res.data.nonCommercialLicenses).toEqual([]);
      expect(res.data.uniqueCidCodesCount).toBe(1);
      expect(res.data.uniqueActiveIngredientsCount).toBe(1);
    }
  });

  it("rejeita JSON inválido ou não reconhecido com ImportError", () => {
    expect(() =>
      detectArtifact({ name: "broken.json", text: "{", bytes: 1, sha256: "0".repeat(64) }),
    ).toThrow(ImportError);
    expect(() =>
      detectArtifact({ name: "unknown.json", text: "{\"foo\":1}", bytes: 9, sha256: "0".repeat(64) }),
    ).toThrow(ImportError);
  });
});
