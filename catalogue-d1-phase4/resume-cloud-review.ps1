# Reuse the existing fixture, existing Worker, and protected local secret. No deploy or import.
$ErrorActionPreference='Stop'
$Root=Join-Path $env:LOCALAPPDATA 'VE-Catalogue-Review-4C'
$Receipt=Join-Path $Root 'fixture-receipt.json'
$Config=Join-Path $Root 'wrangler.json'
$SecretPath=Join-Path $Root 'review-secret.dpapi'
$DbName='ve-catalogue-review-fixture-4c'
$ShadowId='d9b4a685-1fb5-4977-82ea-ad0a85e9094f'
foreach ($p in @($Receipt,$Config,$SecretPath)) { if (!(Test-Path -LiteralPath $p)) { throw 'Local fixture setup incomplete; no remote operations.' } }
$identity=Get-Content -LiteralPath $Receipt -Raw|ConvertFrom-Json
$cfg=Get-Content -LiteralPath $Config -Raw|ConvertFrom-Json
$id=$identity.databaseId
if ($id -isnot [string] -or $id -eq $ShadowId -or $id -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' -or $identity.databaseName -cne $DbName -or $cfg.name -cne 've-catalogue-review' -or @($cfg.d1_databases).Count -ne 1 -or $cfg.d1_databases[0].database_id -ne $id -or $cfg.d1_databases[0].database_name -cne $DbName -or $cfg.d1_databases[0].binding -cne 'REVIEW_CATALOGUE_DB' -or $cfg.vars.CATALOGUE_REVIEW_MODE -cne 'ISOLATED_TEST_ONLY' -or $cfg.vars.CATALOGUE_REVIEW_DATASET -cne 'FICTIONAL_ONLY') { throw 'Unsafe fixture receipt/config. No operations.' }
try {
  $secure=(Get-Content -LiteralPath $SecretPath -Raw).Trim()|ConvertTo-SecureString
  $env:VE_REVIEW_TEST_SECRET=[Net.NetworkCredential]::new('', $secure).Password
  & node (Join-Path $PSScriptRoot 'remote-smoke.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'Remote smoke stopped. Send the HTTP status / Cloudflare error printed above, not the secret.' }
  Write-Host 'PASS: existing fictional review Worker smoke completed without redeployment. No production activation.'
} finally {
  Remove-Item Env:VE_REVIEW_TEST_SECRET -ErrorAction SilentlyContinue
}
