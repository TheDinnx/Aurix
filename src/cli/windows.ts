import * as fs from "node:fs";
import * as path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { CACHE, CLASS, HOME, Value, conf } from "../core/config";
import { fontSize, monitor } from "../core/system";
import { capture, sleep, which } from "../core/util";
import { KittyConf, kittyConf, weztermPadding, weztermStyle } from "./kittyconf";
import { kittySettings, sessionSteps } from "./session";

const WEZTERM_FILE = "aurix-wezterm.lua";
const SESSION_FILE = "aurix-session.conf";
const SELF = fs.realpathSync(process.argv[1]);

export type Backend = { kind: "kitty" | "wezterm"; exe: string };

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

export function weztermGui(): string | null {
  const direct = which("wezterm-gui");
  if (direct) return direct;
  const cli = which("wezterm");
  if (cli) {
    const sibling = path.join(path.dirname(cli), "wezterm-gui.exe");
    if (fs.existsSync(sibling)) return sibling;
  }
  for (const root of programs()) {
    const candidate = path.join(root, "WezTerm", "wezterm-gui.exe");
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function backend(o: Record<string, Value>): Backend | null {
  const want = String(o.windows_terminal ?? "auto");
  const kitty = want === "wezterm" ? null : kittyBinary();
  if (kitty) return { kind: "kitty", exe: kitty };
  if (want === "kitty") return null;
  const wez = weztermGui();
  return wez ? { kind: "wezterm", exe: wez } : null;
}

export function weztermConfig(
  size: number,
  width: number,
  height: number,
  maximize: boolean,
  shell: boolean,
  conf: KittyConf,
): string {
  const em = (size * 96) / 72;
  const cols = Math.max(Math.floor(width / (em * 0.6)), 60);
  const rows = Math.max(Math.floor(height / (em * 1.3)), 20);
  const pad = weztermPadding(conf);
  const lines = [
    "local wezterm = require 'wezterm'",
    "local mux = wezterm.mux",
    "",
    "wezterm.on('gui-startup', function()",
    `  local tab, info, window = mux.spawn_window { args = ${command("info")} }`,
    `  local lyrics = info:split { direction = 'Right', size = 0.54, args = ${command("lyrics")} }`,
    `  local clock = info:split { direction = 'Bottom', size = 0.55, args = ${command("clock")} }`,
    `  clock:split { direction = 'Right', size = 0.5, args = ${command("bubbles")} }`,
  ];
  if (shell) {
    lines.push("  local shell = lyrics:split { direction = 'Bottom', size = 0.35 }", "  shell:activate()");
  }
  if (maximize) {
    lines.push(
      "  local ok, gui = pcall(function() return window:gui_window() end)",
      "  if ok and gui then gui:maximize() end",
    );
  }
  lines.push(
    "end)",
    "",
    "return {",
    "  enable_kitty_graphics = true,",
    "  enable_tab_bar = false,",
    "  check_for_updates = false,",
    "  automatically_reload_config = false,",
    "  window_close_confirmation = 'NeverPrompt',",
    "  exit_behavior = 'Close',",
    `  window_padding = { left = ${pad}, right = ${pad}, top = ${pad}, bottom = ${pad} },`,
    `  font_size = ${size},`,
    `  initial_cols = ${cols},`,
    `  initial_rows = ${rows},`,
    ...weztermStyle(conf),
    "}",
  );
  return lines.join("\n") + "\n";
}

function matching(): number[] {
  const script =
    "Get-CimInstance Win32_Process | Where-Object { ($_.Name -like 'wezterm*' -or $_.Name -like 'kitty*') -and ($_.CommandLine -like '*" +
    WEZTERM_FILE +
    "*' -or $_.CommandLine -like '*" +
    SESSION_FILE +
    "*') } | ForEach-Object { $_.ProcessId }";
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
      o.windows_terminal === "kitty"
        ? "missing tool: a native kitty for Windows, set Windows terminal to auto to use WezTerm"
        : "missing tool: kitty or wezterm (winget install --id wez.wezterm -e)",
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
  let started: boolean;
  if (chosen.kind === "kitty") {
    const file = path.join(CACHE, SESSION_FILE);
    const me = `${slash(process.execPath)} ${slash(SELF)}`;
    fs.writeFileSync(file, sessionSteps(o, me, slash(HOME), false).join("\n") + "\n");
    const args = ["--session", file];
    for (const s of kittySettings(size, true, width, height)) args.push("-o", s);
    started = await launch(chosen.exe, args);
  } else {
    const file = path.join(CACHE, WEZTERM_FILE);
    fs.writeFileSync(
      file,
      weztermConfig(size, width, height, percent >= 1, o.shell_pane === "on", kittyConf()),
    );
    started = await launch(chosen.exe, ["--config-file", file, "start", "--always-new-process"]);
  }
  if (!started) {
    console.error(`could not start ${chosen.kind}`);
    process.exit(1);
  }
  console.log(`aurix started on windows with ${chosen.kind}`);
}
