"""Estágio 5 — Mistura UniMax (max_epocas=4), Gravação de train.bin / val.bin / anneal.bin e DATASHEET.

Gera na pasta `root` exatamente os arquivos exigidos pelo `Transformer_PTBR_1B_A100_40GB.ipynb`:
  - train.bin, val.bin, anneal.bin (uint16)
  - train_meta.json, val_meta.json, anneal_meta.json (com SHA-256)
  - data_manifest.json e DATASHEET.md

Gravação em blocos de streaming (memmap → arquivo binário em blocos de 1M tokens)
para nunca carregar 40 GB na RAM.
"""
import argparse
import datetime
import hashlib
import json
import shutil
from pathlib import Path

import numpy as np

from config import FATIAS, PERFIS, PESOS_ANNEAL, SEED, VOCAB_SIZE, resolver_dirs


def alocar_unimax(alvos_pesos: dict, disponiveis: dict, total_tokens: int, max_epocas_padrao: float = 4.0) -> dict:
    """Aloca tokens por fatia respeitando teto de épocas e redistribuindo excedentes (UniMax)."""
    ativas = {k: v for k, v in alvos_pesos.items() if disponiveis.get(k, 0) > 0 and v > 0}
    alocado = {k: 0 for k in ativas}
    restante = total_tokens
    livres = dict(ativas)

    while restante > 0 and livres:
        soma_p = sum(livres.values())
        travou = False
        for k in list(livres):
            max_ep = FATIAS[k]["max_epocas"] if max_epocas_padrao > 1 else 1.0
            teto = int(disponiveis[k] * max_ep)
            desejado = alocado[k] + int(restante * (livres[k] / soma_p))
            if desejado >= teto:
                restante -= (teto - alocado[k])
                alocado[k] = teto
                del livres[k]
                travou = True
        if not travou:
            for k, p in livres.items():
                add = int(restante * (p / soma_p))
                alocado[k] += add
            restante = 0
    return alocado


