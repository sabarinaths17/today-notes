/**
 * Storage and window controls. In the app these go to Tauri; in a plain browser
 * (development only) notes are kept in localStorage.
 */
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

export interface Hit {
  path: string;
  line: string;
}

export const inApp = "__TAURI_INTERNALS__" in window;

const KEY = "note:";
const webPaths = () =>
  Object.keys(localStorage).filter((k) => k.startsWith(KEY)).map((k) => k.slice(KEY.length));

export const store = inApp
  ? {
      list: () => invoke<string[]>("list_notes"),
      read: (path: string) => invoke<string | null>("read_note", { path }),
      write: (path: string, content: string) => invoke<void>("write_note", { path, content }),
      search: (query: string) => invoke<Hit[]>("search_notes", { query }),
    }
  : {
      list: async () => webPaths(),
      read: async (path: string) => localStorage.getItem(KEY + path),
      write: async (path: string, content: string) => localStorage.setItem(KEY + path, content),
      search: async (query: string): Promise<Hit[]> => {
        const needle = query.trim().toLowerCase();
        if (!needle) return [];
        return webPaths().flatMap((path) => {
          const line = localStorage.getItem(KEY + path)!.split("\n")
            .find((l) => l.toLowerCase().includes(needle));
          return line === undefined ? [] : [{ path, line: line.trim() }];
        });
      },
    };

export const appWindow = inApp ? getCurrentWindow() : null;
