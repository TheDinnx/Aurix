import { spawn } from "node:child_process";
import {
  altOff,
  altOn,
  bold,
  clearAll,
  fg,
  fit,
  hideCursor,
  isHex,
  makePainter,
  normalizeHex,
  reset,
  showCursor,
  size,
  width,
  wrapOff,
  wrapOn,
} from "../core/ansi";
import { getBool, getString, getValue, resetValue, setValue } from "../core/config";
import { launch, restart, stop } from "./launcher";
import { developer, legal, version } from "../core/meta";
import { configFile } from "../core/paths";
import { categories, type Field, type NumberField } from "../core/schema";
import { checkUpdate, runUpdate, type UpdateInfo } from "./updater";

type Row =
  | { kind: "gap" }
  | { kind: "title"; text: string }
  | { kind: "group"; text: string }
  | { kind: "field"; field: Field }
  | { kind: "action"; label: string; hint: string; run: () => string | Promise<string> }
  | { kind: "info"; label: string; value: () => string };

interface Editing {
  field: Field;
  buffer: string;
}

interface Context {
  getUpdate: () => UpdateInfo | null;
  setUpdate: (info: UpdateInfo) => void;
  leave: (task: () => Promise<number>) => void;
}

const stepperWidth = 16;

const keyGuide: [string, string][] = [
  ["Play / pause", "space"],
  ["Next / previous", "n  /  p"],
  ["Seek", "←  /  →"],
  ["Volume", "↑  /  ↓"],
  ["Lyrics timing", "[  /  ]"],
  ["Clock font", "f"],
  ["Refresh fastfetch", "r"],
  ["Close pane", "q"],
];

const openUrl = (url: string): void => {
  const child = spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
};

const buildRows = (ctx: Context): Row[] => {
  const rows: Row[] = [];
  const title = (text: string): void => {
    if (rows.length > 0) rows.push({ kind: "gap" });
    rows.push({ kind: "title", text });
  };

  for (const category of categories) {
    title(category.title);
    let group = "";
    for (const field of category.fields) {
      if (field.group && field.group !== group) {
        group = field.group;
        rows.push({ kind: "group", text: group });
      }
      rows.push({ kind: "field", field });
    }
    if (category.id === "controls") {
      rows.push({ kind: "group", text: "Keys in interactive mode" });
      for (const [label, keys] of keyGuide) rows.push({ kind: "info", label, value: () => keys });
    }
  }

  title("Actions");
  rows.push(
    {
      kind: "action",
      label: "Start dashboard",
      hint: "launch every enabled pane",
      run: () => {
        launch();
        return "Dashboard started";
      },
    },
    {
      kind: "action",
      label: "Restart dashboard",
      hint: "close and relaunch the panes",
      run: () => {
        restart();
        return "Dashboard restarted";
      },
    },
    {
      kind: "action",
      label: "Stop dashboard",
      hint: "close every pane",
      run: () => {
        stop();
        return "Dashboard stopped";
      },
    },
    {
      kind: "action",
      label: "Check for updates",
      hint: "compare with the latest release",
      run: async () => {
        const info = await checkUpdate();
        ctx.setUpdate(info);
        if (info.latest === null) return "Could not reach GitHub";
        return info.available
          ? `Update available: ${info.latest} (installed ${info.current})`
          : `Up to date (${info.current})`;
      },
    },
    {
      kind: "action",
      label: "Update now",
      hint: "install the newest version with your AUR helper",
      run: () => {
        ctx.leave(() => runUpdate());
        return "";
      },
    },
  );

  title("Developer");
  rows.push(
    { kind: "info", label: "Developer", value: () => developer.name },
    {
      kind: "action",
      label: "GitHub",
      hint: developer.github,
      run: () => {
        openUrl(developer.github);
        return `Opening ${developer.github}`;
      },
    },
    { kind: "info", label: "License", value: () => legal.license },
    { kind: "info", label: "Copyright", value: () => legal.copyright },
    {
      kind: "info",
      label: "Version",
      value: () => {
        const info = ctx.getUpdate();
        return info?.available && info.latest ? `${version}  →  ${info.latest}` : version;
      },
    },
  );

  return rows;
};

const clamp = (field: NumberField, value: number): number =>
  Number(Math.min(field.max, Math.max(field.min, value)).toFixed(4));