def gravar_mistura_bin(
    destino: Path,
    tokens_dir: Path,
    split: str,
    alocacao: dict,
    rng: np.random.Generator,
    bloco_tokens: int = 1_048_576,
):
    """Intercala blocos aleatórios de cada fatia (uint16) gravando direto em disco com SHA-256."""
    mmaps = {}
    tamanhos = {}
    ponteiros = {}
    restantes = {}
    for fatia, qtd in alocacao.items():
        if qtd <= 0:
            continue
        p = tokens_dir / fatia / f"{split}.bin"
        if not p.exists() or p.stat().st_size == 0:
            continue
        mm = np.memmap(p, dtype=np.uint16, mode="r")
        mmaps[fatia] = mm
        tamanhos[fatia] = len(mm)
        ponteiros[fatia] = int(rng.integers(0, max(1, len(mm))))
        restantes[fatia] = qtd

    hasher = hashlib.sha256()
    total_gravado = 0
    with open(destino, "wb") as fb:
        while any(v > 0 for v in restantes.values()):
            candidatas = [k for k, v in restantes.items() if v > 0]
            pesos = np.array([restantes[k] for k in candidatas], dtype=np.float64)
            pesos /= pesos.sum()
            escolha = candidatas[int(rng.choice(len(candidatas), p=pesos))]
            pedaco = min(bloco_tokens, restantes[escolha])

            mm = mmaps[escolha]
            n_tot = tamanhos[escolha]
            pos = ponteiros[escolha]
            if pos + pedaco <= n_tot:
                arr = np.asarray(mm[pos:pos + pedaco], dtype=np.uint16)
                ponteiros[escolha] = (pos + pedaco) % n_tot
            else:
                p1 = np.asarray(mm[pos:], dtype=np.uint16)
                falta = pedaco - len(p1)
                reps = (falta // n_tot) + 1
                p2 = np.tile(np.asarray(mm[:min(n_tot, falta)], dtype=np.uint16), reps)[:falta]
                arr = np.concatenate([p1, p2])
                ponteiros[escolha] = falta % n_tot

            raw = arr.tobytes()
            fb.write(raw)
            hasher.update(raw)
            total_gravado += len(arr)
            restantes[escolha] -= len(arr)

    return total_gravado, hasher.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--modo", choices=list(PERFIS.keys()), default="completo")
    ap.add_argument("--work-dir", type=Path, default=Path("/mnt/nvme/omnus_20b"))
    ap.add_argument("--run-name", default="omnus_saude_1b_20b_v1")
    ap.add_argument("--limpar-temporarios", action="store_true")
    args = ap.parse_args()

    perfil = PERFIS[args.modo]
    root, pipe = resolver_dirs(args.work_dir, args.run_name)
    tokens_dir = pipe / "05_tokens"
    resumo_tok = json.loads((tokens_dir / "_resumo.json").read_text(encoding="utf-8"))
    tok_sha = resumo_tok["tokenizer_sha"]

    disp_train, disp_val, fert = {}, {}, {}
    for r in resumo_tok["fatias"]:
        if r["split"] == "train":
            disp_train[r["fatia"]] = r["tokens"]
            fert[r["fatia"]] = r["fertilidade"]
        else:
            disp_val[r["fatia"]] = r["tokens"]

    train_tokens = perfil["train_tokens"]
    val_tokens = max(200_000, train_tokens // 100)
    anneal_tokens = train_tokens // 10

    pesos_base = {k: v["peso"] for k, v in FATIAS.items()}
    aloc_train = alocar_unimax(pesos_base, disp_train, train_tokens, max_epocas_padrao=4.0)
    aloc_val = alocar_unimax(pesos_base, disp_val, val_tokens, max_epocas_padrao=1.0)
    aloc_anneal = alocar_unimax(PESOS_ANNEAL, disp_train, anneal_tokens, max_epocas_padrao=4.0)

    rng = np.random.default_rng(SEED)
    metas = {}
    for nome_bin, split, aloc in [
        ("train", "train", aloc_train),
        ("val", "val", aloc_val),
        ("anneal", "train", aloc_anneal),
    ]:
        print(f"▶ Gravando {nome_bin}.bin ({sum(aloc.values()):,} tokens)...")
        n_tok, sha = gravar_mistura_bin(root / f"{nome_bin}.bin", tokens_dir, split, aloc, rng)
        meta = {"tokens": n_tok, "sha256": sha, "tokenizer_sha": tok_sha}
        (root / f"{nome_bin}_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        metas[nome_bin] = meta
        print(f"  ✔ {nome_bin}.bin: {n_tok:,} tokens | sha256={sha[:16]}...")

    manifest = {
        "dataset": "omnus_saude_1b_datatrove",
        "modo": args.modo,
        "criado_em": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "vocab": VOCAB_SIZE,
        "seed": SEED,
        "tokenizer": {"sha": tok_sha, "vocab": VOCAB_SIZE, "fertilidade": fert},
        "mistura": {
            "train": {k: {"tokens": v, "unicos": disp_train.get(k, 0), "epocas": round(v / max(1, disp_train.get(k, 1)), 2)} for k, v in aloc_train.items()},
            "val": {k: {"tokens": v, "unicos": disp_val.get(k, 0), "epocas": round(v / max(1, disp_val.get(k, 1)), 2)} for k, v in aloc_val.items()},
            "anneal": {k: {"tokens": v, "unicos": disp_train.get(k, 0), "epocas": round(v / max(1, disp_train.get(k, 1)), 2)} for k, v in aloc_anneal.items()},
        },
        "meta": metas,
    }
    (root / "data_manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    linhas_ds = [
        f"# Datasheet · {args.run_name}",
        "",
        f"Gerado em {manifest['criado_em']} pelo pipeline Datatrove OMNUS (modo `{args.modo}`).",
        "",
        "## Mistura de Treino",
        f"Total: {metas['train']['tokens']:,} tokens; validação: {metas['val']['tokens']:,}; annealing: {metas['anneal']['tokens']:,}.",
        "",
    ]
    tot_t = max(1, sum(aloc_train.values()))
    for k, v in sorted(aloc_train.items(), key=lambda kv: -kv[1]):
        ep = round(v / max(1, disp_train.get(k, 1)), 2)
        linhas_ds.append(f"- **{k}:** {v / tot_t * 100:.1f}% ({v:,} tokens, {ep} épocas)")
    linhas_ds.extend(["", "## Tokenizer", f"BPE ByteLevel {VOCAB_SIZE:,} tokens, sha `{tok_sha[:16]}`. Fertilidade: {fert}"])
    (root / "DATASHEET.md").write_text("\n".join(linhas_ds) + "\n", encoding="utf-8")
    if args.limpar_temporarios:
        shutil.rmtree(tokens_dir, ignore_errors=True)
        print("🧹 [Estágio 5] Pasta 05_tokens removida para liberar disco.")
    print(f"✔ [Estágio 5] Dataset completo pronto em {root}!")


if __name__ == "__main__":
    main()
