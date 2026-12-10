"""Pipeline OMNUS Saúde 20B — Modo Fatiado (Shards de 1B tokens, Nativo Windows/Linux).

Projetado para PCs com boa CPU/RAM (ex: Ryzen 7 5700 + 32 GB RAM) e SEM gastar disco:
  - Processa 1 lote (shard) de 1 bilhão de tokens (~2 GB) por vez;
  - Assim que `shard_XX.bin` + `shard_XX_meta.json` ficam prontos, envia automaticamente
    para o Google Drive (`rclone`) e/ou Hugging Face Hub (`--hf-repo`);
  - Após confirmar o upload, APAGA imediatamente os temporários e o shard local;
  - Pico de disco no PC: < 12–15 GB durante todo o processo de 20B tokens!
  - Retomável: grava `progresso_shards.json`; se desligar o PC, continua do próximo shard.

Mantém 100% a mistura validada (55% Saúde / 45% Base Geral), gopher_saude(),
classificador médico em prosa clínica, PII/LGPD e descontaminação 13-gramas.
"""
import argparse
import datetime
import gc
import hashlib
import itertools
import json
import os
import random
import re
import shutil
import subprocess
import time
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import fasttext
import ftfy
import numpy as np
from datasketch import LeanMinHash, MinHash, MinHashLSH
from datasets import load_dataset
from huggingface_hub import HfApi, hf_hub_download
from sklearn.feature_extraction.text import HashingVectorizer
from sklearn.linear_model import LogisticRegression
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

from config import (
    ARQS_PROSA_CLINICA,
    CHARS_POR_TOKEN,
    FATIAS,
    HF_TOKEN_OPT,
    LICENCAS_CODIGO_OK,
    LIMIAR_IDIOMA,
    MAX_CHARS,
    MIN_CHARS,
    PESOS_ANNEAL,
    SEED,
    TERMOS_BIOMED_EN,
    TERMOS_SAUDE_PT,
    VOCAB_SIZE,
    montar_fontes,
    peso_categoria,
)

PONTUACAO = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~«»“”‘’…–—"
TERMINAIS = (".", "!", "?", '"', "”", "'", "’", "…", ":", ";")
AVISOS = (
    "javascript", "uso de cookies", "usamos cookies", "utiliza cookies",
    "aceitar cookies", "política de cookies", "política de privacidade",
    "politica de privacidade", "termos de uso", "cookie policy",
    "uses cookies", "privacy policy", "terms of use",
)
STOP_WORDS = {
    "por": set(
        "de a o que e do da em um para é com não uma os no se na por mais as dos como mas foi ao ele das "
        "tem à seu sua ou ser quando muito há nos já está eu também só pelo pela até isso ela entre era "
        "depois sem mesmo aos ter seus quem nas me esse eles estão você tinha foram essa num nem suas meu".split()
    ),
    "eng": {"the", "be", "to", "of", "and", "that", "have", "with"},
}

RE_EMAIL = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
RE_CPF = re.compile(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b")
RE_CNPJ = re.compile(r"\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}\b")
RE_TEL = re.compile(r"(?:\+55\s?)?(?:\(?\d{2}\)?\s?)(?:9?\d{4}[-.\s]?\d{4})\b")
RE_IP = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")


def limpar_texto(texto: str, categoria: str) -> str:
    texto = texto.replace("\r\n", "\n").replace("\r", "\n")
    if categoria == "codigo":
        return unicodedata.normalize("NFC", texto).strip("\n")
    texto = unicodedata.normalize("NFC", ftfy.fix_text(texto))
    linhas = [re.sub(r"[ \t\u00a0]+", " ", l).strip() for l in texto.split("\n")]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(linhas)).strip()


def fatiar_doc_longo(texto: str, max_chars: int = 75_000):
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


def gopher_saude(texto: str):
    palavras = texto.split()
    n = len(palavras)
    if n < 15:
        return "gopher_saude_poucas_palavras"
    if n > 100_000:
        return "gopher_saude_muitas_palavras"
    media = sum(len(p.strip(PONTUACAO)) for p in palavras) / n
    if not 3 <= media <= 13:
        return "gopher_saude_tamanho_medio_palavra"
    linhas = [l for l in texto.split("\n") if l.strip()]
    if sum(l.lstrip().startswith(("•", "-", "*", "·", "–", "‣")) for l in linhas) / max(1, len(linhas)) > 0.98:
        return "gopher_saude_marcadores"
    return None


