# Guia Prático de Coleta: Links de Download, APIs e Comandos

Este guia reúne os links diretos, endpoints de API e métodos de ingestão para cada uma das fontes do projeto. As pastas de destino seguem a árvore que criamos em `dados/00_bruto/`.

---

## 1. Fontes Oficiais Brasileiras (Núcleo Ouro Regulatório)

### 1.1. ANVISA — Bulas e Medicamentos Registrados
- **O que baixar:**
  1. **Tabela de Medicamentos Registrados (Dados Abertos):** Contém princípio ativo (DCB), classe terapêutica, empresa e status.
  2. **PDFs de Bulas de Medicamentos (Bulário Eletrônico):** Bulas do Profissional e do Paciente.
- **Links & Portais:**
  - Portal de Dados Abertos ANVISA: [dados.anvisa.gov.br](https://dados.anvisa.gov.br/dados/)
  - Dataset de Medicamentos (CSV): `https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv`
  - Bulário Eletrônico (Consulta/API pública não oficializada): `https://consultas.anvisa.gov.br/api/consulta/bulario`
- **Pasta de destino:** `dados/00_bruto/anvisa_bulas/`
- **Como coletar:**
  - O CSV de dados abertos é baixado via `curl`/`wget`/Python `requests`.
  - Para as bulas em PDF, pode-se iterar sobre os números de processo/registro obtidos no CSV e baixar os PDFs via script de scraping respeitando rate limit.

---

### 1.2. Ministério da Saúde — PCDT (Protocolos Clínicos e Diretrizes Terapêuticas)
- **O que baixar:** Todos os relatórios completos e portarias consolidadas dos PCDTs em vigor no SUS (ex.: Diabetes, Hipertensão, Asma, Doença de Crohn, etc.).
- **Links & Portais:**
  - Página oficial dos PCDT: [gov.br/saude/pt-br/assuntos/pcdt](https://www.gov.br/saude/pt-br/assuntos/pcdt)
  - Repositório de Portarias e Manuais: [bvsms.saude.gov.br](https://bvsms.saude.gov.br/) (Biblioteca Virtual em Saúde do Ministério da Saúde)
- **Pasta de destino:** `dados/00_bruto/ms_pcdt/`
- **Como coletar:** Script Python com `BeautifulSoup` para listar os links `https://www.gov.br/saude/pt-br/assuntos/pcdt/...` e baixar os arquivos PDF e páginas HTML oficiais.

---

### 1.3. CONITEC — Relatórios de Recomendação e Avaliação de Tecnologias
- **O que baixar:** Relatórios técnicos de recomendação para incorporação de medicamentos, exames laboratoriais, testes genéticos e procedimentos no SUS.
- **Links & Portais:**
  - Relatórios de Recomendação da CONITEC: [gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/relatorios-de-recomendacao](https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/relatorios-de-recomendacao)
- **Pasta de destino:** `dados/00_bruto/conitec_relatorios/`
- **Como coletar:** Raspador de links dos PDFs na página da CONITEC.

---

### 1.4. DATASUS — Tabela SIGTAP e CID-10 Oficial
- **O que baixar:**
  1. **Tabela SIGTAP (Sistema de Gerenciamento da Tabela de Procedimentos, Medicamentos e OPM do SUS):** Mapeamento direto entre Código do Procedimento/Exame e os CIDs compatíveis.
  2. **Tabelas da CID-10:** Arquivos oficiais de capítulos, grupos e categorias da CID-10 em formato aberto.
- **Links & Portais:**
  - Download da Tabela SIGTAP mensal (Layout e arquivos TXT/CSV): [sigtap.datasus.gov.br](http://sigtap.datasus.gov.br/) (Menu "Download da Tabela")
  - FTP Oficial do DATASUS: `ftp://ftp.datasus.gov.br/dissemin/publicos/SIASUS/200801_/Dados/` e `ftp://ftp.datasus.gov.br/dissemin/publicos/SIM/`
  - Tabela CID-10 do DATASUS: `ftp://ftp.datasus.gov.br/dissemin/publicos/CI10/` (Arquivos `CID10.ZIP` com `CID10.CSV` e `CID-10-CATEGORIAS.CSV`)
- **Pasta de destino:** `dados/00_bruto/datasus_sigtap/`
- **Como coletar:** Download direto via FTP ou HTTP dos arquivos ZIP descompactados para CSV.

---

## 2. Literatura Biomédica e Diretrizes Internacionais

### 2.1. PubMed Central (PMC) — Open Access Commercial Subset
- **O que baixar:** Artigos científicos completos em XML (formato JATS) que têm permissão expressa para **uso comercial** (`CC-BY`, `CC0`).
- **Links & FTP Oficial:**
  - Guia do Bulk Download do PMC: [ncbi.nlm.nih.gov/pmc/tools/ftp/](https://www.ncbi.nlm.nih.gov/pmc/tools/ftp/)
  - FTP do pacote comercial: `ftp://ftp.ncbi.nlm.nih.gov/pub/pmc/oa_bulk/oa_comm/xml/`
  - Lista de artigos em CSV/TXT: `https://ftp.ncbi.nlm.nih.gov/pub/pmc/oa_bulk/oa_comm/txt/oa_comm_file_list.csv`
- **Pasta de destino:** `dados/00_bruto/pubmed_pmc_oa/`
- **Como coletar:**
  - Baixar `oa_comm_file_list.csv` para filtrar artigos de interesse (ex.: medicina, farmacologia, patologia).
  - Fazer download dos arquivos `.tar.gz` do lote desejado via script ou `wget`.

---

### 2.2. Fiocruz & SciELO Brasil — Artigos em Português
- **O que baixar:** Artigos em XML/HTML de periódicos biomédicos brasileiros (ex.: *Cadernos de Saúde Pública*, *Memórias do Instituto Oswaldo Cruz*, *Revista de Saúde Pública*).
- **APIs & Protocolos:**
  - **OAI-PMH do SciELO:** Protocolo aberto de metadados e texto:
    - Endpoint: `https://data.scielo.org/oai` ou `https://ws.scielo.org/`
  - **Repositório Arca (Fiocruz):**
    - Endpoint OAI-PMH: `https://www.arca.fiocruz.br/oai/request`
  - **Biblioteca Virtual em Saúde (BVS / BIREME / OPAS):**
    - API BVS: `https://api.bvsalud.org/`
- **Pasta de destino:** `dados/00_bruto/fiocruz_scielo/`
- **Como coletar:** Script Python consumindo o protocolo OAI-PMH (`sickle` ou `requests`), filtrando a tag `<dc:rights>` ou `<license>` para reter **apenas `CC-BY` e `CC0`**.

---

### 2.3. OMS / OPAS — Diretrizes e Classificação Internacional
- **O que baixar:** Diretrizes em português e taxonomia da CID-11.
- **Portais & APIs:**
  - Repositório Institucional da OMS/OPAS (IRIS): [iris.paho.org](https://iris.paho.org/) (Protocolo OAI-PMH disponível em `https://iris.paho.org/oai/request`)
  - API oficial da CID-11 (OMS): [icd.who.int/icdapi](https://icd.who.int/icdapi) (Permite consulta de entidades e sinônimos, com suporte a PT)
- **Pasta de destino:** `dados/00_bruto/oms_cid_diretrizes/`

---

## 3. Fontes de Apoio do Hugging Face (Download via Python / `datasets`)

Essas bases complementam o pré-treino com português de alta qualidade, matemática, código e alinhamento bilíngue:

| Fonte | Dataset no Hugging Face Hub | Comando Python para streaming/download |
| :--- | :--- | :--- |
| **Português Geral** | `HuggingFaceFW/fineweb-2` (`por_Latn`) | `load_dataset("HuggingFaceFW/fineweb-2", "por_Latn", split="train", streaming=True)` |
| **Documentos em PDF** | `HuggingFaceFW/finepdfs` | `load_dataset("HuggingFaceFW/finepdfs", split="train", streaming=True)` |
| **Wikipédia em Português** | `wikimedia/wikipedia` (`20231101.pt`) | `load_dataset("wikimedia/wikipedia", "20231101.pt", split="train")` |
| **Inglês Científico** | `HuggingFaceFW/fineweb-edu` | `load_dataset("HuggingFaceFW/fineweb-edu", split="train", streaming=True)` |
| **Código Permissivo** | `HuggingFaceTB/stack-edu` | `load_dataset("HuggingFaceTB/stack-edu", split="train", streaming=True)` |
| **Matemática & Bioestatística**| `HuggingFaceTB/finemath` (`finemath-3plus`) | `load_dataset("HuggingFaceTB/finemath", "finemath-3plus", split="train", streaming=True)` |
| **Paralelo PT ↔ EN** | `HuggingFaceFW/finetranslations` | `load_dataset("HuggingFaceFW/finetranslations", split="train", streaming=True)` |

- **Pasta de destino:** `dados/00_bruto/geral_apoio/`
