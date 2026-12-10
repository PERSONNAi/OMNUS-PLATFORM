param(
    [int]$NumShards = 20,
    [int]$TokensPorShard = 1000000000,
    [string]$WorkDir = "C:\omnus_20b_tmp",
    [string]$SaudeDir = "$PSScriptRoot\..\dados\01_extraido",
    [string]$RcloneRemote = "gdrive:omnus_saude_1b_20b_shards",
    [string]$HfRepo = ""
)

$ErrorActionPreference = "Stop"
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " OMNUS Saude 20B — Modo Fatiado Windows (Upload + Limpeza)" -ForegroundColor Cyan
Write-Host " Shards        : $NumShards x $TokensPorShard tokens"
Write-Host " WorkDir (tmp) : $WorkDir (pico < 15 GB, apaga apos upload)"
Write-Host " SaudeDir      : $SaudeDir"
Write-Host " Drive Remote  : $RcloneRemote"
if ($HfRepo) { Write-Host " HF Repo       : $HfRepo" }
Write-Host "============================================================" -ForegroundColor Cyan

if (-not (Test-Path $SaudeDir)) {
    Write-Host "ERRO: Pasta SaudeDir nao encontrada: $SaudeDir" -ForegroundColor Red
    Write-Host "Rode antes: rclone copy gdrive:projeto/OMNUS/dados/01_extraido `"$SaudeDir`" --progress"
    exit 1
}

$venvDir = Join-Path $PSScriptRoot "..\.venv_shards"
if (-not (Test-Path $venvDir)) {
    Write-Host "Criando ambiente virtual Python..."
    python -m venv $venvDir
}

$py = Join-Path $venvDir "Scripts\python.exe"
$pip = Join-Path $venvDir "Scripts\pip.exe"
& $pip install -q --upgrade pip
& $pip install -q "datasets>=3.6,<5" "tokenizers>=0.21,<0.23" "huggingface_hub>=0.30,<2" ftfy datasketch fasttext-numpy2-wheel scikit-learn numpy

$argsPy = @(
    (Join-Path $PSScriptRoot "pipeline_shards_windows.py"),
    "--num-shards", $NumShards,
    "--tokens-por-shard", $TokensPorShard,
    "--work-dir", $WorkDir,
    "--saude-dir", $SaudeDir
)
if ($RcloneRemote) { $argsPy += @("--rclone-remote", $RcloneRemote) }
if ($HfRepo) { $argsPy += @("--hf-repo", $HfRepo) }

& $py @argsPy
