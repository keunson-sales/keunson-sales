$ErrorActionPreference = 'Stop'
$root = 'C:\KeunsonUnifiedV3\keunson-v3-pilot'
$python = Join-Path $root '.venv\Scripts\python.exe'
$pythonw = Join-Path $root '.venv\Scripts\pythonw.exe'
$runner = Join-Path $root 'v3-startup-runner.py'
foreach ($file in @($python,$pythonw,$runner,(Join-Path $root 'background-v3.py'),(Join-Path $root 'review-ops-v3.py'))) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing: $file" }
}
$active = Get-Content (Join-Path $root 'v3-releases\active.json') -Raw | ConvertFrom-Json
if ($active.generation -ne 51) { throw 'Expected V3 Gen51; no changes applied' }
& $python -m py_compile $runner
if ($LASTEXITCODE -ne 0) { throw 'Startup runner syntax check failed' }
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$task = 'KeunsonV3BaeminStartup'
$existing = Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
if ($existing -and $existing.State -eq 'Running') { throw 'V3 startup task already running; no changes applied' }
$action = New-ScheduledTaskAction -Execute $pythonw -Argument ('"' + $runner + '"') -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Start installed V3 Gen51 in its own Windows desktop at user logon. No automatic update or forced portal restart.' -Force | Out-Null
Get-ScheduledTask -TaskName $task | Select-Object TaskName,State
Write-Output 'V3_STARTUP_REGISTERED'