export const runSettings = (): void => {
  if (!process.stdin.isTTY) {
    process.stderr.write("settings needs an interactive terminal\n");
    process.exit(1);
  }

  let update: UpdateInfo | null = null;
  let cursor = 0;
  let scroll = 0;
  let message = "";
  let editing: Editing | null = null;
  const painter = makePainter();

  const restoreTerminal = (): void => {
    process.stdout.write(wrapOn + showCursor + altOff);
    process.stdin.setRawMode(false);
  };

  const leave = (task: () => Promise<number>): void => {
    process.stdin.removeAllListeners("data");
    process.stdin.pause();
    restoreTerminal();
    void task().then((code) => process.exit(code));
  };

  const rows = buildRows({ getUpdate: () => update, setUpdate: (info) => (update = info), leave });

  const selectable = (i: number): boolean => {
    const row = rows[i];
    return row?.kind === "field" || row?.kind === "action";
  };

  cursor = rows.findIndex((_, i) => selectable(i));

  const labelWidth =
    Math.max(
      ...rows.map((row) => {
        if (row.kind === "field") return width(row.field.label);
        if (row.kind === "action" || row.kind === "info") return width(row.label);
        return 0;
      }),
    ) + 4;

  const stepper = (plain: string, color: string, selected: boolean): string => {
    const arrow = fg(selected ? getString("theme.accent") : getString("theme.dim"));
    return `${arrow}‹${reset} ${fg(color)}${fit(plain, stepperWidth).padEnd(stepperWidth)}${reset} ${arrow}›${reset}`;
  };

  const valueText = (field: Field, selected: boolean, room: number): string => {
    const accent = getString("theme.accent");
    const text = getString("theme.text");
    const dim = getString("theme.dim");
    const value = getValue(field.key);
    switch (field.kind) {
      case "bool":
        return stepper(value === true ? "on" : "off", value === true ? accent : dim, selected);
      case "choice":
        return stepper(String(value), text, selected);
      case "number":
        return stepper(`${value}${field.unit}`, text, selected);
      case "color":
        return `${fg(String(value))}██${reset} ${fg(text)}${value}${reset}`;
      case "text":
        return value === "" ? `${fg(dim)}(empty)${reset}` : `${fg(text)}${fit(String(value), room)}${reset}`;
    }
  };

  const renderRow = (i: number, lead: string, contentWidth: number): string => {
    const row = rows[i];
    if (!row) return "";
    const accent = getString("theme.accent");
    const text = getString("theme.text");
    const dim = getString("theme.dim");
    const selected = i === cursor;
    const marker = selected ? `${fg(accent)}❯${reset}` : " ";
    const style = selected ? bold + fg(text) : fg(text);
    const room = Math.max(8, contentWidth - 6 - labelWidth);
    switch (row.kind) {
      case "gap":
        return "";
      case "title":
        return `${lead}${bold}${fg(accent)}  ▌ ${row.text}${reset}`;
      case "group":
        return `${lead}${fg(dim)}      ${row.text}${reset}`;
      case "field":
        return `${lead}  ${marker}   ${style}${row.field.label.padEnd(labelWidth)}${reset}${valueText(row.field, selected, room)}`;
      case "action":
        return `${lead}  ${marker}   ${style}${row.label.padEnd(labelWidth)}${reset}${fg(dim)}${fit(row.hint, room)}${reset}`;
      case "info":
        return `${lead}      ${fg(dim)}${row.label.padEnd(labelWidth)}${reset}${fg(text)}${row.value()}${reset}`;
    }
  };

  const hints: [string, string][] = [
    ["↑↓", "move"],
    ["←→", "change"],
    ["enter", "edit"],
    ["r", "reset"],
    ["tab", "section"],
    ["q", "quit"],
  ];

  const render = (): void => {
    const { cols, rows: height } = size();
    const accent = getString("theme.accent");
    const text = getString("theme.text");
    const dim = getString("theme.dim");
    const contentWidth = Math.min(cols, 100);
    const lead = " ".repeat(Math.floor((cols - contentWidth) / 2));
    const rule = `${lead}${fg(dim)}${"─".repeat(contentWidth)}${reset}`;
    const body = Math.max(3, height - 5);

    let anchor = cursor;
    while (anchor > 0) {
      const kind = rows[anchor - 1]?.kind;
      if (kind !== "title" && kind !== "group" && kind !== "gap") break;
      anchor--;
    }
    if (anchor < scroll) scroll = anchor;
    if (cursor >= scroll + body) scroll = cursor - body + 1;

    const heading = "Aurix settings";
    const right = update?.available && update.latest ? `update available  ${update.latest}` : configFile;
    const gapWidth = Math.max(1, contentWidth - width(heading) - width(right) - 3);
    const rightColor = update?.available ? accent : dim;

    const lines: string[] = [
      `${lead} ${bold}${fg(accent)}Aurix${reset}${fg(text)} settings${reset}${" ".repeat(gapWidth)}${fg(rightColor)}${fit(right, contentWidth - 4)}${reset}`,
      rule,
      "",
    ];
    for (let i = scroll; i < Math.min(rows.length, scroll + body); i++)
      lines.push(renderRow(i, lead, contentWidth));
    while (lines.length < height - 2) lines.push("");
    lines.push(rule);

    if (editing) {
      lines.push(
        `${lead} ${fg(accent)}${editing.field.label}${reset}  ${editing.buffer}${fg(accent)}█${reset}`,
      );
    } else if (message) {
      lines.push(`${lead} ${fg(accent)}${message}${reset}`);
    } else {
      lines.push(
        `${lead} ${hints.map(([key, label]) => `${fg(text)}${key}${fg(dim)} ${label}`).join("   ")}${reset}`,
      );
    }
    painter.paint(lines, height);
  };

  const quit = (): void => {
    restoreTerminal();
    process.exit(0);
  };

  const move = (delta: number): void => {
    const step = Math.sign(delta);
    let remaining = Math.abs(delta);
    let at = cursor;
    while (remaining > 0) {
      let next = at + step;
      while (next >= 0 && next < rows.length && !selectable(next)) next += step;
      if (next < 0 || next >= rows.length) break;
      at = next;
      remaining--;
    }
    cursor = at;
  };

  const jumpSection = (direction: number): void => {
    const titles = rows.map((row, i) => (row.kind === "title" ? i : -1)).filter((i) => i >= 0);
    const current = titles.filter((i) => i <= cursor).length - 1;
    const target = titles[(current + direction + titles.length) % titles.length];
    if (target === undefined) return;
    cursor = target;
    move(1);
  };

  const adjust = (direction: number): void => {
    const row = rows[cursor];
    if (!row || row.kind !== "field") return;
    const field = row.field;
    const value = getValue(field.key);
    if (field.kind === "bool") {
      setValue(field.key, value !== true);
    } else if (field.kind === "choice") {
      const at = field.options.indexOf(String(value));
      setValue(
        field.key,
        field.options[(at + direction + field.options.length) % field.options.length] ?? field.def,
      );
    } else if (field.kind === "number") {
      setValue(field.key, clamp(field, Number(value) + direction * field.step));
    }
  };

  const activate = (): void => {
    const row = rows[cursor];
    if (!row) return;
    if (row.kind === "action") {
      const result = row.run();
      if (typeof result === "string") {
        message = result;
        return;
      }
      message = "Working…";
      void result.then((text) => {
        message = text;
        render();
      });
      return;
    }
    if (row.kind !== "field") return;
    if (row.field.kind === "bool" || row.field.kind === "choice") {
      adjust(1);
      return;
    }
    editing = { field: row.field, buffer: String(getValue(row.field.key)) };
  };

  const commit = (): void => {
    if (!editing) return;
    const { field, buffer } = editing;
    const trimmed = buffer.trim();
    editing = null;
    if (field.kind === "number") {
      const parsed = Number(trimmed);
      if (trimmed === "" || !Number.isFinite(parsed)) {
        message = "That is not a number";
        return;
      }
      setValue(field.key, clamp(field, parsed));
    } else if (field.kind === "color") {
      if (!isHex(trimmed)) {
        message = "Use a hex color like #89b4fa";
        return;
      }
      setValue(field.key, normalizeHex(trimmed));
    } else {
      setValue(field.key, buffer);
    }
  };

  const editKey = (key: string): void => {
    if (!editing) return;
    if (key === "\r" || key === "\n") return commit();
    if (key === "\u001b") {
      editing = null;
      return;
    }
    if (key === "\u007f" || key === "\b") {
      editing.buffer = [...editing.buffer].slice(0, -1).join("");
      return;
    }
    if (key === "\u0015") {
      editing.buffer = "";
      return;
    }
    editing.buffer += key.replace(/\u001b\[[0-9;]*[A-Za-z~]/g, "").replace(/[\u0000-\u001f\u007f]/g, "");
  };

  const onKey = (key: string): void => {
    message = "";
    if (editing) return editKey(key);
    switch (key) {
      case "\u0003":
      case "q":
      case "\u001b":
        return quit();
      case "\u001b[A":
      case "k":
        return move(-1);
      case "\u001b[B":
      case "j":
        return move(1);
      case "\u001b[D":
      case "h":
        return adjust(-1);
      case "\u001b[C":
      case "l":
        return adjust(1);
      case "\r":
      case "\n":
      case " ":
        return activate();
      case "r": {
        const row = rows[cursor];
        if (row?.kind === "field") {
          resetValue(row.field.key);
          message = "Reset to default";
        }
        return;
      }
      case "\t":
        return jumpSection(1);
      case "\u001b[Z":
        return jumpSection(-1);
      case "\u001b[5~":
        return move(-8);
      case "\u001b[6~":
        return move(8);
      case "g":
        cursor = rows.findIndex((_, i) => selectable(i));
        return;
      case "G":
        cursor =
          rows
            .map((_, i) => i)
            .filter(selectable)
            .pop() ?? cursor;
        return;
    }
  };

  process.stdout.write(altOn + hideCursor + wrapOff + clearAll);
  process.stdin.setRawMode(true);
  process.stdin.setEncoding("utf8");
  process.stdin.resume();
  process.stdin.on("data", (chunk: string) => {
    onKey(chunk);
    render();
  });
  process.stdout.on("resize", () => {
    painter.reset();
    render();
  });
  process.on("SIGTERM", quit);

  if (getBool("update.autoCheck")) {
    void checkUpdate().then((info) => {
      update = info;
      render();
    });
  }
  render();
};
