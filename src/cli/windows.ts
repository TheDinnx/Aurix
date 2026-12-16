import * as fs from "node:fs";
import * as path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { CACHE, Value, conf } from "../core/config";
import { fontSize, monitor } from "../core/system";
import { capture, sleep, which } from "../core/util";

const CONFIG = "aurix-wezterm.lua";
const SELF = fs.realpathSync(process.argv[1]);

function lua(text: string): string {
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function command(pane: string): string {
  return `{ ${[process.execPath, SELF, "pane", pane].map(lua).join(", ")} }`;
}

export function weztermGui(): string | null {
  const direct = which("wezterm-gui");
  if (direct) return direct;
  const cli = which("wezterm");
  if (cli) {
    const sibling = path.join(path.dirname(cli), "wezterm-gui.exe");
    if (fs.existsSync(sibling)) return sibling;
  }
  const local = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Programs") : "";
  for (const root of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], local]) {
    if (!root) continue;
    const candidate = path.join(root, "WezTerm", "wezterm-gui.exe");
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function weztermConfig(size: number, width: number, height: number, maximize: boolean): string {
  const em = (size * 96) / 72;
  const cols = Math.max(Math.floor(width / (em * 0.6)), 60);
  const rows = Math.max(Math.floor(height / (em * 1.3)), 20);
  const lines = [
    "local wezterm = require 'wezterm'",
    "local mux = wezterm.mux",
    "",
    "wezterm.on('gui-startup', function()",
    `  local tab, info, window = mux.spawn_window { args = ${command("info")} }`,
    `  info:split { direction = 'Right', size = 0.54, args = ${command("lyrics")} }`,
    `  local clock = info:split { direction = 'Bottom', size = 0.55, args = ${command("clock")} }`,
    `  clock:split { direction = 'Right', size = 0.5, args = ${command("bubbles")} }`,
  ];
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
    "  window_padding = { left = 6, right = 6, top = 6, bottom = 6 },",
    `  font_size = ${size},`,
    `  initial_cols = ${cols},`,
    `  initial_rows = ${rows},`,
    "}",
  );
  return lines.join("\n") + "\n";
}

function matching(): number[] {
  const script =
    "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'wezterm*' -and $_.CommandLine -like '*" +
    CONFIG +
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

export async function startWindows(): Promise<void> {
  const gui = weztermGui();
  if (!gui) {
    console.error("missing tool: wezterm (winget install --id wez.wezterm -e)");
    process.exit(1);
  }
  if (!which("fastfetch")) console.error("warning: fastfetch is not installed, its pane will stay empty");
  windowsStop();
  await sleep(500);
  fs.mkdirSync(CACHE, { recursive: true });
  const o: Record<string, Value> = conf();
  const screen = monitor();
  const percent = Number(o.window_size) / 100;
  const file = path.join(CACHE, CONFIG);
  fs.writeFileSync(
    file,
    weztermConfig(
      fontSize(o, screen),
      Math.round(screen.width * percent),
      Math.round(screen.height * percent),
      percent >= 1,
    ),
  );
  const child = spawn(gui, ["--config-file", file, "start", "--always-new-process"], {
    detached: true,
    stdio: "ignore",
  });
  child.on("error", () => undefined);
  child.unref();
  await sleep(400);
  if (!child.pid) {
    console.error("could not start wezterm");
    process.exit(1);
  }
  console.log("aurix started on windows");
}
