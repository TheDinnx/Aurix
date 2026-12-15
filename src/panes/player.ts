import { execFile } from "node:child_process";
import { getString } from "../core/config";

export interface PlayerState {
  artist: string;
  title: string;
  album: string;
  length: number;
  status: string;
  artUrl: string;
  position: number;
}

const run = (args: string[]): Promise<string> =>
  new Promise((resolve) => {
    execFile("playerctl", args, { timeout: 2500 }, (error, stdout) => resolve(error ? "" : stdout));
  });

export const readPlayer = async (): Promise<PlayerState | null> => {
  const name = getString("player.name");
  const base = name ? ["-p", name] : [];
  const format = "{{artist}}\t{{title}}\t{{album}}\t{{mpris:length}}\t{{status}}\t{{mpris:artUrl}}";
  const meta = (await run([...base, "metadata", "--format", format])).replace(/\r?\n$/, "");
  if (!meta) return null;
  const [artist = "", title = "", album = "", length = "0", status = "", artUrl = ""] = meta.split("\t");
  const position = Number.parseFloat(await run([...base, "position"]));
  return {
    artist,
    title,
    album,
    length: Number(length) / 1e6,
    status,
    artUrl,
    position: Number.isFinite(position) ? position : 0,
  };
};
