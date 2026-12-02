# Datasheet for Dataset: Corpus Saúde PT-BR 1B (v1.0-draft)

Baseado no modelo *Datasheets for Datasets* (Gebru et al., 2018) e nas diretrizes de transparência de dados de pré-treino (Seção 3 do manual de referência).

---

## 1. Motivação

- **Para qual finalidade o dataset foi criado?**
  Treinar do zero um modelo de linguagem base (LLM decoder-only) de ~1 bilhão de parâmetros especializado na área da **Saúde e Medicina em Português do Brasil**, capaz de compreender conceitos clínicos e as relações entre **doenças, sintomas, critérios diagnósticos, exames clínicos/laboratoriais, medicamentos (bulas, princípios ativos, mecanismos de ação) e tratamentos**.
- **Quem criou o dataset?**
  Projeto `datasets-saude` (Workspace local).
- **Qual a licença alvo do modelo e do dataset?**
  Compatível com **uso comercial** (fontes estritamente sob Dados Abertos Governamentais, Domínio Público, `CC0`, `CC-BY 4.0` e `ODC-By`).

---

## 2. Composição

- **O que compõe as instâncias do dataset?**
  Documentos de texto em formato JSONL/Parquet (posteriormente tokenizados em shards binários), abrangendo:
  1. Bulas oficiais de medicamentos e fichas farmacológicas (ANVISA);
  2. Protocolos Clínicos e Diretrizes Terapêuticas (PCDT / Ministério da Saúde);
  3. Relatórios de Avaliação de Tecnologias em Saúde (CONITEC);
  4. Fichas relacionais de doenças, exames compatíveis e perfil epidemiológico geradas a partir de tabelas abertas do SUS (DATASUS / SIGTAP / CID-10);
  5. Artigos científicos revisados por pares e diretrizes em acesso aberto comercial (Fiocruz, SciELO CC-BY, PubMed Central Commercial Subset, OMS/OPAS CC-BY);
  6. Textos gerais em português, inglês científico, código e matemática para sustentar a capacidade linguística e de raciocínio de um modelo pré-treinado do zero (~20 bilhões de tokens no total).
- **Há dados confidenciais ou pessoais (PII / PHI)?**
  **Não.** Nenhuma base de prontuários individuais é utilizada. Dados do DATASUS utilizados provêm exclusivamente de tabelas normativas (SIGTAP/CID) e estatísticas epidemiológicas agregadas. Além disso, todo o corpus passa por etapa de anonimização via regex/NER para remoção de CPFs, CNS (Cartão Nacional de Saúde), números de registro profissional isolados em contatos pessoais, e-mails, telefones e IPs.

---

## 3. Processo de Coleta e Limpeza (Pipeline de 9 Etapas)

1. **Inventário e Proveniência:** Verificação de licença por fonte e por documento (descarte automático de `CC BY-NC` em XMLs do SciELO, PMC e OMS).
2. **Extração:** HTML via `trafilatura`, XML JATS via parser estruturado (preservando seções clínicas), PDFs (PCDT/CONITEC/ANVISA) via extração com preservação de layout e tabelas, normalização de encoding via `ftfy`.
3. **Idioma:** Identificação via `GlotLID` (`por_Latn` e `eng_Latn`), mantendo metadados do segundo idioma mais provável para textos médicos bilíngues.
4. **Filtros Heurísticos:** Regras do Gopher adaptadas para o português médico (faixa de comprimento médio de palavra expandida para `3–12` letras e preservação de listas clínicas; sem o filtro destrutivo de ponto final do C4).
5. **Deduplicação:** Hash exato + MinHash LSH (telhas de 5 palavras, 14 bandas de 8 hashes), registrando `minhash_cluster_size` nos metadados.
6. **Qualidade e Densidade Médica:** Anotação com `edu_score` (0–5) e `medical_density_score` (0–5, priorizando documentos que conectam doença, diagnóstico, exame e tratamento).
7. **PII e Segurança (LGPD):** Remoção de listas de domínios ilegais e substituição de CPF, CNS, e-mail, telefone e IP por marcadores.
8. **Descontaminação:** Remoção por sobreposição de 13-gramas contra benchmarks de avaliação médica e geral (Revalida, ENARE, ENEM, BLUEX, OAB, MedQA, PubMedQA, MedMCQA, MMLU).
9. **Tokenização e Empacotamento:** Tokenizador BPE (32.000 tokens) treinado na mistura final, com aferição de fertilidade específica em vocabulário médico em português, empacotado em shards de tamanho fixo.

---

## 4. Limitações, Riscos e Avisos Legais

- **Aviso Médico:** O dataset destina-se ao treinamento de modelos de processamento de linguagem natural e pesquisa em IA médica. Um modelo base pré-treinado com estes dados **não substitui o julgamento clínico de um médico** e requer pós-treinamento (SFT, alinhamento de segurança e avaliação clínica rigorosa) antes de qualquer uso assistivo.
- **Data de Corte:** As diretrizes clínicas (PCDT/CONITEC) e bulas (ANVISA) refletem o estado regulatório até a data de coleta registrada no campo `dump` de cada documento.
