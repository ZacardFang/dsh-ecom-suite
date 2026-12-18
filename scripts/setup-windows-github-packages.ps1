# One-time GitHub Packages credential setup for Windows colleagues.
# Usage (PowerShell):  irm https://raw.githubusercontent.com/ZacardFang/dsh-ecom-suite/main/scripts/setup-windows-github-packages.ps1 | iex
# Requires a GitHub classic PAT with the read:packages scope. The token is
# entered hidden, written only to %USERPROFILE%\.npmrc, and never printed.
#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
$npmrc = Join-Path $env:USERPROFILE '.npmrc'
Write-Host 'GitHub Packages setup for @zacardfang/dsh-ecom-suite' -ForegroundColor Cyan
Write-Host 'Create a classic PAT with read:packages at: https://github.com/settings/tokens'
$secure = Read-Host 'Paste the PAT (input is hidden, then press Enter)' -AsSecureString
$ptr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $pat = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
$pat = ([string]$pat).Trim()
if ([string]::IsNullOrWhiteSpace($pat)) { throw 'PAT is empty. Nothing was changed.' }
if ($pat -match '\s') { throw 'PAT must not contain whitespace. Nothing was changed.' }

$lines = @()
if (Test-Path -LiteralPath $npmrc) {
  $lines = @(Get-Content -LiteralPath $npmrc -ErrorAction Stop | Where-Object {
    $_ -notmatch '^\s*@zacardfang:registry\s*=' -and $_ -notmatch '^\s*//npm\.pkg\.github\.com/:_authToken\s*='
  })
}
$lines += '@zacardfang:registry=https://npm.pkg.github.com'
$lines += ('//npm.pkg.github.com/:_authToken=' + $pat)
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllLines($npmrc, [string[]]$lines, $utf8NoBom)
try { & icacls.exe $npmrc /inheritance:r /grant:r ($env:USERNAME + ':F') *> $null } catch { }
Remove-Variable pat, secure -ErrorAction SilentlyContinue
Write-Host ('Saved registry scope and token to ' + $npmrc) -ForegroundColor Green
Write-Host 'No DSH restart is needed: pnpm reads this file for the next install.'

$pnpm = Get-Command pnpm -ErrorAction SilentlyContinue
if ($null -ne $pnpm) {
  Write-Host 'Checking the package with pnpm...'
  & pnpm view '@zacardfang/dsh-ecom-suite@0.3.0' version --registry=https://npm.pkg.github.com
  if ($LASTEXITCODE -eq 0) {
    Write-Host 'OK. In DSH: Plugins -> Add plugin -> custom source https://npm.pkg.github.com -> @zacardfang/dsh-ecom-suite@0.3.0' -ForegroundColor Green
  } else {
    Write-Warning 'Check failed. Confirm the PAT has read:packages, is not expired, and is a classic token.'
  }
} else {
  Write-Host 'pnpm is not on PATH. Open DSH now; it reads the same .npmrc. Use custom source https://npm.pkg.github.com and package @zacardfang/dsh-ecom-suite@0.3.0.'
}
