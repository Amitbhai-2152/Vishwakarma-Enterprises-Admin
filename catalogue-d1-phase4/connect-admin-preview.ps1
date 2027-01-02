# Connect only the existing PR #82 preview to the fictional review Worker.
$ErrorActionPreference = 'Stop'
$SiteName = 'leafy-panda-558fad'
$Branch = 'review/catalogue-d1-phase4b-editor'
$Context = "branch:$Branch"
$Origin = 'https://deploy-preview-82--leafy-panda-558fad.netlify.app'
$Root = Join-Path $env:LOCALAPPDATA 'VE-Catalogue-Review-4C'
$SecretPath = Join-Path $Root 'review-secret.dpapi'
$Receipt = Join-Path $Root 'netlify-preview-receipt.json'
$Keys = @('CATALOGUE_REVIEW_HMAC_SECRET','CATALOGUE_REVIEW_NETLIFY_ORIGIN','CATALOGUE_REVIEW_ENABLED')
if (!(Test-Path -LiteralPath $SecretPath)) { throw 'Existing DPAPI review secret is missing. No Netlify changes.' }
if (!(Get-Command netlify.cmd -ErrorAction SilentlyContinue)) { throw 'Netlify CLI not available. No Netlify changes.' }
function Netlify([string[]]$Arguments) {
  # Capture output: unrelated environment values and the review secret must never be printed.
  $previous = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $out = & netlify.cmd @Arguments 2>&1
    $code = $LASTEXITCODE
  } finally { $ErrorActionPreference = $previous }
  if ($code -ne 0) { throw "Netlify CLI failed at $($Arguments[0]). Stop; do not send private environment values. Verify Netlify CLI login." }
  return ($out | ForEach-Object {"$_"}) -join "`n"
}
function Get-Context([string]$Name) {
  $data = Netlify @('env:list','--site',$siteId,'--context',$Name,'--json') | ConvertFrom-Json
  if ($null -eq $data -or $data -is [array] -or $data -is [string]) { throw 'Could not verify Netlify environment context.' }
  return $data
}
function Assert-NoReviewKeys($Data,[string]$Name) {
  foreach ($key in $Keys) {
    if ($Data.PSObject.Properties.Name -contains $key) { throw "Review variable $key already present in $Name. No broadening or overwrite allowed." }
  }
}
Push-Location $Root
try {
  $decoded = Netlify @('sites:list','--json') | ConvertFrom-Json
  $matches = @($decoded | Where-Object { $_.name -ceq $SiteName })
  if ($matches.Count -ne 1) { throw 'Expected unique Netlify Admin project not found. No changes.' }
  $site = $matches[0]
  if ($site.build_settings.repo_url -notmatch '^https://github\.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin(?:\.git)?/?$' -or $site.ssl_url -ne "https://$SiteName.netlify.app") { throw 'Netlify project/repository identity mismatch. No changes.' }
  $siteId = $site.id
  if ($siteId -isnot [string] -or $siteId -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') { throw 'Invalid Netlify project ID.' }
  Assert-NoReviewKeys (Get-Context 'production') 'production'
  Assert-NoReviewKeys (Get-Context 'deploy-preview') 'generic deploy-preview'
  Assert-NoReviewKeys (Get-Context 'branch-deploy') 'generic branch-deploy'
  $current = Get-Context $Context
  if (Test-Path -LiteralPath $Receipt) {
    $saved = Get-Content -LiteralPath $Receipt -Raw | ConvertFrom-Json
    if ($saved.siteId -ne $siteId -or $saved.branch -cne $Branch -or $saved.origin -cne $Origin) { throw 'Preview setup receipt mismatch.' }
  } else {
    Assert-NoReviewKeys $current $Context
    @{siteId=$siteId;branch=$Branch;origin=$Origin} | ConvertTo-Json | Set-Content -LiteralPath $Receipt -Encoding utf8
  }
  $secure = (Get-Content -LiteralPath $SecretPath -Raw).Trim() | ConvertTo-SecureString
  $secret = [Net.NetworkCredential]::new('', $secure).Password
  if ($secret.Length -lt 32) { throw 'Invalid review-only secret.' }
  # Branch context, not production or generic deploy previews. No paid scope feature requested.
  # Enable LAST; the API still requires the exact deploy-preview hostname and admin session.
  $expected = [ordered]@{CATALOGUE_REVIEW_HMAC_SECRET=$secret;CATALOGUE_REVIEW_NETLIFY_ORIGIN=$Origin;CATALOGUE_REVIEW_ENABLED='ISOLATED_TEST_ONLY'}
  foreach ($key in $Keys) {
    if ($current.PSObject.Properties.Name -contains $key) {
      if ($key -ne 'CATALOGUE_REVIEW_HMAC_SECRET' -and $current.$key -cne $expected[$key]) { throw "Existing branch value for $key does not match. Stop; do not overwrite." }
      Write-Host "Existing branch setting retained: $key"
      continue
    }
    $arguments = @('env:set',$key,$expected[$key],'--site',$siteId,'--context',$Context)
    if ($key -eq 'CATALOGUE_REVIEW_HMAC_SECRET') { $arguments += '--secret' }
    Netlify $arguments | Out-Null
    Write-Host "Set branch-only setting: $key"
  }
  $null = Get-Context $Context
  $confirmed = Get-Context $Context
  if ($confirmed.CATALOGUE_REVIEW_NETLIFY_ORIGIN -cne $Origin -or $confirmed.CATALOGUE_REVIEW_ENABLED -cne 'ISOLATED_TEST_ONLY' -or $confirmed.PSObject.Properties.Name -notcontains 'CATALOGUE_REVIEW_HMAC_SECRET') { throw 'Could not confirm all branch settings.' }
  Assert-NoReviewKeys (Get-Context 'production') 'production'
  Assert-NoReviewKeys (Get-Context 'deploy-preview') 'generic deploy-preview'
  Assert-NoReviewKeys (Get-Context 'branch-deploy') 'generic branch-deploy'
  Write-Host 'PASS: three isolated branch settings confirmed. Production and generic contexts unchanged.'
  Write-Host 'A fresh PR #82 deploy preview is still required; do not merge.'
} finally {
  $secret = $null
  $expected = $null
  $arguments = $null
  Pop-Location
}
