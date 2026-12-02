# Inventário de Fontes, Proveniência e Licenças (Etapa 1 / Parte 1)

> **Política de Licenciamento do Projeto:** **Uso Comercial / Produto Aberto sem restrições**.
> - **Permitidas:** Domínio Público (`CC0`, `PD`), Dados Abertos Governamentais do Brasil (Lei de Acesso à Informação / Portal Brasileiro de Dados Abertos), `CC-BY` (3.0 / 4.0), `ODC-By`, `Apache-2.0`, `MIT`.
> - **Bloqueadas:** Qualquer licença `NC` (Non-Commercial / Não-Comercial, como `CC BY-NC`), `ND` (Sem Derivações), ou portais médicos comerciais com termos de uso que proíbam scraping/treinamento de IA.

---

## 1. Fontes Nacionais e Internacionais de Saúde (Núcleo Especializado)

| ID da Fonte | Instituição / Base | Conteúdo Clínico e Relações que Entrega | Formato Bruto | Licença e Restrições Comerciais | Cuidado Específico no Pipeline |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`anvisa_bulas`** | **ANVISA** (Bulário Eletrônico & Dados Abertos de Medicamentos) | Bulas completas (Paciente e Profissional): princípio ativo (DCB), classe terapêutica, mecanismo de ação, indicações, posologia, contraindicações, reações adversas e interações medicamentosas. | PDF / JSON / CSV (Portal de Dados Abertos ANVISA) | **Dados Abertos Gov.br** (Livre para uso comercial com citação da fonte). | Bulas de genéricos do mesmo princípio ativo são 95% idênticas. Não deixar o MinHash apagar todas nem deixar repetir 50x: agrupar por princípio ativo ou reidratar controladamente. Preservar cabeçalhos de seção. |
| **`ms_pcdt`** | **Ministério da Saúde** (PCDT — Protocolos Clínicos e Diretrizes Terapêuticas) | Relação completa `Doença (CID-10) → Critérios de Inclusão/Diagnóstico → Exames Clínicos/Laboratoriais obrigatórios → Medicamentos preconizados → Esquema de doses → Monitoramento`. | PDF / HTML (`gov.br/saude`) | **Dados Abertos Gov.br / Domínio Público Federal** (Livre para uso comercial). | É a fonte mais valiosa do projeto para **relações diagnósticas e terapêuticas**. Extrair PDFs preservando tabelas de exames e critérios diagnósticos; não aplicar regra do C4 de "ponto final" que apaga listas clínicas. |
| **`conitec_relatorios`** | **CONITEC** (Comissão Nacional de Incorporação de Tecnologias no SUS) | Relatórios de recomendação, revisão sistemática de evidências clínicas, comparação de eficácia/segurança entre medicamentos e testes diagnósticos. | PDF / HTML (`gov.br/conitec`) | **Dados Abertos Gov.br** (Livre para uso comercial). | Remover páginas de capa, sumários longos com pontilhados (`.....`) e anexos puramente administrativos antes do filtro Gopher. |
| **`datasus_sigtap`** | **DATASUS** (Tabela SIGTAP + SIH/SIM/SINAN Agregados) | **SIGTAP:** mapeia explicitamente qual procedimento/exame clínico ou laboratorial é compatível com qual CID-10. **SIH/SIM/SINAN:** perfil epidemiológico de internações, agravos e mortalidade no Brasil. | CSV / DBC / Parquet / Tabelas relacionais | **Dados Abertos Gov.br** (Livre para uso comercial). | **Não jogar CSV puro de microdados no LLM.** Transformar a tabela SIGTAP e os agregados epidemiológicos em fichas e relatórios textuais estruturados (`Doença CID ↔ Exames Indicados ↔ Perfil Epidemiológico`). Garantir **zero dados individuais** (LGPD). |
| **`oms_diretrizes`** | **OMS / OPAS** (Organização Mundial da Saúde / IRIS & CID-10 / CID-11) | Estrutura hierárquica de doenças (CID), diretrizes clínicas globais traduzidas pela OPAS para português e informes epidemiológicos. | HTML / PDF / API / XML (Repositório IRIS PAHO/WHO) | **Verificar documento a documento:** O repositório IRIS da OMS/OPAS usa `CC BY-NC-SA 3.0 IGO` em muitas publicações! | **ALERTA DE LICENÇA:** Como o projeto exige **uso comercial**, filtrar no repositório IRIS/OPAS **apenas** documentos sob `CC-BY` ou Domínio Público, ou usar os dados abertos oficiais da tabela CID-10/CID-11 disponibilizados pelo DATASUS/MS. |
| **`fiocruz_scielo`** | **Fiocruz (Arca / ARES) & SciELO Brasil (Ciências da Saúde)** | Artigos científicos revisados por pares, teses, estudos epidemiológicos brasileiros, doenças tropicais/negligenciadas (dengue, Chagas, malária, arboviroses) e materiais da UNA-SUS. | XML (JATS SciELO) / PDF / HTML | **Filtrar por licença no metadado XML:** SciELO e Arca possuem maioria `CC-BY 4.0`, mas alguns periódicos usam `CC BY-NC`. | Ler a tag `<license>` no XML do SciELO/OAI-PMH e reter **estritamente `CC-BY` ou `CC0`**, descartando `CC-BY-NC` na etapa `00_bruto → 01_extraido`. |
| **`pubmed_pmc_oa`** | **PubMed / PMC** (PubMed Central Open Access Subset) | Literatura médica internacional completa (estudos clínicos, revisões sistemáticas, relatos de caso, farmacologia, fisiopatologia). | XML (JATS) / TXT (`ftp.ncbi.nlm.nih.gov/pub/pmc/oa_bulk/`) | **Usar exclusivamente o pacote `oa_comm` (Commercial Use Allowed)** do PMC (`CC-BY`, `CC0`). | O FTP do PMC já separa o diretório `oa_comm` (comercial) do `oa_noncomm` (não-comercial). Baixar **apenas** `oa_comm`. |

