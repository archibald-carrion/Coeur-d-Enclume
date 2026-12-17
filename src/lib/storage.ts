import { invoke } from "@tauri-apps/api/core";
import type { State } from "./types";
import { normalize } from "./seed";

const LS_KEY = "deephold.ledger";

export const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type LoadResult = { state: State | null; error: string | null };

/** Loads the ledger. On error the app must NOT autosave, or it would overwrite the user's file. */
export async function loadState(): Promise<LoadResult> {
  try {
    const raw = isTauri() ? await invoke<string | null>("load_state") : localStorage.getItem(LS_KEY);
    if (!raw) return { state: null, error: null };
    return { state: normalize(JSON.parse(raw)), error: null };
  } catch (e) {
    return { state: null, error: String(e) };
  }
}

export async function saveState(state: State): Promise<void> {
  const json = JSON.stringify(state, null, 2);
  if (isTauri()) await invoke("save_state", { json });
  else localStorage.setItem(LS_KEY, json);
}

export async function dataPath(): Promise<string> {
  return isTauri() ? invoke<string>("data_path") : "browser localStorage (dev preview)";
}

export async function writeBackup(): Promise<string> {
  if (!isTauri()) throw new Error("Backups are only available in the desktop app");
  return invoke<string>("write_backup");
}
