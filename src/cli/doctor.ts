import { conf } from "../core/config";
import { autoFont, compositor, hourCycle, monitor } from "../core/system";
import { has } from "../core/util";
import { wantsFloat } from "./launcher";

export function doctor(): void {
  const o = conf();
  const kind = compositor();
  const screen = monitor();
  const mark = (tool: string): string => `${tool} ${has(tool) ? "ok" : "missing"}`;
  console.log(`compositor  ${kind}`);
  console.log(`monitor     ${screen.width}x${screen.height} @ ${screen.scale}x`);
  console.log(`font size   ${o.font_size === "auto" ? `auto -> ${autoFont(screen)}` : o.font_size}`);
  console.log(`window      ${wantsFloat(o, kind) ? "floating" : "tiled"}, ${o.window_size}%`);
  console.log(`clock       ${o.clock_format === "auto" ? `auto -> ${hourCycle()}` : o.clock_format}`);
  const required = ["kitty", "playerctl", "cava", "fastfetch"];
  const optional = ["ffmpeg", "magick", "pango-view"];
  console.log(`required    ${required.map(mark).join(", ")}`);
  console.log(`optional    ${optional.map(mark).join(", ")}`);
}
