import { planned, type Source, type Value } from "../../core/provenance/types";

/**
 * Registro PLANEJADO da arquitetura de dados de saúde e governança da equipe QUINTAESSÊNCIA.
 * Transcrito de INVENTARIO_FONTES.md e DATASHEET.md (status PLANEJADO — não representa coleta concluída).
 */

const INV = "INVENTARIO_FONTES.md";
const DS = "DATASHEET.md";
const ARCH = "Arquitetura de desenvolvimento · QUINTAESSÊNCIA";

const docRef = (label: string, ref: string): Source => ({ label, ref });

export interface EcosystemItem {
  environment: string;
  role: string;
  scope: string;
}

export const ECOSYSTEM_ENVIRONMENTS: EcosystemItem[] = [
  { environment: "Antigravity", role: "Construção da plataforma científica", scope: "Interface web, validação de esquemas e auditoria local" },
  { environment: "GitHub", role: "Versionamento do código", scope: "Repositórios segregados por responsabilidade" },
  { environment: "Google Drive", role: "Armazenamento dos dados", scope: "Pasta compartilhada OMNUS (dados brutos e shards fora do Git)" },
  { environment: "Google Colab", role: "Engenharia dos datasets", scope: "Coleta, limpeza, tokenização e experimentos" },
  { environment: "OMNUS", role: "Modelo de linguagem científico", scope: "Arquitetura base Transformer ~1B PT-BR para saúde" },
];

export interface RepositoryBoundary {
  name: string;
  fullName: string;
  responsibility: string;
  platformPolicy: string;
}

export const REPOSITORY_MAP: RepositoryBoundary[] = [
  {
    name: "OMNUS",
    fullName: "PERSONNAi/OMNUS",
    responsibility: "Arquitetura central, configurações e governança",
    platformPolicy: "Somente referência — não modificado pela plataforma",
  },
  {
    name: "OMNUS-LAB",
    fullName: "PERSONNAi/OMNUS-LAB",
    responsibility: "Engenharia de dados, notebooks, tokenização e experimentos",
    platformPolicy: "Somente leitura de artefatos exportados — não modificado",
  },
  {
    name: "OMNUS-PLATFORM",
    fullName: "PERSONNAi/OMNUS-PLATFORM",
    responsibility: "Interface científica, atlas de fontes, monitoramento e curadoria do corpus",
    platformPolicy: "Repositório ativo desta aplicação (v0.1)",
  },
];

export interface GovernanceRule {
  id: string;
  title: string;
  description: string;
}

export const GOVERNANCE_RULES: GovernanceRule[] = [
  {
    id: "no-synthetic-as-real",
    title: "Separação rígida de proveniência",
    description: "Todo valor exibe status explícito (Planejado, Medido, Calculado ou Ausente); nenhum dado fictício é apresentado como resultado.",
  },
  {
    id: "no-patient-data",
    title: "Zero dados individuais de pacientes (LGPD)",
    description: "Utiliza exclusivamente bases normativas (SIGTAP/CID-10), documentos públicos e estatísticas agregadas, com remoção de PII/PHI.",
  },
  {
    id: "non-clinical",
    title: "Escopo acadêmico não clínico",
    description: "Ferramenta de pesquisa científica; não implementa funcionalidades de diagnóstico ou prescrição médica.",
  },
  {
    id: "commercial-license",
    title: "Licenciamento comercial estrito",
    description: "Permitidas apenas fontes sob Dados Abertos Gov.br, Domínio Público, CC0, CC-BY, ODC-By, MIT/Apache/BSD; bloqueadas CC BY-NC e ND.",
  },
  {
    id: "no-training-in-ui",
    title: "Sem execução de treinamento",
    description: "A plataforma não executa treinamento nem altera arquiteturas ou pesos; opera exclusivamente sobre artefatos importados localmente.",
  },
  {
    id: "git-hygiene",
    title: "Dados e pesos fora do GitHub",
    description: "Arquivos binários de tokens (.bin), shards pesados, datasets brutos e checkpoints (.pt/.safetensors) permanecem no Google Drive.",
  },
];

export type SourceAxis = "nucleo_saude" | "base_linguistica";

export interface CorpusSourceSpec {
  id: string;
  institution: string;
  axis: SourceAxis;
  domainType: string;
  clinicalContent: string;
  rawFormat: string;
  licensePolicy: string;
  pipelineCare: string;
  commercialAllowed: boolean;
  requiresPerDocLicenseCheck: boolean;
}

