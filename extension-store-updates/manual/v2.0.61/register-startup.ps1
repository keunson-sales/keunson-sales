$ErrorActionPreference = 'Stop'
$h = "$env:LOCALAPPDATA\KeunsonExtensionAuto"
$state = Get-Content "$h\state.json" -Raw | ConvertFrom-Json
$cfg = Get-Content "$h\store-config.json" -Raw | ConvertFrom-Json
if ($state.version -ne '2.0.61' -or $state.root -ne 'C:\KeunsonExtension' -or $cfg.profile -ne 'Default' -or $cfg.extension_id -ne 'jeeaadmilfccjahpebjnmgnmghlimieo') { throw 'V2 installation mismatch' }
if ((Get-ScheduledTask -TaskName 'KeunsonExtensionUpdateV1').State -ne 'Disabled') { throw 'Disable V2 auto-updater first' }
if ($cfg.chrome -ne 'C:\Program Files\Google\Chrome\Application\chrome.exe' -or -not (Test-Path -LiteralPath $cfg.chrome)) { throw 'Chrome path mismatch' }
$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$args = '--profile-directory=Default --start-minimized "chrome-extension://jeeaadmilfccjahpebjnmgnmghlimieo/pilot.html"'
$act = New-ScheduledTaskAction -Execute $cfg.chrome -Argument $args
$trig = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName 'KeunsonCoupangV2Startup' -Action $act -Trigger $trig -Principal $principal -Settings $settings -Description 'Start the existing Coupang V2 Chrome profile once at Windows user sign-in; no automatic updates.' -Force | Out-Null
Get-ScheduledTask -TaskName 'KeunsonCoupangV2Startup' | Select-Object TaskName,State
Write-Output 'V2_STARTUP_REGISTERED'
