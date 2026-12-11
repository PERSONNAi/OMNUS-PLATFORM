"""Estágio 1 — Ingestão Paralela e Filtros Heurísticos (Datatrove).

Executa em paralelo (LocalPipelineExecutor) sobre todas as 10 fontes:
  - Fontes locais de Saúde (saude_ouro_pt, saude_pmc_en, mesh_bilingue):
    fatiamento de PCDTs longos (>75k chars), limpeza ftfy/NFC e gopher_saude()
    sem regras_c4 (preservando listas clínicas, CID-10/11, SIGTAP e ANVISA).
  - Fontes Hugging Face (fineweb-2, finepdfs, wikipedia, fineweb-edu biomédico,
    codeparrot permissivo, finemath, finetranslations):
    leitura em streaming paralelo com GlotLID + Gopher + C4 (sem ponto final).
"""
import argparse
import hashlib
import json
import re
import unicodedata
from pathlib import Path

import ftfy
from datatrove.data import Document
from datatrove.executor.local import LocalPipelineExecutor
from datatrove.pipeline.base import PipelineStep
from datatrove.pipeline.filters import (
    C4QualityFilter,
    GopherQualityFilter,
    GopherRepetitionFilter,
    LanguageFilter,
)
from datatrove.pipeline.filters.base_filter import BaseFilter
from datatrove.pipeline.readers import HuggingFaceDatasetReader, JsonlReader
from datatrove.pipeline.writers import JsonlWriter

from config import (
    CHARS_POR_TOKEN,
    LICENCAS_CODIGO_OK,
    LIMIAR_IDIOMA,
    MAX_CHARS,
    MIN_CHARS,
    PERFIS,
    TERMOS_BIOMED_EN,
    montar_fontes,
    peso_categoria,
    resolver_dirs,
)

PONTUACAO = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~«»“”‘’…–—"

STOP_WORDS_PT = (
    "de", "a", "o", "que", "e", "do", "da", "em", "um", "para", "é", "com", "não", "uma", "os", "no", "se", "na",
    "por", "mais", "as", "dos", "como", "mas", "foi", "ao", "ele", "das", "tem", "à", "seu", "sua", "ou", "ser",
    "quando", "muito", "há", "nos", "já", "está", "eu", "também", "só", "pelo", "pela", "até", "isso", "ela",
    "entre", "era", "depois", "sem", "mesmo", "aos", "ter", "seus", "quem", "nas", "me", "esse", "eles", "estão",
    "você", "tinha", "foram", "essa", "num", "nem", "suas", "meu",
)


def _fatiar_doc_longo(texto: str, max_chars: int = 75_000):
    if len(texto) <= max_chars:
        return [texto]
    cabecalho = texto.split("\n", 1)[0][:250]
    blocos, atual, tam = [], [], 0
    for par in texto.split("\n\n"):
        if tam + len(par) + 2 > max_chars and atual:
            blocos.append("\n\n".join(atual))
            atual = [cabecalho, par]
            tam = len(cabecalho) + len(par) + 2
        else:
            atual.append(par)
            tam += len(par) + 2
    if atual:
        blocos.append("\n\n".join(atual))
    return blocos


class NormalizarEFatiarStep(PipelineStep):
    """Aplica ftfy + NFC, fatiamento de PCDTs longos, e anota fonte/categoria/hash."""

    name = "normalizar_e_fatiar"

    def __init__(self, fonte_nome: str, categoria: str, limite_tokens_task: int = 0):
        super().__init__()
        self.fonte_nome = fonte_nome
        self.categoria = categoria
        self.limite_tokens_task = limite_tokens_task

    def run(self, data, rank: int = 0, world_size: int = 1):
        tokens_acum = 0
        for doc in data:
            txt = (doc.text or "").replace("\r\n", "\n").replace("\r", "\n")
            if self.categoria == "codigo":
                txt = unicodedata.normalize("NFC", txt).strip("\n")
            else:
                txt = unicodedata.normalize("NFC", ftfy.fix_text(txt))
                linhas = [re.sub(r"[ \t\u00a0]+", " ", l).strip() for l in txt.split("\n")]
                txt = re.sub(r"\n{3,}", "\n\n", "\n".join(linhas)).strip()

            if not txt:
                continue
            blocos = _fatiar_doc_longo(txt) if self.categoria == "saude_ouro_pt" else [txt]
            for idx_b, bloco in enumerate(blocos):
                if not (MIN_CHARS <= len(bloco) <= MAX_CHARS):
                    continue
                h = hashlib.sha256(bloco.encode("utf-8")).hexdigest()
                meta = dict(doc.metadata or {})
                meta.update({"fonte": self.fonte_nome, "categoria": self.categoria, "hash": h, "bloco": idx_b})
                novo = Document(text=bloco, id=f"{self.fonte_nome}:{doc.id}:{idx_b}", metadata=meta)
                yield novo
                tokens_acum += int(len(bloco) / CHARS_POR_TOKEN)
                if self.limite_tokens_task and tokens_acum >= self.limite_tokens_task:
                    return


