export function examBrowser({ fullscreen = true, storage = new Map() } = {}) {
  const events = () => {
    const handlers = new Map();
    return {
      addEventListener(name, fn) {
        if (!handlers.has(name)) handlers.set(name, new Set());
        handlers.get(name).add(fn);
      },
      removeEventListener(name, fn) {
        handlers.get(name)?.delete(fn);
      },
      dispatch(name) {
        handlers.get(name)?.forEach((fn) => fn());
      },
    };
  };
  let focused = true;
  let requests = 0;
  let exits = 0;
  const document = {
    ...events(),
    fullscreenEnabled: true,
    visibilityState: "visible",
    hasFocus: () => focused,
    documentElement: {
      async requestFullscreen() {
        requests += 1;
        document.fullscreenElement = document.documentElement;
        document.dispatch("fullscreenchange");
      },
    },
    async exitFullscreen() {
      exits += 1;
      document.fullscreenElement = null;
      document.dispatch("fullscreenchange");
    },
  };
  document.fullscreenElement = fullscreen ? document.documentElement : null;
  const window = {
    ...events(),
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  };
  return {
    document,
    window,
    storage,
    get requests() {
      return requests;
    },
    get exits() {
      return exits;
    },
    focus(value) {
      focused = value;
      window.dispatch(value ? "focus" : "blur");
    },
    visible(value) {
      document.visibilityState = value ? "visible" : "hidden";
      document.dispatch("visibilitychange");
    },
  };
}
