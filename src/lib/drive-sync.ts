/** When the phone syncs with Google Drive, and the sign-in it needs. */
import { createDrive, driveAccount } from "./drive";
import { Base, Local, Report, sync } from "./sync";

interface Bridge {
  request(ask: boolean): void;
  forget(token: string): void;
}

declare global {
  interface Window {
    /** Added by the Android app (`DriveAuth.kt`); absent everywhere else. */
    DriveAuth?: Bridge;
    onDriveToken?: (token: string, error: string) => void;
  }
}

const ON = "sync:on";
const BASE = "sync:base";
const ACCOUNT = "sync:account";
const AT = "sync:at";
const BACKUP = "sync:backup";
/** How many replaced files are kept, in case a sync brought in the wrong version. */
const KEPT = 30;

/** Remembers what sync is about to replace. */
export function backUp(path: string, text: string) {
  try {
    const kept = JSON.parse(localStorage.getItem(BACKUP) ?? "[]");
    kept.push({ path, text, at: new Date().toISOString() });
    localStorage.setItem(BACKUP, JSON.stringify(kept.slice(-KEPT)));
  } catch {
    // A full store must not stop the sync.
  }
}

function token(ask: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    window.onDriveToken = (value, error) => (value ? resolve(value) : reject(new Error(error)));
    window.DriveAuth!.request(ask);
  });
}

export function createDriveSync(local: Local, finished: (report: Report | null, error: string) => void) {
  let running = false;
  let again = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastError = "";

  async function once(ask: boolean) {
    let key = await token(ask);
    const send = async (url: string, init: RequestInit = {}) => {
      const call = () =>
        fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${key}` } });
      const response = await call();
      if (response.status !== 401) return response;
      window.DriveAuth!.forget(key);
      key = await token(false);
      return call();
    };
    const base: Base = JSON.parse(localStorage.getItem(BASE) ?? "{}");
    try {
      const report = await sync(local, createDrive(send), base);
      // Only for showing on screen, so a failure here does not fail the sync.
      await driveAccount(send).then((email) => localStorage.setItem(ACCOUNT, email), () => {});
      return report;
    } finally {
      localStorage.setItem(BASE, JSON.stringify(base));
    }
  }

  /** `ask` is true when the user tapped the button, which may then show Google's screens. */
  async function run(ask = false) {
    clearTimeout(timer);
    if (!window.DriveAuth || (!ask && localStorage.getItem(ON) !== "true")) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    let report: Report | null = null;
    try {
      report = await once(ask);
      localStorage.setItem(ON, "true");
      const failed = report.failed[0];
      lastError = failed ? `${failed.path}: ${failed.error}` : "";
      if (!failed) localStorage.setItem(AT, new Date().toISOString());
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    } finally {
      running = false;
      finished(report, report ? "" : lastError);
      if (again) {
        again = false;
        void run();
      }
    }
  }

  return {
    run,
    /** What the Drive window shows. */
    status: () => ({
      running,
      error: lastError,
      account: localStorage.getItem(ACCOUNT) ?? "",
      at: localStorage.getItem(AT) ?? "",
    }),
    /** Syncs once typing has paused. */
    soon() {
      clearTimeout(timer);
      timer = setTimeout(() => void run(), 5000);
    },
  };
}