def aplicar_regras_web(texto: str, lingua: str = "por"):
    if "lorem ipsum" in texto.lower():
        return None, "c4_lorem_ipsum"
    linhas = [l for l in texto.split("\n") if not any(a in l.lower() for a in AVISOS)]
    texto = "\n".join(linhas).strip()
    if len(re.findall(r"[.!?…](?:\s|$)", texto)) < 3:
        return None, "c4_menos_de_3_frases"
    cheias = [l for l in texto.split("\n") if l.strip()]
    if not cheias or sum(l.rstrip().endswith(TERMINAIS) for l in cheias) / len(cheias) < 0.12:
        return None, "fineweb_pontuacao_final"
    palavras = texto.split()
    n = len(palavras)
    if n < 50:
        return None, "gopher_poucas_palavras"
    if n > 100_000:
        return None, "gopher_muitas_palavras"
    media = sum(len(p.strip(PONTUACAO)) for p in palavras) / n
    if not 3 <= media <= 10:
        return None, "gopher_tamanho_medio_palavra"
    if sum(any(c.isalpha() for c in p) for p in palavras) / n < 0.8:
        return None, "gopher_sem_letras"
    if sum(p.lower().strip(PONTUACAO) in STOP_WORDS.get(lingua, set()) for p in palavras) < 2:
        return None, "gopher_stop_words"
    return texto, None


def anonimizar_pii(texto: str, categoria: str) -> str:
    if categoria == "codigo":
        return texto
    texto = RE_EMAIL.sub("usuario@exemplo.com", texto)
    texto = RE_CPF.sub("000.000.000-00", texto)
    texto = RE_CNPJ.sub("00.000.000/0000-00", texto)
    texto = RE_TEL.sub("(00) 00000-0000", texto)
    texto = RE_IP.sub("0.0.0.0", texto)
    return texto


class DeduplicadorLote:
    """Deduplicação exata + MinHash por lote (cabe com folga em 32 GB RAM)."""

    def __init__(self):
        self.hashes = set()
        self.lsh = MinHashLSH(threshold=0.8, num_perm=112)
        self._idx = 0

    def verificar(self, texto: str):
        h = hashlib.sha256(texto.encode("utf-8")).hexdigest()
        if h in self.hashes:
            return "dedup_exata", h
        palavras = re.findall(r"\w+", texto.lower())
        if len(palavras) >= 15:
            mh = MinHash(num_perm=112)
            for i in range(0, min(len(palavras) - 4, 400)):
                mh.update(" ".join(palavras[i:i + 5]).encode("utf-8"))
            lmh = LeanMinHash(mh)
            if self.lsh.query(lmh):
                return "dedup_minhash", h
            self.lsh.insert(str(self._idx), lmh)
            self._idx += 1
        self.hashes.add(h)
        return None, h


def carregar_glotlid(cache_dir: Path):
    modelo_path = hf_hub_download("cis-lmu/glotlid", "model.bin", cache_dir=str(cache_dir), token=HF_TOKEN_OPT)
    return fasttext.load_model(modelo_path)


def detectar_idioma(modelo, texto: str):
    amostra = texto[:1000].replace("\n", " ")
    labels, probs = modelo.predict(amostra, k=1)
    return labels[0].replace("__label__", ""), float(probs[0])


def carregar_ngramas_benchmarks():
    ngramas = set()
    for repo in ["eduagarcia/enem_challenge", "portuguese-benchmark-datasets/BLUEX", "eduagarcia/oab_exams"]:
        try:
            ds = load_dataset(repo, split="train", token=HF_TOKEN_OPT)
            for row in ds:
                partes = [str(v) for v in row.values() if isinstance(v, str) and len(v) > 20]
                palavras = re.findall(r"\w+", " ".join(partes).lower())
                for i in range(max(0, len(palavras) - 12)):
                    ngramas.add(" ".join(palavras[i:i + 13]))
        except Exception:
            continue
    return ngramas


def contaminado(texto: str, ngramas_bench: set) -> bool:
    if not ngramas_bench:
        return False
    palavras = re.findall(r"\w+", texto.lower())
    for i in range(0, max(0, len(palavras) - 12), 5):
        if " ".join(palavras[i:i + 13]) in ngramas_bench:
            return True
    return False


