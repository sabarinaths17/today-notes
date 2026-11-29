/** Debounced autosave that never drops text: a failed write stays queued. */
export function createSaver(
  write: (path: string, content: string) => Promise<void>,
  report: (error: string | null) => void,
  delay = 400,
) {
  const pending = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<boolean> = Promise.resolve(true);

  async function drain() {
    for (const [path, content] of pending) {
      try {
        await write(path, content);
      } catch (error) {
        report(String(error));
        schedule(3000);
        return false;
      }
      // Keep the entry if newer text arrived while this write was running.
      if (pending.get(path) === content) pending.delete(path);
    }
    report(null);
    return true;
  }

  /** Writes everything queued. Resolves to false if something could not be saved. */
  function flush(): Promise<boolean> {
    clearTimeout(timer);
    return (chain = chain.then(drain));
  }

  function schedule(wait: number) {
    clearTimeout(timer);
    timer = setTimeout(flush, wait);
  }

  return {
    queue(path: string, content: string) {
      pending.set(path, content);
      schedule(delay);
    },
    flush,
    get dirty() {
      return pending.size > 0;
    },
  };
}
