import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { bold, center, fg, fit, makePainter, mix, reset, size, width } from "../core/ansi";
import { getBool, getNumber, getString, setValue, watch } from "../core/config";
import { version } from "../core/meta";
import { startPane } from "./host";
import { cacheDir } from "../core/paths";
import { readPlayer, type PlayerState } from "./player";

interface Line {
  time: number;
  text: string;
}

interface Lyrics {
  synced: Line[];
  plain: string[];
}

interface Hit {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

const headers = { "User-Agent": `aurix/${version} (https://github.com/TheDinnx)` };

const parseLrc = (source: string): Line[] => {
  const out: Line[] = [];
  for (const raw of source.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (stamps.length === 0) continue;
    const text = raw.replace(/\[[^\]]*\]/g, "").trim();
    for (const stamp of stamps) out.push({ time: Number(stamp[1]) * 60 + Number(stamp[2]), text });
  }
  return out.sort((a, b) => a.time - b.time);
};

const getJson = async <T>(url: string): Promise<T | null> => {
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
};

const lookup = async (s: PlayerState): Promise<Lyrics> => {
  const exact = new URLSearchParams({
    artist_name: s.artist,
    track_name: s.title,
    album_name: s.album,
    duration: String(Math.round(s.length)),
  });
  let hit = await getJson<Hit>(`https://lrclib.net/api/get?${exact}`);
  if (!hit) {
    const query = new URLSearchParams({ artist_name: s.artist, track_name: s.title });
    const list = await getJson<Hit[]>(`https://lrclib.net/api/search?${query}`);
    hit = list?.find((item) => item.syncedLyrics) ?? list?.[0] ?? null;
  }
  return {
    synced: hit?.syncedLyrics ? parseLrc(hit.syncedLyrics) : [],
    plain: hit?.plainLyrics ? hit.plainLyrics.split(/\r?\n/) : [],
  };
};

const cachePath = (s: PlayerState): string =>
  join(
    cacheDir,
    "lyrics",
    `${createHash("sha1").update(`${s.artist}\u0000${s.title}\u0000${s.album}`).digest("hex")}.json`,
  );

const loadLyrics = async (s: PlayerState): Promise<Lyrics> => {
  const path = cachePath(s);
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Lyrics;
  } catch {}
  const lyrics = await lookup(s);
  if (lyrics.synced.length > 0 || lyrics.plain.length > 0) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(lyrics));
  }
  return lyrics;
};

const wrap = (text: string, max: number): string[] => {
  const out: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (current && width(current) + 1 + width(word) > max) {
      out.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) out.push(current);
  return out.length > 0 ? out : [""];
};

export const runLyrics = (): void => {
  let state: PlayerState | null = null;
  let stamp = 0;
  let key = "";
  let lyrics: Lyrics | null = null;
  let busy = false;
  const painter = makePainter();

  const poll = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    const next = await readPlayer();
    state = next;
    stamp = Date.now();
    const nextKey = next ? `${next.artist}|${next.title}|${next.album}` : "";
    if (nextKey !== key) {
      key = nextKey;
      lyrics = null;
      if (next?.title) {
        void loadLyrics(next).then((found) => {
          if (key === nextKey) lyrics = found;
        });
      }
    }
    busy = false;
  };

  const position = (): number => {
    if (!state) return 0;
    const elapsed = state.status === "Playing" ? (Date.now() - stamp) / 1000 : 0;
    return state.position + elapsed + getNumber("lyrics.offsetMs") / 1000;
  };

  const compose = (): string[] => {
    const { cols, rows } = size();
    const accent = getString("theme.accent");
    const textColor = getString("theme.text");
    const dim = getString("theme.dim");
    const centered = getString("lyrics.align") === "center";
    const maxWidth = Math.max(10, cols - 6);
    const out: string[] = [];

    const place = (text: string, color: string, extra = ""): string =>
      `${extra}${fg(color)}${centered ? center(text, cols) : `  ${text}`}${reset}`;

    const notice = (message: string, budget: number): string[] => [
      ...Array.from({ length: Math.max(0, Math.floor((budget - 1) / 2)) }, () => ""),
      `${fg(dim)}${center(message, cols)}${reset}`,
    ];

    if (!state || !state.title) return notice("Nothing playing", rows);

    if (getBool("lyrics.showTitle")) {
      out.push(
        "",
        place(fit(state.title, maxWidth), accent, bold),
        place(fit(state.artist, maxWidth), dim),
        "",
      );
    }

    const budget = Math.max(1, rows - out.length);
    if (!lyrics) return [...out, ...notice("Searching lyrics…", budget)];

    if (lyrics.synced.length > 0) {
      const synced = lyrics.synced;
      const now = position();
      const index = synced.findLastIndex((line) => line.time <= now);
      const rowsOf = (i: number): string[] => wrap(synced[i]?.text || "♪", maxWidth);
      const spacing = getNumber("lyrics.spacing");
      const context = getNumber("lyrics.context");
      const before: number[] = [];
      const after: number[] = [];
      let used = rowsOf(index).length;

      for (let d = 1; d <= context; d++) {
        let grew = false;
        const next = index + d;
        if (next < synced.length) {
          const cost = rowsOf(next).length + spacing;
          if (used + cost <= budget) {
            after.push(next);
            used += cost;
            grew = true;
          }
        }
        const prev = index - d;
        if (prev >= 0) {
          const cost = rowsOf(prev).length + spacing;
          if (used + cost <= budget) {
            before.unshift(prev);
            used += cost;
            grew = true;
          }
        }
        if (!grew) break;
      }

      const order = [...before, index, ...after];
      const lines: string[] = [];
      order.forEach((i, k) => {
        const distance = Math.abs(i - index);
        for (const part of rowsOf(i)) {
          lines.push(
            i === index
              ? place(part, accent, bold)
              : place(part, mix(textColor, dim, distance / (context + 1))),
          );
        }
        if (k < order.length - 1) for (let s = 0; s < spacing; s++) lines.push("");
      });

      const top = Math.max(0, Math.floor((budget - lines.length) / 2));
      return [...out, ...Array.from({ length: top }, () => ""), ...lines];
    }

    if (lyrics.plain.length > 0 && getBool("lyrics.plainFallback")) {
      const plain = lyrics.plain;
      const total = state.length > 0 ? state.length : 1;
      const progress = Math.min(1, position() / total);
      const start = Math.min(
        Math.max(0, plain.length - budget),
        Math.max(0, Math.floor(progress * plain.length - budget / 2)),
      );
      return [
        ...out,
        ...plain.slice(start, start + budget).map((line) => place(fit(line, maxWidth), textColor)),
      ];
    }

    return [...out, ...notice("No lyrics found", budget)];
  };

  const draw = (): void => painter.paint(compose(), size().rows);

  startPane({
    onResize: () => {
      painter.reset();
      draw();
    },
    onKey: (key) => {
      if (key !== "[" && key !== "]") return false;
      const next = getNumber("lyrics.offsetMs") + (key === "]" ? 50 : -50);
      setValue("lyrics.offsetMs", Math.max(-5000, Math.min(5000, next)));
      draw();
      return true;
    },
  });
  watch(draw);
  setInterval(() => void poll(), 1000);
  setInterval(draw, 100);
  void poll();
  draw();
};
