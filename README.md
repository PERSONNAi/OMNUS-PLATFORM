# OMNUS-PLATFORM

> Scientific Research Platform, Knowledge Atlas and Model Monitoring | **QUINTAESSÊNCIA**

Repositório de engenharia de dados, curadoria e documentação do corpus de pré-treino especializado na **área da Saúde e Clínica Médica em Português do Brasil (Modelo Base 1B — 20B tokens)**.

---

## Objetivo do Corpus

Construir uma base de conhecimento estruturada, auditável e 100% compatível com **uso comercial** (Dados Abertos Governamentais, Domínio Público, `CC0`, `CC-BY` e `ODC-By`), voltada ao pré-treino de modelos de linguagem capazes de compreender relações clínicas entre:

- **Doenças e Classificação Internacional (`CID-10` / `CID-11`)**
- **Quadro clínico e sintomas**
- **Critérios diagnósticos e exames clínicos/laboratoriais**
- **Protocolos Clínicos e Diretrizes Terapêuticas (`PCDT` / `CONITEC`)**
- **Farmacologia completa (`ANVISA`: princípios ativos DCB, indicações, contraindicações, reações adversas e interações)**

---

## Estrutura do Repositório

```text
.
├── DATASHEET.md                  # Datasheet for Datasets (Gebru et al.) com governança e LGPD
├── INVENTARIO_FONTES.md          # Inventário de fontes, proveniência e políticas de licenciamento
├── FONTES_DOWNLOAD_E_APIS.md     # Endpoints, APIs e comandos de ingestão das fontes oficiais
├── pipeline_coleta_saude.ipynb   # Notebook de coleta, extração e geração de JSONL (Colab / Local)
├── schemas/
│   ├── schema_documento.json     # JSON Schema padrão de metadados clínicos por documento
│   └── exemplo_documento_saude.jsonl
└── dados/                        # (Ignorado no Git) Estágios de 00_bruto a 05_tokenizado_v1.0
```

> **Nota sobre versionamento de dados:** A pasta `dados/` (CSVs, PDFs brutos, JSONLs extraídos e shards tokenizados) é mantida fora do Git via `.gitignore` devido ao volume dos arquivos.

---

## Fontes Integradas

| Origem | Conteúdo | Política de Licença |
| :--- | :--- | :--- |
| **Ministério da Saúde (PCDT)** | Protocolos Clínicos e Diretrizes Terapêuticas do SUS | Dados Abertos Gov.br |
| **ANVISA** | Medicamentos registrados, princípios ativos (DCB) e bulas | Dados Abertos Gov.br |
| **DATASUS / SIGTAP** | Tabelas oficiais da CID-10, vínculos procedimento-CID e agregados epidemiológicos | Dados Abertos Gov.br |
| **CONITEC** | Relatórios de avaliação de tecnologias em saúde | Dados Abertos Gov.br |
| **Fiocruz / SciELO Saúde** | Artigos científicos biomédicos revisados por pares | Estritamente `CC-BY` / `CC0` |
| **PubMed Central (PMC)** | Literatura biomédica internacional (transferência `EN → PT`) | Pacote `oa_comm` (`CC-BY` / `CC0`) |
| **Bases de Apoio (HF)** | FineWeb-2 (`por_Latn`), FinePDFs, FineWeb-Edu, Stack-Edu, FineMath, FineTranslations | `ODC-By` / Permissivas |

---

## Como Executar a Coleta e Extração

### Opção A — Google Colab (Recomendado para o Grupo · Salva no Google Drive Compartilhado)