---

## 2. Fontes de Base Linguística e Raciocínio (Para Pré-treino do Zero)

| ID da Fonte | Dataset | Papel na Mistura | Licença | Status Comercial |
| :--- | :--- | :--- | :--- | :---: |
| **`fineweb2_pt`** | `HuggingFaceFW/fineweb-2` (`por_Latn`) | Base do idioma português (30% geral + 20% filtrado para saúde/biologia) | `ODC-By 1.0` | Permitido |
| **`finepdfs_pt`** | `HuggingFaceFW/finepdfs` (subconjunto `por_Latn` filtrado para saúde) | Artigos acadêmicos, manuais e documentos técnicos em PDF | `ODC-By 1.0` | Permitido |
| **`wikipedia_pt`** | `wikimedia/wikipedia` (`20231101.pt` ou mais recente) | Artigos enciclopédicos de medicina, anatomia, farmacologia e conhecimento geral | `CC BY-SA 4.0` / `GFDL` | Permitido |
| **`common_corpus_pt`** | `PleIAs/common_corpus` (subconjunto PT) | Livros históricos, ciência e documentos governamentais com proveniência limpa | Domínio Público / Permissiva | Permitido |
| **`fineweb_edu_en`** | `HuggingFaceFW/fineweb-edu` | Inglês educacional e científico de alta nota (nota ≥ 3) | `ODC-By 1.0` | Permitido |
| **`stack_edu`** | `HuggingFaceTB/stack-edu` | Código educacional com licença permissiva para desenvolver raciocínio lógico e estrutural | Licenças de código permissivas (MIT/Apache/BSD) | Permitido |
| **`finemath`** | `HuggingFaceTB/finemath` (`finemath-3plus`) | Matemática e estatística para raciocínio quantitativo (cálculo de doses, bioestatística) | `ODC-By 1.0` | Permitido |
| **`finetranslations`** | `HuggingFaceFW/finetranslations` (pares PT–EN) | Alinhamento bilíngue entre inglês técnico e português | `ODC-By 1.0` | Permitido |

---

## 3. Cuidados nas Regras de Filtro para o Domínio da Saúde (Pré-configuração para a Parte 2)

Textos médicos e bulas têm características estruturais diferentes de notícias comuns da web. Ao configurar o **Datatrove** na Parte 2, devemos ajustar os filtros para não destruir conteúdo clínico valioso:

1. **Não usar o filtro de pontuação final do C4:** Bulas da ANVISA e protocolos PCDT contêm listas essenciais de sintomas, exames laboratoriais, critérios diagnósticos (ex.: Critérios de Jones, Critérios de Duke) e tabelas de posologia que não terminam em ponto final. O filtro do C4 apagaria essas seções.
2. **Ajustar o limite de listas no filtro Gopher (`max_bullet_lines_ratio`):** Em bulas e diretrizes clínicas, listas com marcadores são frequentes. Aumentar a tolerância de linhas com marcadores de `90%` para `95%` nos documentos das fontes `anvisa_bulas` e `ms_pcdt`, ou aplicar o filtro Gopher apenas nas fontes web (`fineweb2_pt`).
3. **Ajustar o tamanho médio das palavras (`mean_word_length`):** Textos médicos e farmacológicos em português possuem termos longos (ex.: *esfigmomanômetro*, *glomerulonefrite*, *benzilpenicilina*). Ampliar a faixa do Gopher de `[3, 10]` para `[3, 12]` caracteres para evitar falsos positivos em artigos altamente técnicos.
