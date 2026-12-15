export type Value = string | number | boolean;

interface Base {
  key: string;
  label: string;
  group?: string;
}

export interface BoolField extends Base {
  kind: "bool";
  def: boolean;
}

export interface NumberField extends Base {
  kind: "number";
  def: number;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export interface TextField extends Base {
  kind: "text";
  def: string;
}

export interface ColorField extends Base {
  kind: "color";
  def: string;
}

export interface ChoiceField extends Base {
  kind: "choice";
  def: string;
  options: readonly string[];
}

export type Field = BoolField | NumberField | TextField | ColorField | ChoiceField;

export interface Category {
  id: string;
  title: string;
  fields: Field[];
}

const bool = (key: string, label: string, def: boolean, group?: string): BoolField => ({
  kind: "bool",
  key,
  label,
  def,
  group,
});

const num = (
  key: string,
  label: string,
  def: number,
  min: number,
  max: number,
  step: number,
  unit: string,
  group?: string,
): NumberField => ({ kind: "number", key, label, def, min, max, step, unit, group });

const text = (key: string, label: string, def: string, group?: string): TextField => ({
  kind: "text",
  key,
  label,
  def,
  group,
});

const color = (key: string, label: string, def: string, group?: string): ColorField => ({
  kind: "color",
  key,
  label,
  def,
  group,
});

const choice = (
  key: string,
  label: string,
  def: string,
  options: readonly string[],
  group?: string,
): ChoiceField => ({
  kind: "choice",
  key,
  label,
  def,
  options,
  group,
});

const windowFields = (pane: string, g: [number, number, number, number]): Field[] => [
  bool(`${pane}.enabled`, "Enabled", true, "Window"),
  num(`${pane}.x`, "Left", g[0], 0, 100, 1, "%", "Window"),
  num(`${pane}.y`, "Top", g[1], 0, 100, 1, "%", "Window"),
  num(`${pane}.w`, "Width", g[2], 5, 100, 1, "%", "Window"),
  num(`${pane}.h`, "Height", g[3], 5, 100, 1, "%", "Window"),
];

export const categories: Category[] = [
  {
    id: "theme",
    title: "Theme",
    fields: [
      color("theme.accent", "Accent color", "#89b4fa"),
      color("theme.accent2", "Secondary accent", "#cba6f7"),
      color("theme.text", "Text color", "#cdd6f4"),
      color("theme.dim", "Dim color", "#6c7086"),
    ],
  },
  {
    id: "layout",
    title: "Layout",
    fields: [
      choice("layout.mode", "Window mode", "float", ["float", "tiled"]),
      text("layout.monitor", "Monitor name (empty = focused)", ""),
      num("layout.workspace", "Workspace (0 = current)", 0, 0, 10, 1, ""),
      text("layout.kittyConfig", "Kitty config file", "~/.config/kitty/kitty.conf"),
      choice("layout.input", "Pane input", "display", ["display", "interactive"]),
    ],
  },
  {
    id: "controls",
    title: "Controls",
    fields: [
      num("controls.seekSeconds", "Seek step", 5, 1, 60, 1, " s"),
      num("controls.volumeStep", "Volume step", 5, 1, 25, 1, "%"),
    ],
  },
  {
    id: "music",
    title: "Music",
    fields: [text("player.name", "Player (empty = any)", "")],
  },
  {
    id: "cover",
    title: "Album Cover",
    fields: [
      ...windowFields("cover", [3, 6, 21, 38]),
      bool("cover.scaleUp", "Scale small covers up", true, "Appearance"),
      text("cover.placeholder", "Placeholder when no cover", "♪", "Appearance"),
    ],
  },
  {
    id: "clock",
    title: "Clock",
    fields: [
      ...windowFields("clock", [3, 47, 21, 24]),
      choice("clock.font", "Time font", "pixel", ["pixel", "rounded", "bold"], "Appearance"),
      color("clock.color", "Time color", "#7ee8c7", "Appearance"),
      bool("clock.gradient", "Color gradient", false, "Appearance"),
      color("clock.color2", "Gradient end color", "#89b4fa", "Appearance"),
      bool("clock.hour12", "12-hour format", false, "Time"),
      bool("clock.seconds", "Show seconds", false, "Time"),
      bool("clock.blink", "Blinking colon", true, "Time"),
      bool("clock.date", "Show date", true, "Date"),
      choice("clock.dateStyle", "Date style", "iso", ["long", "short", "iso"], "Date"),
      color("clock.dateColor", "Date color", "#aeb0bd", "Date"),
      text("clock.locale", "Date locale", "en-US", "Date"),
    ],
  },
  {
    id: "lyrics",
    title: "Lyrics",
    fields: [
      ...windowFields("lyrics", [26, 6, 44, 62]),
      choice("lyrics.align", "Alignment", "center", ["center", "left"], "Display"),
      num("lyrics.context", "Lines around current", 3, 1, 8, 1, "", "Display"),
      num("lyrics.spacing", "Blank rows between lines", 1, 0, 2, 1, "", "Display"),
      bool("lyrics.showTitle", "Show title and artist", true, "Display"),
      bool("lyrics.plainFallback", "Use unsynced lyrics when needed", true, "Display"),
      num("lyrics.offsetMs", "Timing offset", 0, -5000, 5000, 50, " ms", "Timing"),
    ],
  },
  {
    id: "cava",
    title: "Visualizer",
    fields: [
      ...windowFields("cava", [26, 71, 44, 23]),
      num("cava.framerate", "Framerate", 60, 10, 144, 5, " fps", "Appearance"),
      num("cava.bars", "Bars (0 = fill width)", 0, 0, 200, 1, "", "Appearance"),
      num("cava.barWidth", "Bar width", 2, 1, 10, 1, "", "Appearance"),
      num("cava.barSpacing", "Bar spacing", 1, 0, 5, 1, "", "Appearance"),
      bool("cava.gradient", "Color gradient", true, "Appearance"),
      num("cava.smoothing", "Smoothing", 77, 0, 100, 1, "", "Appearance"),
    ],
  },
  {
    id: "fastfetch",
    title: "Fastfetch",
    fields: [
      ...windowFields("fastfetch", [72, 6, 25, 88]),
      choice("fastfetch.logoMode", "Logo", "ascii", ["ascii", "image", "none"], "Logo"),
      text("fastfetch.image", "Image path", "", "Logo"),
      num("fastfetch.imageWidth", "Image width", 28, 4, 120, 1, " cols", "Logo"),
      num("fastfetch.imageHeight", "Image height", 14, 2, 60, 1, " rows", "Logo"),
      choice("fastfetch.logoPosition", "Logo position", "top", ["top", "left", "right"], "Logo"),
      text("fastfetch.title", "Title text", "Dinnx", "Text"),
      text("fastfetch.subtitle", "Subtitle text", "", "Text"),
      text("fastfetch.footer", "Footer text", "", "Text"),
      text("fastfetch.customLines", "Extra lines (Key:Value;Key:Value)", "", "Text"),
      text("fastfetch.separator", "Key separator", ": ", "Text"),
      text(
        "fastfetch.modules",
        "Modules (comma separated)",
        "os,host,kernel,uptime,packages,shell,wm,terminal,cpu,gpu,memory,disk,break,colors",
        "Modules",
      ),
      num("fastfetch.refresh", "Auto refresh (0 = once)", 0, 0, 3600, 5, " s", "Modules"),
    ],
  },
  {
    id: "updates",
    title: "Updates",
    fields: [
      bool("update.autoCheck", "Check for updates when settings opens", true),
      choice("update.helper", "AUR helper", "auto", ["auto", "yay", "paru"]),
    ],
  },
];
