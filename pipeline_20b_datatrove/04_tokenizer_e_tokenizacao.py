"""Estágio 4 — Treino do Tokenizer BPE 32k e Tokenização Paralela das Fatias.

1. Amostra documentos de `04_final/<fatia>/` respeitando exatamente os pesos de `FATIAS`
   e treina o tokenizer BPE ByteLevel (32.000 tokens, idêntico ao notebook de treino);
2. Tokeniza em paralelo todos os shards `train` e `val` de cada fatia gravando
   arquivos binários compactos `uint16` + `<eos>` em `05_tokens/<fatia>/<split>.bin`.
"""
import argparse
import gzip
import hashlib
import json
import os
import random
import shutil
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

from config import FATIAS, PERFIS, SEED, VOCAB_SIZE, resolver_dirs


def iter_fatia_split(pasta_fatia: Path, split: str):
    for arq in sorted(pasta_fatia.glob(f"*_{split}_*.jsonl.gz")):
        with gzip.open(arq, "rt", encoding="utf-8") as fh:
            for line in fh:
                if line.strip():
                    yield json.loads(line)["text"]


def treinar_tokenizer(root: Path, pipe: Path, n_docs: int) -> Path:
    tok_path = root / "tokenizer.json"
    if tok_path.exists() and tok_path.stat().st_size > 100_000:
        print(f"✔ Tokenizer já existe em {tok_path}")
        return tok_path

    print(f"▶ Treinando BPE {VOCAB_SIZE:,} tokens em amostra proporcional de {n_docs:,} documentos...")
    amostras = []
    for fatia, cfg in FATIAS.items():
        p_fatia = pipe / "04_final" / fatia
        if not p_fatia.exists():
            continue
        quota = max(500, int(n_docs * cfg["peso"]))
        docs_f = []
        for txt in iter_fatia_split(p_fatia, "train"):
            docs_f.append(txt)
            if len(docs_f) >= quota:
                break
        amostras.extend(docs_f)
        print(f"  - {fatia:16s}: {len(docs_f):,} docs para o tokenizer")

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
    print(f"✔ Tokenizer salvo em {tok_path}")
    return tok_path


def tokenizar_fatia_split(args):
    fatia, split, pasta_fatia, out_dir, tok_path = args
    bin_path = out_dir / fatia / f"{split}.bin"
    meta_path = out_dir / fatia / f"{split}_meta.json"
    if meta_path.exists() and bin_path.exists():
        return json.loads(meta_path.read_text(encoding="utf-8"))

    bin_path.parent.mkdir(parents=True, exist_ok=True)
    tok = Tokenizer.from_file(str(tok_path))
    eos_id = tok.token_to_id("<eos>")

    n_tokens, n_docs, n_palavras = 0, 0, 0
    lote_ids = []
    with open(bin_path, "wb") as fb:
        for txt in iter_fatia_split(pasta_fatia, split):
            ids = tok.encode(txt).ids
            ids.append(eos_id)
            lote_ids.extend(ids)
            n_tokens += len(ids)
            n_docs += 1
            n_palavras += len(txt.split())
            if len(lote_ids) >= 2_000_000:
                np.asarray(lote_ids, dtype=np.uint16).tofile(fb)
                lote_ids.clear()
        if lote_ids:
            np.asarray(lote_ids, dtype=np.uint16).tofile(fb)

    resumo = {
        "fatia": fatia,
        "split": split,
        "tokens": n_tokens,
        "docs": n_docs,
        "fertilidade": round(n_tokens / max(1, n_palavras), 2),
    }
    meta_path.write_text(json.dumps(resumo, indent=2), encoding="utf-8")
    print(f"  ✔ {fatia}/{split}: {n_tokens:,} tokens ({n_docs:,} docs, {resumo['fertilidade']} tok/palavra)")
    return resumo


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--modo", choices=list(PERFIS.keys()), default="completo")
    ap.add_argument("--work-dir", type=Path, default=Path("/mnt/nvme/omnus_20b"))
    ap.add_argument("--run-name", default="omnus_saude_1b_20b_v1")
    ap.add_argument("--workers", type=int, default=0)
    ap.add_argument("--limpar-temporarios", action="store_true")
    args = ap.parse_args()

    perfil = dict(PERFIS[args.modo])
    if args.workers > 0:
        perfil["workers"] = args.workers
    root, pipe = resolver_dirs(args.work_dir, args.run_name)
    tok_path = treinar_tokenizer(root, pipe, perfil["tokenizer_docs"])

    tarefas = []
    for fatia in FATIAS:
        p_fatia = pipe / "04_final" / fatia
        if p_fatia.exists():
            for split in ("train", "val"):
                tarefas.append((fatia, split, p_fatia, pipe / "05_tokens", tok_path))

    print(f"▶ Tokenizando {len(tarefas)} fatias/splits em paralelo...")
    with ProcessPoolExecutor(max_workers=min(perfil["workers"], len(tarefas) or 1, os.cpu_count() or 4)) as ex:
        resumos = list(ex.map(tokenizar_fatia_split, tarefas))

    tok_sha = hashlib.sha256(tok_path.read_bytes()).hexdigest()
    (pipe / "05_tokens" / "_resumo.json").write_text(
        json.dumps({"tokenizer_sha": tok_sha, "vocab": VOCAB_SIZE, "fatias": resumos}, indent=2),
        encoding="utf-8",
    )
    if args.limpar_temporarios:
        shutil.rmtree(pipe / "04_final", ignore_errors=True)
        print("🧹 [Estágio 4] Pasta 04_final removida para liberar disco.")
    print("✔ [Estágio 4] Tokenização concluída!")


if __name__ == "__main__":
    main()