class GopherSaudeFilter(BaseFilter):
    """Filtro calibrado para o Núcleo Ouro de Saúde (sem C4 de ponto final)."""

    name = "gopher_saude"

    def filter(self, doc: Document):
        palavras = doc.text.split()
        n = len(palavras)
        if n < 15:
            return False, "gopher_saude_poucas_palavras"
        if n > 100_000:
            return False, "gopher_saude_muitas_palavras"
        media = sum(len(p.strip(PONTUACAO)) for p in palavras) / n
        if not 3 <= media <= 13:
            return False, "gopher_saude_tamanho_medio_palavra"
        linhas = [l for l in doc.text.split("\n") if l.strip()]
        if sum(l.lstrip().startswith(("•", "-", "*", "·", "–", "‣")) for l in linhas) / max(1, len(linhas)) > 0.98:
            return False, "gopher_saude_marcadores"
        return True


class FiltroBiomedicoEnFilter(BaseFilter):
    name = "filtro_biomedico_en"

    def filter(self, doc: Document):
        if len(TERMOS_BIOMED_EN.findall(doc.text)) < 2:
            return False, "nao_biomedico_en"
        return True


class FiltroLicencaCodigoFilter(BaseFilter):
    name = "filtro_licenca_codigo"

    def filter(self, doc: Document):
        lic = str((doc.metadata or {}).get("license", "")).lower().strip()
        if lic not in LICENCAS_CODIGO_OK:
            return False, "licenca_nao_permissiva"
        return True


def preparar_entrada_local(fonte: dict, staging_dir: Path) -> Path:
    """Consolida os arquivos explícitos de uma fonte local em uma pasta de entrada limpa."""
    dst = staging_dir / fonte["nome"]
    dst.mkdir(parents=True, exist_ok=True)
    out_file = dst / "entrada.jsonl"
    if out_file.exists() and out_file.stat().st_size > 1000:
        return dst
    pasta_orig = Path(fonte["pasta"])
    with open(out_file, "w", encoding="utf-8") as fout:
        for arq_nome in fonte["arquivos"]:
            p = pasta_orig / arq_nome
            if not p.exists():
                continue
            with open(p, "r", encoding="utf-8") as fin:
                for i, line in enumerate(fin):
                    if not line.strip():
                        continue
                    reg = json.loads(line)
                    txt = reg.get("text", "")
                    if not txt:
                        continue
                    fout.write(json.dumps({
                        "id": reg.get("id", f"{arq_nome}:{i}"),
                        "text": txt,
                        "arquivo": arq_nome,
                        "license": reg.get("license", fonte["licenca"]),
                    }, ensure_ascii=False) + "\n")
    return dst


def _adaptar_paralelo(self, data: dict, path: str, id_in_file):
    og = str(data.get("og_full_text") or "").strip()
    tr = str(data.get("translated_text") or "").strip()
    txt = f"{og}\n\n{tr}".strip() if (og and tr) else (og or tr)
    return {"text": txt, "id": str(data.get("id") or id_in_file), "metadata": {"url": data.get("url", "")}}


