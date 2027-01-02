# Runs on the owner's Windows terminal, never against the 191-product shadow.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$DbName = 've-catalogue-review-fixture-4c'
$WorkerName = 've-catalogue-review'
$ShadowId = 'd9b4a685-1fb5-4977-82ea-ad0a85e9094f'
$Root = Join-Path $env:LOCALAPPDATA 'VE-Catalogue-Review-4C'
$Receipt = Join-Path $Root 'fixture-receipt.json'
$Config = Join-Path $Root 'wrangler.json'
$SecretPath = Join-Path $Root 'review-secret.dpapi'
$TempSecret = $null
function Wrangler([string[]]$Arguments) {
  $output = & npx.cmd --yes wrangler @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Wrangler failed: $($Arguments[0]) $($Arguments[1]). Stop and report the error." }
  return ($output -join "`n")
}
function Get-Databases {
  # Windows PowerShell 5.1 returns a JSON array as a single pipeline object.
  # Materialize it before filtering, so one matching row can never mean the entire list.
  $decoded = Wrangler @('d1','list','--json') | ConvertFrom-Json
  foreach ($db in $decoded) {
    if ($db.name -isnot [string] -or $db.uuid -isnot [string] -or $db.uuid -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') {
      throw 'Invalid database-list row. No remote write.'
    }
    $db
  }
}
function Query([string]$Sql) {
  $r = Wrangler @('d1','execute',$DbName,'--remote','--command',$Sql,'--json','--config',$Config) | ConvertFrom-Json
  if (!$r[0].success) { throw 'D1 query returned failure' }
  return $r[0].results
}
$nodeVersion = & node --version
if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v(2[4-9]|[3-9][0-9])\.') { throw 'Node 24 or newer required.' }
New-Item -ItemType Directory -Path $Root -Force | Out-Null
Push-Location $Root
try {
  $databases = @(Get-Databases)
  $shadow = @($databases | Where-Object { $_.uuid -eq $ShadowId -and $_.name -eq 've-product-catalogue-shadow' })
  if ($shadow.Count -ne 1) { throw 'Wrong Cloudflare account or shadow checkpoint missing. No remote write.' }
  $fixtures = @($databases | Where-Object { $_.name -eq $DbName })
  if ($fixtures.Count -gt 1) { throw 'Ambiguous fixture name. No remote write.' }
  if (Test-Path -LiteralPath $Receipt) {
    $identity = Get-Content -LiteralPath $Receipt -Raw | ConvertFrom-Json
    if ($fixtures.Count -ne 1 -or $identity.databaseName -cne $DbName) { throw 'Fixture receipt mismatch; no remote write.' }
    $actualId = $fixtures[0].uuid
    if ($actualId -eq $ShadowId) { throw 'Unsafe fixture target. Stop.' }
    if ($identity.databaseId -isnot [string]) {
      # Recover only the previous Windows PowerShell array-shaped receipt when it
      # contains the exact currently verified fixture UUID. Never use an array as a binding.
      if ($identity.databaseId -isnot [array] -or $identity.databaseId -notcontains $actualId) { throw 'Fixture receipt mismatch; no remote write.' }
      $backup = Join-Path $Root ("fixture-receipt-original-"+[Guid]::NewGuid().ToString('N')+".json")
      Copy-Item -LiteralPath $Receipt -Destination $backup
      $identity = @{databaseId=$actualId;databaseName=$DbName}
      $identity | ConvertTo-Json | Set-Content -LiteralPath $Receipt -Encoding utf8
      Write-Host 'Recovered the malformed local receipt using the exact fictional fixture UUID.'
    } elseif ($identity.databaseId -ne $actualId) { throw 'Fixture receipt mismatch; no remote write.' }
  } else {
    if ($fixtures.Count -ne 0) { throw 'Fixture already exists but no trusted local receipt. Stop; do not overwrite or delete.' }
    if ($databases.Count -ge 10) { throw 'No spare database slot. No creation performed.' }
    # Check the fixed review Worker name before creating a fixture.
    $savedPreference = $ErrorActionPreference
    try {
      $ErrorActionPreference = 'Continue'
      $previous = & npx.cmd --yes wrangler deployments list --name $WorkerName --json 2>&1
      $previousCode = $LASTEXITCODE
    } finally { $ErrorActionPreference = $savedPreference }
    $previousText = ($previous | ForEach-Object { "$_" }) -join "`n"
    if ($previousCode -eq 0) {
      try { $parsed = $previousText | ConvertFrom-Json } catch { throw 'Could not verify that the review Worker is unused.' }
      if (@($parsed).Count -ne 0 -and !($parsed.PSObject.Properties.Name -contains 'deployments' -and @($parsed.deployments).Count -eq 0)) { throw 'The review Worker name is already in use; no creation performed.' }
    } elseif ($previousText -notmatch '(?i)(worker|script)[^\r\n]{0,160}(not found|does not exist)|workers\.api\.error\.script_not_found') {
      throw "Could not verify unused Worker name. No creation performed. $previousText"
    }
    Write-Host 'Creating a new fictional-only D1 database...'
    Wrangler @('d1','create',$DbName) | Out-Null
    $fixtures = @(Get-Databases | Where-Object { $_.name -ceq $DbName })
    if ($fixtures.Count -ne 1) { throw 'Could not verify new fixture UUID. Stop.' }
    $identity = @{databaseId=$fixtures[0].uuid;databaseName=$DbName}
    $identity | ConvertTo-Json | Set-Content -LiteralPath $Receipt -Encoding utf8
  }
  $dbId = [string]$identity.databaseId
  if ($dbId -eq $ShadowId -or $dbId -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') { throw 'Unsafe fixture target. Stop.' }
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'worker.mjs') -Destination (Join-Path $Root 'worker.mjs') -Force
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'protocol.mjs') -Destination (Join-Path $Root 'protocol.mjs') -Force
  $cfg = @{name=$WorkerName;main='worker.mjs';compatibility_date='2026-12-01';workers_dev=$true;preview_urls=$false;vars=@{CATALOGUE_REVIEW_MODE='ISOLATED_TEST_ONLY';CATALOGUE_REVIEW_DATASET='FICTIONAL_ONLY'};d1_databases=@(@{binding='REVIEW_CATALOGUE_DB';database_name=$DbName;database_id=$dbId})}
  [IO.File]::WriteAllText($Config,($cfg | ConvertTo-Json -Depth 6),(New-Object Text.UTF8Encoding($false)))
  $n = @(Query "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name!='_cf_KV'")[0].n
  if ($n -eq 0) {
    $sql = Join-Path $Root ("fixture-"+[Guid]::NewGuid().ToString('N')+".sql")
    & node (Join-Path $PSScriptRoot 'fixture.mjs') $sql
    if ($LASTEXITCODE -ne 0) { throw 'Fixture local validation failed.' }
    Wrangler @('d1','execute',$DbName,'--remote','--file',$sql,'--yes','--config',$Config) | Out-Null
  }
  $checkSql = "SELECT (SELECT COUNT(*) FROM catalogue_products) AS products,(SELECT COUNT(*) FROM catalogue_review_fixture WHERE marker='FICTIONAL_ONLY') AS marker,(SELECT COUNT(*) FROM catalogue_versions WHERE version_id='candidate-fixture-only' AND source_commit='fixture') AS version_ok,(SELECT COUNT(*) FROM catalogue_state WHERE active_version IS NULL AND product_high_water=902) AS state_ok,(SELECT COUNT(*) FROM catalogue_review_head WHERE candidate_version='candidate-fixture-only') AS head_ok"
  $check = @(Query $checkSql)[0]
  if ($check.products -ne 2 -or $check.marker -ne 1 -or $check.version_ok -ne 1 -or $check.state_ok -ne 1 -or $check.head_ok -ne 1) { throw 'Fixture identity failed. No deployment.' }
  if (Test-Path -LiteralPath $SecretPath) {
    $secure = Get-Content -LiteralPath $SecretPath -Raw | ConvertTo-SecureString
    $secret = [Net.NetworkCredential]::new('', $secure).Password
  } else {
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $secret = [Convert]::ToBase64String($bytes)
    ConvertTo-SecureString $secret -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $SecretPath -Encoding ascii
  }
  $TempSecret = Join-Path $Root ('secret-'+[Guid]::NewGuid().ToString('N')+'.json')
  [IO.File]::WriteAllText($TempSecret,(@{CATALOGUE_REVIEW_HMAC_SECRET=$secret}|ConvertTo-Json -Compress),(New-Object Text.UTF8Encoding($false)))
  Write-Host 'Deploying only the fictional catalogue Worker...'
  Wrangler @('deploy','--config',$Config,'--secrets-file',$TempSecret) | Out-Host
  $env:VE_REVIEW_TEST_SECRET = $secret
  & node (Join-Path $PSScriptRoot 'remote-smoke.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'Remote smoke failed. Stop; no production activation.' }
  $check = @(Query $checkSql)[0]
  if ($check.products -ne 2 -or $check.marker -ne 1 -or $check.version_ok -ne 1 -or $check.state_ok -ne 1 -or $check.head_ok -ne 1) { throw 'Final fixture invariant check failed.' }
  Write-Host 'PASS: Cloudflare fixture verified. Original 191-product shadow not targeted. No public site or Netlify settings changed.'
  Write-Host "Fixture database: $DbName ($dbId)"
  Write-Host 'Review Worker: https://ve-catalogue-review.navodaya2152.workers.dev'
} finally {
  Remove-Item Env:VE_REVIEW_TEST_SECRET -ErrorAction SilentlyContinue
  if ($TempSecret -and (Test-Path -LiteralPath $TempSecret)) { Remove-Item -LiteralPath $TempSecret -Force }
  $secret = $null
  Pop-Location
}
