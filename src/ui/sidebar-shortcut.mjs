// One owner per client connection, shared by the ordinary and shortcut settings pages.
const PREFERENCE_KEYS = Object.freeze({ sidebar: 'sidebarShortcutEnabled', startup: 'deferStartupEnabled' });

export function createSidebarShortcut({ supported, mount, warn }) {
  const listeners = new Set();
  let binding, transport = true, preferences = null, removeSlots = null;
  let stopped = false, ready = false, savingTarget = null, readError = false, available = false, startupAvailable = false;
  const retryTargets = { sidebar: null, startup: null };
  const saveErrors = { sidebar: false, startup: false };
  const keyOf = key => key === 'startup' ? 'startup' : 'sidebar';
  const enabled = key => preferences?.value?.[PREFERENCE_KEYS[key]] === true;
  const notify = () => { for (const fn of listeners) { try { fn(); } catch { warn(); } } };
  const hide = () => {
    const remove = removeSlots;
    removeSlots = null;
    try { remove?.(); } catch { warn(); }
  };
  const reconcile = () => {
    const declared = supported();
    if (!declared) warn();
    startupAvailable = true;
    if (!enabled('sidebar')) {
      hide();
      available = declared;
    } else if (!removeSlots) {
      available = declared;
      try { removeSlots = mount(notifyAvailability); }
      catch { available = false; warn(); }
    } else if (!declared) available = false;
    notify();
  };
  function notifyAvailability(present) {
    if (stopped) return;
    available = present;
    if (!present) warn();
    notify();
  }
  function accept(result) {
    if (!result || typeof result.revision !== 'string' || !result.value || typeof result.value !== 'object') {
      throw new Error('Invalid preferences snapshot');
    }
    preferences = result;
    ready = true;
    readError = false;
    reconcile();
  }
  function resetView() {
    preferences = null;
    for (const key of ['sidebar', 'startup']) {
      retryTargets[key] = null;
      saveErrors[key] = false;
    }
    ready = false;
    savingTarget = null;
    readError = false;
    available = false;
    startupAvailable = false;
    hide();
    notify();
  }
  function bind(remote) {
    if (binding) resetView();
    const owner = { turn: { reads: 0, writes: 0 } };
    const live = turn => !stopped && transport != null && binding === owner && owner.turn === turn;
    const observed = { ...remote,
      async preferences() {
        const turn = owner.turn, id = ++turn.reads;
        const current = () => live(turn) && turn.reads === id && !turn.writes;
        try {
          const result = await remote.preferences();
          if (current()) accept(result);
          return result;
        } catch (cause) {
          if (current()) {
            ready = false;
            readError = true;
            retryTargets.sidebar = retryTargets.startup = null;
            notify();
          }
          throw cause;
        }
      },
      async savePreferences(request) {
        const turn = owner.turn;
        turn.writes++;
        ++turn.reads;
        try {
          const result = await remote.savePreferences(request);
          if (live(turn)) {
            // Two page writes can overlap. A delayed CAS receipt must not roll back
            // another observed revision. Re-read only when order is ambiguous.
            if (!preferences || [request.expectedRevision, result.revision].includes(preferences.revision)) accept(result);
            else turn.recheck = true;
          }
          return result;
        } finally {
          ++turn.reads;
          if (--turn.writes === 0 && live(turn) && turn.recheck) {
            turn.recheck = false;
            void refresh();
          }
        }
      },
    };
    owner.remote = observed;
    if (!stopped) {
      binding = owner;
      available = supported();
      startupAvailable = true;
      void refresh();
    }
    return { remote: observed, dispose: () => { if (binding === owner) { binding = null; resetView(); } } };
  }
  function setTransport(identity) {
    if (stopped || identity === transport) return;
    transport = identity;
    if (!binding) return;
    binding.turn = { reads: 0, writes: 0 };
    resetView();
    if (transport != null) void refresh();
  }
  async function refresh() {
    if (!binding || stopped || transport == null) return;
    try { await binding.remote.preferences(); } catch { /* Read errors are exposed on the switch. */ }
  }
  async function save(key, target, reread = false) {
    const owner = binding, turn = owner?.turn;
    const current = () => binding === owner && owner.turn === turn && !stopped;
    const usable = key === 'startup' ? startupAvailable : available;
    if (!owner || stopped || savingTarget !== null || !usable || (!ready && !reread)) return;
    savingTarget = key;
    retryTargets[key] = target;
    readError = false;
    saveErrors[key] = false;
    notify();
    try {
      if (reread) await owner.remote.preferences();
      if (!current() || !ready) return;
      if (enabled(key) !== target) {
        const preferenceKey = PREFERENCE_KEYS[key];
        const result = await owner.remote.savePreferences({ expectedRevision: preferences.revision,
          value: { ...preferences.value, [preferenceKey]: target } });
        if (result.value?.[preferenceKey] !== target) throw new Error('Preference not applied');
      }
      if (current()) retryTargets[key] = null;
    } catch {
      if (current() && !readError) saveErrors[key] = true;
    } finally {
      if (current() && savingTarget === key) { savingTarget = null; notify(); }
    }
  }
  return {
    bind, refresh, setTransport,
    getSnapshot(key = 'sidebar') {
      const normalized = keyOf(key);
      return {
        enabled: enabled(normalized),
        available: normalized === 'startup' ? startupAvailable : available,
        ready,
        saving: savingTarget !== null,
        error: readError ? 'read' : saveErrors[normalized] ? 'save' : null,
        preferences,
      };
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    toggle: (key = 'sidebar') => { const normalized = keyOf(key); return save(normalized, !enabled(normalized)); },
    retry: (key = 'sidebar') => {
      const normalized = keyOf(key);
      return retryTargets[normalized] === null ? refresh() : save(normalized, retryTargets[normalized], true);
    },
    dispose() { stopped = true; binding = null; resetView(); listeners.clear(); },
  };
}

export function createSidebarTheme(theme, doc, win) {
  const media = win?.matchMedia?.('(prefers-color-scheme: dark)');
  const root = doc?.documentElement, body = doc?.body;
  return {
    dark() {
      if (typeof theme.current === 'boolean') return theme.current;
      if (root?.hasAttribute('data-ds-dark-theme') || body?.hasAttribute('data-ds-dark-theme')) return true;
      if (root?.hasAttribute('data-ds-theme-source')) return false;
      return media?.matches === true;
    },
    subscribe(fn) {
      theme.listeners.add(fn);
      const observer = win?.MutationObserver && new win.MutationObserver(fn);
      const options = { attributes: true, attributeFilter: ['data-ds-dark-theme', 'data-ds-theme-source'] };
      if (root) observer?.observe(root, options);
      if (body) observer?.observe(body, options);
      media?.addEventListener('change', fn);
      return () => {
        theme.listeners.delete(fn);
        observer?.disconnect();
        media?.removeEventListener('change', fn);
      };
    },
  };
}