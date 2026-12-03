param([switch]$Install)
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'KeunsonCall'
$self=Join-Path $root 'KeunsonCallUpdater.ps1'
$task='KeunsonCallUpdateV1'
$repo='https://raw.githubusercontent.com/keunson-sales/keunson-sales/'
$statePath=Join-Path $root 'receiver-update-state.json'
$log=Join-Path $root 'receiver-update.log'
function Log([string]$message) {
  try {
    if ((Test-Path -LiteralPath $log) -and (Get-Item -LiteralPath $log).Length -gt 262144) { Move-Item -LiteralPath $log -Destination ($log+'.old') -Force }
    Add-Content -LiteralPath $log -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm:ss')+' '+$message) -Encoding UTF8
  } catch {}
}
function Popup([string]$message,[int]$seconds=120,[int]$flags=64) {
  try { $shell=New-Object -ComObject WScript.Shell; return $shell.Popup($message,$seconds,'큰손닭강정 · 매장 호출 업데이트',$flags) } catch { Log ('Popup error: '+$_.Exception.Message); return -1 }
}
function SaveState($value) {
  $tmp=$statePath+'.tmp'
  [IO.File]::WriteAllText($tmp,($value|ConvertTo-Json -Depth 5),[Text.UTF8Encoding]::new($false))
  Move-Item -LiteralPath $tmp -Destination $statePath -Force
}
function ArgsFor([string]$path) {
  $q=$path.Replace("'","''")
  return '-NoProfile -WindowStyle Hidden -Command "& ([ScriptBlock]::Create([IO.File]::ReadAllText('''+$q+''')))"'
}
function ValidateManifest($m) {
  if ($m.schema -ne 1 -or ($m.generation -isnot [int] -and $m.generation -isnot [long]) -or $m.generation -lt 1 -or $m.generation -gt 9999) { throw 'Invalid manifest schema or generation' }
  if ([string]$m.version -notmatch '^\d+\.\d+(?:\.\d+)?$' -or [string]$m.source_commit -notmatch '^[0-9a-f]{40}$') { throw 'Invalid version or commit' }
  $expected='call-updates/releases/{0:D4}/install.ps1' -f [int]$m.generation
  if ($m.path -cne $expected -or [string]$m.sha256 -notmatch '^[0-9a-f]{64}$' -or ($m.size -isnot [int] -and $m.size -isnot [long]) -or $m.size -lt 1 -or $m.size -gt 1048576) { throw 'Invalid installer metadata' }
  if ([string]$m.receiver_file -notmatch '^store_messenger_v\d{2,4}\.py$' -or [string]$m.receiver_sha256 -notmatch '^[0-9a-f]{64}$') { throw 'Invalid receiver metadata' }
}
if ($Install) {
  if (!(Test-Path -LiteralPath $self -PathType Leaf)) { throw 'Verified updater script not saved' }
  if (!(Test-Path -LiteralPath (Join-Path $root 'device.txt') -PathType Leaf)) { throw 'Existing paired receiver not found. Run as the receiver Windows user.' }
  $collector=Get-ScheduledTask -TaskName 'KeunsonCollectorUpdateV1' -ErrorAction Stop
  $identity=[Security.Principal.WindowsIdentity]::GetCurrent()
  $collectorUser=$collector.Principal.UserId
  try { $collectorSid=([Security.Principal.NTAccount]::new($collectorUser)).Translate([Security.Principal.SecurityIdentifier]).Value } catch { $collectorSid=$collectorUser }
  if ($collectorSid -ne $identity.User.Value -and $collectorUser -ne $identity.Name) { throw 'Run as the existing collector Windows user' }
  $action=New-ScheduledTaskAction -Execute (Join-Path $PSHOME 'powershell.exe') -Argument (ArgsFor $self)
  $trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 1)
  $principal=New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
  $settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 15) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Hourly approved receiver updates; collector unchanged' -Force | Out-Null
  Log 'Receiver update task registered; collector unchanged'
  Write-Host '수신기 자동 업데이트 연결 완료. 기존 주문수집기 설정은 그대로 유지됩니다.' -ForegroundColor Green
  Start-ScheduledTask -TaskName $task
  return
}
if (!(Test-Path -LiteralPath (Join-Path $root 'device.txt') -PathType Leaf)) { return }
$lock=$null; $stage=$null; $decision=-1
try {
  try { $lock=[IO.File]::Open((Join-Path $root 'receiver-update.lock'),'OpenOrCreate','ReadWrite','None') } catch { return }
  $state=@{generation=0;failed_generation=0;version='';receiver_file='';receiver_sha256=''}
  if (Test-Path -LiteralPath $statePath) {
    $loaded=Get-Content -LiteralPath $statePath -Raw -Encoding UTF8|ConvertFrom-Json
    foreach ($key in @('generation','failed_generation','version','receiver_file','receiver_sha256')) { if ($null -ne $loaded.$key) { $state[$key]=$loaded.$key } }
  }
  $m=Invoke-RestMethod -UseBasicParsing -Uri ($repo+'main/call-updates/manifest.json?ts='+[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) -TimeoutSec 25
  ValidateManifest $m
  if ($m.generation -le [int]$state.generation -or $m.generation -le [int]$state.failed_generation) { Log ('No new generation: '+$m.generation); return }
  $running=@(Get-CimInstance Win32_Process|Where-Object { $_.Name -match '^pythonw?\.exe$' -and $_.CommandLine -match '(?i)store_messenger_v\d{2,4}\.py(?:"|\s|$)' })
  if ($running.Count -ne 1) { Log 'Deferred: exactly one receiver must be running'; return }
  if ([int]$state.generation -gt 0) {
    if ([string]$state.receiver_file -notmatch '^store_messenger_v\d{2,4}\.py$' -or [string]$state.receiver_sha256 -notmatch '^[0-9a-f]{64}$') { throw 'Invalid local state' }
    $prior=Join-Path $root $state.receiver_file
    if (!(Test-Path -LiteralPath $prior -PathType Leaf) -or (Get-FileHash -LiteralPath $prior -Algorithm SHA256).Hash.ToLowerInvariant() -cne $state.receiver_sha256) { Log 'Deferred: local receiver differs from release'; return }
  }
  $stage=Join-Path $root ('call-install-'+[Guid]::NewGuid().ToString('N')+'.ps1')
  Invoke-WebRequest -UseBasicParsing -Uri ($repo+$m.source_commit+'/'+$m.path) -OutFile $stage -TimeoutSec 45
  if ((Get-Item -LiteralPath $stage).Length -ne $m.size -or (Get-FileHash -LiteralPath $stage -Algorithm SHA256).Hash.ToLowerInvariant() -cne $m.sha256) { throw 'Release size or SHA256 mismatch' }
  [void][ScriptBlock]::Create([IO.File]::ReadAllText($stage))
  $nl=[Environment]::NewLine
  $decision=Popup ("매장 호출 수신기 V"+$m.version+" 업데이트가 준비되었습니다."+$nl+$nl+"현재 확인 중인 호출이 없을 때만 승인하세요. 기존 연결코드 및 설정은 유지됩니다."+$nl+$nl+"주문수집기와 업로더는 중단하지 않습니다. 지금 설치할까요?") 120 36
  if ($decision -ne 6) { Log ('Deferred by user or timeout: '+$m.version); return }
  $out=Join-Path $root 'receiver-install-output.log'
  $err=Join-Path $root 'receiver-install-error.log'
  $p=Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList (ArgsFor $stage) -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
  if (!$p.WaitForExit(600000)) { throw 'Installer still running after 10 minutes; inspect logs before retrying' }
  $p.Refresh()
  if ($p.ExitCode -ne 0) { $state.failed_generation=[int]$m.generation; SaveState $state; throw ('Receiver installer failed, exit '+$p.ExitCode) }
  $dest=Join-Path $root $m.receiver_file
  if (!(Test-Path -LiteralPath $dest -PathType Leaf) -or (Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash.ToLowerInvariant() -cne $m.receiver_sha256) { $state.failed_generation=[int]$m.generation; SaveState $state; throw 'Installed receiver SHA256 mismatch' }
  $state=@{generation=[int]$m.generation;failed_generation=0;version=[string]$m.version;receiver_file=[string]$m.receiver_file;receiver_sha256=[string]$m.receiver_sha256;installed_at=(Get-Date -Format o)}
  SaveState $state
  Log ('Installed receiver '+$m.version+' generation '+$m.generation+'; live delivery not tested')
  [void](Popup ('수신기 V'+$m.version+' 설치 및 실행 확인 완료. 실제 호출 수신 테스트를 진행해 주세요.') 20 64)
} catch {
  Log ('Update error: '+$_.Exception.Message)
  if ($decision -eq 6) { [void](Popup ('수신기 업데이트 확인 필요. receiver-update.log 및 설치 로그 확인: '+$_.Exception.Message) 30 48) }
} finally {
  if ($stage -and (Test-Path -LiteralPath $stage)) { Remove-Item -LiteralPath $stage -Force -ErrorAction SilentlyContinue }
  if ($lock) { $lock.Dispose() }
}
