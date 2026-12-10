"""Estágio 3 — Classificadores (Qualidade PT + Domínio Médico), PII/LGPD e Descontaminação.

Executa em paralelo sobre todos os shards deduplicados de `02_dedup/`:
  1. Treina Classificador de Qualidade PT (wikipedia_pt vs fineweb2_pt);
  2. Treina Classificador de Domínio Médico (prosa clínica de saude_ouro_pt vs web_pt);
  3. Carrega índice de 13-gramas dos benchmarks ENEM, BLUEX e OAB;
  4. Anonimiza PII/LGPD (e-mail, CPF, CNPJ, telefone, IP) e divide em fatias finais
     (`04_final/<fatia>/<split>_*.jsonl.gz`), separando 1% determinístico para validação.
"""
import argparse
import gzip
import hashlib
import itertools
import json
import os
import random
import re
import shutil
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from datasets import load_dataset
from sklearn.feature_extraction.text import HashingVectorizer
from sklearn.linear_model import LogisticRegression

from config import (
    ARQS_PROSA_CLINICA,
    HF_TOKEN_OPT,
    PERFIS,
    SEED,
    TERMOS_SAUDE_PT,
    montar_fontes,
    resolver_dirs,
)

# Padrões PII / LGPD
RE_EMAIL = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
RE_CPF = re.compile(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b")
RE_CNPJ = re.compile(r"\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}\b")
RE_TEL = re.compile(r"(?:\+55\s?)?(?:\(?\d{2}\)?\s?)(?:9?\d{4}[-.\s]?\d{4})\b")
RE_IP = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")

BENCHMARKS = [
    ("eduagarcia/enem_challenge", None, "train"),
    ("portuguese-benchmark-datasets/BLUEX", None, "train"),
    ("eduagarcia/oab_exams", None, "train"),
]


def iter_jsonl_dir(pasta: Path):
    for arq in sorted(pasta.glob("*.jsonl*")):
        opener = gzip.open if arq.name.endswith(".gz") else open
        with opener(arq, "rt", encoding="utf-8") as fh:
            for line in fh:
                if line.strip():
                    yield json.loads(line)


def anonimizar_pii(texto: str, categoria: str, cont: Counter) -> str:
    if categoria == "codigo":
        return texto
    for nome, pat, sub in [
        ("email", RE_EMAIL, "usuario@exemplo.com"),
        ("cpf", RE_CPF, "000.000.000-00"),
        ("cnpj", RE_CNPJ, "00.000.000/0000-00"),
        ("telefone", RE_TEL, "(00) 00000-0000"),
        ("ip", RE_IP, "0.0.0.0"),
    ]:
        texto, n = pat.subn(sub, texto)
        if n:
            cont[nome] += n
    return texto


def carregar_ngramas_benchmarks():
    ngramas = set()
    resumo = {}
    for repo, cfg, split in BENCHMARKS:
        try:
            ds = load_dataset(repo, name=cfg, split=split, token=HF_TOKEN_OPT)
            n_q = 0
            for row in ds:
                n_q += 1
                partes = [str(v) for v in row.values() if isinstance(v, str) and len(v) > 20]
                palavras = re.findall(r"\w+", " ".join(partes).lower())
                for i in range(max(0, len(palavras) - 12)):
                    ngramas.add(" ".join(palavras[i:i + 13]))
            resumo[repo] = f"ok, {n_q} questões"
        except Exception as e:
            resumo[repo] = f"indisponivel ({type(e).__name__})"
    return ngramas, resumo


def esta_contaminado(texto: str, ngramas_bench: set) -> bool:
    if not ngramas_bench:
        return False
    palavras = re.findall(r"\w+", texto.lower())
    for i in range(0, max(0, len(palavras) - 12), 4):
        if " ".join(palavras[i:i + 13]) in ngramas_bench:
            return True
    return False


def treinar_classificadores(pipe: Path, n_exemplos: int = 8_000):
    vet = HashingVectorizer(n_features=2**20, ngram_range=(1, 2), alternate_sign=False)

    def coletar(nome_fonte, limite, filtro_fn=None):
        p = pipe / "02_dedup" / nome_fonte
        if not p.exists():
            return []
        out = []
        for d in iter_jsonl_dir(p):
            if filtro_fn and not filtro_fn(d):
                continue
            out.append((d.get("text") or "")[:5000])
            if len(out) >= limite:
                break
        random.Random(SEED).shuffle(out)
        return out

    pos_qual = coletar("wikipedia_pt", n_exemplos)
    neg_web = coletar("fineweb2_pt", n_exemplos)
    pos_med = coletar(
        "saude_ouro_pt",
        n_exemplos,
        filtro_fn=lambda d: ((d.get("metadata") or {}).get("arquivo") in ARQS_PROSA_CLINICA),
    )

    clf_qual, lim_baixa, lim_alta = None, 0.2, 0.5
    if len(pos_qual) >= 200 and len(neg_web) >= 200:
        X = vet.transform(pos_qual + neg_web)
        y = np.array([1] * len(pos_qual) + [0] * len(neg_web))
        clf_qual = LogisticRegression(C=1.0, max_iter=2000).fit(X, y)
        notas = clf_qual.predict_proba(vet.transform(neg_web))[:, 1]
        lim_baixa, lim_alta = [float(x) for x in np.quantile(notas, [0.20, 0.50])]
        print(f"✔ Classificador Qualidade PT treinado | baixa < {lim_baixa:.3f} ≤ media < {lim_alta:.3f} ≤ alta")

    clf_med, lim_med = None, 0.45
    if len(pos_med) >= 200 and len(neg_web) >= 200:
        Xm = vet.transform(pos_med + neg_web)
        ym = np.array([1] * len(pos_med) + [0] * len(neg_web))
        clf_med = LogisticRegression(C=1.0, max_iter=2000).fit(Xm, ym)
        notas_m = clf_med.predict_proba(vet.transform(neg_web))[:, 1]
        lim_med = min(0.55, max(0.30, float(np.quantile(notas_m, 0.80))))
        print(f"✔ Classificador Domínio Médico treinado ({len(pos_med):,} prosa clínica) | limiar >= {lim_med:.3f}")

    return vet, clf_qual, lim_baixa, lim_alta, clf_med, lim_med


def processar_arquivo_shard(args):
    arq_path, fonte_nome, categoria, out_final_dir, clf_pack, ngramas_bench = args
    vet, clf_qual, lim_baixa, lim_alta, clf_med, lim_med = clf_pack
    pii_cont, cont_fatias, removidos = Counter(), Counter(), Counter()
    buffers = defaultdict(list)

    opener = gzip.open if arq_path.name.endswith(".gz") else open
    docs_raw = []
    with opener(arq_path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if line.strip():
                docs_raw.append(json.loads(line))

    if not docs_raw:
        return dict(fatias=dict(cont_fatias), pii=dict(pii_cont), removidos=dict(removidos))

    # Classificação em lote para fontes web_pt
    notas_q = notas_m = None
    if categoria == "web_pt":
        textos_5k = [(d.get("text") or "")[:5000] for d in docs_raw]
        X = vet.transform(textos_5k)
        notas_q = clf_qual.predict_proba(X)[:, 1] if clf_qual is not None else np.ones(len(docs_raw))
        notas_m = clf_med.predict_proba(X)[:, 1] if clf_med is not None else np.zeros(len(docs_raw))

    for idx, d in enumerate(docs_raw):
        txt = d.get("text") or ""
        if not txt:
            continue
        if esta_contaminado(txt, ngramas_bench):
            removidos["contaminacao"] += 1
            continue

        if categoria == "web_pt":
            nq, nm = float(notas_q[idx]), float(notas_m[idx])
            if nq < lim_baixa:
                removidos["qualidade_baixa"] += 1
                continue
            n_termos = len(TERMOS_SAUDE_PT.findall(txt))
            if (nm >= lim_med and n_termos >= 1) or n_termos >= 3:
                fatia = "saude_web_pt"
            elif nq >= lim_alta:
                fatia = "web_pt_alta"
            else:
                removidos["web_pt_media_descartada"] += 1
                continue
        else:
            fatia = categoria

        txt = anonimizar_pii(txt, categoria, pii_cont)
        h = (d.get("metadata") or {}).get("hash") or hashlib.sha256(txt.encode("utf-8")).hexdigest()
        split = "val" if int(h[:8], 16) % 100 == 0 else "train"
        buffers[(fatia, split)].append({"id": d.get("id", f"{fonte_nome}:{idx}"), "text": txt, "fonte": fonte_nome, "hash": h})
        cont_fatias[f"{fatia}/{split}"] += 1

    stem = arq_path.name.replace(".jsonl.gz", "").replace(".jsonl", "")
    for (fatia, split), itens in buffers.items():
        dst_dir = out_final_dir / fatia
        dst_dir.mkdir(parents=True, exist_ok=True)
        dst_file = dst_dir / f"{fonte_nome}_{split}_{stem}.jsonl.gz"
        with gzip.open(dst_file, "wt", encoding="utf-8") as fout:
            for it in itens:
                fout.write(json.dumps(it, ensure_ascii=False) + "\n")

    return dict(fatias=dict(cont_fatias), pii=dict(pii_cont), removidos=dict(removidos))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--modo", choices=list(PERFIS.keys()), default="completo")
    ap.add_argument("--work-dir", type=Path, default=Path("/mnt/nvme/omnus_20b"))
    ap.add_argument("--run-name", default="omnus_saude_1b_20b_v1")
    ap.add_argument("--saude-dir", type=Path, required=True)
    ap.add_argument("--workers", type=int, default=0)
    ap.add_argument("--limpar-temporarios", action="store_true")
    args = ap.parse_args()

    perfil = dict(PERFIS[args.modo])
    if args.workers > 0:
        perfil["workers"] = args.workers
    _, pipe = resolver_dirs(args.work_dir, args.run_name)
    marcador = pipe / "04_final" / "_estagio3_ok.json"
    if marcador.exists():
        print("✔ [Estágio 3] já concluído.")
        return

    print("▶ [Estágio 3] Treinando classificadores e carregando benchmarks de descontaminação...")
    clf_pack = treinar_classificadores(pipe)
    ngramas_bench, resumo_bench = carregar_ngramas_benchmarks()
    print(f"✔ Índice de descontaminação pronto ({len(ngramas_bench):,} 13-gramas): {resumo_bench}")

    tarefas = []
    for f in montar_fontes(args.saude_dir):
        pasta_in = pipe / "02_dedup" / f["nome"]
        if not pasta_in.exists():
            continue
        for arq in sorted(pasta_in.glob("*.jsonl*")):
            tarefas.append((arq, f["nome"], f["categoria"], pipe / "04_final", clf_pack, ngramas_bench))

    print(f"▶ Processando {len(tarefas)} shards em paralelo ({min(perfil['workers'], os.cpu_count() or 4)} workers)...")
    tot_fatias, tot_pii, tot_rem = Counter(), Counter(), Counter()
    with ProcessPoolExecutor(max_workers=min(perfil["workers"], os.cpu_count() or 4)) as ex:
        for res in ex.map(processar_arquivo_shard, tarefas):
            tot_fatias.update(res["fatias"])
            tot_pii.update(res["pii"])
            tot_rem.update(res["removidos"])

    rel = dict(fatias=dict(tot_fatias), pii=dict(tot_pii), removidos=dict(tot_rem), descontaminacao=resumo_bench)
    marcador.write_text(json.dumps(rel, indent=2, ensure_ascii=False), encoding="utf-8")
    if args.limpar_temporarios:
        shutil.rmtree(pipe / "02_dedup", ignore_errors=True)
        print("🧹 [Estágio 3] Pasta 02_dedup removida para liberar disco.")
    print("✔ [Estágio 3] concluído! Resumo:", json.dumps(rel, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
