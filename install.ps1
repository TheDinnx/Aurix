$ErrorActionPreference = 'Stop'

$owner = 'TheDinnx'
$name = 'Aurix'
$root = Join-Path $env:LOCALAPPDATA 'aurix'
$bin = Join-Path $root 'bin'
$app = Join-Path $root 'app'
$kittyUrl = 'https://github.com/ecstra/win-kitty/releases/download/v0.51.1-win.1/kitty-setup.exe'

function Say($text) {
  Write-Host "==> $text" -ForegroundColor Cyan
}

function Warn($text) {
  Write-Host "==> $text" -ForegroundColor Yellow
}

function Has($command) {
  return [bool](Get-Command $command -ErrorAction SilentlyContinue)
}

function Refresh {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$machine;$user"
}

function Run($file, $arguments) {
  & $file @arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$file failed with exit code $LASTEXITCODE"
  }
}

function Ensure($command, $id) {
  if (Has $command) {
    return
  }
  if (-not (Has 'winget')) {
    throw "$command is missing and winget is not available, install $id by hand"
  }
  Say "installing $id"
  Run 'winget' @('install', '--id', $id, '-e', '--accept-package-agreements', '--accept-source-agreements')
  Refresh
}

function NodeOk {
  if (-not (Has 'node')) {
    return $false
  }
  $major = [int]((node -v).TrimStart('v').Split('.')[0])
  return $major -ge 20
}

function FindKitty {
  if ($env:AURIX_KITTY -and (Test-Path $env:AURIX_KITTY)) {
    return $env:AURIX_KITTY
  }
  $cmd = Get-Command 'kitty.exe' -ErrorAction SilentlyContinue
  if ($cmd) {
    return $cmd.Source
  }
  $keys = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  foreach ($key in $keys) {
    foreach ($item in (Get-ItemProperty $key -ErrorAction SilentlyContinue)) {
      if ($item.DisplayName -like '*kitty*' -and $item.InstallLocation -and (Test-Path $item.InstallLocation)) {
        $hit = Get-ChildItem -Path $item.InstallLocation -Filter 'kitty.exe' -Recurse -Depth 2 -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($hit) {
          return $hit.FullName
        }
      }
    }
  }
  $places = @(
    (Join-Path $env:ProgramFiles 'kitty\kitty.exe'),
    (Join-Path $env:ProgramFiles 'win-kitty\kitty.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\kitty\kitty.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\win-kitty\kitty.exe'),
    (Join-Path $env:USERPROFILE 'scoop\apps\kitty\current\kitty.exe')
  )
  foreach ($place in $places) {
    if (Test-Path $place) {
      return $place
    }
  }
  return $null
}

function FindSetup {
  $dirs = @($env:AURIX_KITTY_SETUP_DIR, $PSScriptRoot, (Get-Location).Path, (Join-Path $env:USERPROFILE 'Downloads'), (Join-Path $env:USERPROFILE 'Desktop'))
  foreach ($dir in $dirs) {
    if ($dir) {
      $file = Join-Path $dir 'kitty-setup.exe'
      if (Test-Path $file) {
        return $file
      }
    }
  }
  return $null
}

if (-not (NodeOk)) {
  if (-not (Has 'winget')) {
    throw 'node 20 or newer is required and winget is not available'
  }
  Say 'installing Node.js'
  Run 'winget' @('install', '--id', 'OpenJS.NodeJS.LTS', '-e', '--accept-package-agreements', '--accept-source-agreements')
  Refresh
}

Ensure 'fastfetch' 'Fastfetch-cli.Fastfetch'

try {
  Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force
}
catch {
  Warn 'could not relax the PowerShell execution policy'
}

if (Has 'winget') {
  try {
    & winget install --id DEVCOM.JetBrainsMonoNerdFont -e --silent --accept-package-agreements --accept-source-agreements | Out-Null
  }
  catch {
    Warn 'could not install JetBrainsMono Nerd Font'
  }
}