Os dados brutos e extraídos do núcleo de saúde são centralizados na pasta compartilhada **`OMNUS`** no Google Drive:
- **Pasta compartilhada:** [Google Drive — OMNUS](https://drive.google.com/drive/folders/1KSCVnxpjc1krsWCh9isSFfTuhzg3cPHI?usp=drive_link)

#### Passo obrigatório para integrantes convidados do grupo (fazer 1 vez)
No Google Colab, pastas em *"Compartilhados comigo"* não aparecem automaticamente em `/content/drive/MyDrive/`. Para que o notebook grave diretamente na pasta compartilhada do grupo sem alterar o código:

1. Abra o link da pasta compartilhada acima no seu Google Drive.
2. Clique com o botão direito na pasta **`OMNUS`** ➔ **Organizar** ➔ **Adicionar atalho ao Google Drive**.
3. Escolha **Meu Drive** (na raiz) e confirme.
4. Abra o notebook `pipeline_coleta_saude.ipynb` no **Google Colab** e execute a Célula 1: ele montará o Drive automaticamente e salvará tudo em `/content/drive/MyDrive/OMNUS/dados/`.

#### Boas práticas de colaboração no Drive
- **Evite conflito de gravação (1 responsável por fonte):** como o Google Drive não faz *merge* de arquivos, cada integrante deve atuar em sua própria subpasta/arquivo (ex.: `ms_pcdt/`, `anvisa_bulas/`, `conitec_relatorios/`, `fiocruz_scielo/`).
- **Código no GitHub, Dados no Drive / HF:** trabalhe sempre em uma branch própria no Git (`git checkout -b seu-nome`) e abra Pull Request para a `main`. Para a escala completa de 20B tokens (`04_mistura` e `05_tokenizado`), os datasets consolidados serão migrados para o **Hugging Face Hub**.

### Opção B — Execução Local (VS Code / Jupyter)

1. Crie e ative um ambiente virtual Python (3.10+):
   ```bash
   python -m venv .venv
   # Windows (PowerShell):
   .\.venv\Scripts\Activate.ps1
   # Linux/macOS:
   source .venv/bin/activate
   ```
2. Instale as dependências:
   ```bash
   pip install requests beautifulsoup4 pypdf ftfy tqdm datasets pandas jupyter
   ```
3. Execute o notebook `pipeline_coleta_saude.ipynb` para baixar as tabelas da **CID-10**, a base da **ANVISA** e os **PCDTs do Ministério da Saúde**, gerando os arquivos padronizados em `dados/01_extraido/`.

---

## Governança e Privacidade

- **Licenciamento:** Nenhuma fonte com cláusula Não-Comercial (`CC BY-NC`) entra no corpus.
- **LGPD:** Nenhum prontuário individual é utilizado; dados do DATASUS são estritamente normativos ou agregados, com camada de anonimização de PII/PHI.
- **Aviso:** Os dados e modelos derivados destinam-se à pesquisa e desenvolvimento em IA para saúde e não substituem a avaliação clínica profissional.


---

## Interface Web — OMNUS Platform v0.1

Aplicação modular local-first (React + TypeScript + Vite + Tailwind CSS) para acompanhamento de governança, fontes de dados, rastreabilidade de datasets, arquitetura e avaliação científica com proveniência explícita (`Planejado`, `Medido`, `Calculado`, `Ausente`).

### Módulos

- `01 CORTEX` — Infraestrutura, fronteiras de repositórios, políticas científicas e orçamento de memória GPU.
- `02 THALAMUS` — Manifesto da PoC 0.1, inventário de fontes comerciais de saúde e distribuição de amostras JSONL.
- `03 HIPPOCAMPUS` — Linhagem do pipeline, auditoria SHA-256 de `train_meta.json` / `val_meta.json` e inspeção de `schemas/schema_documento.json`.
- `04 CEREBELLUM` — Resumo de `tokenizer.json`, decomposição da arquitetura `TransformerLM` e curvas de métricas importadas.
- `05 PREFRONTAL` — Consolidação de verificações, avaliações importadas, checklist científico e exportação de relatório (`.md` / `.json`).

### Comandos locais

```bash
npm install
npm run dev        # Servidor de desenvolvimento (http://localhost:5173)
npm run typecheck  # Verificação estrita TypeScript
npm test           # Testes unitários (Vitest) com fixtures sintéticas
npm run build      # Build de produção em dist/
```

Documentação complementar em [`docs/`](docs/ARCHITECTURE.md).
