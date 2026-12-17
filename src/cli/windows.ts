import { release as osRelease } from "node:os";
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

export function windowsBuild(): number {
  const match = osRelease().match(/^10\.0\.(\d+)/);
  return match ? Number(match[1]) : 0;
}

function nerdFont(): string | null {
  const dirs = [path.join(process.env.WINDIR ?? "C:\\Windows", "Fonts")];
  if (process.env.LOCALAPPDATA) {
    dirs.push(path.join(process.env.LOCALAPPDATA, "Microsoft", "Windows", "Fonts"));
  }
  const wanted: [RegExp, string][] = [
    [/^JetBrainsMonoNerdFontMono-Regular\.(ttf|otf)$/i, "JetBrainsMono Nerd Font Mono"],
    [/^JetBrainsMonoNerdFont-Regular\.(ttf|otf)$/i, "JetBrainsMono Nerd Font"],
  ];
  for (const [pattern, family] of wanted) {
    for (const dir of dirs) {
      let names: string[] = [];
      try {
        names = fs.readdirSync(dir);
      } catch {
        continue;
      }
      if (names.some((name) => pattern.test(name))) return family;
    }
  }
  return null;
}

function kittyDefaults(): string[] {
  const lines = [
    "background_opacity 0.8",
    "dynamic_background_opacity yes",
    "background #0b0e10",
    "foreground #d3dde0",
    "hide_window_decorations no",
    "window_padding_width 10",
    "window_margin_width 0",
    "window_border_width 1pt",
    "draw_minimal_borders yes",
    "active_border_color #5a6a68",
    "inactive_border_color #2f3938",
    "tab_bar_style hidden",
    "bold_font auto",
    "italic_font auto",
    "bold_italic_font auto",
    "disable_ligatures cursor",
    "cursor_shape beam",
    "cursor_beam_thickness 1.5",
    "cursor_blink_interval 0",
    "cursor_stop_blinking_after 0",
    "shell_integration no-cursor",
    "focus_follows_mouse no",
    "confirm_os_window_close 0",
    "enable_audio_bell no",
    "remember_window_size no",
    "allow_remote_control no",
  ];
  const family = nerdFont();
  lines.push(`font_family ${family ?? "Consolas"}`);
  if (windowsBuild() < 22000) {
    lines.push("background_blur 0");
    if (process.env.AURIX_TRANSPARENT !== "1") {
      const solid = lines.findIndex((line) => line.startsWith("background_opacity"));
      if (solid !== -1) lines[solid] = "background_opacity 1";
      const dynamic = lines.indexOf("dynamic_background_opacity yes");
      if (dynamic !== -1) lines[dynamic] = "dynamic_background_opacity no";
    }
  }
  return lines;
}

function kittyConfigArgs(): string[] {
  const defaults = path.join(CACHE, "kitty-defaults.conf");
  fs.writeFileSync(defaults, kittyDefaults().join("\n") + "\n");
  const args = ["--config", defaults];
  const candidates = [
    process.env.APPDATA && path.join(process.env.APPDATA, "kitty", "kitty.conf"),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "kitty", "kitty.conf"),
    path.join(HOME, ".config", "kitty", "kitty.conf"),
  ].filter((file): file is string => Boolean(file));
  const user = candidates.find((file) => fs.existsSync(file));
  if (user) args.push("--config", user);
  return args;
}

function launchArgs(_o: Record<string, Value>): string[] {
  return process.argv.includes("--fullscreen") ? ["--start-as=fullscreen"] : [];
}

function wantsClose(o: Record<string, Value>): boolean {
  if (process.argv.includes("--keep")) return false;
  return String(o.close_terminal ?? "on") !== "off";
}

