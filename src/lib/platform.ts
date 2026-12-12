/**
 * Storage and window controls. In the app these go to Tauri; in a plain browser
 * (development only) notes are kept in localStorage.
 */
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { onPhone } from "./phone";

export interface Hit {
  path: string;
  line: string;
}

export interface Folder {
  path: string;
  is_default: boolean;
  locked: boolean;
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

const WEB_FOLDER: Folder = { path: "Browser storage (preview)", is_default: true, locked: true };

/** The folder notes are kept in. Only the system's folder picker can change it. */
export const folders = inApp
  ? {
      current: () => invoke<Folder>("notes_folder"),
      choose: () => invoke<Folder | null>("choose_folder"),
      useDefault: () => invoke<Folder>("use_default_folder"),
    }
  : {
      current: async () => WEB_FOLDER,
      choose: async (): Promise<Folder | null> => null,
      useDefault: async () => WEB_FOLDER,
    };

/** Saves a copy of a note. Resolves to where it went, or null if cancelled. */
export const saveAs = inApp
  ? (name: string, ext: string, content: string) =>
      invoke<string | null>("save_as", { name, ext, content })
  : async (name: string, ext: string, content: string): Promise<string | null> => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([content]));
      link.download = `${name}.${ext}`;
      link.click();
      URL.revokeObjectURL(link.href);
      return link.download;
    };

/** Opens a web or mail address in the system's own program. */
export const openLink = inApp
  ? (url: string) => void invoke<void>("open_link", { url }).catch(() => {})
  : (url: string) => void window.open(url, "_blank", "noopener");

// A phone has no window to pin, size or close, so it gets none of the window controls.
export const appWindow = inApp && !onPhone ? getCurrentWindow() : null;
