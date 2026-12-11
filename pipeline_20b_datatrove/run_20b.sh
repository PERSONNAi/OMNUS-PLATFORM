#!/usr/bin/env bash
# Runner único do Pipeline 20B (OMNUS Saúde 1B — Datatrove)
# Uso (ex. Hostinger KVM 8 — 8 vCPU / 32 GB RAM / 400 GB NVMe):
#   bash pipeline_20b_datatrove/run_20b.sh \
#     --modo completo --workers 6 --limpar-temporarios \
#     --work-dir "$HOME/omnus_20b_work" --saude-dir "$PWD/dados/01_extraido" \
#     --hf-repo "SEU_USUARIO/omnus-saude-1b-20b" \
#     --rclone-remote "gdrive:omnus_saude_1b_20b_v1"
set -euo pipefail

MODO="${MODO:-completo}"
WORK_DIR="${WORK_DIR:-$HOME/omnus_20b_work}"
RUN_NAME="${RUN_NAME:-omnus_saude_1b_20b_v1}"
SAUDE_DIR="${SAUDE_DIR:-$PWD/dados/01_extraido}"
WORKERS="${WORKERS:-0}"
LIMPAR_TEMP="${LIMPAR_TEMP:-0}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"
HF_REPO="${HF_REPO:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --modo) MODO="$2"; shift 2 ;;
    --work-dir) WORK_DIR="$2"; shift 2 ;;
    --run-name) RUN_NAME="$2"; shift 2 ;;
    --saude-dir) SAUDE_DIR="$2"; shift 2 ;;
    --workers) WORKERS="$2"; shift 2 ;;
    --limpar-temporarios) LIMPAR_TEMP=1; shift 1 ;;
    --rclone-remote) RCLONE_REMOTE="$2"; shift 2 ;;
    --hf-repo) HF_REPO="$2"; shift 2 ;;
    *) echo "Argumento desconhecido: $1"; exit 1 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXTRA_WORKERS=()
EXTRA_LIMPAR=()
if [[ "$WORKERS" -gt 0 ]]; then EXTRA_WORKERS=(--workers "$WORKERS"); fi
if [[ "$LIMPAR_TEMP" -eq 1 ]]; then EXTRA_LIMPAR=(--limpar-temporarios); fi

echo "============================================================"
echo " OMNUS Saúde 1B — Pipeline Datatrove ($MODO)"
echo " RUN_NAME  : $RUN_NAME"
echo " WORK_DIR  : $WORK_DIR"
echo " SAUDE_DIR : $SAUDE_DIR"
echo " WORKERS   : ${WORKERS} (0 = padrão do perfil)"
echo " LIMPAR TMP: ${LIMPAR_TEMP}"
echo "============================================================"

if [ ! -d "$SAUDE_DIR" ]; then
  echo "ERRO: Pasta SAUDE_DIR não encontrada: $SAUDE_DIR"
  echo "Baixe primeiro os 11 .jsonl de OMNUS/dados/01_extraido/"
  exit 1
fi

if [ ! -d ".venv_20b" ]; then
  python3 -m venv .venv_20b
fi
source .venv_20b/bin/activate
pip install -q --upgrade pip
pip install -q -r "$SCRIPT_DIR/requirements.txt"

python "$SCRIPT_DIR/01_ingestao_e_filtros.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME" --saude-dir "$SAUDE_DIR" "${EXTRA_WORKERS[@]}" "${EXTRA_LIMPAR[@]}"
python "$SCRIPT_DIR/02_dedup_minhash_disco.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME" --saude-dir "$SAUDE_DIR" "${EXTRA_WORKERS[@]}" "${EXTRA_LIMPAR[@]}"
python "$SCRIPT_DIR/03_classificadores_e_pii.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME" --saude-dir "$SAUDE_DIR" "${EXTRA_WORKERS[@]}" "${EXTRA_LIMPAR[@]}"
python "$SCRIPT_DIR/04_tokenizer_e_tokenizacao.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME" "${EXTRA_WORKERS[@]}" "${EXTRA_LIMPAR[@]}"
python "$SCRIPT_DIR/05_mistura_e_export.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME" "${EXTRA_LIMPAR[@]}"

OUT_ROOT="$WORK_DIR/$RUN_NAME"
echo ""
echo "✔ Pipeline concluído! Artefatos prontos em: $OUT_ROOT"
ls -lh "$OUT_ROOT"/{tokenizer.json,train.bin,val.bin,anneal.bin,*_meta.json,data_manifest.json,DATASHEET.md} 2>/dev/null || true

if [ -n "$HF_REPO" ]; then
  echo ""
  echo "▶ Enviando artefatos finais para Hugging Face Hub ($HF_REPO)..."
  python - "$OUT_ROOT" "$HF_REPO" <<'PYEOF'
import os, sys
from pathlib import Path
from huggingface_hub import HfApi

out_root = Path(sys.argv[1])
repo_id = sys.argv[2]
token = os.environ.get("HF_TOKEN")
api = HfApi(token=token)
api.create_repo(repo_id=repo_id, repo_type="dataset", exist_ok=True, private=True)
arquivos = [
    "tokenizer.json", "train.bin", "train_meta.json",
    "val.bin", "val_meta.json", "anneal.bin", "anneal_meta.json",
    "data_manifest.json", "DATASHEET.md",
]
for nome in arquivos:
    p = out_root / nome
    if p.exists():
        print(f"  Subindo {nome} ({p.stat().st_size / (1024*1024):.1f} MB)...")
        api.upload_file(path_or_fileobj=str(p), path_in_repo=nome, repo_id=repo_id, repo_type="dataset")
print(f"✔ Upload para Hugging Face concluído: https://huggingface.co/datasets/{repo_id}")
PYEOF
fi

if [ -n "$RCLONE_REMOTE" ]; then
  echo ""
  echo "▶ Enviando artefatos finais para Google Drive ($RCLONE_REMOTE)..."
  for f in tokenizer.json train.bin train_meta.json val.bin val_meta.json anneal.bin anneal_meta.json data_manifest.json DATASHEET.md; do
    if [ -f "$OUT_ROOT/$f" ]; then
      rclone copy "$OUT_ROOT/$f" "$RCLONE_REMOTE" --progress --transfers 4
    fi
  done
  echo "✔ Upload concluído para $RCLONE_REMOTE!"
fi
