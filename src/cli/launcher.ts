import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { CACHE, CLASS, Value, conf } from "../core/config";
import { WIN } from "../core/platform";
import { Compositor, compositor, fontSize, monitor } from "../core/system";
import { has, json, quote, sleep } from "../core/util";
import { startWindows, windowsRunning, windowsStop } from "./windows";

const SELF = fs.realpathSync(process.argv[1]);
const ME = `${quote(process.execPath)} ${quote(SELF)}`;

export function running(): boolean {
  if (WIN) return windowsRunning();
  return spawnSync("pgrep", ["-f", `kitty --class ${CLASS}`], { stdio: "ignore" }).status === 0;
}

export function stop(): void {
  if (WIN) {
    windowsStop();
    return;
  }
  spawnSync("pkill", ["-f", `kitty --class ${CLASS}`], { stdio: "ignore" });
}

export function wantsFloat(o: Record<string, Value>, kind: Compositor): boolean {
  if (o.window_mode === "float") return true;
  if (o.window_mode === "tiled") return false;
  return kind === "hyprland" || kind === "sway";
}

function hyprctl(args: string[]): boolean {
  const r = spawnSync("hyprctl", ["keyword", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  return r.status === 0 && r.stdout.trim() === "ok";
}

function hyprland(w: number, h: number): void {
  const old = [`float`, `size ${w} ${h}`, `center`].map((r) => `${r}, class:^(${CLASS})$`);
  if (hyprctl(["windowrulev2", old[0]])) {
    for (const rule of old.slice(1)) hyprctl(["windowrulev2", rule]);
    return;
  }
  for (const rule of ["float on", `size ${w} ${h}`, "center on"]) {
    hyprctl(["windowrule", `${rule}, match:class ^(${CLASS})$`]);
  }
}

function sway(w: number, h: number): void {
  const rule = `for_window [app_id="${CLASS}"] floating enable, resize set width ${w} px height ${h} px, move position center`;
  spawnSync("swaymsg", [rule], { stdio: "ignore" });
}

function niriAction(action: string[]): void {
  spawnSync("niri", ["msg", "action", ...action], { stdio: "ignore" });
}

async function niri(w: number, h: number, floating: boolean): Promise<void> {
  if (!floating) return;
  for (let i = 0; i < 24; i++) {
    const list = json("niri", ["msg", "--json", "windows"]);
    const win = Array.isArray(list) ? list.find((x) => x.app_id === CLASS) : null;
    if (win) {
      const id = String(win.id);
      niriAction(["move-window-to-floating", "--id", id]);
      niriAction(["set-window-width", "--id", id, String(w)]);
      niriAction(["set-window-height", "--id", id, String(h)]);
      niriAction(["center-window", "--id", id]);
      return;
    }
    await sleep(150);
  }
}

export async function start(): Promise<void> {
  if (WIN) return startWindows();
  if (!has("kitty")) {
    console.error("missing tool: kitty (Arch: sudo pacman -S kitty)");
    process.exit(1);
  }
  for (const tool of ["playerctl", "cava", "fastfetch"]) {
    if (!has(tool)) console.error(`warning: ${tool} is not installed, its pane will stay empty`);
  }
  stop();
  await sleep(300);
  fs.mkdirSync(CACHE, { recursive: true });
  const o = conf();
  const kind = compositor();
  const screen = monitor();
  const floating = wantsFloat(o, kind);
  const percent = Number(o.window_size) / 100;
  const w = Math.round(screen.width * percent);
  const h = Math.round(screen.height * percent);
  if (floating && kind === "hyprland") hyprland(w, h);
  if (floating && kind === "sway") sway(w, h);
  const file = path.join(CACHE, "session.conf");
  const steps = [
    "layout splits",
    `launch --var pane=info ${ME} pane info`,
    `launch --var pane=lyrics --location=vsplit --bias=54 ${ME} pane lyrics`,
    "focus_matching_window var:pane=info",
    `launch --var pane=clock --location=hsplit --bias=55 ${ME} pane clock`,
    `launch --location=vsplit --bias=50 ${ME} pane bubbles`,
    "focus_matching_window var:pane=lyrics",
    `launch --location=hsplit --bias=52 ${ME} pane cava`,
  ];
  fs.writeFileSync(file, steps.join("\n") + "\n");
  const args = ["-f", "kitty", "--class", CLASS, "--session", file];
  const settings = [
    `font_size=${fontSize(o, screen)}`,
    "enabled_layouts=splits",
    "window_margin_width=3",
    "window_border_width=1pt",
    "active_border_color=#2a3140",
    "inactive_border_color=#2a3140",
    "inactive_text_alpha=1",
    "mouse_hide_wait=0.01 60 1000 no",
    "cursor_trail=0",
    "confirm_os_window_close=0",
    "remember_window_size=no",
  ];
  if (floating) settings.push(`initial_window_width=${w}`, `initial_window_height=${h}`);
  for (const s of settings) args.push("-o", s);
  const res = spawnSync("setsid", args, { stdio: "ignore" });
  if (res.error || res.status !== 0) {
    console.error("could not start kitty");
    process.exit(1);
  }
  if (kind === "niri") await niri(w, h, floating);
  console.log(`aurix started on ${kind}`);
}
