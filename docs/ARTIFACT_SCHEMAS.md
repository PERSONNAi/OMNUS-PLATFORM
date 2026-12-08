# Esquemas de Artefatos Aceitos (`src/core/schemas/artifacts.ts`)

Os arquivos importados na barra superior (**Importar**) são identificados automaticamente pelo conteúdo (e, quando necessário, pelo nome do arquivo). O limite de segurança por arquivo é de **50 MB** e **200.000 linhas**.

## 1. Artefatos gerados diretamente pelos notebooks do OMNUS / Coleta

### `data_manifest.json`
Campos obrigatórios: `dataset`, `subset`, `only_br`, `train_tokens`, `val_tokens`, `tokenizer_docs`, `vocab`, `seed`, `revision`.

### `train_meta.json` e `val_meta.json`
Campos obrigatórios: `tokens` (inteiro), `sha256` (64 hex), `tokenizer_sha` (64 hex). O nome do arquivo deve conter `train` ou `val`.

### `tokenizer.json`
Formato padrão Hugging Face `tokenizers` contendo `model.type`, `model.vocab` e opcionalmente `model.merges` e `added_tokens`. Apenas metadados e tokens especiais são guardados.

### Lotes / amostras do corpus (`*.jsonl` ou JSON array)
Conforme `schemas/schema_documento.json`, exige os campos `id`, `text`, `source`, `license`, `lang`, `domain_type` e aceita `medical_metadata`, `quality_score`, `edu_score`, `medical_density_score`, `n_tokens`.

## 2. Formatos propostos para relatórios futuros do OMNUS-LAB

### `gpu_diagnostics.json`
```json
{
  "gpu_name": "NVIDIA L4",
  "total_memory_gib": 22.49,
  "free_memory_gib": 22.10,
  "allocated_memory_gib": 0.0,
  "measured_at": "2026-12-04T12:00:00Z"
}
```

### `metrics.csv` / `metrics.json` / `metrics.jsonl`
Tabela com coluna numérica obrigatória `step` e quaisquer colunas de métricas numéricas (ex.: `train_loss`, `val_loss`, `lr`, `grad_norm`).

### `evaluation.csv` / `evaluation.json` / `evaluation.jsonl`
Tabela com colunas obrigatórias `benchmark`, `metric`, `value` (e opcionais `split`, `step`, `notes`).
