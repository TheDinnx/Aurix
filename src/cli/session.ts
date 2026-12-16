import { Value } from "../core/config";

export function sessionSteps(o: Record<string, Value>, me: string, home: string, cava: boolean): string[] {
  const steps = [
    "layout splits",
    `launch --var pane=info ${me} pane info`,
    `launch --var pane=lyrics --location=vsplit --bias=54 ${me} pane lyrics`,
    "focus_matching_window var:pane=info",
    `launch --var pane=clock --location=hsplit --bias=55 ${me} pane clock`,
    `launch --location=vsplit --bias=50 ${me} pane bubbles`,
    "focus_matching_window var:pane=lyrics",
  ];
  if (cava) steps.push(`launch --location=hsplit --bias=52 ${me} pane cava`);
  if (o.shell_pane === "on") {
    steps.push(
      `launch --var pane=shell --location=hsplit --bias=45 --cwd=${home}`,
      "focus_matching_window var:pane=shell",
    );
  }
  return steps;
}

export function kittySettings(size: number, floating: boolean, width: number, height: number): string[] {
  const settings = [
    `font_size=${size}`,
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
  if (floating) settings.push(`initial_window_width=${width}`, `initial_window_height=${height}`);
  return settings;
}
