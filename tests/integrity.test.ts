import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { runIntegrityChecks } from "../src/core/checks/integrity";
import { detectArtifact } from "../src/core/importers/detect";
import type { ImportedArtifact } from "../src/core/importers/types";

function makeArtifact(relPath: string, shaOverride = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"): ImportedArtifact {
  const text = readFileSync(resolve(process.cwd(), relPath), "utf-8");
  const det = detectArtifact({
    name: relPath.split("/").pop()!,
    text,
    bytes: Buffer.byteLength(text, "utf-8"),
    sha256: shaOverride,
  });
  return {
    ...det,
    id: relPath,
    fileName: relPath.split("/").pop()!,
    fileBytes: Buffer.byteLength(text, "utf-8"),
    fileSha256: shaOverride,
    importedAt: "2026-12-04T00:00:00Z",
  } as ImportedArtifact;
}

describe("motor de verificações de integridade", () => {
  it("emite avisos factuais da PoC 0.1 mesmo sem artefatos importados", () => {
    const checks = runIntegrityChecks([]);
    const pos = checks.find((c) => c.id === "positional-encoding-declared");
    const sched = checks.find((c) => c.id === "lr-schedule-coverage");
    const sha = checks.find((c) => c.id === "tokenizer-sha-match");
    expect(pos?.severity).toBe("aviso");
    expect(sched?.severity).toBe("aviso");
    expect(sha?.severity).toBe("pendente");
  });

  it("valida correspondência de SHA quando train_meta, val_meta e tokenizer coincidem", () => {
    const checks = runIntegrityChecks([
      makeArtifact("tests/fixtures/data_manifest.synthetic.json"),
      makeArtifact("tests/fixtures/train_meta.synthetic.json"),
      makeArtifact("tests/fixtures/val_meta.synthetic.json"),
      makeArtifact("tests/fixtures/tokenizer.synthetic.json", "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"),
    ]);
    expect(checks.find((c) => c.id === "tokenizer-sha-match")?.severity).toBe("ok");
    expect(checks.find((c) => c.id === "manifest-vs-meta-tokens")?.severity).toBe("ok");
  });

  it("sinaliza crítico se tokenizer.json tiver SHA divergente do registrado em train_meta", () => {
    const checks = runIntegrityChecks([
      makeArtifact("tests/fixtures/train_meta.synthetic.json"),
      makeArtifact("tests/fixtures/val_meta.synthetic.json"),
      makeArtifact("tests/fixtures/tokenizer.synthetic.json", "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"),
    ]);
    expect(checks.find((c) => c.id === "tokenizer-sha-match")?.severity).toBe("critico");
  });

  it("sinaliza crítico se corpus JSONL possuir licença não-comercial e ok quando comercial", () => {
    const bad = runIntegrityChecks([makeArtifact("tests/fixtures/corpus.synthetic.jsonl")]);
    expect(bad.find((c) => c.id === "license-compliance")?.severity).toBe("critico");

    const good = runIntegrityChecks([makeArtifact("schemas/exemplo_documento_saude.jsonl")]);
    expect(good.find((c) => c.id === "license-compliance")?.severity).toBe("ok");
  });
});