def executar_fonte(fonte: dict, pipe: Path, perfil: dict, limpar_temp: bool = False):
    nome = fonte["nome"]
    cat = fonte["categoria"]
    saida = pipe / "01_limpo" / nome
    marcador = saida / "_concluido.flag"
    if marcador.exists():
        print(f"✔ [{nome}] já concluído em {saida}")
        return

    tasks = 1 if fonte["tipo"] == "local" else perfil["tasks"]
    workers = 1 if fonte["tipo"] == "local" else perfil["workers"]
    alvo_total = int(perfil["train_tokens"] * peso_categoria(cat) * fonte.get("fator_coleta", 1.0))
    limite_task = 0 if fonte["tipo"] == "local" else max(50_000, alvo_total // tasks)

    if fonte["tipo"] == "local":
        pasta_in = preparar_entrada_local(fonte, pipe / "00_catalogo" / "local_staging")
        reader = JsonlReader(str(pasta_in), glob_pattern="*.jsonl", text_key="text", id_key="id")
    else:
        ds_opts = {"split": "train"}
        if fonte.get("config"):
            ds_opts["name"] = fonte["config"]
        if fonte.get("campo") is None:
            reader = HuggingFaceDatasetReader(
                dataset=fonte["repo"],
                dataset_options=ds_opts,
                streaming=True,
                adapter=_adaptar_paralelo,
            )
        else:
            reader = HuggingFaceDatasetReader(
                dataset=fonte["repo"],
                dataset_options=ds_opts,
                streaming=True,
                text_key=fonte["campo"],
            )

    def _excl(sub: str):
        return None if limpar_temp else JsonlWriter(str(pipe / "removidos" / nome / sub))

    etapas = [reader]
    if fonte.get("licencas_ok"):
        etapas.append(FiltroLicencaCodigoFilter(exclusion_writer=_excl("licenca")))

    etapas.append(NormalizarEFatiarStep(nome, cat, limite_tokens_task=limite_task))

    if fonte.get("idioma"):
        etapas.append(
            LanguageFilter(
                languages=[fonte["idioma"]],
                language_threshold=LIMIAR_IDIOMA,
                backend="glotlid",
                exclusion_writer=_excl("idioma"),
            )
        )

    if fonte.get("filtro_biomedico"):
        etapas.append(FiltroBiomedicoEnFilter(exclusion_writer=_excl("nao_biomedico")))

    if cat == "saude_ouro_pt":
        etapas.append(GopherSaudeFilter(exclusion_writer=_excl("gopher_saude")))
    elif cat in ("web_pt", "ref_pt"):
        etapas.append(GopherRepetitionFilter(language="por", exclusion_writer=_excl("repeticao")))
        etapas.append(GopherQualityFilter(language="por", stop_words=STOP_WORDS_PT, exclusion_writer=_excl("qualidade")))
        etapas.append(C4QualityFilter(filter_no_terminal_punct=False, exclusion_writer=_excl("c4")))

    etapas.append(JsonlWriter(str(saida)))

    print(f"\n▶ [Estágio 1] {nome} ({cat}) | tasks={tasks} workers={workers} | meta ~{alvo_total/1e6:.1f}M tokens")
    LocalPipelineExecutor(
        pipeline=etapas,
        tasks=tasks,
        workers=workers,
        logging_dir=str(pipe / "logs" / f"01_{nome}"),
    ).run()
    marcador.write_text("ok", encoding="utf-8")
    print(f"✔ [Estágio 1] {nome} concluído!")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--modo", choices=list(PERFIS.keys()), default="completo")
    ap.add_argument("--work-dir", type=Path, default=Path("/mnt/nvme/omnus_20b"))
    ap.add_argument("--run-name", default="omnus_saude_1b_20b_v1")
    ap.add_argument("--saude-dir", type=Path, required=True)
    ap.add_argument("--workers", type=int, default=0, help="Sobrescreve o número de workers (ex: 5 na Hostinger KVM 8)")
    ap.add_argument("--limpar-temporarios", action="store_true", help="Não grava pasta removidos/ em disco")
    args = ap.parse_args()

    perfil = dict(PERFIS[args.modo])
    if args.workers > 0:
        perfil["workers"] = args.workers
    _, pipe = resolver_dirs(args.work_dir, args.run_name)
    fontes = montar_fontes(args.saude_dir)
    (pipe / "00_catalogo" / "fontes.json").write_text(
        json.dumps([{k: str(v) if isinstance(v, (Path, set)) else v for k, v in f.items()} for f in fontes], indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    for f in fontes:
        executar_fonte(f, pipe, perfil, limpar_temp=args.limpar_temporarios)


if __name__ == "__main__":
    main()
