# Arquitetura — OMNUS Scientific Research Platform (v0.1)

## Visão geral

A plataforma **OMNUS-PLATFORM** é uma aplicação web local-first em React, TypeScript, Vite e Tailwind CSS que consolida governança, inventário de fontes, rastreabilidade de datasets e monitoramento passivo de experimentos da equipe **QUINTAESSÊNCIA**.

A plataforma **não executa treinamento**, **não altera o modelo** e **não envia arquivos a servidores externos**: toda leitura de artefatos (`.json`, `.jsonl`, `.csv`) ocorre localmente no navegador, com persistência exclusiva em `IndexedDB`.

## Separação dos repositórios

| Repositório | Responsabilidade | Ação da plataforma |
| :--- | :--- | :--- |
| `PERSONNAi/OMNUS` | Arquitetura central, configurações e governança | Referência estática (não modificado) |
| `PERSONNAi/OMNUS-LAB` | Notebooks no Colab, tokenização e experimentos | Somente leitura via artefatos exportados |
| `PERSONNAi/OMNUS-PLATFORM` | Interface científica, atlas de fontes e monitoramento | Repositório ativo desta aplicação |

## Os cinco módulos

1. **`01 CORTEX` (`src/modules/cortex/`)** — Infraestrutura, fronteiras entre ambientes, regras de governança, comparação de hardware (NVIDIA L4 planejada vs `gpu_diagnostics.json` medido) e estimativas de memória calculadas.
2. **`02 THALAMUS` (`src/modules/thalamus/`)** — Configuração de aquisição e orçamento de tokens (`data_manifest.json`), inventário das 15 fontes comerciais de saúde e apoio (`INVENTARIO_FONTES.md`) e distribuição medida de amostras JSONL.
3. **`03 HIPPOCAMPUS` (`src/modules/hippocampus/`)** — Diagrama de linhagem (`datasets/raw → pretraining / sft / rl / evaluation`), auditoria de `train_meta.json` / `val_meta.json` (hashes SHA-256), inspeção de metadados clínicos (`schemas/schema_documento.json`) e pipeline de 9 etapas.
4. **`04 CEREBELLUM` (`src/modules/cerebellum/`)** — Leitura de `tokenizer.json`, decomposição determinística dos parâmetros da arquitetura `TransformerLM` (`993.285.888` parâmetros), orçamento de passos/épocas e visualização SVG de métricas de treino importadas (`metrics.csv` / `.json`).
5. **`05 PREFRONTAL` (`src/modules/prefrontal/`)** — Matriz consolidada de cobertura, resultados de benchmarks (`evaluation.csv` / `.json`), checklist de validação científica e exportação de relatório de auditoria em Markdown e JSON.
