param(
  [string]$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$expected = '38a6a5c965aa99ab525161efb7cc5cf1fe62fced'
$git = Get-Command git -ErrorAction Stop

Push-Location $RepoRoot
try {
  $top = (& $git.Source rev-parse --show-toplevel).Trim()
  if ((Resolve-Path $top).Path -ne (Resolve-Path $RepoRoot).Path) {
    throw "Not at repository root: $RepoRoot"
  }

  & $git.Source submodule sync --recursive
  if ($LASTEXITCODE -ne 0) { throw 'git submodule sync failed' }
  & $git.Source submodule update --init --recursive
  if ($LASTEXITCODE -ne 0) { throw 'git submodule update failed' }

  $dsh = Join-Path $RepoRoot 'vendor\deepseek-harness'
  $head = (& $git.Source -C $dsh rev-parse HEAD).Trim()
  if ($head -ne $expected) {
    throw "Unexpected DSH commit: $head (expected $expected)"
  }

  Write-Host "DSH source ready: $head"
  Write-Host "Path: $dsh"
} finally {
  Pop-Location
}
