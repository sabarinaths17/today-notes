/** When the phone syncs with Google Drive, and the sign-in it needs. */
import { createDrive, driveAccount } from "./drive";
import { Base, Local, Report, sync } from "./sync";

interface Bridge {
  request(ask: boolean): void;
  forget(token: string): void;
  choose(): void;
}

declare global {
  interface Window {
    /** Added by the Android app (`DriveAuth.kt`); absent everywhere else. */
    DriveAuth?: Bridge;
    onDriveToken?: (token: string, error: string) => void;
    onDriveAccount?: (picked: boolean) => void;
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

/** Lets the user pick a Google account. Resolves to false if they backed out. */
function choose(): Promise<boolean> {
  return new Promise((resolve) => {
    window.onDriveAccount = resolve;
    window.DriveAuth!.choose();
  });
}

export function createDriveSync(local: Local, finished: (report: Report | null, error: string) => void) {
  let running = false;
  let again = false;
  /** Whether the run waiting its turn may show Google's screens. */
  let askAgain = false;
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
    const email = await driveAccount(send);
    // What was last synced belongs to one account. Against another, start afresh so that
    // files of the same day are merged and neither side replaces the other.
    if (email !== (localStorage.getItem(ACCOUNT) ?? email)) {
      localStorage.removeItem(BASE);
      localStorage.removeItem(AT);
    }
    localStorage.setItem(ACCOUNT, email);
    const base: Base = JSON.parse(localStorage.getItem(BASE) ?? "{}");
    try {
      return await sync(local, createDrive(send), base);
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
      askAgain ||= ask;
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
        const next = askAgain;
        again = askAgain = false;
        void run(next);
      }
    }
  }

  return {
    run,
    async switchAccount() {
      if (window.DriveAuth && (await choose())) await run(true);
    },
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
