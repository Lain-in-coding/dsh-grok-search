import { CONFIG_FIELDS } from './shared-config.mjs';

// Internal-only metadata: a host request cannot supply this through JSON.
export const SEARCH_EXECUTION = Symbol('dsh.search.execution');
export const SEARCH_SNAPSHOT = Symbol('dsh.search.snapshot');
export const SEARCH_DIAGNOSTIC = Symbol('dsh.search.diagnostic');
const RUST_SOURCE_PROVIDERS = new Set(['tavily', 'exa', 'tinyfish', 'firecrawl']);
const ALL_SOURCE_PROVIDERS = ['tavily', 'exa', 'tinyfish', 'firecrawl', 'keenable'];
const PLUGIN_ONLY_CONFIG = new Set(['keenable_api_url', 'keenable_api_key', 'keenable_enabled']);

export function searchConfigValues(value) {
  const fields = value?.effective ?? value?.fields ?? value ?? {};
  return Object.fromEntries(Object.entries(fields).map(([key, item]) => [
    key, structuredClone(item && typeof item === 'object' && Object.hasOwn(item, 'value') ? item.value : item),
  ]));
}

export function capturedExecution(value, config) {
  if (!value?.execution) return undefined;
  const execution = structuredClone(value.execution);
  execution.envOverrides = { ...execution.envOverrides };
  for (const [key, spec] of Object.entries(CONFIG_FIELDS)) {
    if (!Object.hasOwn(config, key) || PLUGIN_ONLY_CONFIG.has(key)) continue;
    let current = config[key];
    if (key === 'source_providers') {
      // grok-search-rs v0.1.26 rejects unknown names in this list, and a
      // rejected file also loses the fields that are not mirrored to env.
      const listed = [...new Set((Array.isArray(current) ? current : String(current ?? '').split(','))
        .map(item => String(item).trim()).filter(id => ALL_SOURCE_PROVIDERS.includes(id)))];
      const order = listed.length ? listed : ALL_SOURCE_PROVIDERS;
      const keenableUsable = config.keenable_enabled !== false
        && typeof config.keenable_api_key === 'string' && config.keenable_api_key.trim() !== ''
        && order.includes('keenable');
      // Only native sources ranked ahead of Keenable are handed to Rust. This
      // keeps the user's priority: if they fail, the plugin's full chain
      // reaches Keenable before any native source placed after it.
      current = (keenableUsable ? order.slice(0, order.indexOf('keenable')) : order)
        .filter(id => RUST_SOURCE_PROVIDERS.has(id));
      if (current.length === 0) {
        // An explicit list containing only plugin-managed sources means all
        // Rust sources are off; an empty env list would mean "canonical order".
        for (const id of RUST_SOURCE_PROVIDERS) execution.envOverrides[CONFIG_FIELDS[`${id}_enabled`].env] = 'false';
      }
    }
    execution.envOverrides[spec.env] = Array.isArray(current) ? current.join(',') : String(current);
  }
  execution.expectedConfigRevision = value.snapshot?.revision;
  return execution;
}
