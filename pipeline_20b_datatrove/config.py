"""Configuração central do Pipeline 20B (OMNUS Saúde 1B — Datatrove).

Mantém exatamente os mesmos 6 eixos da estratégia (55% Saúde / 45% Base Geral),
regras calibradas para saúde e contrato de saída do Transformer_PTBR_1B_A100_40GB.ipynb:
  - tokenizer.json (BPE 32.000 tokens)
  - train.bin, val.bin, anneal.bin (uint16 + <eos>)
  - train_meta.json, val_meta.json, anneal_meta.json (SHA-256)
  - data_manifest.json e DATASHEET.md
"""
import os
import re
from pathlib import Path

SEED = 42
VOCAB_SIZE = 32_000
CHARS_POR_TOKEN = 4.0
MIN_CHARS, MAX_CHARS = 120, 100_000
LIMIAR_IDIOMA = 0.65
HF_TOKEN_OPT = os.environ.get("HF_TOKEN") or False

PERFIS = {
    "demo":     dict(train_tokens=20_000_000,     tokenizer_docs=20_000,  tasks=8,  workers=4),
    "medio":    dict(train_tokens=500_000_000,    tokenizer_docs=100_000, tasks=32, workers=16),
    "completo": dict(train_tokens=20_000_000_000, tokenizer_docs=300_000, tasks=64, workers=24),
}

# Mistura Oficial do Projeto OMNUS Saúde 1B (Slide 5/10 — 55% Saúde / 45% Base Geral)
FATIAS = {
    "saude_ouro_pt": dict(categoria="saude_ouro_pt", nivel=None,    peso=0.15, max_epocas=4),
    "saude_web_pt":  dict(categoria="web_pt",        nivel="saude", peso=0.20, max_epocas=4),
    "saude_en":      dict(categoria="saude_en",      nivel=None,    peso=0.20, max_epocas=4),
    "web_pt_alta":   dict(categoria="web_pt",        nivel="alta",  peso=0.25, max_epocas=4),
    "ref_pt":        dict(categoria="ref_pt",        nivel=None,    peso=0.05, max_epocas=4),
    "codigo":        dict(categoria="codigo",        nivel=None,    peso=0.06, max_epocas=4),
    "matematica":    dict(categoria="matematica",    nivel=None,    peso=0.06, max_epocas=4),
    "paralelo":      dict(categoria="paralelo",      nivel=None,    peso=0.03, max_epocas=4),
}

PESOS_ANNEAL = {
    "saude_ouro_pt": 0.30,
    "saude_web_pt":  0.20,
    "saude_en":      0.15,
    "web_pt_alta":   0.15,
    "ref_pt":        0.05,
    "codigo":        0.06,
    "matematica":    0.06,
    "paralelo":      0.03,
}

ARQUIVOS_SAUDE_OURO_PT = [
    "cid10_datasus.jsonl",
    "cid11_oms.jsonl",
    "sigtap_relacoes_clinicas.jsonl",
    "pcdt_ministerio_saude.jsonl",
    "cadernos_aps_vigilancia_ms.jsonl",
    "conitec_relatorios.jsonl",
    "medicamentos_anvisa.jsonl",
    "farmacologia_ftn_rename.jsonl",
    "fiocruz_scielo.jsonl",
]

ARQS_PROSA_CLINICA = {
    "pcdt_ministerio_saude.jsonl",
    "cadernos_aps_vigilancia_ms.jsonl",
    "fiocruz_scielo.jsonl",
    "farmacologia_ftn_rename.jsonl",
}

LICENCAS_CODIGO_OK = {"mit", "apache-2.0", "bsd-3-clause", "bsd-2-clause", "isc"}

TERMOS_BIOMED_EN = re.compile(
    r"\b(disease|clinical|patient|diagnosis|treatment|therapy|syndrome|infection|"
    r"symptom|pathology|pharmacology|drug|medication|dosage|adverse|cardiovascular|"
    r"respiratory|diabetes|hypertension|cancer|neoplasm|neurological|autoimmune|hospital|medical)\b",
    re.IGNORECASE,
)