export const PLANNED_CORPUS_SOURCES: Value<CorpusSourceSpec[]> = planned(
  [
    {
      id: "anvisa_bulas",
      institution: "ANVISA (Bulário Eletrônico & Dados Abertos)",
      axis: "nucleo_saude",
      domainType: "saude_ouro_pt",
      clinicalContent: "Bulas completas: princípio ativo (DCB), classe, mecanismo de ação, indicações, posologia, contraindicações, reações adversas e interações.",
      rawFormat: "PDF / JSON / CSV",
      licensePolicy: "Dados Abertos Gov.br",
      pipelineCare: "Agrupar por princípio ativo / reidratação controlada (genéricos 95% idênticos); preservar cabeçalhos de seção.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "ms_pcdt",
      institution: "Ministério da Saúde (PCDT)",
      axis: "nucleo_saude",
      domainType: "saude_ouro_pt",
      clinicalContent: "Relação Doença (CID-10) → Critérios diagnósticos → Exames laboratoriais/clínicos → Medicamentos e monitoramento.",
      rawFormat: "PDF / HTML",
      licensePolicy: "Dados Abertos Gov.br / Domínio Público",
      pipelineCare: "Preservar tabelas e listas clínicas; não aplicar filtro de ponto final do C4.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "conitec_relatorios",
      institution: "CONITEC",
      axis: "nucleo_saude",
      domainType: "saude_ouro_pt",
      clinicalContent: "Relatórios de recomendação, revisões sistemáticas de evidências, comparação de eficácia e segurança.",
      rawFormat: "PDF / HTML",
      licensePolicy: "Dados Abertos Gov.br",
      pipelineCare: "Remover capas, sumários pontilhados (.....) e anexos administrativos antes do filtro Gopher.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "datasus_sigtap",
      institution: "DATASUS (SIGTAP + SIH/SIM/SINAN Agregados)",
      axis: "nucleo_saude",
      domainType: "saude_ouro_pt",
      clinicalContent: "Vínculo procedimento/exame clínico-laboratorial ↔ CID-10 e perfil epidemiológico agregado.",
      rawFormat: "CSV / DBC / Parquet",
      licensePolicy: "Dados Abertos Gov.br",
      pipelineCare: "Converter tabelas relacionais em fichas textuais estruturadas; garantir zero dados individuais (LGPD).",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "oms_diretrizes",
      institution: "OMS / OPAS (IRIS & CID-10 / CID-11)",
      axis: "nucleo_saude",
      domainType: "saude_ouro_pt",
      clinicalContent: "Hierarquia de doenças (CID) e diretrizes clínicas globais traduzidas para português.",
      rawFormat: "HTML / PDF / API / XML",
      licensePolicy: "Verificar documento a documento (reter apenas CC-BY / Domínio Público; descartar CC BY-NC-SA)",
      pipelineCare: "Filtrar estritamente documentos sem cláusula NC ou usar tabelas oficiais DATASUS/MS.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: true,
    },
    {
      id: "fiocruz_scielo",
      institution: "Fiocruz (Arca / ARES) & SciELO Brasil",
      axis: "nucleo_saude",
      domainType: "saude_ouro_pt",
      clinicalContent: "Artigos biomédicos revisados por pares, teses, estudos epidemiológicos e doenças tropicais/negligenciadas.",
      rawFormat: "XML (JATS) / PDF / HTML",
      licensePolicy: "CC-BY 4.0 / CC0 (filtrar tag <license> no XML)",
      pipelineCare: "Descartar periódicos sob CC BY-NC já na transição 00_bruto → 01_extraido.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: true,
    },
    {
      id: "pubmed_pmc_oa",
      institution: "PubMed Central Open Access (PMC)",
      axis: "nucleo_saude",
      domainType: "saude_en",
      clinicalContent: "Literatura médica internacional completa (estudos clínicos, farmacologia, fisiopatologia).",
      rawFormat: "XML (JATS) / TXT (FTP oa_comm)",
      licensePolicy: "Pacote oa_comm apenas (CC-BY / CC0)",
      pipelineCare: "Baixar exclusivamente diretório oa_comm; nunca utilizar oa_noncomm.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "fineweb2_pt",
      institution: "HuggingFaceFW/fineweb-2 (por_Latn)",
      axis: "base_linguistica",
      domainType: "geral_pt",
      clinicalContent: "Base linguística em português (parcela geral + parcela filtrada para saúde/biologia).",
      rawFormat: "Parquet (Streaming / Datatrove)",
      licensePolicy: "ODC-By 1.0",
      pipelineCare: "Aplicar filtros de qualidade Gopher adaptados e deduplicação.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "finepdfs_pt",
      institution: "HuggingFaceFW/finepdfs (por_Latn)",
      axis: "base_linguistica",
      domainType: "saude_web_pt",
      clinicalContent: "Artigos acadêmicos, manuais e documentos técnicos em PDF filtrados para saúde.",
      rawFormat: "Parquet",
      licensePolicy: "ODC-By 1.0",
      pipelineCare: "Preservar estrutura de parágrafos e terminologia técnica.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "wikipedia_pt",
      institution: "wikimedia/wikipedia (pt)",
      axis: "base_linguistica",
      domainType: "geral_pt",
      clinicalContent: "Artigos enciclopédicos de medicina, anatomia, farmacologia e conhecimento geral.",
      rawFormat: "Parquet / XML",
      licensePolicy: "CC BY-SA 4.0 / GFDL",
      pipelineCare: "Remover caixas de navegação e referências vazias.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "common_corpus_pt",
      institution: "PleIAs/common_corpus (subconjunto PT)",
      axis: "base_linguistica",
      domainType: "geral_pt",
      clinicalContent: "Livros históricos, ciência e documentos governamentais com proveniência aberta.",
      rawFormat: "Parquet",
      licensePolicy: "Domínio Público / Permissiva",
      pipelineCare: "Normalização de OCR e encoding via ftfy.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "fineweb_edu_en",
      institution: "HuggingFaceFW/fineweb-edu",
      axis: "base_linguistica",
      domainType: "saude_en",
      clinicalContent: "Inglês educacional e científico de alta nota (nota ≥ 3).",
      rawFormat: "Parquet",
      licensePolicy: "ODC-By 1.0",
      pipelineCare: "Manter equilíbrio de mistura para transferência científica EN → PT.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "stack_edu",
      institution: "HuggingFaceTB/stack-edu",
      axis: "base_linguistica",
      domainType: "codigo_mat",
      clinicalContent: "Código educacional permissivo para raciocínio lógico e estrutural.",
      rawFormat: "Parquet",
      licensePolicy: "MIT / Apache-2.0 / BSD",
      pipelineCare: "Manter apenas licenças permissivas auditadas.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "finemath",
      institution: "HuggingFaceTB/finemath (finemath-3plus)",
      axis: "base_linguistica",
      domainType: "codigo_mat",
      clinicalContent: "Matemática e estatística para raciocínio quantitativo (cálculo de doses, bioestatística).",
      rawFormat: "Parquet",
      licensePolicy: "ODC-By 1.0",
      pipelineCare: "Preservar notação matemática e unidades.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
    {
      id: "finetranslations",
      institution: "HuggingFaceFW/finetranslations (PT–EN)",
      axis: "base_linguistica",
      domainType: "paralelo",
      clinicalContent: "Alinhamento bilíngue entre inglês técnico e português.",
      rawFormat: "Parquet",
      licensePolicy: "ODC-By 1.0",
      pipelineCare: "Verificação de qualidade de alinhamento.",
      commercialAllowed: true,
      requiresPerDocLicenseCheck: false,
    },
  ],
  docRef(INV, "Seções 1 e 2 · Inventário de fontes e licenciamento"),
);

export interface PipelineStageSpec {
  step: number;
  name: string;
  description: string;
}

export const PLANNED_PIPELINE_STAGES: Value<PipelineStageSpec[]> = planned(
  [
    { step: 1, name: "Inventário e Proveniência", description: "Verificação de licença por fonte e documento (descarte automático de CC BY-NC)." },
    { step: 2, name: "Extração", description: "HTML via trafilatura, XML JATS estruturado, PDFs com layout/tabelas e normalização ftfy." },
    { step: 3, name: "Idioma", description: "Identificação via GlotLID (por_Latn / eng_Latn) registrando segundo idioma em artigos bilíngues." },
    { step: 4, name: "Filtros Heurísticos", description: "Regras Gopher adaptadas para terminologia médica em português (sem filtro C4 de ponto final)." },
    { step: 5, name: "Deduplicação", description: "Hash exato + MinHash LSH (5 palavras, 14 bandas × 8 hashes) registrando minhash_cluster_size." },
    { step: 6, name: "Qualidade e Densidade Médica", description: "Anotação com edu_score (0–5) e medical_density_score (0–5)." },
    { step: 7, name: "PII e Segurança (LGPD)", description: "Remoção de domínios ilegais e substituição de CPF, CNS, e-mail, telefone e IP." },
    { step: 8, name: "Descontaminação", description: "Remoção por 13-gramas contra Revalida, ENARE, ENEM, BLUEX, OAB, MedQA, PubMedQA, MedMCQA, MMLU." },
    { step: 9, name: "Tokenização e Empacotamento", description: "Tokenizer BPE (32.000 tokens) com aferição de fertilidade médica, empacotado em shards fixos." },
  ],
  docRef(DS, "Seção 3 · Pipeline de Coleta e Limpeza (9 Etapas)"),
);

export interface DomainFilterAdjustment {
  rule: string;
  standardBehavior: string;
  healthAdjustment: string;
}

export const PLANNED_DOMAIN_ADJUSTMENTS: Value<DomainFilterAdjustment[]> = planned(
  [
    {
      rule: "Pontuação final (C4)",
      standardBehavior: "Remove linhas sem ponto final.",
      healthAdjustment: "Desativado para bulas ANVISA e PCDTs, evitando perda de listas de sintomas, exames e posologias.",
    },
    {
      rule: "max_bullet_lines_ratio (Gopher)",
      standardBehavior: "Limite padrão de 90% de linhas com marcadores.",
      healthAdjustment: "Ampliado para 95% em anvisa_bulas e ms_pcdt, ou restrito às fontes web.",
    },
    {
      rule: "mean_word_length (Gopher)",
      standardBehavior: "Faixa padrão de [3, 10] caracteres.",
      healthAdjustment: "Ampliado para [3, 12] caracteres para acomodar termos médicos longos em português.",
    },
  ],
  docRef(INV, "Seção 3 · Cuidados nas Regras de Filtro para o Domínio da Saúde"),
);

export const ECOSYSTEM_SOURCE_REF = docRef(ARCH, "Matriz de responsabilidades");
