import { detectArtifact, ImportError, type RawFile } from "./detect";
import type { ImportedArtifact } from "./types";

/** Limite de segurança para leitura no navegador (tokenizers BPE têm poucos MB). */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Lê o arquivo localmente (nada é enviado para servidores) e o converte em artefato. */
export async function importFile(file: File): Promise<ImportedArtifact> {
  if (file.size > MAX_FILE_BYTES) {
    throw new ImportError(
      "Arquivo maior que 50 MB. Arquivos binários de tokens (.bin) e pesos de modelos não são importados; use os metadados (.json).",
    );
  }
  const buffer = await file.arrayBuffer();
  const raw: RawFile = {
    name: file.name,
    text: new TextDecoder("utf-8").decode(buffer),
    bytes: file.size,
    sha256: await sha256Hex(buffer),
  };
  const detected = detectArtifact(raw);
  return {
    ...detected,
    id: crypto.randomUUID(),
    fileName: file.name,
    fileBytes: file.size,
    fileSha256: raw.sha256,
    importedAt: new Date().toISOString(),
  } as ImportedArtifact;
}

export { ImportError };
