"""Estágio 2 — Deduplicação MinHash em Disco (4 Estágios do Datatrove).

Substitui o Deduplicador() em RAM do Colab por MinHash LSH em 4 estágios gravados
em disco (14 buckets × 8 hashes = 112 assinaturas, shingles de 5 palavras),
permitindo deduplicar dezenas de milhões de documentos sem estourar a RAM.
"""
import argparse
import shutil
from pathlib import Path

from datatrove.executor.local import LocalPipelineExecutor
from datatrove.pipeline.dedup import (
    MinhashConfig,
    MinhashDedupBuckets,
    MinhashDedupCluster,
    MinhashDedupFilter,
    MinhashDedupSignature,
)
from datatrove.pipeline.readers import JsonlReader
from datatrove.pipeline.writers import JsonlWriter

from config import PERFIS, montar_fontes, resolver_dirs


def deduplicar_fonte(fonte: dict, pipe: Path, perfil: dict, limpar_temp: bool = False):
    nome = fonte["nome"]
    entrada = pipe / "01_limpo" / nome
    saida = pipe / "02_dedup" / nome
    marcador = saida / "_concluido.flag"
    if marcador.exists():
        print(f"✔ [Estágio 2] {nome} já deduplicado.")
        return
    if not entrada.exists() or not list(entrada.glob("*.jsonl*")):
        print(f"⚠ [Estágio 2] {nome} sem arquivos em {entrada}, pulando.")
        return

    tasks = 1 if fonte["tipo"] == "local" else perfil["tasks"]
    workers = 1 if fonte["tipo"] == "local" else perfil["workers"]
    tmp_mh = pipe / "02_dedup" / f"_mh_tmp_{nome}"
    sigs_dir = tmp_mh / "signatures"
    buckets_dir = tmp_mh / "buckets"
    remove_ids_dir = tmp_mh / "remove_ids"

    mh_cfg = MinhashConfig(
        n_grams=5,
        num_buckets=14,
        hashes_per_bucket=8,
    )

    print(f"\n▶ [Estágio 2 — MinHash Disco] {nome} (tasks={tasks}, workers={workers})...")

    # 1. Assinaturas MinHash
    LocalPipelineExecutor(
        pipeline=[
            JsonlReader(str(entrada)),
            MinhashDedupSignature(output_folder=str(sigs_dir), config=mh_cfg),
        ],
        tasks=tasks,
        workers=workers,
        logging_dir=str(pipe / "logs" / f"02_sig_{nome}"),
    ).run()

    # 2. Agrupamento em Buckets (14 buckets em disco)
    LocalPipelineExecutor(
        pipeline=[
            MinhashDedupBuckets(
                input_folder=str(sigs_dir),
                output_folder=str(buckets_dir),
                config=mh_cfg,
            )
        ],
        tasks=mh_cfg.num_buckets,
        workers=min(workers, mh_cfg.num_buckets),
        logging_dir=str(pipe / "logs" / f"02_bkt_{nome}"),
    ).run()

    # 3. Clusterização em disco (1 tarefa única, memória controlada)
    LocalPipelineExecutor(
        pipeline=[
            MinhashDedupCluster(
                input_folder=str(buckets_dir),
                output_folder=str(remove_ids_dir),
                config=mh_cfg,
            )
        ],
        tasks=1,
        workers=1,
        logging_dir=str(pipe / "logs" / f"02_cls_{nome}"),
    ).run()

    # 4. Filtragem final (grava aceitos em 02_dedup/ e removidos em removidos/)
    LocalPipelineExecutor(
        pipeline=[
            JsonlReader(str(entrada)),
            MinhashDedupFilter(
                input_folder=str(remove_ids_dir),
                exclusion_writer=None if limpar_temp else JsonlWriter(str(pipe / "removidos" / nome / "dedup_minhash")),
            ),
            JsonlWriter(str(saida)),
        ],
        tasks=tasks,
        workers=workers,
        logging_dir=str(pipe / "logs" / f"02_flt_{nome}"),
    ).run()

    marcador.write_text("ok", encoding="utf-8")
    if limpar_temp:
        shutil.rmtree(tmp_mh, ignore_errors=True)
        shutil.rmtree(entrada, ignore_errors=True)
        print(f"🧹 [Estágio 2] Temporários removidos para {nome} (_mh_tmp e 01_limpo).")
    print(f"✔ [Estágio 2] {nome} deduplicado com sucesso!")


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
    for f in montar_fontes(args.saude_dir):
        deduplicar_fonte(f, pipe, perfil, limpar_temp=args.limpar_temporarios)


if __name__ == "__main__":
    main()
