import { ChildProcess, spawn } from "node:child_process";
import { now } from "./util";

export interface Track {
  artist: string;
  title: string;
  pos: number;
  length: number;
  playing: boolean;
}

const EMPTY: Track = { artist: "", title: "", pos: 0, length: 0, playing: false };

const SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' })[0]
function Await($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  $null = $task.Wait(-1)
  $task.Result
}
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$manager = Await ($managerType::RequestAsync()) $managerType
$tab = [char]9
$culture = [Globalization.CultureInfo]::InvariantCulture
while ($true) {
  $artist = ''
  $title = ''
  $position = 0.0
  $length = 0.0
  $status = 'Stopped'
  $session = $manager.GetCurrentSession()
  if ($session) {
    $props = Await ($session.TryGetMediaPropertiesAsync()) $propsType
    $timeline = $session.GetTimelineProperties()
    $status = $session.GetPlaybackInfo().PlaybackStatus.ToString()
    $artist = [string]$props.Artist
    $title = [string]$props.Title
    $position = $timeline.Position.TotalSeconds - $timeline.StartTime.TotalSeconds
    $length = $timeline.EndTime.TotalSeconds - $timeline.StartTime.TotalSeconds
    if ($status -eq 'Playing') {
      $elapsed = ([DateTimeOffset]::UtcNow - $timeline.LastUpdatedTime.ToUniversalTime()).TotalSeconds
      if ($elapsed -gt 0 -and $elapsed -lt 7200) { $position += $elapsed }
    }
  }
  $artist = $artist -replace '[\t\r\n]', ' '
  $title = $title -replace '[\t\r\n]', ' '
  $row = @($artist, $title, $position.ToString('F3', $culture), $length.ToString('F3', $culture), $status) -join $tab
  [Console]::Out.WriteLine($row)
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 250
}
`;

let child: ChildProcess | null = null;
let latest: Track = EMPTY;
let received = 0;
let launched = -Infinity;

function parse(line: string): void {
  const fields = line.replace(/\r$/, "").split("\t");
  if (fields.length !== 5) return;
  latest = {
    artist: fields[0],
    title: fields[1],
    pos: Number(fields[2]) || 0,
    length: Number(fields[3]) || 0,
    playing: fields[4] === "Playing",
  };
  received = now();
}

function begin(): void {
  launched = now();
  const encoded = Buffer.from(SCRIPT, "utf16le").toString("base64");
  const proc = spawn(
    "powershell",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
    {
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    },
  );
  child = proc;
  let pending = "";
  proc.stdout?.setEncoding("utf8");
  proc.stdout?.on("data", (chunk: string) => {
    pending += chunk;
    let at = pending.indexOf("\n");
    while (at >= 0) {
      parse(pending.slice(0, at));
      pending = pending.slice(at + 1);
      at = pending.indexOf("\n");
    }
  });
  proc.on("error", () => {
    child = null;
  });
  proc.on("close", () => {
    child = null;
    latest = EMPTY;
  });
  process.on("exit", () => proc.kill());
}

const CONTROL = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' })[0]
function Await($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  $null = $task.Wait(-1)
  $task.Result
}
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$manager = Await ($managerType::RequestAsync()) $managerType
$session = $manager.GetCurrentSession()
if ($session) {
  switch ('__ACTION__') {
    'play-pause' { $null = Await ($session.TryTogglePlayPauseAsync()) ([bool]) }
    'next' { $null = Await ($session.TrySkipNextAsync()) ([bool]) }
    'previous' { $null = Await ($session.TrySkipPreviousAsync()) ([bool]) }
  }
}
`;

export function smtcControl(action: "play-pause" | "next" | "previous"): void {
  const encoded = Buffer.from(CONTROL.replace("__ACTION__", action), "utf16le").toString("base64");
  const proc = spawn(
    "powershell",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
    {
      stdio: "ignore",
      windowsHide: true,
    },
  );
  proc.on("error", () => undefined);
}

export function smtc(): Track {
  if (!child && now() - launched > 5) begin();
  return { ...latest, pos: latest.pos + (latest.playing ? now() - received : 0) };
}
