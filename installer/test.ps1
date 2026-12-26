# Installs, uses and removes the app like a new user. Changes this Windows account, so it only runs in CI.
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'Run this in CI only' }
$setup = Get-Item "$PSScriptRoot\..\build\free-games-album-setup-*.exe"
$app = "$env:LOCALAPPDATA\Programs\Free Games Album"
$data = "$env:LOCALAPPDATA\Free Games Album"
$exe = "$app\Free Games Album.exe"
$env:Path = "$env:windir\System32;$env:windir;$env:windir\System32\WindowsPowerShell\v1.0" # no Node.js, npm or Git
function Assert($condition, $text) { if (-not $condition) { throw "FAILED: $text" }; Write-Host "ok  $text" }

Start-Process $setup.FullName '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /TASKS=desktopicon' -Wait
Assert (Test-Path $exe) 'installed for the current user'
Assert (-not (Get-Command node, npm, git -ErrorAction SilentlyContinue)) 'Node.js, npm and Git are not available'
Assert (Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Free Games Album.lnk')) 'desktop icon'

Start-Process $exe '--no-window'
for ($i = 0; $i -lt 40 -and -not (Test-Path "$data\app.json"); $i++) { Start-Sleep -Milliseconds 500 }
$url = (Get-Content "$data\app.json" -Raw | ConvertFrom-Json).url
Assert ((Invoke-WebRequest $url -UseBasicParsing).Content -match 'LIVE = true') "app answers at $url"

function Invoke-App($action, $body = @{}) { Invoke-WebRequest "${url}api/$action" -Method Post -Body ($body | ConvertTo-Json) -ContentType 'application/json' -Headers @{ Origin = $url.TrimEnd('/') } -UseBasicParsing | Out-Null }
function Get-State { ((curl.exe -s --max-time 2 "${url}api/state") -match '^data: ' | Select-Object -First 1).Substring(6) | ConvertFrom-Json }

Invoke-App 'schedule' @{ on = $true; time = '18:30' }
$action = (Get-ScheduledTask 'Free Games Claimer').Actions[0]
Assert ($action.Execute -eq $exe -and $action.Arguments -eq '--run') 'daily task starts the installed app'

Invoke-App 'setup'
do { Start-Sleep 3; $state = Get-State } while ($state.job)
if (-not $state.result.ok) { $state.log | Write-Host }
Assert ($state.result.ok -and $state.ready) 'claimer set up without Node.js, npm and Git'
Assert ((Get-Content "$data\free-games-claimer\gog.js" -Raw) -match 'menu\.gog\.com/v1/account/basic') 'GOG patch applied'

Invoke-App 'check'
do { Start-Sleep 2; $state = Get-State } while ($state.job)
$state.log | Write-Host
Assert ($state.stores.Where({ $_.id -eq 'gog' }).session.signedIn -eq $false) 'sign-in check opens the browser'

$run = Start-Process $exe '--run' -Wait -PassThru
Assert ($run.ExitCode -eq 1) 'a signed-out run ends with an error code instead of waiting'

Start-Process $setup.FullName '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' -Wait
Assert ((Test-Path $exe) -and (Test-Path "$data\free-games-claimer")) 'update over the running app keeps the data'

Get-Process node -ErrorAction SilentlyContinue | Where-Object Path -like "$app\*" | Stop-Process -Force
Start-Sleep 1
Start-Process "$app\unins000.exe" '/VERYSILENT /SUPPRESSMSGBOXES' -Wait
for ($i = 0; $i -lt 20 -and (Test-Path $exe); $i++) { Start-Sleep -Milliseconds 500 }
Assert (-not (Test-Path $exe)) 'uninstalled'
Assert (-not (Get-ScheduledTask 'Free Games Claimer' -ErrorAction SilentlyContinue)) 'daily task removed'
Assert (Test-Path "$data\settings.json") 'data kept unless the user agrees'
exit 0 # every failed check above throws; without this the exit code of curl would count
