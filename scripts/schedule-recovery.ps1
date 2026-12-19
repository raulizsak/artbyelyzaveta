# Register once in a trusted checkout under the studio operator's own account.
$ErrorActionPreference = 'Stop'
$name = 'Art by Elyzaveta - daily encrypted backup'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$vault = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'Documents\ArtbyElyzaveta\PrivateRecovery'
if (-not (Test-Path -LiteralPath (Join-Path $vault 'storage-access.pgp'))) {
  throw 'Complete a manual encrypted backup with the studio key first.'
}
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
  throw 'The backup task is already registered.'
}
$runner = Join-Path $vault 'daily-recovery.mjs'
$manifest = Join-Path $vault 'daily-manifest.json'
$digests = [ordered]@{}
foreach ($file in @('scripts/recovery-key.mjs','scripts/recovery-assets.mjs','lib/supabase/database.types.ts','package-lock.json')) {
  $digests[$file] = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $project $file)).Hash.ToLowerInvariant()
}
if ((Test-Path -LiteralPath $runner) -or (Test-Path -LiteralPath $manifest)) {
  throw 'Pinned files already exist. Preserve them before changing the schedule.'
}
[IO.File]::WriteAllText($manifest,($digests | ConvertTo-Json -Compress))
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'daily-recovery.mjs') -Destination $runner
$action = New-ScheduledTaskAction -Execute (Get-Command node.exe).Source -Argument ('"'+$runner+'"') -WorkingDirectory $project
$trigger = New-ScheduledTaskTrigger -Daily -At '19:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 35)
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Read the gallery Storage and application tables into the local encrypted recovery vault while the studio operator is logged in.' | Select-Object TaskName,State
Get-ScheduledTaskInfo -TaskName $name | Select-Object NextRunTime