function closeLauncher(): void {
  const script =
    "$id = " +
    process.ppid +
    "; $chain = @(); while ($id) { $p = Get-CimInstance Win32_Process -Filter \"ProcessId=$id\"; if (-not $p) { break }; if (@('cmd.exe','powershell.exe','pwsh.exe') -notcontains $p.Name) { break }; $chain += $p.ProcessId; $id = $p.ParentProcessId }; $chain | ForEach-Object { $_ }";
  const pids = capture("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], 15000)
    .split(/\r?\n/)
    .map((line) => Number(line.trim()))
    .filter((pid) => pid > 0);
  const top = pids[pids.length - 1];
  if (top) spawnSync("taskkill", ["/PID", String(top), "/F"], { stdio: "ignore" });
}

const BYPASS_SOURCE = String.raw`(function () {
  var log = function (text) {
    if (process.env.AURIX_BYPASS_LOG !== "1") return;
    try {
      var fs = require("node:fs");
      var path = require("node:path");
      var file = path.join(process.env.LOCALAPPDATA || ".", "aurix", "cache", "bypass.log");
      fs.appendFileSync(file, new Date().toISOString() + " " + text + "\n");
    } catch (error) {}
  };
  if (process.platform !== "win32") return;
  var pid = process.env.KITTY_PID;
  var wid = Number(process.env.KITTY_WINDOW_ID);
  if (!pid || !wid || process.env.AURIX_NO_BYPASS === "1") return;
  if (!process.stdout.isTTY || !process.stdin.isTTY) {
    log("not a tty");
    return;
  }
  var net = require("node:net");
  var raw = process.stdout.write.bind(process.stdout);
  var queue = [];
  var sink = null;
  var ready = false;
  function deliver(data) {
    if (sink) sink.write(data);
    else raw(data);
  }
  process.stdout.write = function (chunk, encoding, callback) {
    if (typeof encoding === "function") {
      callback = encoding;
      encoding = undefined;
    }
    var data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding || "utf8");
    if (ready) deliver(data);
    else queue.push(data);
    if (typeof callback === "function") process.nextTick(callback);
    return true;
  };
  function open(order) {
    return new Promise(function (resolve) {
      var socket = net.connect("\\\\.\\pipe\\kitty-gfx-" + pid);
      var header = Buffer.alloc(8);
      if (order === "le") header.writeBigUInt64LE(BigInt(wid));
      else header.writeBigUInt64BE(BigInt(wid));
      socket.on("error", function () {
        if (sink === socket) sink = null;
        resolve(null);
      });
      socket.once("connect", function () {
        socket.write(header);
        resolve(socket);
      });
    });
  }
  function probe(socket) {
    return new Promise(function (resolve) {
      var finished = false;
      var timer;
      function done(ok) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        process.stdin.removeListener("data", onData);
        resolve(ok);
      }
      function onData(buffer) {
        if (buffer.toString("latin1").indexOf("[0n") !== -1) done(true);
      }
      timer = setTimeout(function () {
        done(false);
      }, 600);
      process.stdin.on("data", onData);
      socket.write("\x1b[5n");
    });
  }
  async function start() {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    var chosen = null;
    var orders = ["le", "be"];
    for (var i = 0; i < orders.length && !chosen; i += 1) {
      var socket = await open(orders[i]);
      if (!socket) {
        log(orders[i] + " connect failed");
        continue;
      }
      if (await probe(socket)) {
        chosen = socket;
        log(orders[i] + " ok");
      } else {
        log(orders[i] + " no reply");
        socket.destroy();
      }
    }
    process.stdin.setRawMode(false);
    process.stdin.pause();
    if (!chosen) log("falling back to stdout");
    sink = chosen;
    ready = true;
    queue.splice(0).forEach(deliver);
  }
  start().catch(function (error) {
    log("error " + error.message);
    sink = null;
    ready = true;
    queue.splice(0).forEach(deliver);
  });
})();
`;

function bypassPreload(): string | null {
  if (process.env.AURIX_NO_BYPASS === "1") return null;
  const file = path.join(CACHE, "aurix-bypass.cjs");
  fs.writeFileSync(file, BYPASS_SOURCE);
  return file;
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
  const preload = bypassPreload();
  const me = `${slash(process.execPath)}${preload ? ` --require ${slash(preload)}` : ""} ${slash(SELF)}`;
  fs.writeFileSync(file, sessionSteps(o, me, false).join("\n") + "\n");
  const args = [...kittyConfigArgs(), ...launchArgs(o), "--session", file];
  for (const s of kittySettings(size, true, width, height)) args.push("-o", s);
  if (windowsBuild() < 22000 && process.env.AURIX_TRANSPARENT !== "1") {
    args.push("-o", "background_opacity=1", "-o", "background_blur=0", "-o", "dynamic_background_opacity=no");
  }
  args.push("-o", "hide_window_decorations=no");
  args.push("-o", "focus_follows_mouse=no", "-o", "cursor_blink_interval=0");
  const started = await launch(chosen.exe, args);
  if (!started) {
    console.error(`could not start ${chosen.kind}`);
    process.exit(1);
  }
  console.log(`aurix started on windows with ${chosen.kind}`);
  if (wantsClose(o)) closeLauncher();
}
