import * as fs from "node:fs";
import * as path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { CACHE, CLASS, HOME, Value, conf } from "../core/config";
import { fontSize, monitor } from "../core/system";
import { capture, sleep, which } from "../core/util";
import { KittyConf, kittyConf } from "./kittyconf";
import { kittySettings, sessionSteps } from "./session";

const SESSION_FILE = "aurix-session.conf";
const SELF = fs.realpathSync(process.argv[1]);

export type Backend = { kind: "kitty"; exe: string };

function lua(text: string): string {
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function command(pane: string): string {
  return `{ ${[process.execPath, SELF, "pane", pane].map(lua).join(", ")} }`;
}

function slash(file: string): string {
  return `"${file.replace(/\\/g, "/")}"`;
}

function programs(): string[] {
  const roots = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]];
  if (process.env.LOCALAPPDATA) roots.push(path.join(process.env.LOCALAPPDATA, "Programs"));
  return roots.filter((root): root is string => Boolean(root));
}

export function kittyBinary(): string | null {
  const forced = process.env.AURIX_KITTY;
  if (forced && fs.existsSync(forced)) return forced;
  const direct = which("kitty");
  if (direct) return direct;
  const candidates = programs().flatMap((root) => [
    path.join(root, "kitty", "kitty.exe"),
    path.join(root, "win-kitty", "kitty.exe"),
  ]);
  candidates.push(path.join(HOME, "scoop", "apps", "kitty", "current", "kitty.exe"));
  return candidates.find((file) => fs.existsSync(file)) ?? null;
}

export function backend(_o: Record<string, Value>): Backend | null {
  const kitty = kittyBinary();
  return kitty ? { kind: "kitty", exe: kitty } : null;
}

function matching(): number[] {
  const script =
    "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'kitty*' -and $_.CommandLine -like '*" +
    SESSION_FILE +
    "*' } | ForEach-Object { $_.ProcessId }";
  return capture("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], 15000)
    .split(/\r?\n/)
    .map((line) => Number(line.trim()))
    .filter((pid) => pid > 0);
}

export function windowsRunning(): boolean {
  return matching().length > 0;
}

export function windowsStop(): void {
  for (const pid of matching()) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
}

function launch(exe: string, args: string[]): Promise<boolean> {
  const child = spawn(exe, args, { detached: true, stdio: "ignore" });
  child.on("error", () => undefined);
  child.unref();
  return sleep(400).then(() => Boolean(child.pid));
}

export async function startWindows(): Promise<void> {
  const o: Record<string, Value> = conf();
  const chosen = backend(o);
  if (!chosen) {
    console.error(
      "missing tool: kitty for Windows, run install.ps1 or set AURIX_KITTY to the path of kitty.exe",
    );
    process.exit(1);
  }
  if (!which("fastfetch")) console.error("warning: fastfetch is not installed, its pane will stay empty");
  windowsStop();
  await sleep(500);
  fs.mkdirSync(CACHE, { recursive: true });
  const screen = monitor();
  const size = fontSize(o, screen);
  const percent = Number(o.window_size) / 100;
  const width = Math.round(screen.width * percent);
  const height = Math.round(screen.height * percent);
  const file = path.join(CACHE, SESSION_FILE);
  const me = `${slash(process.execPath)} ${slash(SELF)}`;
  fs.writeFileSync(file, sessionSteps(o, me, false).join("\n") + "\n");
  const args = ["--session", file];
  for (const s of kittySettings(size, true, width, height)) args.push("-o", s);
  args.push("-o", "focus_follows_mouse=no", "-o", "cursor_blink_interval=0");
  const started = await launch(chosen.exe, args);
  if (!started) {
    console.error(`could not start ${chosen.kind}`);
    process.exit(1);
  }
  console.log(`aurix started on windows with ${chosen.kind}`);
}
