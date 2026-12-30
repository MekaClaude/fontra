// A small reactive key/value store that can remember itself, for the state that a
// plug-in's panel and canvas layer share.
//
// Why not Fontra's own `ObservableController` (`@fontra/core/observable-object.ts`)?
// Plug-ins are loaded at runtime with a plain `import()` of a URL (see
// editor.js#initPlugins), and only the bundler can resolve `@fontra/...`. Relative
// imports between the plug-ins' own files do work: the browser resolves them.

export class SimpleObservable {
  constructor(initialModel = {}) {
    this._listeners = new Map(); // key -> Set<fn>
    const self = this;
    this.model = new Proxy(
      { ...initialModel },
      {
        set(target, prop, value) {
          const oldValue = target[prop];
          target[prop] = value;
          if (oldValue !== value) {
            self._notify(prop, oldValue, value);
          }
          return true;
        },
      }
    );
  }

  addKeyListener(key, fn) {
    const keys = Array.isArray(key) ? key : [key];
    const unsubs = keys.map((k) => {
      if (!this._listeners.has(k)) {
        this._listeners.set(k, new Set());
      }
      const set = this._listeners.get(k);
      set.add(fn);
      return () => set.delete(fn);
    });
    return () => unsubs.forEach((u) => u());
  }

  setItem(key, value) {
    // Explicit setter. This mirrors the *shape* of Fontra's own
    // ObservableController.setItem(key, newValue, senderInfo?) — but note
    // that Fontra's version emits a `senderInfo` argument and uses a
    // completely different change-broadcast mechanism, so this is a local
    // API, not a drop-in replacement.
    this.model[key] = value;
  }

  _notify(key, oldValue, newValue) {
    const event = { key, oldValue, newValue };
    this._listeners.get(key)?.forEach((fn) => fn(event));
  }

  // Persist a *subset* of keys to localStorage, and load them back
  // immediately. Call once, right after construction.
  //
  // NOTE: this is a *local* API and deliberately NOT shaped like Fontra's
  // `ObservableController.synchronizeWithLocalStorage(prefix, readItems)`,
  // which synchronizes an entire model under a *prefix* and uses the
  // storage key `<prefix><modelKey>`
  // (src-js/fontra-core/src/observable-object.ts:107-113, :247-263).
  // The name below says "keys" to make the difference explicit.
  synchronizeKeysWithLocalStorage(storageKey, keys) {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw);
        for (const k of keys) {
          if (k in saved) {
            this.model[k] = saved[k];
          }
        }
      }
    } catch (e) {
      console.warn(`could not load the saved settings "${storageKey}":`, e);
    }
    // Only a change to a persisted key writes to localStorage. The model also
    // carries runtime state that changes often (the last plan, the
    // matches of a search), and that must not cause a write per change.
    const save = () => {
      try {
        const toSave = {};
        for (const k of keys) {
          toSave[k] = this.model[k];
        }
        localStorage.setItem(storageKey, JSON.stringify(toSave));
      } catch (e) {
        // localStorage may be unavailable (private browsing, quota, etc).
        // Not fatal: the plugin just won't remember settings.
      }
    };
    for (const k of keys) {
      this.addKeyListener(k, save);
    }
    return save;
  }
}
