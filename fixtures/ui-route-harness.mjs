// Offline browser fixture only. Synthetic keys, no external provider requests.
// Loads the generated production client, not a second implementation of its UI.
const clone = value => structuredClone(value);
const sourceNames = ['tavily', 'exa', 'tinyfish', 'firecrawl'];
const allSources = [...sourceNames, 'keenable'];
const mapping = {
  grok_api_url: ['https://api.x.ai', 'url'], grok_api_key: ['', 'secret'],
  grok_model: ['grok-4-1-fast-reasoning', 'string'], grok_auth_mode: ['api_key', 'string'],
  grok_auth_file: ['', 'string'], web_search_enabled: [true, 'boolean'], x_search_enabled: [false, 'boolean'],
  openai_compatible_api_url: ['', 'url'], openai_compatible_api_key: ['', 'secret'], openai_compatible_model: ['', 'string'],
  tavily_api_url: ['https://api.tavily.com', 'url'], tavily_api_key: ['', 'secret'], tavily_enabled: [true, 'boolean'],
  exa_api_url: ['https://api.exa.ai', 'url'], exa_api_key: ['', 'secret'], exa_enabled: [true, 'boolean'],
  tinyfish_search_api_url: ['https://api.search.tinyfish.ai', 'url'], tinyfish_fetch_api_url: ['https://api.fetch.tinyfish.ai', 'url'],
  tinyfish_api_key: ['', 'secret'], tinyfish_enabled: [true, 'boolean'], firecrawl_api_url: ['https://api.firecrawl.dev', 'url'],
  firecrawl_api_key: ['', 'secret'], firecrawl_enabled: [true, 'boolean'],
  keenable_api_url: ['https://api.keenable.ai', 'url'], keenable_api_key: ['', 'secret'], keenable_enabled: [true, 'boolean'],
  github_token: ['', 'secret'],
  source_providers: [allSources, 'sources'], default_extra_sources: [3, 'integer'], fallback_sources: [5, 'integer'],
  timeout_seconds: [60, 'integer'], cache_size: [256, 'integer'], response_max_chars: [45000, 'integer'],
};
const secrets = ['grok_api_key', 'openai_compatible_api_key', 'tavily_api_key', 'exa_api_key', 'tinyfish_api_key', 'firecrawl_api_key', 'keenable_api_key', 'github_token'];
let content = {}, environment = {}, history = {}, currentRevision = 'missing', revisionNumber = 0, environmentRevision = 0, exists = false;
let prefs = { value: { schemaVersion: 1, grokEnabled: true, githubEnabled: true, githubReadEnabled: false, sourceOrder: [...sourceNames],
  sourceEnabled: Object.fromEntries(sourceNames.map(id => [id, true])) }, revision: 'missing' };
let control, program, capabilities, route = null, configError = null, delay = 0, nextSaveError = null, nextPreferenceError = null;
let diagnostics = {}, calls = [], themeListener = null, theme = 'light', fiberErrors = [], revealDelay = 0, openError = null, openResult = null;
let logRecords = [], logError = null, quotaReplies = {}, quotaError = false, quotaDelay = 0, quotaIgnoreCancellation = false;
let snapshotError = null, snapshotDelay = 0, logDelay = 0;
let nextRepairError = null, nextGithubError = null, pendingRelease = false, releaseError = null;
let compatibilityReport = null, compatibilityError = null, compatibilityCalls = [];
const cancelledOperations = new Set(), activeDiagnostics = new Map();
let counters = { added: 0, removed: 0 };
const failure = (code, message) => ({ ok: false, error: { code, message, details: {} } });
const revision = () => (++revisionNumber).toString(16).padStart(64, '0');
// Keep synthetic file/environment identities separate and valid for the
// production digest codec, including before the first config save.
const quotaRevision = () => environmentRevision.toString(16).padStart(16, '0')
  + (currentRevision === 'missing' ? '0'.repeat(48) : currentRevision.slice(-48));
