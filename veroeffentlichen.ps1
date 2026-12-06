# Soundfactory v0.1.6.0 · Build 10 · 2026-12-06
# Veröffentlicht das zuletzt gebaute Setup als GitHub-Release (housi666/Soundfactory).
# - Lädt Setup und <Setup>.exe.sha256 hoch; die Update-Funktion prüft damit die Datei (P29)
# - Release-Text = neuester Changelog-Eintrag + SHA256-Zeile
# - Danach werden ältere Releases gelöscht, die Tags bleiben als Geschichte (P60)
# Voraussetzung: GitHub CLI (gh) angemeldet, Repo vorhanden, Code gepusht.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$v = Get-Content version.json -Raw -Encoding UTF8 | ConvertFrom-Json
$repo = $v.repo
$setupName = "Soundfactory-Setup-v$($v.version)-Build$($v.build).exe"
$setup = "dist\$setupName"
if (-not (Test-Path $setup)) { throw "Setup fehlt: $setup – zuerst bauen.bat ausführen." }
$hash = (Get-FileHash $setup -Algorithm SHA256).Hash.ToLower()
$shaFile = "$setup.sha256"
if (-not (Test-Path $shaFile) -or -not ((Get-Content $shaFile -Raw).StartsWith($hash))) { throw 'Prüfsummendatei fehlt oder passt nicht.' }

# Neuester Changelog-Eintrag (ab der ersten Versionszeile bis zur nächsten)
$lines = Get-Content Changelog.txt -Encoding UTF8
$start = ($lines | Select-String -Pattern '^v\d' | Select-Object -First 1).LineNumber
$rest = $lines[$start..($lines.Count - 1)]
$next = ($rest | Select-String -Pattern '^(v\d|\*\*)' | Select-Object -First 1)
$entry = if ($next) { $lines[($start - 1)..($start + $next.LineNumber - 2)] } else { $lines[($start - 1)..($lines.Count - 1)] }
$notes = ($entry -join "`n") + "`n`nSHA256: $hash`n"
$notesFile = Join-Path $env:TEMP 'soundfactory-release-notes.md'
[IO.File]::WriteAllText($notesFile, $notes)

$tag = "v$($v.version)-build$($v.build)"
$title = "Soundfactory v$($v.version) · Build $($v.build) ($($v.phase))"
Write-Host "== Release $tag nach $repo" -ForegroundColor Cyan
gh release create $tag $setup $shaFile --repo $repo --title $title --notes-file $notesFile
if ($LASTEXITCODE -ne 0) { throw 'Release fehlgeschlagen.' }

Write-Host '== Ältere Releases löschen (Tags bleiben)' -ForegroundColor Cyan
$old = gh release list --repo $repo --limit 100 --json tagName --jq '.[].tagName' | Where-Object { $_ -and $_ -ne $tag }
foreach ($t in $old) { Write-Host "  lösche Release $t"; gh release delete $t --repo $repo --yes }
Write-Host "Fertig: https://github.com/$repo/releases/tag/$tag" -ForegroundColor Green