def ler_fonte_stream(fonte: dict, seed_shard: int):
    if fonte["tipo"] == "local":
        pasta = Path(fonte["pasta"])
        arqs = [pasta / a for a in fonte["arquivos"] if (pasta / a).exists()]
        itens = []
        for arq in arqs:
            with open(arq, encoding="utf-8") as fh:
                for line in fh:
                    if not line.strip():
                        continue
                    reg = json.loads(line)
                    txt = reg.get("text", "")
                    if not txt:
                        continue
                    for bloco in (fatiar_doc_longo(txt) if fonte["categoria"] == "saude_ouro_pt" else [txt]):
                        itens.append({"texto": bloco, "meta": {"arquivo": arq.name}})
        random.Random(seed_shard).shuffle(itens)
        for it in itens:
            yield it
    else:
        ds = load_dataset(fonte["repo"], name=fonte["config"], split="train", streaming=True, token=HF_TOKEN_OPT)
        ds = ds.shuffle(seed=seed_shard, buffer_size=10_000)
        for row in ds:
            if fonte["campo"] is None:
                textos = [v for k, v in row.items() if isinstance(v, str) and len(v) >= 20 and k not in ("id", "url", "dump", "date", "file_path", "language", "lang")]
                if len(textos) < 2:
                    continue
                textos.sort(key=len, reverse=True)
                txt = textos[0].strip() + "\n\n" + textos[1].strip()
            else:
                txt = row.get(fonte["campo"], "")
            if txt:
                yield {"texto": txt, "meta": {"license": row.get("license", "")}}


def enviar_arquivo(local_path: Path, rclone_remote: str, hf_repo: str):
    """Envia um arquivo para Google Drive (rclone) e/ou Hugging Face Hub e só retorna se der sucesso."""
    if rclone_remote:
        cmd = ["rclone", "copy", str(local_path), rclone_remote, "--progress", "--transfers", "4"]
        print(f"  ☁ Enviando {local_path.name} ({local_path.stat().st_size / (1024*1024):.1f} MB) → {rclone_remote}...")
        subprocess.run(cmd, check=True)
    if hf_repo:
        print(f"  🤗 Enviando {local_path.name} → Hugging Face ({hf_repo})...")
        api = HfApi(token=os.environ.get("HF_TOKEN"))
        api.create_repo(repo_id=hf_repo, repo_type="dataset", exist_ok=True, private=True)
        api.upload_file(path_or_fileobj=str(local_path), path_in_repo=local_path.name, repo_id=hf_repo, repo_type="dataset")


def treinar_ou_carregar_tokenizer(work_dir: Path, fontes: list, rclone_remote: str, hf_repo: str) -> Tokenizer:
    tok_path = work_dir / "tokenizer.json"
    if tok_path.exists() and tok_path.stat().st_size > 100_000:
        return Tokenizer.from_file(str(tok_path))

    print(f"▶ Treinando Tokenizer BPE {VOCAB_SIZE:,} tokens (1 vez, reaproveitado em todos os shards)...")
    amostras = []
    for f in fontes:
        quota = max(800, int(40_000 * peso_categoria(f["categoria"]) / 2))
        n = 0
        for doc in ler_fonte_stream(f, SEED):
            txt = limpar_texto(doc["texto"], f["categoria"])
            if MIN_CHARS <= len(txt) <= MAX_CHARS:
                amostras.append(txt[:8000])
                n += 1
                if n >= quota:
                    break
        print(f"  - {f['nome']:20s}: {n:,} docs amostrados")

    random.Random(SEED).shuffle(amostras)
    tok = Tokenizer(models.BPE(unk_token="<unk>"))
    tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    tok.decoder = decoders.ByteLevel()
    trainer = trainers.BpeTrainer(
        vocab_size=VOCAB_SIZE,
        special_tokens=["<eos>", "<pad>", "<unk>"],
        initial_alphabet=pre_tokenizers.ByteLevel.alphabet(),
    )
    tok.train_from_iterator(amostras, trainer=trainer)
    tok.save(str(tok_path))
    enviar_arquivo(tok_path, rclone_remote, hf_repo)
    return tok


