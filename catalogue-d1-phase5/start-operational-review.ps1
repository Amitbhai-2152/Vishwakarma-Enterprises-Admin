param([switch]$SmokeOnly)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$Root=Join-Path $env:LOCALAPPDATA 'VE-Catalogue-Review-4C'
$Receipt=Join-Path $Root 'fixture-receipt.json'
$OriginalConfig=Join-Path $Root 'wrangler.json'
$Config=Join-Path $Root 'operational-wrangler.json'
$SecretPath=Join-Path $Root 'review-secret.dpapi'
$DbName='ve-catalogue-review-fixture-4c'
$ShadowId='d9b4a685-1fb5-4977-82ea-ad0a85e9094f'
$TempSecret=$null
foreach($p in @($Receipt,$OriginalConfig,$SecretPath)){if(!(Test-Path -LiteralPath $p)){throw 'Existing fixture setup missing; no operations.'}}
$identity=Get-Content -LiteralPath $Receipt -Raw|ConvertFrom-Json
$cfg=Get-Content -LiteralPath $OriginalConfig -Raw|ConvertFrom-Json
$id=$identity.databaseId
if($id -isnot [string] -or $id -eq $ShadowId -or $id -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' -or $identity.databaseName -cne $DbName -or $cfg.name -cne 've-catalogue-review' -or @($cfg.d1_databases).Count -ne 1 -or $cfg.d1_databases[0].database_id -ne $id -or $cfg.d1_databases[0].database_name -cne $DbName -or $cfg.d1_databases[0].binding -cne 'REVIEW_CATALOGUE_DB' -or $cfg.vars.CATALOGUE_REVIEW_MODE -cne 'ISOLATED_TEST_ONLY' -or $cfg.vars.CATALOGUE_REVIEW_DATASET -cne 'FICTIONAL_ONLY'){throw 'Unsafe fixture receipt/config. No operations.'}
function Wrangler([string[]]$Arguments){$o=& npx.cmd --yes wrangler @Arguments;if($LASTEXITCODE -ne 0){throw ('Wrangler failed: '+$Arguments[0]+' '+$Arguments[1])};return ($o -join "`n")}
function Query([string]$Sql){$r=Wrangler @('d1','execute',$DbName,'--remote','--command',$Sql,'--json','--config',$OriginalConfig)|ConvertFrom-Json;if(!$r[0].success){throw 'D1 query failed.'};return $r[0].results}
$nodeVersion=& node --version
if($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v(2[4-9]|[3-9][0-9])\.'){throw 'Node 24+ required.'}
Push-Location $Root
try {
 $decoded=Wrangler @('d1','list','--json')|ConvertFrom-Json
 $rows=@(foreach($row in $decoded){$row})
 $fixture=@($rows|Where-Object {$_.name -ceq $DbName -and $_.uuid -eq $id})
 $shadow=@($rows|Where-Object {$_.name -ceq 've-product-catalogue-shadow' -and $_.uuid -eq $ShadowId})
 if($fixture.Count -ne 1 -or $shadow.Count -ne 1){throw 'Wrong Cloudflare account or fixture mismatch. No writes.'}
 $identitySql="SELECT (SELECT COUNT(*) FROM catalogue_products) AS products,(SELECT COUNT(*) FROM catalogue_review_fixture WHERE marker='FICTIONAL_ONLY') AS marker,(SELECT COUNT(*) FROM catalogue_versions WHERE version_id='candidate-fixture-only' AND source_commit='fixture') AS version_ok,(SELECT COUNT(*) FROM catalogue_state WHERE active_version IS NULL AND candidate_version='candidate-fixture-only' AND product_high_water=902) AS state_ok"
 $check=@(Query $identitySql)[0]
 if($check.products -ne 2 -or $check.marker -ne 1 -or $check.version_ok -ne 1 -or $check.state_ok -ne 1){throw 'Legacy fixture identity failed. No writes.'}
 $tables=@(Query "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('catalogue_snapshot','catalogue_image','catalogue_record','catalogue_snapshot_product','catalogue_release','catalogue_pointer','catalogue_draft_head','catalogue_draft_event','catalogue_publish_event','catalogue_rollback_event','catalogue_budget','catalogue_operational_fixture')")
 if($tables.Count -eq 0){
  if($SmokeOnly){throw 'Operational seed not installed. Run without SmokeOnly.'}
  $sql=Join-Path $Root ('operational-fixture-'+[Guid]::NewGuid().ToString('N')+'.sql')
  & node (Join-Path $PSScriptRoot 'fixture-seed.mjs') $sql
  if($LASTEXITCODE -ne 0){throw 'Local fictional seed validation failed.'}
  Wrangler @('d1','execute',$DbName,'--remote','--file',$sql,'--yes','--config',$OriginalConfig)|Out-Host
 } elseif ($tables.Count -ne 12){throw 'Partial operational schema detected. Preserved; stop without reseeding.'}
 $verified=@(Query "SELECT COUNT(*) AS n FROM catalogue_operational_fixture o JOIN catalogue_snapshot s ON s.version_id=o.seed_version JOIN catalogue_release r ON r.version_id=s.version_id WHERE o.marker='FICTIONAL_OPERATIONAL_ONLY' AND s.source_version='candidate-operational-fixture' AND s.product_count=3")[0]
 if($verified.n -ne 1){throw 'Operational fixture marker failed. No deployment.'}
 $secret=[Net.NetworkCredential]::new('',((Get-Content -LiteralPath $SecretPath -Raw).Trim()|ConvertTo-SecureString)).Password
 if($secret.Length -lt 32){throw 'Missing valid review secret.'}
 if(!$SmokeOnly){
  foreach($dir in 'catalogue-d1-phase4','catalogue-d1-phase5'){New-Item -ItemType Directory -Force (Join-Path $Root $dir)|Out-Null}
  $phase4=Join-Path (Split-Path $PSScriptRoot -Parent) 'catalogue-d1-phase4'
  if(!(Test-Path (Join-Path $phase4 'worker.mjs'))){throw 'Missing verified Phase 4 sources.'}
  foreach($f in 'worker.mjs','protocol.mjs'){Copy-Item -LiteralPath (Join-Path $phase4 $f) -Destination (Join-Path $Root 'catalogue-d1-phase4') -Force}
  foreach($f in 'fixture-worker.mjs','operational-protocol.mjs','draft-engine.mjs','read-worker.mjs'){Copy-Item -LiteralPath (Join-Path $PSScriptRoot $f) -Destination (Join-Path $Root 'catalogue-d1-phase5') -Force}
  $review=@{name='ve-catalogue-review';main='catalogue-d1-phase5/fixture-worker.mjs';compatibility_date='2026-12-01';workers_dev=$true;preview_urls=$false;vars=@{CATALOGUE_REVIEW_MODE='ISOLATED_TEST_ONLY';CATALOGUE_REVIEW_DATASET='FICTIONAL_ONLY';OPERATIONAL_REVIEW_ENABLED='FICTIONAL_ONLY'};d1_databases=@(@{binding='REVIEW_CATALOGUE_DB';database_name=$DbName;database_id=$id})}
  [IO.File]::WriteAllText($Config,($review|ConvertTo-Json -Depth 6),(New-Object Text.UTF8Encoding($false)))
  $TempSecret=Join-Path $Root ('operational-secret-'+[Guid]::NewGuid().ToString('N')+'.json')
  [IO.File]::WriteAllText($TempSecret,(@{CATALOGUE_REVIEW_HMAC_SECRET=$secret}|ConvertTo-Json -Compress),(New-Object Text.UTF8Encoding($false)))
  Write-Host 'Deploying only existing fictional review Worker.'
  Wrangler @('deploy','--config',$Config,'--secrets-file',$TempSecret)|Out-Host
 }
 $env:VE_REVIEW_TEST_SECRET=$secret
 # Recover only the recognized fictional smoke history; never discard a draft.
 $active=@(Query "SELECT p.active_version,o.seed_version FROM catalogue_pointer p CROSS JOIN catalogue_operational_fixture o WHERE p.singleton=1 AND o.marker='FICTIONAL_OPERATIONAL_ONLY'")[0]
 $events=@(Query "SELECT e.revision,e.epoch,e.base_version,e.product_id,e.request_id,e.operation_hash,e.kind FROM catalogue_draft_event e JOIN catalogue_draft_head h ON h.epoch=e.epoch WHERE h.singleton=1 ORDER BY e.revision")
 if($active.active_version -ne $active.seed_version){
  if(!$SmokeOnly -or $events.Count -ne 0){throw 'Unexpected active release or pending draft. Preserved.'}
  $pub=@(Query "SELECT e.* FROM catalogue_publish_event e JOIN catalogue_draft_head h ON e.epoch=h.epoch-1 AND e.expected_revision=h.revision-1 JOIN catalogue_pointer p ON p.active_version=e.target_version JOIN catalogue_operational_fixture o ON o.seed_version=e.base_version WHERE h.singleton=1 AND p.singleton=1")
  if($pub.Count -ne 1){throw 'Unknown active publication preserved.'}
  $prior=@(Query "SELECT e.revision,e.epoch,e.base_version,e.product_id,e.request_id,e.operation_hash,e.kind FROM catalogue_draft_event e JOIN catalogue_draft_head h ON e.epoch=h.epoch-1 WHERE h.singleton=1 ORDER BY e.revision")
  $seed=@(Query "SELECT s.version_id,CAST(s.body AS TEXT) AS body FROM catalogue_snapshot s JOIN catalogue_operational_fixture o ON o.seed_version=s.version_id")[0]
  if($prior.Count -ne 5){throw 'Unknown publication history preserved.'}
  $env:VE_OPERATIONAL_RESUME=(@{events=$prior;publication=$pub[0];seed=$seed}|ConvertTo-Json -Depth 8 -Compress)
  Write-Host 'Found interrupted fictional release; verifying exact receipts before rollback.'
 } elseif($events.Count -gt 0){
  if(!$SmokeOnly -or $events.Count -gt 5 -or $events[0].kind -cne 'create'){throw 'Unexpected pending draft preserved. Stop without editing.'}
  $env:VE_OPERATIONAL_RESUME=(@{events=$events}|ConvertTo-Json -Depth 8 -Compress)
  Write-Host "Found $($events.Count) pending fictional receipt(s); verifying exact request hashes before replay."
 }
 & node (Join-Path $PSScriptRoot 'operational-smoke.mjs')
 if($LASTEXITCODE -ne 0){throw 'Operational smoke stopped. Any draft is preserved; no production activation.'}
 $check=@(Query $identitySql)[0]
 if($check.products -ne 2 -or $check.marker -ne 1 -or $check.version_ok -ne 1 -or $check.state_ok -ne 1){throw 'Legacy invariant failed; stop.'}
 Write-Host 'PASS: fictional operational release and rollback; existing fixture unchanged; 191-product recovery database not targeted.'
} finally {
 Remove-Item Env:VE_REVIEW_TEST_SECRET -ErrorAction SilentlyContinue
 Remove-Item Env:VE_OPERATIONAL_RESUME -ErrorAction SilentlyContinue
 if($TempSecret -and (Test-Path -LiteralPath $TempSecret)){Remove-Item -LiteralPath $TempSecret -Force}
 $secret=$null
 Pop-Location
}
