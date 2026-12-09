#!/usr/bin/env bash
# Runner único do Pipeline 20B (OMNUS Saúde 1B — Datatrove)
# Uso:
#   bash pipeline_20b_datatrove/run_20b.sh --modo completo --work-dir /mnt/nvme/omnus_20b --saude-dir ./dados/01_extraido
#   (Opcional: defina RCLONE_REMOTE="gdrive:omnus_saude_1b_20b_v1" para enviar os artefatos finais ao Drive 5TB)
set -euo pipefail

MODO="${MODO:-completo}"
WORK_DIR="${WORK_DIR:-$HOME/omnus_20b_work}"
RUN_NAME="${RUN_NAME:-omnus_saude_1b_20b_v1}"
SAUDE_DIR="${SAUDE_DIR:-$PWD/dados/01_extraido}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --modo) MODO="$2"; shift 2 ;;
    --work-dir) WORK_DIR="$2"; shift 2 ;;
    --run-name) RUN_NAME="$2"; shift 2 ;;
    --saude-dir) SAUDE_DIR="$2"; shift 2 ;;
    --rclone-remote) RCLONE_REMOTE="$2"; shift 2 ;;
    *) echo "Argumento desconhecido: $1"; exit 1 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "============================================================"
echo " OMNUS Saúde 1B — Pipeline Datatrove ($MODO)"
echo " RUN_NAME  : $RUN_NAME"
echo " WORK_DIR  : $WORK_DIR"
echo " SAUDE_DIR : $SAUDE_DIR"
echo "============================================================"

if [ ! -d "$SAUDE_DIR" ]; then
  echo "ERRO: Pasta SAUDE_DIR não encontrada: $SAUDE_DIR"
  echo "Baixe primeiro os 11 .jsonl de OMNUS/dados/01_extraido/ (ex: via rclone copy gdrive:projeto/OMNUS/dados/01_extraido ./dados/01_extraido)"
  exit 1
fi

if [ ! -d ".venv_20b" ]; then
  python3 -m venv .venv_20b
fi
source .venv_20b/bin/activate
pip install -q --upgrade pip
pip install -q -r "$SCRIPT_DIR/requirements.txt"

python "$SCRIPT_DIR/01_ingestao_e_filtros.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME" --saude-dir "$SAUDE_DIR"
python "$SCRIPT_DIR/02_dedup_minhash_disco.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME" --saude-dir "$SAUDE_DIR"
python "$SCRIPT_DIR/03_classificadores_e_pii.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME" --saude-dir "$SAUDE_DIR"
python "$SCRIPT_DIR/04_tokenizer_e_tokenizacao.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME"
python "$SCRIPT_DIR/05_mistura_e_export.py" --modo "$MODO" --work-dir "$WORK_DIR" --run-name "$RUN_NAME"

OUT_ROOT="$WORK_DIR/$RUN_NAME"
echo ""
echo "✔ Pipeline concluído! Artefatos prontos em: $OUT_ROOT"
ls -lh "$OUT_ROOT"/{tokenizer.json,train.bin,val.bin,anneal.bin,*_meta.json,data_manifest.json,DATASHEET.md} 2>/dev/null || true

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