def treinar_classificadores_lote(fontes: list, saude_dir: Path):
    vet = HashingVectorizer(n_features=2**20, ngram_range=(1, 2), alternate_sign=False)
    pos_qual, neg_web, pos_med = [], [], []
    for f in fontes:
        if f["nome"] == "wikipedia_pt":
            for d in itertools.islice(ler_fonte_stream(f, SEED + 7), 4000):
                pos_qual.append(d["texto"][:5000])
        elif f["nome"] == "fineweb2_pt":
            for d in itertools.islice(ler_fonte_stream(f, SEED + 7), 4000):
                neg_web.append(d["texto"][:5000])
        elif f["nome"] == "saude_ouro_pt":
            for d in ler_fonte_stream(f, SEED + 7):
                if (d.get("meta") or {}).get("arquivo") in ARQS_PROSA_CLINICA:
                    pos_med.append(d["texto"][:5000])
                    if len(pos_med) >= 4000:
                        break

    X = vet.transform(pos_qual + neg_web)
    y = np.array([1] * len(pos_qual) + [0] * len(neg_web))
    clf_qual = LogisticRegression(C=1.0, max_iter=2000).fit(X, y)
    lim_baixa, lim_alta = [float(x) for x in np.quantile(clf_qual.predict_proba(vet.transform(neg_web))[:, 1], [0.20, 0.50])]

    Xm = vet.transform(pos_med + neg_web)
    ym = np.array([1] * len(pos_med) + [0] * len(neg_web))
    clf_med = LogisticRegression(C=1.0, max_iter=2000).fit(Xm, ym)
    lim_med = min(0.55, max(0.30, float(np.quantile(clf_med.predict_proba(vet.transform(neg_web))[:, 1], 0.80))))
    print(f"✔ Classificadores prontos | qual: {lim_baixa:.3f}/{lim_alta:.3f} | médico >= {lim_med:.3f}")
    return vet, clf_qual, lim_baixa, lim_alta, clf_med, lim_med


