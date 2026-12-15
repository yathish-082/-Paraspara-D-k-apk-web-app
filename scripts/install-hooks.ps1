#requires -Version 5.1
<#
  Installs the tracked git hooks into .git/hooks.

  Run once per clone:
    powershell -ExecutionPolicy Bypass -File scripts/install-hooks.ps1

  The post-commit hook pushes every commit to origin automatically, so the
  GitHub repo always matches this laptop.
#>

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$source = Join-Path $repo "scripts/git-hooks"
$target = Join-Path $repo ".git/hooks"

if (-not (Test-Path $target)) { throw "No .git/hooks directory - is this a git clone?" }

Get-ChildItem $source -File | ForEach-Object {
  $dest = Join-Path $target $_.Name
  # Write LF endings; Git for Windows runs hooks through sh.
  $text = (Get-Content $_.FullName -Raw) -replace "`r`n", "`n"
  [System.IO.File]::WriteAllText($dest, $text, (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "installed $($_.Name) -> .git/hooks/$($_.Name)" -ForegroundColor Green
}

Write-Host "Hooks installed. Every commit now pushes to origin automatically." -ForegroundColor Green
