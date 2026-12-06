# Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
# Baut die Installationsdatei (Setup) nach dist\.
# - Build-Nummer +1 (O5), Kopfzeilen und version.js aktualisieren (P9)
# - Tests laufen vorher; bei Fehler wird nicht gebaut
# - Danach bleibt in dist\ nur die neueste Version, ältere Dateien kommen in den Papierkorb (P60)
# - Neben dem Setup entsteht <Setup>.exe.sha256 für das GitHub-Release (P29)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

Write-Host '== Tests' -ForegroundColor Cyan
node tests/sim.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Tests fehlgeschlagen – kein Build.' }

Write-Host '== Version' -ForegroundColor Cyan
node tools/stamp.mjs --build
if ($LASTEXITCODE -ne 0) { throw 'Versionierung fehlgeschlagen.' }
$v = Get-Content version.json -Raw -Encoding UTF8 | ConvertFrom-Json
$setupName = "Soundfactory-Setup-v$($v.version)-Build$($v.build).exe"

Write-Host "== Build $setupName" -ForegroundColor Cyan
node tools/vendor.mjs
npx electron-builder --win nsis --publish never
if ($LASTEXITCODE -ne 0) { throw 'electron-builder fehlgeschlagen.' }

$setup = Join-Path $PSScriptRoot "dist\$setupName"
if (-not (Test-Path $setup)) { throw "Setup fehlt: $setup" }
$hash = (Get-FileHash $setup -Algorithm SHA256).Hash.ToLower()
[IO.File]::WriteAllText("$setup.sha256", "$hash  $setupName`n")

Write-Host '== Aufräumen (P60): ältere Stände in den Papierkorb' -ForegroundColor Cyan
Add-Type -AssemblyName Microsoft.VisualBasic
$keep = @($setupName, "$setupName.sha256", "$setupName.blockmap", 'win-unpacked', 'latest.yml', 'builder-debug.yml', 'builder-effective-config.yaml')
Get-ChildItem dist | Where-Object { $keep -notcontains $_.Name } | ForEach-Object {
  Write-Host "  Papierkorb: $($_.Name)"
  if ($_.PSIsContainer) {
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($_.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
  } else {
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($_.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
  }
}

Write-Host ''
Write-Host "Fertig: dist\$setupName" -ForegroundColor Green
Write-Host "SHA-256: $hash"
