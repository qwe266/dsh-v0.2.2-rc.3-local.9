param(
  [string]$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$expectedDsh = '38a6a5c965aa99ab525161efb7cc5cf1fe62fced'
$expectedPurge = '0dc1a38820d8c0c969681eb40d05b71a1ab3314b'
$git = Get-Command git -ErrorAction Stop
$failures = New-Object System.Collections.Generic.List[string]

function Check($name, $condition, $detail = '') {
  if ($condition) {
    Write-Host "[PASS] $name $detail"
  } else {
    Write-Host "[FAIL] $name $detail"
    $script:failures.Add($name)
  }
}

Push-Location $RepoRoot
try {
  $versionPath = Join-Path $RepoRoot 'VERSION.json'
  $version = Get-Content -LiteralPath $versionPath -Raw | ConvertFrom-Json
  Check 'VERSION.json' ($version.dsh.commit -eq $expectedDsh -and $version.dsh_purge.commit -eq $expectedPurge)

  $purgePackagePath = Join-Path $RepoRoot 'dsh-purge\package.json'
  $purgePackage = Get-Content -LiteralPath $purgePackagePath -Raw | ConvertFrom-Json
  Check 'dsh-purge version' ($purgePackage.version -eq '1.1.83-local.11') $purgePackage.version

  $treeLine = (& $git.Source ls-tree HEAD vendor/deepseek-harness 2>$null | Out-String).Trim()
  if ([string]::IsNullOrWhiteSpace($treeLine)) {
    $treeLine = (& $git.Source ls-tree HEAD 'vendor\deepseek-harness' 2>$null | Out-String).Trim()
  }
  Check 'DSH gitlink pinned' ($treeLine -match [regex]::Escape($expectedDsh)) $treeLine

  $dshPath = Join-Path $RepoRoot 'vendor\deepseek-harness'
  if (Test-Path (Join-Path $dshPath 'package.json')) {
    $head = (& $git.Source -C $dshPath rev-parse HEAD).Trim()
    Check 'DSH submodule checked out' ($head -eq $expectedDsh) $head
  } else {
    Write-Host '[SKIP] DSH submodule not initialized; run scripts/fetch-dsh.ps1'
  }

  Write-Host 'Running dsh-purge tests...'
  Push-Location (Join-Path $RepoRoot 'dsh-purge')
  try {
    & npm test --silent
    Check 'dsh-purge tests' ($LASTEXITCODE -eq 0)
  } finally {
    Pop-Location
  }

  if ($failures.Count -gt 0) {
    throw "Verification failed: $($failures -join ', ')"
  }
  Write-Host 'ALL CHECKS PASSED'
} finally {
  Pop-Location
}
