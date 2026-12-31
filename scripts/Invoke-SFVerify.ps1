#Requires -Version 7.0
<#
.SYNOPSIS
    Runs standardized Salesforce verification for an environment: dry-run (or real) deploy, Apex tests, and Code Analyzer.
.DESCRIPTION
    The org is resolved from sdlc.config.json environments[] for -TargetBranch (environment name or
    branch; default: branches.featurePullRequestTarget). salesforceOrgUrl (the org's web address) is
    preferred because Salesforce CLI aliases differ per developer: with a URL set, any alias you are
    logged in with for that org works, and no alias is needed at all. An environment without an org
    runs static checks only.
    Before any deploy or dry-run the real org is checked (mcp-servers/shared/org-guard.js) and refused when
    it is in salesforce.protectedOrgUrls or salesforce.protectedOrgAliases, is not the environment's
    salesforceOrgUrl, or is a production org (anything other than a sandbox, scratch org or Developer
    Edition org).
    The Apex test level is the environment apexTestLevel, else salesforce.defaultApexTestLevel (legacy
    configs without environments use RunSpecifiedTests when -TestClasses are given).
    -Deploy performs a REAL deployment to the environment org and, on success, records the deployed source
    fingerprint and org URL in the workflow state file; the git MCP tools require that record before
    commit/push for environments with deployBeforePush.
    Code Analyzer fails verification on findings at salesforce.codeAnalyzer.failOnSeverity or worse
    (1 = Critical ... 5 = Info; default 2). Old (version 2) config key names are accepted.
.EXAMPLE
    pwsh -File scripts/Invoke-SFVerify.ps1 -TargetBranch qa
    pwsh -File scripts/Invoke-SFVerify.ps1 -TargetBranch main -TestClasses "AccountServiceTest"
    pwsh -File scripts/Invoke-SFVerify.ps1 -TargetBranch main -Deploy -TestClasses "AccountServiceTest"
#>
[CmdletBinding()]
param(
    [string]$TargetBranch = '',
    [string]$TargetOrgAlias = '',
    [string[]]$TestClasses = @(),
    [string]$SourceDir = '',
    [switch]$Deploy,
    [switch]$SkipCodeAnalyzer,
    [switch]$SkipDeployDryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$configPath = Join-Path $repoRoot 'sdlc.config.json'
if (-not (Test-Path $configPath)) {
    throw "Missing sdlc.config.json at $configPath"
}
# Read the config the same way the MCP servers do (old key names upgraded, defaults applied).
$resolvedJson = & node (Join-Path $repoRoot 'mcp-servers/shared/config-cli.js') resolve $configPath
if ($LASTEXITCODE -ne 0) { throw 'sdlc.config.json is invalid (see message above). Run: python scripts/validate_config.py' }
$resolved = $resolvedJson | ConvertFrom-Json -AsHashtable
$cfg = $resolved['config']
$sf = $cfg['salesforce']

# Resolve environment + org
$stage = $null
$pipeline = $resolved['pipeline']
if ($pipeline) {
    $key = if ($TargetBranch) { $TargetBranch } else { $pipeline['featureTarget']['name'] }
    $stage = @($pipeline['stages']) | Where-Object { $_['name'] -eq $key -or $_['branch'] -eq $key } | Select-Object -First 1
    if (-not $stage) {
        throw "'$key' is not an environment. Environments: $((@($pipeline['stages']) | ForEach-Object { "$($_['name']) ($($_['branch']))" }) -join ', ')"
    }
} elseif ($TargetBranch) {
    throw "-TargetBranch requires 'environments' in sdlc.config.json."
}

$stageOrg = if ($stage -and $stage['orgAlias']) { [string]$stage['orgAlias'] } else { '' }
$stageUrl = if ($stage -and $stage['orgUrl']) { [string]$stage['orgUrl'] } else { '' }
$org = if ($TargetOrgAlias) { $TargetOrgAlias } elseif ($stage) { $stageOrg } else { [string]$sf['targetOrgAlias'] }
$stageLabel = if ($stage) { "environment=$($stage['name'])" } else { 'legacy config' }

if ($org -and (@($sf['protectedOrgAliases']) -contains $org)) {
    throw "SAFETY BLOCK: Refusing to run verification/deploy commands against protected org alias '$org'."
}
if ($Deploy) {
    if (-not $stage) { throw '-Deploy requires an environment (-TargetBranch).' }
    # Aliases are personal nicknames, so another alias is only accepted when the org URL proves it is the same org.
    if ($TargetOrgAlias -and -not $stageUrl -and $TargetOrgAlias -ne $stageOrg) { throw "-Deploy always uses the environment org ('$stageOrg'); do not override -TargetOrgAlias." }
    if ($SourceDir) { throw '-Deploy deploys all salesforce.sourcePaths; -SourceDir is not allowed.' }
    if (-not $org -and -not $stageUrl) { throw "Environment '$($stage['name'])' has no salesforceOrgUrl or salesforceOrgAlias; nothing to deploy to." }
}

# Check the real org (by web address) before any deploy or dry-run: protected URLs/aliases, the
# environment's expected URL, and production orgs are refused. A dry-run with -TargetOrgAlias may use
# another org, but the other checks still apply.
$orgDisplay = $org
if (($org -or $stageUrl) -and ($Deploy -or -not $SkipDeployDryRun)) {
    $expectedUrl = if ($TargetOrgAlias -and -not $Deploy) { '' } else { $stageUrl }
    $guardArgs = @((Join-Path $repoRoot 'mcp-servers/shared/org-guard.js'), '--config', $configPath)
    if ($org) { $guardArgs += @('--org', $org) }
    if ($expectedUrl) { $guardArgs += @('--expected-url', $expectedUrl) }
    $guardJson = & node @guardArgs
    $guard = ($guardJson | Out-String | ConvertFrom-Json -AsHashtable)
    if (-not $guard['ok']) {
        throw "SAFETY BLOCK: Refusing to use org '$(if ($org) { $org } else { $stageUrl })': $(@($guard['problems']) -join '; ')."
    }
    $org = [string]$guard['target']
    $orgDisplay = "$(if ($guard['alias']) { $guard['alias'] } else { $guard['target'] }) <$($guard['url'])>"
    Write-Host "Org check passed: $orgDisplay ($($guard['organizationType']))" -ForegroundColor Green
}

$sourcePaths = @($sf['sourcePaths'])
$src = if ($SourceDir) { $SourceDir } else { $sourcePaths[0] }
$minCov = [int]$sf['minimumCodeCoverage']
# Same rule as the git MCP deploy check: environment apexTestLevel, else salesforce.defaultApexTestLevel.
$testLevel = if ($stage -and $stage['testLevel']) { [string]$stage['testLevel'] } elseif ($sf['defaultApexTestLevel']) { [string]$sf['defaultApexTestLevel'] } else { '' }
if (-not $stage -and $TestClasses.Count -gt 0) { $testLevel = 'RunSpecifiedTests' }
if (-not $testLevel) { $testLevel = if ($TestClasses.Count -gt 0) { 'RunSpecifiedTests' } else { 'RunLocalTests' } }
if ($TestClasses.Count -gt 0 -and $testLevel -ne 'RunSpecifiedTests') {
    Write-Host "Configured test level is $testLevel; -TestClasses are not passed to the deploy." -ForegroundColor Yellow
}
if ($testLevel -eq 'RunSpecifiedTests' -and $TestClasses.Count -eq 0) {
    # The Salesforce CLI rejects RunSpecifiedTests without --tests.
    Write-Host "No -TestClasses given; using RunLocalTests instead of RunSpecifiedTests." -ForegroundColor Yellow
    $testLevel = 'RunLocalTests'
}

Write-Host "`n=== Salesforce Verification ($stageLabel | org=$(if ($orgDisplay) { $orgDisplay } elseif ($stageUrl) { $stageUrl } else { '(none)' }) | testLevel=$testLevel | mode=$($cfg['project']['mode'])) ===" -ForegroundColor Cyan

function Get-SourceFingerprint {
    # Pin the config to this repo so the hash matches what the git MCP server computes.
    $previous = $env:SDLC_CONFIG_PATH
    $env:SDLC_CONFIG_PATH = $configPath
    try {
        $out = & node (Join-Path $repoRoot 'mcp-servers/shared/source-fingerprint.js')
        if ($LASTEXITCODE -ne 0) { throw 'Could not compute source fingerprint (node + git required).' }
    } finally {
        $env:SDLC_CONFIG_PATH = $previous
    }
    return ($out | ConvertFrom-Json)
}

function Save-Deployment([hashtable]$Record) {
    $rel = if ($cfg['workflow'] -and $cfg['workflow']['stateFilePath']) { $cfg['workflow']['stateFilePath'] } else { '.sdlc/state/current-story.json' }
    $file = [System.IO.Path]::GetFullPath((Join-Path $repoRoot $rel))
    if (-not $file.StartsWith($repoRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "workflow.stateFilePath must stay inside the project root."
    }
    $state = if (Test-Path $file) { Get-Content $file -Raw | ConvertFrom-Json -AsHashtable } else { [ordered]@{} }
    $state['deployment'] = $Record
    $state['updatedAt'] = (Get-Date).ToUniversalTime().ToString('o')
    New-Item -ItemType Directory -Path (Split-Path $file) -Force | Out-Null
    $state | ConvertTo-Json -Depth 20 | Set-Content -Path $file -Encoding utf8NoBOM
    Write-Host "Recorded deployment in $rel" -ForegroundColor Green
}

# 1. Deploy (real, -Deploy) or dry-run validation
if ($Deploy) {
    $existing = @($sourcePaths | Where-Object { Test-Path (Join-Path $repoRoot $_) })
    if ($existing.Count -eq 0) { throw "No source directories found: $($sourcePaths -join ', ')" }
    $branch = (& git -C $repoRoot rev-parse --abbrev-ref HEAD).Trim()
    $before = Get-SourceFingerprint

    $deployArgs = @('project', 'deploy', 'start', '--target-org', $org, '--test-level', $testLevel, '--wait', '60')
    foreach ($p in $existing) { $deployArgs += @('--source-dir', $p) }
    if ($testLevel -eq 'RunSpecifiedTests' -and $TestClasses.Count -gt 0) { $deployArgs += @('--tests') + $TestClasses }
    Write-Host "`n[1/2] DEPLOYING: sf $($deployArgs -join ' ')" -ForegroundColor Cyan
    & sf @deployArgs
    $ok = ($LASTEXITCODE -eq 0)
    $after = Get-SourceFingerprint
    if ($ok -and $after.fingerprint -ne $before.fingerprint) {
        throw 'Source files changed during deployment; re-run the deployment.'
    }
    Save-Deployment ([ordered]@{
        stage        = $stage['name']
        stageBranch  = $stage['branch']
        orgAlias     = if ($guard['alias']) { [string]$guard['alias'] } else { $org }
        orgUrl       = [string]$guard['url']
        orgId        = [string]$guard['orgId']
        sourceBranch = $branch
        status       = if ($ok) { 'Succeeded' } else { 'Failed' }
        fingerprint  = $before.fingerprint
        fileCount    = $before.fileCount
        testLevel    = $testLevel
        deployedAt   = (Get-Date).ToUniversalTime().ToString('o')
    })
    if (-not $ok) { throw "Salesforce deployment to '$org' failed (exit code $LASTEXITCODE). Fix and redeploy before commit/push." }
} elseif (-not $org -and -not $stageUrl) {
    Write-Host "[1/2] [SKIPPED] No org for $stageLabel - dry-run deploy and Apex tests skipped; static checks only." -ForegroundColor Yellow
} elseif (-not $SkipDeployDryRun) {
    if (Test-Path (Join-Path $repoRoot $src)) {
        $deployArgs = @(
            'project', 'deploy', 'start',
            '--source-dir', $src,
            '--target-org', $org,
            '--dry-run',
            '--test-level', $testLevel,
            '--wait', '30'
        )
        if ($testLevel -eq 'RunSpecifiedTests' -and $TestClasses.Count -gt 0) {
            $deployArgs += @('--tests') + $TestClasses
        }
        Write-Host "`n[1/2] Running: sf $($deployArgs -join ' ')" -ForegroundColor Cyan
        & sf @deployArgs
        if ($LASTEXITCODE -ne 0) {
            throw "Salesforce dry-run deploy failed (exit code $LASTEXITCODE)."
        }
    } else {
        Write-Host "[1/2] [SKIPPED] Source directory not found: $src" -ForegroundColor Yellow
    }
}

# 2. Salesforce Code Analyzer (skipped with a note when the plugin is not installed)
$ca = $sf['codeAnalyzer']
if (-not $SkipCodeAnalyzer -and $ca -and $ca['enabled']) {
    $severity = if ($ca['failOnSeverity']) { [int]$ca['failOnSeverity'] } else { 2 }
    if (Test-Path (Join-Path $repoRoot $src)) {
        & sf code-analyzer run --help *> $null
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[2/2] [SKIPPED] Salesforce Code Analyzer is not installed (sf plugins install code-analyzer)." -ForegroundColor Yellow
        } else {
            Write-Host "`n[2/2] Running Salesforce Code Analyzer on $src (fails on severity $severity or worse) ..." -ForegroundColor Cyan
            & sf code-analyzer run --target $src --view table --severity-threshold $severity
            if ($LASTEXITCODE -ne 0) {
                throw "Code Analyzer found issues at severity $severity or worse (salesforce.codeAnalyzer.failOnSeverity). Fix them before marking Changes OK."
            }
        }
    } else {
        Write-Host "[2/2] [SKIPPED] Source directory not found: $src" -ForegroundColor Yellow
    }
}

Write-Host "`nVerification complete. Confirm code coverage >= $minCov% before marking Changes OK." -ForegroundColor Green
