export interface ExamFocusState {
  ready: boolean;
  entering: boolean;
  interruptions: number;
  message: string;
  error: string;
}

type Browser = { document: Document; window: Window };
function browser(): Browser | undefined {
  return typeof document !== "undefined" && typeof window !== "undefined"
    ? { document, window }
    : undefined;
}
export function isExamFullscreen(doc: Document): boolean {
  return (
    !!doc.fullscreenElement && doc.fullscreenElement === doc.documentElement
  );
}
export async function requestExamFullscreen(
  doc = browser()?.document,
): Promise<void> {
  if (
    !doc ||
    doc.fullscreenEnabled === false ||
    !doc.documentElement.requestFullscreen
  )
    throw new Error(
      "This browser cannot run full-screen tests. Use a browser with full-screen support to continue.",
    );
  if (isExamFullscreen(doc)) return;
  try {
    await doc.documentElement.requestFullscreen();
  } catch {
    throw new Error(
      "Full screen was blocked. Allow full screen and try again.",
    );
  }
  if (!isExamFullscreen(doc))
    throw new Error("Full screen was not enabled. Please try again.");
}
export async function releaseExamFullscreen(
  doc = browser()?.document,
): Promise<void> {
  if (doc && isExamFullscreen(doc)) {
    try {
      await doc.exitFullscreen();
    } catch {
      /* The browser may have already exited. */
    }
  }
}

const initial: ExamFocusState = {
  ready: false,
  entering: false,
  interruptions: 0,
  message: "Full screen is required to take this test.",
  error: "",
};

/** Local UI guard only. The server remains authoritative for timing and grading. */
export function createExamFocusMonitor(storageKey?: string, env = browser()) {
  let state = { ...initial };
  let attached = false;
  let active = false;
  let started = false;
  let interrupted = false;
  let owned = !!env && isExamFullscreen(env.document);
  let generation = 0;
  const listeners = new Set<() => void>();
  const cleanups: Array<() => void> = [];
  try {
    const saved = storageKey && env?.window.localStorage.getItem(storageKey);
    const count = saved ? JSON.parse(saved).interruptions : 0;
    if (Number.isSafeInteger(count) && count >= 0) state.interruptions = count;
  } catch {
    /* Storage is optional; questions still require full screen. */
  }
  function update(next: Partial<ExamFocusState>) {
    if (
      Object.entries(next).every(
        ([key, value]) => state[key as keyof ExamFocusState] === value,
      )
    )
      return;
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  }
  function inside() {
    return (
      !!env &&
      isExamFullscreen(env.document) &&
      env.document.visibilityState === "visible" &&
      env.document.hasFocus()
    );
  }
  function inspect() {
    if (!active || !env) return;
    if (inside()) {
      owned = true;
      if (!interrupted) {
        started = true;
        update({ ready: true, message: "" });
      }
      return;
    }
    if (started && !interrupted) {
      interrupted = true;
      update({ interruptions: state.interruptions + 1 });
      try {
        if (storageKey)
          env.window.localStorage.setItem(
            storageKey,
            JSON.stringify({ interruptions: state.interruptions }),
          );
      } catch {
        /* Local warning history is optional. */
      }
    }
    update({
      ready: false,
      message: interrupted
        ? "The test was locked because you left full screen or switched away from the test window."
        : initial.message,
    });
  }
  function unwatch() {
    cleanups.splice(0).forEach((cleanup) => cleanup());
  }
  function watch(target: Document | Window, name: string) {
    target.addEventListener(name, inspect);
    cleanups.push(() => target.removeEventListener(name, inspect));
  }
  function release() {
    if (owned) {
      owned = false;
      void releaseExamFullscreen(env?.document);
    }
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    getServerSnapshot: () => initial,
    mount(options: { active: boolean; release?: boolean }) {
      generation += 1;
      attached = true;
      active = options.active;
      unwatch();
      if (options.release) release();
      if (active && env) {
        watch(env.document, "fullscreenchange");
        watch(env.document, "visibilitychange");
        watch(env.window, "blur");
        watch(env.window, "focus");
        inspect();
      }
    },
    unmount() {
      attached = false;
      active = false;
      generation += 1;
      unwatch();
      const token = generation;
      // React Strict Mode may immediately attach again; keep a valid fullscreen transfer.
      void Promise.resolve().then(() => {
        if (!attached && generation === token) release();
      });
    },
    canInteract: () =>
      active && state.ready && !state.entering && !interrupted && inside(),
    async enter() {
      if (!active || state.entering) return;
      const token = generation;
      update({ entering: true, error: "" });
      try {
        await requestExamFullscreen(env?.document);
        owned = true;
        if (!attached || !active || generation !== token) {
          if (!active) release();
          return;
        }
        if (!inside())
          throw new Error(
            "Return to the test window, then enter full screen to continue.",
          );
        interrupted = false;
        started = true;
        update({ ready: true, message: "", error: "" });
      } catch (error) {
        if (attached && active && token === generation)
          update({
            ready: false,
            error:
              error instanceof Error
                ? error.message
                : "Unable to enter full screen.",
          });
      } finally {
        update({ entering: false });
      }
    },
  };
}
