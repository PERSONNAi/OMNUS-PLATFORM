# Pipeline 20B — OMNUS Saúde 1B (`datatrove`)

Versão paralela em disco do [Pipeline_Dataset_1B_Colab.ipynb](../Pipeline_Dataset_1B_Colab.ipynb), pronta para gerar **20 bilhões de tokens** (ou testar em `demo` / `medio`) em uma VM de CPU multi-core **sem precisar de GPU** e **sem estourar RAM**.

Ele reproduz **exatamente os mesmos filtros, classificadores e proporções** validados no piloto `omnus_saude_1b_medio_v1` (55% Saúde / 45% Base Geral) e grava exatamente os arquivos que o notebook de treino (`Transformer_PTBR_1B_A100_40GB.ipynb`) espera:
- `tokenizer.json` (BPE 32.000 tokens)
- `train.bin` (~40 GB para 20B tokens em `uint16`), `val.bin`, `anneal.bin` (~4 GB com 30% Saúde PT-BR Ouro)
- `train_meta.json`, `val_meta.json`, `anneal_meta.json` (com SHA-256)
- `data_manifest.json` e `DATASHEET.md`

---

## 1. Máquina Recomendada na Nuvem (Sem GPU)
- **CPU:** 32 vCPUs (ex.: GCP `c2-standard-30` / `n2-standard-32`, AWS `c6i.8xlarge`, Hetzner `CCX63` ou RunPod CPU)
- **RAM:** 64 GB a 128 GB
- **Disco:** 1 TB SSD NVMe
- **Tempo estimado (20B):** ~1 a 2 dias (retomável estágio por estágio se reiniciar)

---

## 2. Como Rodar na VM (Passo a Passo)

### Passo 1 — Clonar o repositório na VM
```bash
git clone https://github.com/PERSONNAi/OMNUS-PLATFORM.git
cd OMNUS-PLATFORM
```

### Passo 2 — Trazer os seus 11 `.jsonl` de Saúde do Google Drive (via `rclone`)
Configure o `rclone` uma vez (`rclone config` → criar remote chamado `gdrive` para o Google Drive) e baixe a pasta `01_extraido`:
```bash
rclone copy gdrive:projeto/OMNUS/dados/01_extraido ./dados/01_extraido --progress
```

### Passo 3 — Rodar o pipeline em 1 comando (usando `tmux` para não perder a sessão)
```bash
tmux new -s omnus20b

# Teste rápido opcional (20M tokens, ~5 min) para validar tudo na VM:
bash pipeline_20b_datatrove/run_20b.sh \
  --modo demo \
  --work-dir "$HOME/omnus_work" \
  --run-name omnus_saude_1b_demo_vm \
  --saude-dir "$PWD/dados/01_extraido"

# Execução completa de 20 Bilhões de tokens + envio automático para o seu Drive 5TB:
bash pipeline_20b_datatrove/run_20b.sh \
  --modo completo \
  --work-dir "$HOME/omnus_work" \
  --run-name omnus_saude_1b_20b_v1 \
  --saude-dir "$PWD/dados/01_extraido" \
  --rclone-remote "gdrive:omnus_saude_1b_20b_v1"
```

---

## 3. Estágios Executados Automaticamente
1. **`01_ingestao_e_filtros.py`** — Leitura paralela (`datatrove`) das 10 fontes, fatiamento de PCDTs longos, GlotLID, Gopher/C4 para web e `gopher_saude()` calibrado para o Núcleo Ouro.
2. **`02_dedup_minhash_disco.py`** — Deduplicação MinHash LSH em **4 estágios em disco** (`Signature → Buckets → Cluster → Filter`), sem `dedup.pkl` em RAM.
3. **`03_classificadores_e_pii.py`** — Classificador de Qualidade PT + Classificador de Domínio Médico (prosa clínica), anonimização PII/LGPD e descontaminação 13-gramas (`ENEM`, `BLUEX`, `OAB`).
4. **`04_tokenizer_e_tokenizacao.py`** — Treino do BPE 32k na mistura proporcional + tokenização paralela em `uint16`.
5. **`05_mistura_e_export.py`** — Mistura UniMax (`max_epocas = 4`), gravação em streaming de `train.bin`, `val.bin`, `anneal.bin`, hashes SHA-256, `data_manifest.json` e `DATASHEET.md`.
