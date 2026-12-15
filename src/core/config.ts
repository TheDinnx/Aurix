import { readFileSync, watchFile, writeFileSync } from "node:fs";
import { configFile, ensureDirs } from "./paths";
import { categories, type Value } from "./schema";

const defaults = new Map<string, Value>();

for (const category of categories) {
  for (const field of category.fields) defaults.set(field.key, field.def);
}

let store: Record<string, Value> = {};

export const load = (): void => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(configFile, "utf8"));
    store = parsed && typeof parsed === "object" ? (parsed as Record<string, Value>) : {};
  } catch {
    store = {};
  }
};

const save = (): void => {
  ensureDirs();
  writeFileSync(configFile, `${JSON.stringify(store, null, 2)}\n`);
};

export const getValue = (key: string): Value => {
  const stored = store[key];
  const fallback = defaults.get(key) ?? "";
  return stored !== undefined && typeof stored === typeof fallback ? stored : fallback;
};

export const getString = (key: string): string => String(getValue(key));
export const getNumber = (key: string): number => Number(getValue(key));
export const getBool = (key: string): boolean => getValue(key) === true;

export const setValue = (key: string, value: Value): void => {
  store[key] = value;
  save();
};

export const resetValue = (key: string): void => {
  delete store[key];
  save();
};

export const watch = (onChange: () => void): void => {
  watchFile(configFile, { interval: 700, persistent: false }, () => {
    load();
    onChange();
  });
};