function configSnapshot() {
  const fields = Object.fromEntries(Object.entries(mapping).map(([key, [fallback, type]]) => {
    const value = environment[key] ?? content[key] ?? fallback;
    const source = Object.hasOwn(environment, key) ? 'environment' : Object.hasOwn(content, key) ? 'file' : 'default';
    const readOnly = source === 'environment' || ['grok_auth_mode', 'grok_auth_file'].includes(key);
    const field = type === 'secret' ? { value: null, configured: Boolean(value),
      keyCount: String(value).split(',').filter(v => v.trim()).length } : { value: clone(value) };
    return [key, { ...field, source, readOnly }];
  }));
  return { path: '/isolated/grok-search-rs/config.toml', displayPath: '~/.config/grok-search-rs/config.toml',
    revision: currentRevision, quotaRevision: quotaRevision(), exists, fields, error: configError, unknownFields: [] };
}
function snapshot() {
  return { control: clone(control), program: clone(program), config: configSnapshot(), capabilities: clone(capabilities),
    plugin: { budgetMs: 120000, programConfigured: false, configSource: 'default' }, route: clone(route) };
}
const settings = new Proxy({}, { get: (_, method) => async request => {
  calls.push({ method, request: clone(request) });
  if (method === 'retryControlRelease') {
    if (delay) await new Promise(done => setTimeout(done, delay));
    if (pendingRelease && releaseError) return failure(releaseError, 'Synthetic release retry failed.');
    if (pendingRelease) {
      pendingRelease = false;
      control = { ...control, phase: 'released', policy: 'released', routeVerified: true,
        completionCommitted: true, error: null };
    }
    return { ok: true, value: snapshot() };
  }
  if (method === 'snapshot' && (snapshotError || snapshotDelay)) {
    const reply = snapshotError ? failure(snapshotError, 'Synthetic snapshot rejection') : { ok: true, value: snapshot() };
    if (snapshotDelay) await new Promise(done => setTimeout(done, snapshotDelay));
    return reply;
  }
  if (method === 'readSearchLog' && logDelay) {
    const reply = logError ? failure(logError, 'Synthetic log read failure')
      : { ok: true, value: { records: clone(logRecords) } };
    await new Promise(done => setTimeout(done, logDelay));
    return reply;
  }
  if (method === 'cancelDiagnosis') {
    const active = activeDiagnostics.get(request.operationId);
    cancelledOperations.add(request.operationId);
    active?.();
    return { ok: true, value: { cancelled: Boolean(active) } };
  }
  if (method === 'accountQuota' || method === 'previewAccountQuota') {
    const operationId = request.operationId, ignoreCancellation = quotaIgnoreCancellation;
    const reply = clone(quotaReplies[request.provider]);
    const value = Array.isArray(reply) ? reply[request.keyIndex ?? 0] : reply;
    const error = quotaError;
    if (quotaDelay) await new Promise(done => {
      const timer = setTimeout(() => { activeDiagnostics.delete(operationId); done(); }, quotaDelay);
      if (!ignoreCancellation) activeDiagnostics.set(operationId, () => { clearTimeout(timer); done(); });
    });
    activeDiagnostics.delete(operationId);
    if (!ignoreCancellation && cancelledOperations.has(operationId)) return failure('SETTINGS_DIAGNOSIS_CANCELLED', '查询已取消。');
    if (!capabilities.secretsAllowed) return failure('SETTINGS_SECURE_CONNECTION_REQUIRED', '连接不安全。');
    if (request.expectedRevision !== currentRevision || request.quotaRevision !== quotaRevision()) return failure('CONFIG_CONFLICT', '配置已变更。');
    return error ? { ...failure('QUOTA_QUERY_FAILED', '额度接口查询失败。'),
      error: { code: 'QUOTA_QUERY_FAILED', message: '额度接口查询失败。',
        details: typeof error === 'object' ? error : {} } }
      : { ok: true, value: { value: value ?? null, supported: request.provider !== 'exa' } };
  }
  if (method === 'diagnoseProvider' || method === 'previewGithubConnection') {
    const operationId = request.operationId;
    if (cancelledOperations.has(operationId)) return failure('SETTINGS_DIAGNOSIS_CANCELLED', '测试已取消。');
    if (delay) await new Promise(done => {
      activeDiagnostics.set(operationId, done);
      setTimeout(() => { activeDiagnostics.delete(operationId); done(); }, delay);
    });
    activeDiagnostics.delete(operationId);
    if (cancelledOperations.has(operationId)) return failure('SETTINGS_DIAGNOSIS_CANCELLED', '测试已取消。');
  }
  else if (delay) await new Promise(done => setTimeout(done, delay));
  if (method === 'snapshot') return { ok: true, value: snapshot() };
  if (method === 'openSearchLog') return { ok: true, value: { sessionId: 'view:' + crypto.randomUUID() } };
  if (method === 'readSearchLog') return logError ? failure(logError, 'Synthetic log read failure')
    : { ok: true, value: { records: clone(logRecords) } };
  if (method === 'clearSearchLog') { logRecords = []; return { ok: true, value: { records: [] } }; }
  if (method === 'closeSearchLog') return { ok: true, value: { closed: true } };
  if (method === 'preferences') return { ok: true, value: clone(prefs) };
  if (method === 'save' || method === 'saveWithIdentity') {
    if (method === 'saveWithIdentity' && request.configIdentity !== quotaRevision()) {
      return failure('CONFIG_CONFLICT', '配置路径或有效配置已变化，请重新读取后确认。');
    }
    if (nextSaveError) { const error = nextSaveError; nextSaveError = null; return failure(error, '保存失败，草稿应保留。'); }
    if (request.expectedRevision !== currentRevision) return failure('CONFIG_CONFLICT', '配置已在别处修改。');
    if (Object.keys(request.updates).some(key => secrets.includes(key) || mapping[key]?.[1] === 'url') && !capabilities.secretsAllowed) return failure('SETTINGS_SECURE_CONNECTION_REQUIRED', '连接不安全。');
    if (Object.keys(request.updates).some(key => Object.hasOwn(environment, key))) return failure('CONFIG_ENV_OVERRIDE', '环境变量只读。');
    if (exists) history[currentRevision] = clone(content);
    for (const [key, value] of Object.entries(request.updates)) { if (value === null) delete content[key]; else content[key] = clone(value); }
    exists = true; currentRevision = revision();
    return { ok: true, value: { config: configSnapshot() } };
  }
  if (method === 'restoreConfig' || method === 'restoreConfigWithIdentity') {
    if (request.expectedRevision !== currentRevision) return failure('CONFIG_CONFLICT', '配置已在别处修改。');
    if (!capabilities.secretsAllowed) return failure('SETTINGS_SECURE_CONNECTION_REQUIRED', '连接不安全。');
    if (method === 'restoreConfigWithIdentity' && request.configIdentity !== quotaRevision()) {
      return failure('CONFIG_CONFLICT', '配置路径或有效配置已变化，请重新读取后确认。');
    }
    if (!history[request.revision]) return failure('CONFIG_HISTORY_INVALID', '无效修订。');
    history[currentRevision] = clone(content);
    content = clone(history[request.revision]); currentRevision = revision();
    return { ok: true, value: { config: configSnapshot() } };
  }
  if (method === 'reveal' || method === 'revealWithIdentity') {
    const matches = method === 'reveal' || request.expectedRevision === currentRevision && request.configIdentity === quotaRevision();
    const response = !capabilities.secretsAllowed ? failure('SETTINGS_SECURE_CONNECTION_REQUIRED', '连接不安全。')
      : !matches ? failure('CONFIG_CONFLICT', '配置路径或有效配置已变化，请重新读取后确认。') : { ok: true, value: {
      key: request.key, value: environment[request.key] ?? content[request.key] ?? '',
      source: Object.hasOwn(environment, request.key) ? 'environment' : Object.hasOwn(content, request.key) ? 'file' : 'default',
      readOnly: Object.hasOwn(environment, request.key),
    } };
    // Simulate delivery of an already-authorized reply after a transport change.
    if (revealDelay) await new Promise(done => setTimeout(done, revealDelay));
    return response;
  }
  if (method === 'savePreferences') {
    if (nextPreferenceError && nextPreferenceError !== 'PREFERENCES_COMMIT_UNCERTAIN') {
      const error = nextPreferenceError; nextPreferenceError = null;
      return failure(error, '开关保存失败。');
    }
    if (request.expectedRevision !== prefs.revision) return failure('PREFERENCES_CONFLICT', '其他窗口已修改。');
    prefs = { value: { ...clone(request.value), githubReadEnabled: request.value.githubReadEnabled ?? prefs.value.githubReadEnabled }, revision: revision() };
    if (nextPreferenceError) {
      nextPreferenceError = null;
      return failure('PREFERENCES_COMMIT_UNCERTAIN', '开关已保存，但回读未完成。');
    }
    return { ok: true, value: clone(prefs) };
  }
  if (method === 'openConfigLocationWithStatus' && openError) return failure(openError.code, openError.message);
  if (method === 'openConfigLocationWithStatus') return { ok: true, value: {
    path: configSnapshot().path, displayPath: configSnapshot().displayPath, exists, opened: false, kind: request.kind,
    ...(openResult || {}),
  } };
  if (method === 'repairProgram' && nextRepairError) {
    const code = nextRepairError; nextRepairError = null;
    program.phase = 'error'; program.canRepair = true;
    program.error = { code, message: '合成下载服务暂不可用。' };
    return failure(code, program.error.message);
  }
  if (method === 'prepareProgram' || method === 'repairProgram') {
    program.phase = 'ready'; program.canRepair = false; program.error = null;
    program.program ||= { path: '/isolated/cache/grok-search-rs', version: '0.1.26', source: 'private-cache' };
    return { ok: true, value: clone(program) };
  }
  if (method === 'diagnoseProvider' || method === 'previewGithubConnection') {
    const id = method === 'previewGithubConnection' ? 'github' : request.provider, key = id === 'github' ? 'github_token' : id + '_api_key';
    if (method === 'previewGithubConnection' && nextGithubError) {
      const code = nextGithubError; nextGithubError = null;
      return failure(code, 'Synthetic GitHub preview rejection');
    }
    if (id === 'github' && method !== 'previewGithubConnection' && !prefs.value.githubReadEnabled) return { ok: true,
      value: { provider: id, status: 'disabled', code: 'DISABLED', message: '未启用读取', keys: [] } };
    const count = configSnapshot().fields[key]?.keyCount || 1;
    const configured = id === 'github' || configSnapshot().fields[key]?.configured;
    const codes = diagnostics[id] || Array(count).fill('OK');
    const keys = codes.map((code, keyIndex) => ({ keyIndex, status: code === 'OK' ? 'ok' : code === 'EMPTY' ? 'empty' : 'failed',
      code, message: code === 'OK' ? '连接成功。' : code === 'EMPTY' ? '无结果。' : '测试失败。', elapsedMs: 1, ...(code === 'OK' ? { results: 1 } : {}) }));
    const ok = keys.some(item => item.status === 'ok'), bad = keys.some(item => item.status === 'failed');
    return { ok: true, value: { provider: id, status: !configured ? 'not-configured' : ok ? 'ok' : bad ? 'failed' : 'empty',
      code: !configured ? 'NOT_CONFIGURED' : ok ? 'OK' : bad ? keys.find(item => item.status === 'failed').code : 'EMPTY',
      message: '离线合成诊断', keyCount: count, keys: configured ? keys : [], partial: ok && bad } };
  }
  return failure('METHOD_NOT_FOUND', String(method));
} });

