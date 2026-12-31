#Requires -Version 7.3
<#
.SYNOPSIS
    List, add, update or remove environments (Git branch + optional Salesforce org) in sdlc.config.json.
.DESCRIPTION
    Edits the "environments" list and "branches.featurePullRequestTarget" safely: the result is checked
    with the same validator the MCP servers use, and the file is only saved when it is valid.
    Use -WhatIf to preview the change without saving. See docs/CONFIG-GUIDE.md for what every setting means.
.EXAMPLE
    pwsh -File scripts/Edit-SDLCEnvironment.ps1 -List
.EXAMPLE
    # Add a UAT sandbox between qa and main (the URL is the same for everyone; aliases are personal)
    pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Add -Name uat -Branch uat -OrgUrl https://yourcompany--uat.sandbox.my.salesforce.com -After qa
.EXAMPLE
    # Add an environment that only receives approved cherry-picks through release branches
    pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Add -Name prod -Branch prod -ReleaseBranch -CherryPickFrom uat -ReleaseBranchName 'release/{source}-{target}-{dateIso}-{time}'
.EXAMPLE
    # Point an environment at another sandbox, or remove its sandbox (empty -OrgUrl and -OrgAlias)
    pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Update -Name qa -OrgUrl https://yourcompany--qa2.sandbox.my.salesforce.com
    pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Update -Name qa -OrgUrl '' -OrgAlias ''
.EXAMPLE
    # Only validate (dry-run) for main instead of a real deploy before push; '' goes back to the default
    pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Update -Name main -DeployBeforePush false
.EXAMPLE
    pwsh -File scripts/Edit-SDLCEnvironment.ps1 -Remove -Name uat
    pwsh -File scripts/Edit-SDLCEnvironment.ps1 -SetFeaturePrTarget uat