TERMOS_SAUDE_PT = re.compile(
    r"\b(doença|doenca|sintoma|diagnóstico|diagnostico|tratamento|medicamento|posologia|"
    r"contraindicação|contraindicacao|exame|paciente|clínic[ao]|clinic[ao]|patologia|"
    r"síndrome|sindrome|terapêutic[ao]|terapeutic[ao]|cardiopatia|pneumonia|diabetes|"
    r"hipertensão|hipertensao|neoplasia|infecção|infeccao|inflamação|inflamacao|"
    r"farmacologia|anvisa|datasus|sus|cid-10|cid-11|fármaco|farmaco)\b",
    re.IGNORECASE,
)


def peso_categoria(cat: str) -> float:
    return sum(f["peso"] for f in FATIAS.values() if f["categoria"] == cat)


def montar_fontes(saude_dir: Path) -> list:
    return [
        # Eixo 4: Saúde PT-BR Ouro (15% base → 30% annealing)
        dict(nome="saude_ouro_pt", tipo="local", pasta=saude_dir, arquivos=ARQUIVOS_SAUDE_OURO_PT,
             categoria="saude_ouro_pt", idioma=None, licenca="Dados-Abertos-Gov-BR / CC-BY / CC0", fator_coleta=999.0),
        # Eixo 3: Saúde & Biomédico Inglês (20% base → 15% annealing)
        dict(nome="saude_pmc_en", tipo="local", pasta=saude_dir, arquivos=["pubmed_pmc_oa.jsonl"],
             categoria="saude_en", idioma="eng_Latn", licenca="CC-BY / CC0 (PMC oa_comm)", fator_coleta=999.0),
        dict(nome="fineweb_edu_biomed", tipo="hf", repo="HuggingFaceFW/fineweb-edu", config="sample-10BT", campo="text",
             categoria="saude_en", idioma="eng_Latn", licenca="ODC-BY 1.0", fator_coleta=1.5, filtro_biomedico=True),
        # Eixo 1 (Português Geral 30%) + Eixo 2 (Saúde Web/PDFs PT-BR 20%)
        dict(nome="wikipedia_pt", tipo="hf", repo="wikimedia/wikipedia", config="20231101.pt", campo="text",
             categoria="ref_pt", idioma="por_Latn", licenca="CC BY-SA 4.0 e GFDL", fator_coleta=1.3),
        dict(nome="fineweb2_pt", tipo="hf", repo="HuggingFaceFW/fineweb-2", config="por_Latn", campo="text",
             categoria="web_pt", idioma="por_Latn", licenca="ODC-BY 1.0 + termos do Common Crawl", fator_coleta=2.8),
        dict(nome="finepdfs_pt", tipo="hf", repo="HuggingFaceFW/finepdfs", config="por_Latn", campo="text",
             categoria="web_pt", idioma="por_Latn", licenca="ODC-BY 1.0", fator_coleta=2.0),
        # Eixo 5: Raciocínio, Matemática & Código (12%)
        dict(nome="codeparrot_py", tipo="hf", repo="codeparrot/codeparrot-clean", config=None, campo="content",
             categoria="codigo", idioma=None, licenca="por arquivo (MIT/Apache/BSD/ISC)", fator_coleta=1.3,
             licencas_ok=LICENCAS_CODIGO_OK),
        dict(nome="finemath", tipo="hf", repo="HuggingFaceTB/finemath", config="finemath-3plus", campo="text",
             categoria="matematica", idioma=None, licenca="ODC-BY 1.0", fator_coleta=1.3),
        # Eixo 6: Paralelo Bilíngue PT ↔ EN (3%)
        dict(nome="mesh_bilingue", tipo="local", pasta=saude_dir, arquivos=["mesh_decs_bilingue.jsonl"],
             categoria="paralelo", idioma=None, licenca="Public-Domain (NIH/NLM MeSH 2026 + CID-11 PT/EN)", fator_coleta=999.0),
        dict(nome="finetranslations_pt", tipo="hf", repo="HuggingFaceFW/finetranslations", config="por_Latn", campo=None,
             categoria="paralelo", idioma=None, licenca="ODC-BY 1.0", fator_coleta=1.3),
    ]


def resolver_dirs(work_dir: Path, run_name: str):
    root = work_dir / run_name
    pipe = root / "pipeline"
    for sub in ["00_catalogo", "01_limpo", "02_dedup", "03_classificado", "04_final", "05_tokens", "removidos", "logs"]:
        (pipe / sub).mkdir(parents=True, exist_ok=True)
    return root, pipe
