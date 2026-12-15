#requires -Version 5.1
<#
  Publish the current working tree to GitHub.

  Usage:
    npm run push -- "feat: describe the change"
    powershell -ExecutionPolicy Bypass -File scripts/publish.ps1 -Message "..."

  Stages everything that is not ignored, commits with the message, and pushes
  main to origin. Safe to run when there is nothing to commit.
#>
param([string]$Message = "chore: update StudyAI build")

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

git add -A
$status = git status --porcelain
if (-not $status) {
  Write-Host "Nothing to commit - working tree is clean." -ForegroundColor Yellow
  exit 0
}

git commit -m $Message
if ($LASTEXITCODE -ne 0) { throw "git commit failed" }

$branch = (git rev-parse --abbrev-ref HEAD).Trim()
git push origin $branch
if ($LASTEXITCODE -ne 0) { throw "git push failed" }

Write-Host "Pushed $branch to origin." -ForegroundColor Green