$kitty = FindKitty
if (-not $kitty) {
  $setup = FindSetup
  if (-not $setup) {
    $setup = Join-Path ([IO.Path]::GetTempPath()) 'kitty-setup.exe'
    Say 'downloading kitty'
    Invoke-WebRequest -UseBasicParsing -Uri $kittyUrl -OutFile $setup
  }
  if ($setup) {
    Say "installing kitty from $setup"
    Start-Process -FilePath $setup -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/SP-' -Wait
    Refresh
    $kitty = FindKitty
  }
}

if ($kitty) {
  Say "kitty found at $kitty"
  [Environment]::SetEnvironmentVariable('AURIX_KITTY', $kitty, 'User')
  $env:AURIX_KITTY = $kitty
}
else {
  Warn 'kitty was not found, put kitty-setup.exe in Downloads or next to this script and run the installer again'
}

function InstallConpty($kittyPath) {
  $dir = Split-Path $kittyPath
  if ((Test-Path (Join-Path $dir 'conpty.dll')) -and (Test-Path (Join-Path $dir 'OpenConsole.exe'))) {
    return
  }
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('conpty-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    $zip = Join-Path $tmp 'conpty.zip'
    Invoke-WebRequest -UseBasicParsing -Uri 'https://www.nuget.org/api/v2/package/Microsoft.Windows.Console.ConPTY/1.22.250204002' -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp 'pkg') -Force
    $arch = 'x64'
    if (-not [Environment]::Is64BitOperatingSystem) {
      $arch = 'x86'
    }
    $dll = Get-ChildItem -Path $tmp -Recurse -Filter 'conpty.dll' | Where-Object { $_.FullName -match $arch } | Select-Object -First 1
    $console = Get-ChildItem -Path $tmp -Recurse -Filter 'OpenConsole.exe' | Where-Object { $_.FullName -match $arch } | Select-Object -First 1
    if ($dll -and $console) {
      Copy-Item -Path $dll.FullName -Destination $dir -Force
      Copy-Item -Path $console.FullName -Destination $dir -Force
      Say 'installed a recent ConPTY next to kitty so images display'
    }
    else {
      Warn 'the ConPTY package did not contain the expected files'
    }
  }
  catch {
    Warn 'could not install ConPTY next to kitty, close kitty and run the installer again, or run it as administrator'
  }
  finally {
    Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}

if ($kitty) {
  InstallConpty $kitty
}

$work = Join-Path ([IO.Path]::GetTempPath()) ('aurix-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null

try {
  Say 'downloading aurix'
  $zip = Join-Path $work 'aurix.zip'
  Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$owner/$name/archive/refs/heads/main.zip" -OutFile $zip
  Expand-Archive -Path $zip -DestinationPath $work -Force
  $src = Get-ChildItem -Path $work -Directory | Select-Object -First 1

  Say 'building aurix'
  Push-Location $src.FullName
  try {
    Run 'npm.cmd' @('install', '--silent', '--no-audit', '--no-fund')
    Run 'npm.cmd' @('run', '--silent', 'build')
  }
  finally {
    Pop-Location
  }

  New-Item -ItemType Directory -Path $bin -Force | Out-Null
  New-Item -ItemType Directory -Path $app -Force | Out-Null
  Copy-Item -Path (Join-Path $src.FullName 'dist\aurix.js') -Destination (Join-Path $app 'aurix.js') -Force
  Remove-Item -Path (Join-Path $bin 'aurix.js') -Force -ErrorAction SilentlyContinue
  Set-Content -Path (Join-Path $bin 'aurix.cmd') -Value "@echo off`r`nchcp 65001 >nul`r`nnode `"%~dp0..\app\aurix.js`" %*" -Encoding ASCII
  Remove-Item -Path (Join-Path $bin 'aurix.ps1') -Force -ErrorAction SilentlyContinue

  $userPath = [string][Environment]::GetEnvironmentVariable('Path', 'User')
  if (($userPath -split ';') -notcontains $bin) {
    [Environment]::SetEnvironmentVariable('Path', ($userPath.TrimEnd(';') + ';' + $bin), 'User')
    Say 'open a new terminal so the PATH change applies'
  }
}
finally {
  Remove-Item -Path $work -Recurse -Force -ErrorAction SilentlyContinue
}

Say 'done, run: aurix settings'
