import { spawn } from "node:child_process";
import { getNumber, getString } from "../core/config";

const send = (args: string[]): void => {
  const name = getString("player.name");
  const child = spawn("playerctl", [...(name ? ["-p", name] : []), ...args], { stdio: "ignore" });
  child.on("error", () => {});
};

export const handleControl = (key: string): boolean => {
  const seek = getNumber("controls.seekSeconds");
  const volume = getNumber("controls.volumeStep") / 100;
  switch (key) {
    case " ":
      send(["play-pause"]);
      return true;
    case "n":
      send(["next"]);
      return true;
    case "p":
      send(["previous"]);
      return true;
    case "\u001b[C":
      send(["position", `${seek}+`]);
      return true;
    case "\u001b[D":
      send(["position", `${seek}-`]);
      return true;
    case "\u001b[A":
      send(["volume", `${volume}+`]);
      return true;
    case "\u001b[B":
      send(["volume", `${volume}-`]);
      return true;
    default:
      return false;
  }
};
