# Prépare un zip léger et sans secrets du projet plateforme-etudes
# Usage : clic droit > "Exécuter avec PowerShell", ou dans un terminal : .\preparer-zip.ps1
#
# Le script est portable : il utilise le dossier où il se trouve ($PSScriptRoot)
# comme racine du projet, et dépose le zip dans le dossier PARENT de celui-ci.

$source  = $PSScriptRoot
$staging = Join-Path $env:TEMP "plateforme-etudes-export"
$zip     = Join-Path (Split-Path $PSScriptRoot -Parent) "plateforme-etudes-export.zip"

if (-not (Test-Path $source)) {
    Write-Host "Dossier source introuvable : $source" -ForegroundColor Red
    exit 1
}

# Nettoyage d'un éventuel export précédent
if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
if (Test-Path $zip)     { Remove-Item $zip -Force }

# Copie en excluant le lourd, le généré et les secrets
robocopy $source $staging /E /MAX:5000000 `
    /XD node_modules .next .data .git dist build coverage test-results playwright-report .turbo .vercel `
    /XF .env .env.* *.log *.pem *.key *.p12 *.pfx *.sqlite *.db `
    /NFL /NDL /NJH /NJS /NP | Out-Null

# Noms des variables d'environnement (SANS les valeurs), utile pour comprendre la config
$envKeys = Get-ChildItem $source -Filter ".env*" -File -ErrorAction SilentlyContinue |
    ForEach-Object {
        "# $($_.Name)"
        Get-Content $_.FullName | Where-Object { $_ -match '^\s*[A-Za-z_][A-Za-z0-9_]*\s*=' } |
            ForEach-Object { ($_ -split '=', 2)[0].Trim() + "=<masqué>" }
    }
if ($envKeys) { $envKeys | Set-Content (Join-Path $staging "env-keys.txt") -Encoding UTF8 }

Compress-Archive -Path (Join-Path $staging "*") -DestinationPath $zip -Force
Remove-Item $staging -Recurse -Force

$mo = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host "Terminé : $zip ($mo Mo)" -ForegroundColor Green
Write-Host "Téléverse ce fichier dans la conversation."