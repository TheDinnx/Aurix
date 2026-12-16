import { conf } from "../core/config";
import { autoFont, compositor, hourCycle, monitor } from "../core/system";
import { WIN } from "../core/platform";
import { has } from "../core/util";
import { wantsFloat } from "./launcher";
import { backend, kittyBinary, weztermGui } from "./windows";

export function doctor(): void {
  const o = conf();
  const kind = compositor();
  const screen = monitor();
  const found = (tool: string): boolean =>
    tool === "wezterm"
      ? weztermGui() !== null
      : tool === "kitty"
        ? WIN
          ? kittyBinary() !== null
          : has(tool)
        : has(tool);
  const mark = (tool: string): string => `${tool} ${found(tool) ? "ok" : "missing"}`;
  console.log(`compositor  ${kind}`);
  console.log(`monitor     ${screen.width}x${screen.height} @ ${screen.scale}x`);
  console.log(`font size   ${o.font_size === "auto" ? `auto -> ${autoFont(screen)}` : o.font_size}`);
  console.log(`window      ${wantsFloat(o, kind) ? "floating" : "tiled"}, ${o.window_size}%`);
  console.log(`clock       ${o.clock_format === "auto" ? `auto -> ${hourCycle()}` : o.clock_format}`);
  const required = WIN ? ["fastfetch", "powershell"] : ["kitty", "playerctl", "cava", "fastfetch"];
  const optional = WIN ? ["ffmpeg", "magick"] : ["ffmpeg", "magick", "pango-view"];
  if (WIN) {
    console.log(
      `terminal    ${backend(o)?.kind ?? "none"} (kitty ${found("kitty") ? "ok" : "missing"}, wezterm ${found("wezterm") ? "ok" : "missing"})`,
    );
  }
  console.log(`required    ${required.map(mark).join(", ")}`);
  console.log(`optional    ${optional.map(mark).join(", ")}`);
}
