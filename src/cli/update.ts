import { spawnSync } from "node:child_process";
import { owner, pkg, repo, version } from "../core/meta";
import { WIN } from "../core/platform";
import { has } from "../core/util";

const INSTALLER = `https://raw.githubusercontent.com/${owner}/${repo}/main/install.sh`;
const INSTALLER_WINDOWS = `https://raw.githubusercontent.com/${owner}/${repo}/main/install.ps1`;

function newer(a: string, b: string): boolean {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

async function latest(): Promise<string> {
  try {
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/tags?per_page=50`, {
      headers: { "User-Agent": "aurix", Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return "";
    const tags = (await r.json()) as { name: string }[];
    const versions = tags
      .map((t) => t.name)
      .filter((n) => /^v\d+\.\d+\.\d+$/.test(n))
      .map((n) => n.slice(1));
    versions.sort((a, b) => (newer(a, b) ? -1 : newer(b, a) ? 1 : 0));
    return versions[0] ?? "";
  } catch {
    return "";
  }
}

export async function update(check: boolean): Promise<void> {
  const found = await latest();
  if (!found) {
    console.log("could not reach GitHub, check your connection");
    return;
  }
  const fresh = newer(found, version);
  if (check || !fresh) {
    console.log(fresh ? `update available: ${version} -> ${found}` : `aurix ${version} is up to date`);
    return;
  }
  const inRepo = !WIN && spawnSync("pacman", ["-Si", pkg], { stdio: "ignore" }).status === 0;
  let status: number | null;
  if (WIN) {
    status = spawnSync(
      "powershell",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", `irm ${INSTALLER_WINDOWS} | iex`],
      { stdio: "inherit" },
    ).status;
  } else if (inRepo) {
    const helper = ["paru", "yay"].find(has);
    status = helper
      ? spawnSync(helper, ["-Syu", pkg], { stdio: "inherit" }).status
      : spawnSync("sudo", ["pacman", "-Syu", pkg], { stdio: "inherit" }).status;
  } else {
    status = spawnSync("bash", ["-c", `curl -fsSL ${INSTALLER} | bash`], { stdio: "inherit" }).status;
  }
  console.log(status === 0 ? `updated to ${found}, run: aurix restart` : "update failed");
  if (status !== 0) process.exit(1);
}
