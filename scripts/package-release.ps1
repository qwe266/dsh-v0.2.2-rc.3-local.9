param(
  [string]$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$git = Get-Command git -ErrorAction Stop
$dist = Join-Path $RepoRoot 'dist'
$stage = Join-Path $dist '_stage'
$out = Join-Path $dist 'dsh-v0.2.2-rc.3-local.11-full.zip'

if (-not (Test-Path (Join-Path $RepoRoot 'vendor\deepseek-harness\package.json'))) {
  throw 'DSH submodule is not initialized. Run scripts/fetch-dsh.ps1 first.'
}

New-Item -ItemType Directory -Force -Path $dist | Out-Null
if (Test-Path -LiteralPath $stage) {
  $resolved = (Resolve-Path -LiteralPath $stage).Path
  if (-not $resolved.StartsWith((Resolve-Path $dist).Path, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Unsafe stage path: $resolved"
  }
  Remove-Item -LiteralPath $resolved -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $stage | Out-Null

$excludeDirs = @('.git', 'dist', 'node_modules', '.local-backups')
Get-ChildItem -LiteralPath $RepoRoot -Force | Where-Object { $excludeDirs -notcontains $_.Name } | ForEach-Object {
  Copy-Item -LiteralPath $_.FullName -Destination $stage -Recurse -Force
}

$dshSource = Join-Path $RepoRoot 'vendor\deepseek-harness'
$dshTarget = Join-Path $stage 'vendor\deepseek-harness'
if (Test-Path -LiteralPath $dshTarget) {
  $resolved = (Resolve-Path -LiteralPath $dshTarget).Path
  if (-not $resolved.StartsWith((Resolve-Path $stage).Path, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Unsafe DSH target: $resolved"
  }
  Remove-Item -LiteralPath $resolved -Recurse -Force
}
New-Item -ItemType Directory -Force -Path (Split-Path $dshTarget) | Out-Null
Get-ChildItem -LiteralPath $dshSource -Force | Where-Object { $excludeDirs -notcontains $_.Name } | ForEach-Object {
  Copy-Item -LiteralPath $_.FullName -Destination $dshTarget -Recurse -Force
}

if (Test-Path -LiteralPath $out) { Remove-Item -LiteralPath $out -Force }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $out -CompressionLevel Optimal

$hash = (Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash
Set-Content -LiteralPath (Join-Path $dist 'SHA256SUMS.txt') -Value "$hash  $(Split-Path $out -Leaf)" -Encoding ascii

Write-Host "Created: $out"
Write-Host "SHA256:  $hash"
