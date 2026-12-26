# Builds build\free-games-album-setup-<version>.exe. Needs Inno Setup 6.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$build = Join-Path $root 'build'
$app = Join-Path $build 'app'
$version = (Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version

$node = 'node-v24.24.0-win-x64'
$sha256 = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'

if (Test-Path $build) { Remove-Item $build -Recurse -Force }
New-Item -ItemType Directory $app | Out-Null
foreach ($item in 'src', 'assets', 'patches', 'package.json', 'LICENSE', 'README.md') { Copy-Item "$root\$item" $app -Recurse }
Set-Content "$app\installed" 'Data belongs in %LOCALAPPDATA%\Free Games Album, see src/settings.js'

$ProgressPreference = 'SilentlyContinue'
Invoke-WebRequest "https://nodejs.org/dist/$($node.Split('-')[1])/$node.zip" -OutFile "$build\node.zip" -UseBasicParsing
if ((Get-FileHash "$build\node.zip").Hash -ne $sha256) { throw 'The Node.js download does not match its checksum' }
& "$env:windir\System32\tar.exe" -xf "$build\node.zip" -C $build
if ($LASTEXITCODE) { throw 'Unpacking Node.js failed' }
Move-Item "$build\$node" "$app\node"

$source = (Get-Content "$PSScriptRoot\launcher.cs" -Raw).Replace('0.0.0.0', "$version.0")
Set-Content "$build\launcher.cs" $source -Encoding UTF8
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize /r:System.Windows.Forms.dll "/win32icon:$root\assets\app.ico" "/out:$app\Free Games Album.exe" "$build\launcher.cs"
if ($LASTEXITCODE) { throw 'Compiling the launcher failed' }

$inno = Get-ChildItem "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $inno) { throw 'Inno Setup 6 is missing: https://jrsoftware.org/isdl.php' }
& $inno.FullName /Qp "/DVersion=$version" "$PSScriptRoot\setup.iss"
if ($LASTEXITCODE) { throw 'Building the installer failed' }
$setup = Get-Item "$build\free-games-album-setup-$version.exe"
[IO.File]::WriteAllText("$setup.sha256", "$((Get-FileHash $setup).Hash.ToLower())  $($setup.Name)`n") # sha256sum needs a plain line feed
Get-Content "$setup.sha256"