#>
[CmdletBinding(SupportsShouldProcess, DefaultParameterSetName = 'List')]
param(
    [Parameter(ParameterSetName = 'List')][switch]$List,
    [Parameter(ParameterSetName = 'Add', Mandatory)][switch]$Add,
    [Parameter(ParameterSetName = 'Update', Mandatory)][switch]$Update,
    [Parameter(ParameterSetName = 'Remove', Mandatory)][switch]$Remove,
    [Parameter(ParameterSetName = 'Target', Mandatory)][string]$SetFeaturePrTarget,

    [Parameter(ParameterSetName = 'Add', Mandatory)]
    [Parameter(ParameterSetName = 'Update', Mandatory)]
    [Parameter(ParameterSetName = 'Remove', Mandatory)]
    [string]$Name,

    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')][string]$Branch,
    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')][AllowEmptyString()][string]$OrgUrl,
    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')][AllowEmptyString()][string]$OrgAlias,
    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')]
    [ValidateSet('', 'NoTestRun', 'RunSpecifiedTests', 'RunLocalTests', 'RunAllTestsInOrg')][string]$ApexTestLevel,
    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')]
    [ValidateSet('', 'true', 'false')][string]$DeployBeforePush,
    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')][switch]$ReleaseBranch,
    [Parameter(ParameterSetName = 'Update')][switch]$PullRequest,
    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')][string]$CherryPickFrom,
    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')][string]$CreateReleaseBranchFrom,
    [Parameter(ParameterSetName = 'Add')][Parameter(ParameterSetName = 'Update')][string]$ReleaseBranchName,
    [Parameter(ParameterSetName = 'Add')][string]$After,

    [string]$ConfigPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (-not $ConfigPath) { $ConfigPath = Join-Path $repoRoot 'sdlc.config.json' }
$ConfigPath = (Resolve-Path $ConfigPath).Path
$cli = Join-Path $repoRoot 'mcp-servers/shared/config-cli.js'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is required (it also runs the MCP servers).' }

$cfg = Get-Content $ConfigPath -Raw | ConvertFrom-Json -AsHashtable
if ($cfg.Contains('pipeline')) {
    throw "This file uses the old 'pipeline' layout. Convert it first: node mcp-servers/shared/config-cli.js upgrade --write `"$ConfigPath`""
}
if (-not $cfg.Contains('environments')) { $cfg['environments'] = [System.Collections.Generic.List[object]]::new() }
if (-not $cfg.Contains('branches')) { $cfg['branches'] = [ordered]@{ createFeatureBranchesFrom = 'main' } }
$envs = [System.Collections.Generic.List[object]]::new()
foreach ($e in @($cfg['environments'])) { $envs.Add($e) }

function Find-Index([string]$key) {
    for ($i = 0; $i -lt $envs.Count; $i++) {
        if ($envs[$i]['name'] -eq $key -or $envs[$i]['branch'] -eq $key) { return $i }
    }
    return -1
}

function Show-Environments {
    $resolved = (& node $cli resolve $ConfigPath) | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or -not $resolved.pipeline) { throw 'Could not read environments (run python scripts/validate_config.py).' }
    $p = $resolved.pipeline
    Write-Host "Feature branches are created from '$($p.baseBranch)' and open PRs to '$($p.featureTarget.name)' ($($p.featureTarget.branch))." -ForegroundColor Cyan
    $p.stages | ForEach-Object {
        [pscustomobject]@{
            Name             = $_.name
            Branch           = $_.branch
            SalesforceOrg    = if ($_.orgUrl) { $_.orgUrl } elseif ($_.orgAlias) { $_.orgAlias } else { '(none)' }
            DeployBeforePush = $_.requireDeploy
            ApexTests        = if ($_.testLevel) { $_.testLevel } else { '-' }
            HowChangesArrive = if ($_.promoteVia.type -eq 'release') { "release branch, cherry-picks from $($_.promoteVia.cherryPickFrom)" } else { 'pull request' }
        }
    } | Format-Table -AutoSize | Out-String | Write-Host
}

function Set-Or-Clear($map, [string]$key, $value) {
    if ($null -eq $value -or ($value -is [string] -and $value -eq '')) { if ($map.Contains($key)) { $map.Remove($key) } }
    else { $map[$key] = $value }
}

function Set-Promotion($envMap) {
    if ($script:PullRequest) {
        if ($envMap.Contains('promotion')) { $envMap.Remove('promotion') }
        return
    }
    $wantsRelease = $script:ReleaseBranch -or ($envMap.Contains('promotion') -and $envMap['promotion']['method'] -eq 'releaseBranch')
    $touched = $script:CherryPickFrom -or $script:CreateReleaseBranchFrom -or $script:ReleaseBranchName
    if (-not $wantsRelease) {
        if ($touched) { throw '-CherryPickFrom / -CreateReleaseBranchFrom / -ReleaseBranchName need -ReleaseBranch.' }
        return
    }
    $promo = if ($envMap.Contains('promotion')) { $envMap['promotion'] } else { [ordered]@{} }
    $promo['method'] = 'releaseBranch'
    if ($script:CreateReleaseBranchFrom) { $promo['createReleaseBranchFrom'] = $script:CreateReleaseBranchFrom }
    if ($script:CherryPickFrom) { $promo['cherryPickCommitsFrom'] = $script:CherryPickFrom }
    if ($script:ReleaseBranchName) { $promo['releaseBranchName'] = $script:ReleaseBranchName }
    $envMap['promotion'] = $promo
}

switch ($PSCmdlet.ParameterSetName) {
    'List' { Show-Environments; return }
    'Add' {
        if ((Find-Index $Name) -ge 0) { throw "An environment named '$Name' already exists. Use -Update." }
        $new = [ordered]@{ name = $Name; branch = $(if ($Branch) { $Branch } else { $Name }) }
        if ($OrgUrl) { $new['salesforceOrgUrl'] = $OrgUrl }
        if ($OrgAlias) { $new['salesforceOrgAlias'] = $OrgAlias }
        if ($DeployBeforePush) { $new['deployBeforePush'] = $DeployBeforePush -eq 'true' }
        if ($ApexTestLevel) { $new['apexTestLevel'] = $ApexTestLevel }
        Set-Promotion $new
        if ($After) {
            $i = Find-Index $After
            if ($i -lt 0) { throw "-After '$After' is not an environment." }
            $envs.Insert($i + 1, $new)
        } else {
            $envs.Add($new)
        }
        $summary = "Added environment '$Name' (branch $($new['branch']))."
    }
    'Update' {
        $i = Find-Index $Name
        if ($i -lt 0) { throw "No environment named '$Name'." }
        $e = $envs[$i]
        $oldBranch = $e['branch']
        if ($Branch) { $e['branch'] = $Branch }
        if ($PSBoundParameters.ContainsKey('OrgUrl')) { Set-Or-Clear $e 'salesforceOrgUrl' $OrgUrl }
        if ($PSBoundParameters.ContainsKey('OrgAlias')) { Set-Or-Clear $e 'salesforceOrgAlias' $OrgAlias }
        if (($PSBoundParameters.ContainsKey('OrgUrl') -or $PSBoundParameters.ContainsKey('OrgAlias')) -and -not $e['salesforceOrgUrl'] -and -not $e['salesforceOrgAlias']) {
            foreach ($k in 'deployBeforePush', 'apexTestLevel') { if ($e.Contains($k)) { $e.Remove($k) } }
        }
        if ($PSBoundParameters.ContainsKey('ApexTestLevel')) { Set-Or-Clear $e 'apexTestLevel' $ApexTestLevel }
        if ($PSBoundParameters.ContainsKey('DeployBeforePush')) { Set-Or-Clear $e 'deployBeforePush' $(if ($DeployBeforePush) { $DeployBeforePush -eq 'true' } else { '' }) }
        Set-Promotion $e
        if ($Branch -and $Branch -ne $oldBranch) {
            # Keep references to the renamed branch pointing at it.
            if ($cfg['branches']['featurePullRequestTarget'] -eq $oldBranch) { $cfg['branches']['featurePullRequestTarget'] = $Branch }
            if ($cfg['branches']['createFeatureBranchesFrom'] -eq $oldBranch) { $cfg['branches']['createFeatureBranchesFrom'] = $Branch }
            foreach ($o in $envs) {
                if ($o.Contains('promotion')) {
                    foreach ($k in 'cherryPickCommitsFrom', 'createReleaseBranchFrom') {
                        if ($o['promotion'][$k] -eq $oldBranch) { $o['promotion'][$k] = $Branch }
                    }
                }
            }
        }
        $summary = "Updated environment '$Name'."
    }
    'Remove' {
        $i = Find-Index $Name
        if ($i -lt 0) { throw "No environment named '$Name'." }
        $gone = $envs[$i]
        $ft = $cfg['branches']['featurePullRequestTarget']
        if ($ft -and ($ft -eq $gone['name'] -or $ft -eq $gone['branch'])) {
            throw "Feature PRs go to '$ft'. Point them elsewhere first: -SetFeaturePrTarget <environment>."
        }
        $users = @($envs | Where-Object { $_.Contains('promotion') -and ($_['promotion']['cherryPickCommitsFrom'] -eq $gone['branch'] -or $_['promotion']['createReleaseBranchFrom'] -eq $gone['branch']) })
        if ($users.Count) {
            throw "Environment(s) $(($users | ForEach-Object { $_['name'] }) -join ', ') take commits from '$($gone['branch'])'. Update them first (-Update -Name <env> -CherryPickFrom <branch>)."
        }
        $envs.RemoveAt($i)
        $summary = "Removed environment '$Name'. The Git branch '$($gone['branch'])' itself was not deleted."
    }
    'Target' {
        if ((Find-Index $SetFeaturePrTarget) -lt 0) { throw "'$SetFeaturePrTarget' is not an environment." }
        $cfg['branches']['featurePullRequestTarget'] = $SetFeaturePrTarget
        $summary = "Feature branch pull requests now go to '$SetFeaturePrTarget'."
    }
}

$cfg['environments'] = $envs
$json = $cfg | ConvertTo-Json -Depth 20
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) "sdlc.config.$([guid]::NewGuid().ToString('N')).json"
try {
    # The check file must be written even under -WhatIf, or the preview can never validate.
    Set-Content -Path $tmp -Value $json -Encoding utf8NoBOM -WhatIf:$false
    $check = & node $cli validate $tmp
    if ($LASTEXITCODE -ne 0) {
        $check | Where-Object { $_ -match '^ERROR' } | ForEach-Object { Write-Host ($_ -replace '^ERROR\s+\S+:\s*', 'Problem: ') -ForegroundColor Red }
        throw 'Change not saved: the result would be an invalid config.'
    }
    if ($PSCmdlet.ShouldProcess($ConfigPath, $summary)) {
        Set-Content -Path $ConfigPath -Value $json -Encoding utf8NoBOM
        Write-Host $summary -ForegroundColor Green
        Show-Environments
        Write-Host 'Next: review the change (git diff sdlc.config.json) and include it in your feature branch.' -ForegroundColor Cyan
    } else {
        Write-Host "Preview only (nothing saved): $summary" -ForegroundColor Yellow
        Write-Host $json
    }
} finally {
    Remove-Item $tmp -ErrorAction SilentlyContinue -WhatIf:$false
}
