# Arrête tous les serveurs de la plateforme encore lancés (ports 3457, 3458, 3459),
# puis compile et démarre la démo à jour sur http://localhost:3457 (mode production, base de démo locale).
#
#   powershell -ExecutionPolicy Bypass -File scripts\relancer-demo.ps1            # recompile puis démarre
#   powershell -ExecutionPolicy Bypass -File scripts\relancer-demo.ps1 -SansBuild # redémarre la dernière compilation

param([switch]$SansBuild)

Set-Location (Split-Path $PSScriptRoot -Parent)

foreach ($port in 3457, 3458, 3459) {
  $owners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique
  foreach ($id in $owners) {
    $proc = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq "node") {
      Write-Host "Arrêt de l'ancien serveur (port $port, processus $id)"
      Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
    }
  }
}
Start-Sleep -Seconds 2

if ($SansBuild) { node scripts/demo.mjs --no-build } else { node scripts/demo.mjs }
