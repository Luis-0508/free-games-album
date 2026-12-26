import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { INSTALLED, ROOT } from './settings.js';

const run = promisify(execFile);
const NAME = process.env.ALBUM_TASK ?? 'Free Games Claimer';
export const supported = process.platform === 'win32';

// Values reach PowerShell through the environment, never as part of the script
async function powershell(script, env = {}) {
  const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script}`],
    { env: { ...process.env, ...env }, windowsHide: true, timeout: 30_000 });
  return stdout.trim();
}

// Both ways start Node.js without a console window
export const hidden = script => INSTALLED ? { file: path.join(ROOT, 'Free Games Album.exe'), args: script === 'run.js' ? '--run' : '' } : ({ file: path.join(process.env.windir ?? 'C:\\Windows', 'System32', 'conhost.exe'), args: `--headless "${process.execPath}" "${path.join(ROOT, 'src', script)}"` });

export async function readSchedule() {
  if (!supported) return { supported };
  const json = await powershell(`$t = Get-ScheduledTask -TaskName $env:TASK -ErrorAction SilentlyContinue
    if (-not $t) { '{}'; exit }
    $i = $t | Get-ScheduledTaskInfo
    @{ on = $t.State -ne 'Disabled'; time = ([datetime]$t.Triggers[0].StartBoundary).ToString('HH:mm')
       next = $(if ($i.NextRunTime) { $i.NextRunTime.ToString('o') }) } | ConvertTo-Json -Compress`, { TASK: NAME });
  return { supported, on: false, time: '18:00', next: null, ...JSON.parse(json) };
}

export async function saveSchedule({ on, time }) {
  const { file, args } = hidden('run.js');
  await powershell(`$a = New-ScheduledTaskAction -Execute $env:FILE -Argument $env:ARGS -WorkingDirectory $env:DIR
    $s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 1)
    if ($env:ON -ne '1') { $s.Enabled = $false }
    Register-ScheduledTask -TaskName $env:TASK -Action $a -Trigger (New-ScheduledTaskTrigger -Daily -At $env:TIME) -Settings $s -Description 'Claims free games and updates Free Games Album' -Force | Out-Null`,
  { TASK: NAME, FILE: file, ARGS: args, DIR: ROOT, TIME: time, ON: on ? '1' : '0' });
}

export async function createShortcut() {
  const { file, args } = hidden('app-server.js');
  return powershell(`$l = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Free Games Album.lnk'))
    $l.TargetPath = $env:FILE; $l.Arguments = $env:ARGS; $l.WorkingDirectory = $env:DIR; $l.IconLocation = "$env:ICON,0"; $l.WindowStyle = 7; $l.Description = 'Free Games Album'; $l.Save()`,
  { FILE: file, ARGS: args, DIR: ROOT, ICON: path.join(ROOT, 'assets', 'app.ico') });
}