def gerar_um_shard(
    shard_idx: int,
    tokens_por_shard: int,
    fontes: list,
    tok: Tokenizer,
    glotlid,
    clf_pack,
    ngramas_bench: set,
    work_dir: Path,
    pesos_alvo: dict,
    prefixo: str = "shard",
):
    vet, clf_qual, lim_baixa, lim_alta, clf_med, lim_med = clf_pack
    eos_id = tok.token_to_id("<eos>")
    seed_shard = SEED + 1000 * (shard_idx + 1)

    alvos_fatia = {k: int(tokens_por_shard * p) for k, p in pesos_alvo.items() if p > 0}
    tmp_dir = work_dir / f"_tmp_{prefixo}_{shard_idx:02d}"
    if tmp_dir.exists():
        shutil.rmtree(tmp_dir, ignore_errors=True)
    tmp_dir.mkdir(parents=True, exist_ok=True)

    tokens_por_fatia = Counter()
    arquivos_fatia = {}

    def gravar_ids(fatia: str, ids: list):
        p = tmp_dir / f"{fatia}.bin"
        arquivos_fatia[fatia] = p
        with open(p, "ab") as fb:
            np.asarray(ids, dtype=np.uint16).tofile(fb)
        tokens_por_fatia[fatia] += len(ids)

    for fonte in fontes:
        cat = fonte["categoria"]
        if cat == "web_pt":
            alvo_cat = alvos_fatia.get("web_pt_alta", 0) + alvos_fatia.get("saude_web_pt", 0)
        else:
            alvo_cat = alvos_fatia.get(cat, 0)
        if alvo_cat <= 0:
            continue

        # Se já atingiu a cota dessa categoria com outra fonte (ex: fineweb2 + finepdfs), pula
        if cat != "web_pt" and tokens_por_fatia[cat] >= alvo_cat:
            continue

        dedup = DeduplicadorLote()
        lingua = (fonte["idioma"] or "por")[:3]
        t0 = time.time()
        lote_ids_cat = defaultdict(list)

        for doc in ler_fonte_stream(fonte, seed_shard):
            txt = doc["texto"]
            meta = doc["meta"]
            if fonte.get("licencas_ok") and str(meta.get("license", "")).lower() not in fonte["licencas_ok"]:
                continue
            txt = limpar_texto(txt, cat)
            if not (MIN_CHARS <= len(txt) <= MAX_CHARS):
                continue
            if fonte.get("idioma"):
                lid, conf = detectar_idioma(glotlid, txt)
                if lid != fonte["idioma"] or conf < LIMIAR_IDIOMA:
                    continue
            if fonte.get("filtro_biomedico") and len(TERMOS_BIOMED_EN.findall(txt)) < 2:
                continue
            if cat == "saude_ouro_pt":
                if gopher_saude(txt):
                    continue
            elif cat in ("web_pt", "ref_pt"):
                txt, mot = aplicar_regras_web(txt, lingua)
                if mot:
                    continue
            if contaminado(txt, ngramas_bench):
                continue
            mot_d, _ = dedup.verificar(txt)
            if mot_d:
                continue

            if cat == "web_pt":
                X1 = vet.transform([txt[:5000]])
                nq = float(clf_qual.predict_proba(X1)[0, 1])
                if nq < lim_baixa:
                    continue
                nm = float(clf_med.predict_proba(X1)[0, 1])
                nt = len(TERMOS_SAUDE_PT.findall(txt))
                if (nm >= lim_med and nt >= 1) or nt >= 3:
                    fatia = "saude_web_pt"
                elif nq >= lim_alta:
                    fatia = "web_pt_alta"
                else:
                    continue
                if tokens_por_fatia[fatia] + len(lote_ids_cat[fatia]) >= alvos_fatia.get(fatia, 0):
                    if (tokens_por_fatia["web_pt_alta"] >= alvos_fatia.get("web_pt_alta", 0)
                            and tokens_por_fatia["saude_web_pt"] >= alvos_fatia.get("saude_web_pt", 0)):
                        break
                    continue
            else:
                fatia = cat

            txt = anonimizar_pii(txt, cat)
            ids = tok.encode(txt).ids + [eos_id]
            lote_ids_cat[fatia].extend(ids)
            if len(lote_ids_cat[fatia]) >= 500_000:
                gravar_ids(fatia, lote_ids_cat[fatia])
                lote_ids_cat[fatia].clear()

            if cat != "web_pt" and tokens_por_fatia[fatia] + len(lote_ids_cat[fatia]) >= alvos_fatia.get(fatia, 0):
                break

        for fatia, buf in lote_ids_cat.items():
            if buf:
                gravar_ids(fatia, buf)
        print(f"  [{prefixo}_{shard_idx:02d}] {fonte['nome']:20s} concluído em {time.time()-t0:.0f}s | acum={dict(tokens_por_fatia)}")
        del dedup
        gc.collect()

    # Embaralhar blocos de 256k tokens de todas as fatias no arquivo final do shard
    bin_final = work_dir / f"{prefixo}_{shard_idx:02d}.bin"
    meta_final = work_dir / f"{prefixo}_{shard_idx:02d}_meta.json"
    rng = np.random.default_rng(seed_shard)
    mmaps = {f: np.memmap(p, dtype=np.uint16, mode="r") for f, p in arquivos_fatia.items() if p.exists() and p.stat().st_size > 0}
    restantes = {f: len(mm) for f, mm in mmaps.items()}
    ponteiros = {f: 0 for f in mmaps}
    hasher = hashlib.sha256()
    tot_gravado = 0

    with open(bin_final, "wb") as fb:
        while any(v > 0 for v in restantes.values()):
            cands = [k for k, v in restantes.items() if v > 0]
            ps = np.array([restantes[k] for k in cands], dtype=np.float64)
            ps /= ps.sum()
            esc = cands[int(rng.choice(len(cands), p=ps))]
            ped = min(262_144, restantes[esc])
            pos = ponteiros[esc]
            raw = np.asarray(mmaps[esc][pos:pos + ped], dtype=np.uint16).tobytes()
            fb.write(raw)
            hasher.update(raw)
            ponteiros[esc] += ped
            restantes[esc] -= ped
            tot_gravado += ped

    for mm in mmaps.values():
        del mm
    gc.collect()
    shutil.rmtree(tmp_dir, ignore_errors=True)

    tok_sha = hashlib.sha256((work_dir / "tokenizer.json").read_bytes()).hexdigest()
    meta = {
        "shard": f"{prefixo}_{shard_idx:02d}",
        "tokens": tot_gravado,
        "sha256": hasher.hexdigest(),
        "tokenizer_sha": tok_sha,
        "fatias": dict(tokens_por_fatia),
        "criado_em": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
    }
    meta_final.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    return bin_final, meta_final, meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--num-shards", type=int, default=20, help="20 shards × 1B = 20B tokens")
    ap.add_argument("--tokens-por-shard", type=int, default=1_000_000_000, help="Tokens por shard (ex: 10_000_000 para teste rápido)")
    ap.add_argument("--work-dir", type=Path, default=Path("C:/omnus_20b_tmp"))
    ap.add_argument("--saude-dir", type=Path, required=True)
    ap.add_argument("--rclone-remote", default="", help="Ex: gdrive:omnus_saude_1b_20b_shards")
    ap.add_argument("--hf-repo", default="", help="Ex: usuario/omnus-saude-1b-20b")
    ap.add_argument("--manter-local", action="store_true", help="Não apagar o .bin local após upload")
    args = ap.parse_args()

    if not args.rclone_remote and not args.hf_repo and not args.manter_local:
        print("⚠ Aviso: nenhum destino remoto (--rclone-remote ou --hf-repo) informado; mantendo shards localmente.")
        args.manter_local = True

    args.work_dir.mkdir(parents=True, exist_ok=True)
    prog_path = args.work_dir / "progresso_shards.json"
    progresso = json.loads(prog_path.read_text(encoding="utf-8")) if prog_path.exists() else {"concluidos": {}, "val": None, "anneal": None}

    fontes = montar_fontes(args.saude_dir)
    tok = treinar_ou_carregar_tokenizer(args.work_dir, fontes, args.rclone_remote, args.hf_repo)
    glotlid = carregar_glotlid(args.work_dir / "_cache_glotlid")
    clf_pack = treinar_classificadores_lote(fontes, args.saude_dir)
    ngramas_bench = carregar_ngramas_benchmarks()
    pesos_base = {k: v["peso"] for k, v in FATIAS.items()}

    # 1. Gerar val.bin (1% de 1 shard ou 5M tokens) se ainda não existir
    if not progresso["val"]:
        print("\n▶ Gerando val_00.bin...")
        b_val, m_val, meta_v = gerar_um_shard(0, min(5_000_000, max(200_000, args.tokens_por_shard // 10)),
                                              fontes, tok, glotlid, clf_pack, ngramas_bench, args.work_dir, pesos_base, prefixo="val")
        enviar_arquivo(b_val, args.rclone_remote, args.hf_repo)
        enviar_arquivo(m_val, args.rclone_remote, args.hf_repo)
        if not args.manter_local:
            b_val.unlink(missing_ok=True)
        progresso["val"] = meta_v
        prog_path.write_text(json.dumps(progresso, indent=2, ensure_ascii=False), encoding="utf-8")

    # 2. Gerar os N shards de treino (cada um sobe pro Drive/HF e apaga do PC!)
    for idx in range(args.num_shards):
        chave = f"shard_{idx:02d}"
        if chave in progresso["concluidos"]:
            print(f"✔ {chave} já concluído e enviado — pulando.")
            continue
        print(f"\n==================== GERANDO {chave} ({idx+1}/{args.num_shards}) ====================")
        b_path, m_path, meta_s = gerar_um_shard(
            idx, args.tokens_por_shard, fontes, tok, glotlid, clf_pack, ngramas_bench, args.work_dir, pesos_base, prefixo="shard"
        )
        enviar_arquivo(b_path, args.rclone_remote, args.hf_repo)
        enviar_arquivo(m_path, args.rclone_remote, args.hf_repo)
        if not args.manter_local:
            b_path.unlink(missing_ok=True)
            print(f"🧹 {b_path.name} removido do SSD local após upload confirmado!")
        progresso["concluidos"][chave] = meta_s
        prog_path.write_text(json.dumps(progresso, indent=2, ensure_ascii=False), encoding="utf-8")

    # 3. Gerar anneal_00.bin (30% Saúde PT-BR Ouro!)
    if not progresso["anneal"]:
        print("\n▶ Gerando anneal_00.bin (fase final com 30% Saúde PT-BR Ouro)...")
        b_an, m_an, meta_a = gerar_um_shard(99, args.tokens_por_shard, fontes, tok, glotlid, clf_pack, ngramas_bench, args.work_dir, PESOS_ANNEAL, prefixo="anneal")
        enviar_arquivo(b_an, args.rclone_remote, args.hf_repo)
        enviar_arquivo(m_an, args.rclone_remote, args.hf_repo)
        if not args.manter_local:
            b_an.unlink(missing_ok=True)
        progresso["anneal"] = meta_a
        prog_path.write_text(json.dumps(progresso, indent=2, ensure_ascii=False), encoding="utf-8")

    # 4. Enviar manifesto consolidado
    enviar_arquivo(prog_path, args.rclone_remote, args.hf_repo)
    tot = sum(v["tokens"] for v in progresso["concluidos"].values())
    print(f"\n🎉 CONCLUÍDO! {len(progresso['concluidos'])} shards enviados ({tot:,} tokens de treino)!")


if __name__ == "__main__":
    main()
