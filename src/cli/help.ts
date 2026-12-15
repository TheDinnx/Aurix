import { bold, fg, reset } from "../core/ansi";
import { getString } from "../core/config";
import { developer, legal, project, version } from "../core/meta";

type Entry = [name: string, description: string];

const commands: Entry[] = [
  ["aurix", "Show the dashboard, or hide it when it is already up"],
  ["aurix start", "Open every enabled pane"],
  ["aurix stop", "Close the dashboard"],
  ["aurix restart", "Close and reopen all panes"],
  ["aurix settings", "Edit every option on one interactive screen"],
  ["aurix update", "Update through your AUR helper"],
  ["aurix update --check", "Only report whether a newer version exists"],
  ["aurix fastfetch", "Preview fastfetch with your own text and logo"],
  ["aurix pane <name>", "Run a single pane in the current terminal"],
  ["aurix --version", "Print the version and license"],
];

const panes: Entry[] = [
  ["cover", "Album art of the track that is playing"],
  ["clock", "Large clock with a color gradient and a date line"],
  ["lyrics", "Time-synced lyrics from lrclib.net"],
  ["cava", "Live audio spectrum"],
  ["fastfetch", "System summary with your own text and image"],
];

const inputModes: Entry[] = [
  ["display", "Panes only show things; every key is ignored"],
  ["interactive", "Panes react to keys: play, pause, skip, seek, volume"],
];

export const helpText = (color: boolean): string => {
  const accent = color ? fg(getString("theme.accent")) : "";
  const dim = color ? fg(getString("theme.dim")) : "";
  const strong = color ? bold : "";
  const end = color ? reset : "";

  const section = (title: string, entries: Entry[]): string => {
    const column = Math.max(...entries.map(([name]) => name.length)) + 3;
    const lines = entries.map(([name, text]) => `  ${accent}${name.padEnd(column)}${end}${text}`);
    return [`${strong}${title}${end}`, ...lines].join("\n");
  };

  return [
    `${strong}${accent}${project.name}${end} ${dim}${version}${end}  ${project.tagline}`,
    "",
    section("COMMANDS", commands),
    "",
    section("PANES", panes),
    "",
    section("PANE INPUT", inputModes),
    "",
    `${dim}${legal.copyright}  ·  ${legal.license} License  ·  ${developer.github}${end}`,
    "",
  ].join("\n");
};

export const versionText = (): string =>
  [
    `${project.name} ${version}`,
    `${legal.copyright}  ·  ${legal.license} License`,
    `${developer.github}/${project.name}`,
    "",
  ].join("\n");
