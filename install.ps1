$ErrorActionPreference = 'Stop'

$owner = 'TheDinnx'
$name = 'Aurix'
$root = Join-Path $env:LOCALAPPDATA 'aurix'
$bin = Join-Path $root 'bin'

function Say($text) {
  Write-Host "==> $text" -ForegroundColor Cyan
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

if (-not (NodeOk)) {
  if (-not (Has 'winget')) {
    throw 'node 20 or newer is required and winget is not available'
  }
  Say 'installing Node.js'
  Run 'winget' @('install', '--id', 'OpenJS.NodeJS.LTS', '-e', '--accept-package-agreements', '--accept-source-agreements')
  Refresh
}

if (-not (Has 'kitty') -and -not (Has 'wezterm') -and -not (Has 'wezterm-gui')) {
  Ensure 'wezterm' 'wez.wezterm'
}
Ensure 'fastfetch' 'Fastfetch-cli.Fastfetch'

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
  Copy-Item -Path (Join-Path $src.FullName 'dist\aurix.js') -Destination (Join-Path $bin 'aurix.js') -Force
  Set-Content -Path (Join-Path $bin 'aurix.cmd') -Value "@echo off`r`nnode `"%~dp0aurix.js`" %*" -Encoding ASCII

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