// Minimal host hook/slot shim. Real React lifecycle is checked by Desktop gates.
// Slot props come only from each registration's inject(), as in the host.
const slotNames = new Set(['plugins.bundle.config', 'plugins.detail.badge', 'main', 'sidebar.panellist']);
const entries = new Map();
const connectionListeners = new Set();
let connectionGeneration = 1;
let client, setThemeAvailable, currentPage = 'detail';
let hooks = [], effects = [], currentHook = 0, element = null, projectHost = null, disposers = [];
let subject = { kind: 'bundle', pkg: { name: 'dsh-grok-search' } };
const React = {
  useRef(initial) { return hooks[currentHook++] ||= { current: initial }; },
  useEffect(effect) { effects.push(effect); currentHook++; },
};
const jsx = (type, props) => {
  if (typeof type === 'function') return type(props);
  if (type === 'span' && props['data-dsg-project']) {
    // One host per mount, like a React-owned DOM node.
    if (!projectHost) {
      projectHost = document.createElement('span');
      projectHost.dataset.dsgProject = '1';
      document.getElementById('project-badge').replaceChildren(projectHost);
    }
    props.ref.current = projectHost;
  }
  if (type === 'div' && props.ref) {
    element ||= document.createElement('div');
    props.ref.current = element;
    for (const [name, value] of Object.entries(props)) {
      if (name.startsWith('data-') && value != null) element.setAttribute(name, value);
    }
    Object.assign(element.style, props.style);
    document.getElementById('preview').replaceChildren(element);
  }
  return {};
};
function mount() {
  const route = entries.get(currentPage === 'panel' ? 'main' : 'plugins.bundle.config');
  if (!route || currentPage === 'panel' && route.options.key !== entries.get('sidebar.panellist')?.options.id) {
    throw new Error(`No registered ${currentPage} page`);
  }
  currentHook = 0; effects = [];
  route.view(route.options.inject());
  const routeEffects = effects.length;
  const badge = currentPage === 'detail' && entries.get('plugins.detail.badge');
  if (badge) badge.view({ subject, ...badge.options.inject() });
  const cleanups = effects.map(effect => effect());
  // StrictMode replays the badge setup on the same host: cleanup, then setup again.
  for (let index = routeEffects; index < effects.length; index++) {
    cleanups[index]?.();
    cleanups[index] = effects[index]();
  }
  disposers = cleanups.filter(Boolean);
  counters.added++;
}
function unmount() {
  disposers.forEach(dispose => dispose()); disposers = [];
  element?.remove(); element = null;
  projectHost?.remove(); projectHost = null;
  document.getElementById('project-badge').replaceChildren();
  counters.removed++;
}
window.__ModuleLoader__ = { load(definition) { client = definition.factory(name => name === 'react' ? React : { jsx }); } };
await import('/src/client.js');
const ctx = {
  locale: { register: () => () => {} }, effect: effect => effect(),
  connection: { generation: { getSnapshot: () => connectionGeneration,
    subscribe(fn) { connectionListeners.add(fn); return () => connectionListeners.delete(fn); } } },
  remote: { grokSearchSettings: settings, $mount: async () => () => {} },
  theme: { getTheme: () => ({ active: { colorScheme: theme } }) },
  on: (event, fn) => { if (event === 'theme/change') themeListener = fn; },
  inject(names, callback) {
    let value = callback(ctx);
    const promise = Promise.resolve(value);
    promise.dispose = async () => {
      const cleanup = value;
      value = null;
      if (typeof cleanup === 'function') await cleanup();
    };
    if (names.includes('theme')) setThemeAvailable = async available => {
      if (!available) { await promise.dispose(); themeListener = null; }
      else if (!value) value = callback(ctx);
    };
    return promise;
  },
  slots: {
    spec: name => slotNames.has(name) ? { name } : undefined,
    inject: (name, fn) => slotNames.has(name) ? fn() : () => {},
    register: (options, view) => {
      const entry = { options, view };
      entries.set(options.name, entry);
      return () => { if (entries.get(options.name) === entry) entries.delete(options.name); };
    },
  },
};
const stopClient = await client.apply(ctx);
function reset(state = 'returning') {
  activeDiagnostics.forEach(done => done()); activeDiagnostics.clear(); cancelledOperations.clear();
  content = state === 'fresh' ? {} : {
    grok_api_key: 'xai-synthetic-key', tavily_api_key: 'tvly-synthetic-1,tvly-synthetic-2',
    exa_api_key: 'exa-synthetic', firecrawl_api_key: 'fc-synthetic', github_token: 'ghp_synthetic',
    source_providers: ['tavily', 'exa', 'firecrawl', 'tinyfish'], firecrawl_enabled: false,
  };
  environment = {}; environmentRevision = 0; history = {}; revisionNumber = 1; currentRevision = state === 'fresh' ? 'missing' : revision();
  exists = state !== 'fresh'; route = null; configError = null; diagnostics = {}; calls = []; delay = 0; nextSaveError = null; nextPreferenceError = null;
  quotaDelay = 0; quotaIgnoreCancellation = false; quotaError = false; quotaReplies = {}; logError = null; revealDelay = 0; openError = null; openResult = null;
  snapshotError = null; snapshotDelay = 0; logDelay = 0;
  nextRepairError = null; nextGithubError = null; pendingRelease = false; releaseError = null;
  compatibilityReport = null; compatibilityError = null; compatibilityCalls = [];
  delete ctx.remote.grokSearchCompatibility;
  prefs = { value: { schemaVersion: 1, grokEnabled: true, githubEnabled: true, githubReadEnabled: state !== 'fresh',
    sourceOrder: [...sourceNames], sourceEnabled: Object.fromEntries(sourceNames.map(id => [id, true])) }, revision: 'missing' };
  control = { available: true, phase: 'required', policy: 'required', routeVerified: true, completionCommitted: false };
  program = { phase: 'ready', program: { path: '/isolated/bin/grok-search-rs', version: '0.1.26', source: 'npm' },
    configPath: configSnapshot().path, configuration: { executable: false, configPath: false }, error: null };
  capabilities = { secretsAllowed: true, transport: 'loopback', reason: null };
  if (state === 'backup') { delete content.grok_api_key; }
  if (state === 'off') { control = { ...control, phase: 'released', policy: 'released', completionCommitted: true }; }
  if (state === 'stop-failed' || state === 'control-failed') {
    pendingRelease = state === 'stop-failed';
    control = { ...control, phase: 'incomplete', error: { code: 'CONTROL_ROUTE_COUNTER_REQUIRED', message: 'Synthetic failure.' } };
  }
  if (state === 'fallback' || state === 'allfail') {
    route = { at: Date.now(), origin: 'search', outcome: state === 'allfail' ? 'failed' : 'ok',
      served: state === 'allfail' ? null : 'exa', grokCode: 'grok_auth_error', fallbackUsed: state !== 'allfail',
      failures: [{ provider: 'tavily', code: 'HTTP_401' }, ...(state === 'allfail' ? [{ provider: 'exa', code: 'HTTP_403' }] : [])] };
  }
}
reset(new URL(location.href).searchParams.get('state') || 'returning');
mount();
window.harness = {
  stopClient,
  transport(generation) { connectionGeneration = generation; for (const listener of connectionListeners) listener(); },
  showPage(name) {
    if (!['panel', 'detail'].includes(name)) throw new Error(`Unknown page: ${name}`);
    if (element) unmount();
    hooks = []; currentPage = name; mount();
  },
  reset(state) { unmount(); hooks = []; reset(state); mount(); },
  remount() { unmount(); mount(); },
  subject(value) { unmount(); subject = value; mount(); },
  unmount, mount,
  themeAvailable: available => setThemeAvailable(available),
  theme(value) { theme = value; document.body.dataset.theme = value; themeListener?.({ active: { colorScheme: value } }); },
  inject(updates) { Object.assign(content, updates); currentRevision = revision(); },
  environment(updates) {
    if (JSON.stringify(environment) !== JSON.stringify(updates)) environmentRevision++;
    environment = clone(updates);
  },
  configure(options) {
    if (options.preferences) { Object.assign(prefs.value, options.preferences); prefs.revision = revision(); }
    if (options.logs) logRecords = clone(options.logs);
    if (options.logError !== undefined) logError = options.logError;
    if (options.snapshotError !== undefined) snapshotError = options.snapshotError;
    if (options.snapshotDelay !== undefined) snapshotDelay = options.snapshotDelay;
    if (options.logDelay !== undefined) logDelay = options.logDelay;
    if (options.nextRepairError !== undefined) nextRepairError = options.nextRepairError;
    if (options.nextGithubError !== undefined) nextGithubError = options.nextGithubError;
    if (options.releaseError !== undefined) releaseError = options.releaseError;
    if (options.quotas) quotaReplies = clone(options.quotas);
    if (options.quotaError !== undefined) quotaError = options.quotaError;
    if (options.quotaDelay !== undefined) quotaDelay = options.quotaDelay;
    if (options.quotaIgnoreCancellation !== undefined) quotaIgnoreCancellation = options.quotaIgnoreCancellation;
    if (options.program) Object.assign(program, options.program);
    if (options.control) Object.assign(control, options.control);
    if (options.capabilities) Object.assign(capabilities, options.capabilities);
    if (options.configError) configError = options.configError;
    if (options.diagnostics) diagnostics = clone(options.diagnostics);
    if (options.delay !== undefined) delay = options.delay;
    if (options.revealDelay !== undefined) revealDelay = options.revealDelay;
    if (options.openError !== undefined) openError = options.openError;
    if (options.openResult !== undefined) openResult = clone(options.openResult);
    if (options.nextSaveError) nextSaveError = options.nextSaveError;
    if (options.nextPreferenceError) nextPreferenceError = options.nextPreferenceError;
    if (options.route) route = clone(options.route);
  },
  refresh() { document.dispatchEvent(new Event('visibilitychange')); },
  compatibility(report, error = null) {
    compatibilityReport = clone(report);
    compatibilityError = error;
    const result = () => compatibilityError ? failure(compatibilityError, 'Synthetic compatibility failure')
      : { ok: true, value: clone(compatibilityReport) };
    const mutate = (method, request) => {
      compatibilityCalls.push({ method, request: clone(request) });
      if (!compatibilityReport || request.hostVersion !== compatibilityReport.hostVersion
        || request.pluginVersion !== compatibilityReport.pluginVersion) return failure('COMPATIBILITY_PAIR_MISMATCH', 'Synthetic pair changed');
      if (request.expectedRevision !== compatibilityReport.revision) return failure('COMPATIBILITY_CONFLICT', 'Synthetic revision changed');
      if (method === 'confirmCompatibility' && request.acceptRisk !== true) return failure('COMPATIBILITY_REQUEST_INVALID', 'Explicit consent required');
      compatibilityReport = { ...compatibilityReport, notified: true, revision: 'b'.repeat(64),
        ...(method === 'confirmCompatibility' ? { confirmed: true, coreReady: true, phase: 'ready', code: null } : {}) };
      return result();
    };
    ctx.remote.grokSearchCompatibility = {
      async compatibilityReport() { compatibilityCalls.push({ method: 'compatibilityReport' }); return result(); },
      async recheckCompatibility() { compatibilityCalls.push({ method: 'recheckCompatibility' }); return result(); },
      async confirmCompatibility(request) { return mutate('confirmCompatibility', request); },
      async acknowledgeCompatibilityNotice(request) { return mutate('acknowledgeCompatibilityNotice', request); },
    };
  },
  get compatibilityCalls() { return clone(compatibilityCalls); },
  get state() { return { snapshot: snapshot(), prefs: clone(prefs), content: clone(content),
    calls: clone(calls), counters: clone(counters), fiberErrors }; },
};
