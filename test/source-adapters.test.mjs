import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceRouter } from '../src/core/source-adapters.mjs';
import { GrokSearchError } from '../src/core/errors.mjs';
import { capturedExecution } from '../src/core/search-config.mjs';

const baseConfig = () => ({
  tavily_api_url: 'https://tavily.test/', tavily_api_key: 'tvly-key', tavily_enabled: true,
  exa_api_url: 'https://exa.test', exa_api_key: 'exa-key', exa_enabled: true,
  tinyfish_search_api_url: 'https://tinyfish.test/search', tinyfish_api_key: '', tinyfish_enabled: true,
  firecrawl_api_url: 'https://firecrawl.test', firecrawl_api_key: 'fc-key', firecrawl_enabled: true,
  keenable_api_url: 'https://keenable.test', keenable_api_key: '', keenable_enabled: true,
  fallback_sources: 5, timeout_seconds: 60, github_token: '',
});
const asFields = values => ({ fields: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }])) });
const prefsOf = (value = {}) => ({ value: { githubEnabled: true, ...value } });
// Supplementary sources are switched in the shared config, exactly where
// grok-search-rs reads them; plugin preferences no longer gate them.
const without = (config, ...ids) => ({ ...config, ...Object.fromEntries(ids.map(id => [`${id}_enabled`, false])) });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });

function router({ config = baseConfig(), prefs = prefsOf(), fetchImpl }) {
  const calls = [];
  const instance = createSourceRouter({
    getConfig: () => asFields(config), getPreferences: () => prefs,
    fetchImpl: async (url, init) => { calls.push({ url, init }); return fetchImpl(url, init, calls.length); },
  });
  return { instance, calls };
}

test('source response readers release their lock after successful or rejected payloads', async () => {
  for (const body of [
    JSON.stringify({ results: [{ url: 'https://result.test' }] }), 'invalid JSON', 'x'.repeat(2 * 1024 * 1024 + 1),
  ]) {
    const response = new Response(body);
    const { instance } = router({ config: without(baseConfig(), 'exa', 'firecrawl', 'tinyfish'),
      fetchImpl: async () => response });
    try { await instance.search({ query: 'reader cleanup' }); }
    catch (error) { assert.equal(error.code, 'SOURCE_ALL_FAILED'); }
    assert.equal(response.body.locked, false);
  }
});

test('caller cancellation at response EOF cannot become a successful source result', async () => {
  const controller = new AbortController(), reason = new Error('synthetic caller cancellation');
  let response, sent = false;
  const { instance } = router({ config: without(baseConfig(), 'exa', 'firecrawl', 'tinyfish'),
    fetchImpl: async () => {
      response = new Response(new ReadableStream({
        pull(stream) {
          if (!sent) {
            sent = true;
            stream.enqueue(new TextEncoder().encode(JSON.stringify({ results: [{ url: 'https://result.test' }] })));
          } else {
            controller.abort(reason);
            stream.close();
          }
        },
      }));
      return response;
    } });
  await assert.rejects(instance.search({ query: 'cancel at EOF', signal: controller.signal }),
    error => error === reason);
  assert.equal(response.body.locked, false);
});

test('a stalled source body is cancelled before caller cancellation settles', async () => {
  const controller = new AbortController(), reason = new Error('synthetic body cancellation');
  let stream, response, cancelled = 0, started;
  const ready = new Promise(resolve => { started = resolve; });
  const { instance } = router({ config: without(baseConfig(), 'exa', 'firecrawl', 'tinyfish'),
    fetchImpl: async () => {
      response = new Response(new ReadableStream({
        start(value) { stream = value; started(); },
        cancel() { cancelled++; },
      }));
      return response;
    } });
  const pending = instance.search({ query: 'stalled caller cancellation', signal: controller.signal });
  let timer;
  try {
    await ready;
    controller.abort(reason);
    await assert.rejects(Promise.race([pending, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Body remained pending after cancellation.')), 500);
    })]), error => error === reason);
    assert.equal(cancelled, 1);
    assert.equal(response.body.locked, false);
  } finally {
    clearTimeout(timer);
    if (!cancelled) stream.close();
    await pending.catch(() => {});
  }
});

test('source-stage timeout cancels a stalled body and continues to the next enabled source', async () => {
  let stream, response, cancelled = 0;
  const calls = [];
  const { instance } = router({ config: { ...baseConfig(), source_providers: ['tavily', 'exa'] },
    fetchImpl: async url => {
      if (url.includes('exa')) return json({ results: [{ url: 'https://exa.test/after-timeout' }] });
      response = new Response(new ReadableStream({
        start(value) { stream = value; },
        cancel() { cancelled++; },
      }));
      return response;
    } });
  const pending = instance.search({ query: 'stalled stage', remainingMs: () => 150,
    onCall: call => calls.push(call) });
  let timer;
  try {
    const result = await Promise.race([pending, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timed-out body prevented fallback.')), 800);
    })]);
    assert.equal(result.search_provider, 'exa');
    assert.equal(cancelled, 1);
    assert.equal(response.body.locked, false);
    assert.deepEqual(calls.map(call => [call.provider, call.result, call.code ?? '']),
      [['tavily', 'failed', 'TIMEOUT'], ['exa', 'ok', '']]);
  } finally {
    clearTimeout(timer);
    if (!cancelled) stream.close();
    await pending.catch(() => {});
  }
});

test('real HTTP source timeout closes its stalled connection before a later source supplies results', async () => {
  const { createServer } = await import('node:http');
  let tavilyClosed = false;
  const paths = [], calls = [];
  const server = createServer((request, response) => {
    paths.push(request.url);
    request.resume();
    response.writeHead(200, { 'content-type': 'application/json' });
    if (request.url === '/tavily/search') {
      response.once('close', () => { tavilyClosed = true; });
      response.write('{"results":');
    } else response.end(JSON.stringify({ results: [{ url: 'https://example.test/loopback-fallback' }] }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const instance = createSourceRouter({ getConfig: () => ({
    tavily_api_url: origin + '/tavily', tavily_api_key: 'synthetic-loopback-key',
    exa_api_url: origin + '/exa', exa_api_key: 'synthetic-loopback-key',
    source_providers: ['tavily', 'exa'], timeout_seconds: 60,
  }) });
  try {
    const result = await instance.search({ query: 'loopback fallback', remainingMs: () => 500,
      onCall: value => calls.push(value) });
    assert.equal(result.search_provider, 'exa');
    assert.deepEqual(paths, ['/tavily/search', '/exa/search']);
    assert.equal(tavilyClosed, true);
    assert.deepEqual(calls.map(value => [value.provider, value.result, value.code ?? '']),
      [['tavily', 'failed', 'TIMEOUT'], ['exa', 'ok', '']]);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('invalid UTF-8 from a source cannot invent a replacement-character reference and stop fallback', async () => {
  const { createServer } = await import('node:http');
  const paths = [], calls = [];
  const server = createServer((request, response) => {
    paths.push(request.url);
    request.resume();
    response.writeHead(200, { 'content-type': 'application/json' });
    if (request.url === '/tavily/search') response.end(Buffer.concat([
      Buffer.from('{"results":[{"url":"https://example.test/invalid/'),
      Buffer.from([0x80]),
      Buffer.from('","content":"not-valid-utf8"}]}'),
    ]));
    else response.end(JSON.stringify({ results: [{ url: 'https://example.test/valid-fallback' }] }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const instance = createSourceRouter({ getConfig: () => ({
    tavily_api_url: origin + '/tavily', tavily_api_key: 'synthetic-loopback-key',
    exa_api_url: origin + '/exa', exa_api_key: 'synthetic-loopback-key',
    source_providers: ['tavily', 'exa'],
  }) });
  try {
    const result = await instance.search({ query: 'synthetic invalid encoding', onCall: call => calls.push(call) });
    assert.equal(result.search_provider, 'exa');
    assert.deepEqual(result.sources, [{ url: 'https://example.test/valid-fallback' }]);
    assert.deepEqual(paths, ['/tavily/search', '/exa/search']);
    assert.deepEqual(calls.map(call => [call.provider, call.result, call.code ?? '']),
      [['tavily', 'failed', 'INVALID_RESPONSE'], ['exa', 'ok', '']]);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('valid Unicode split across response chunks remains exact, including literal replacement characters', async () => {
  const reference = 'https://example.test/unicode/\uFFFD';
  const content = 'valid \u{1F642} \uFFFD text';
  const bytes = Buffer.from(JSON.stringify({ results: [{ url: reference, content }] }));
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  }));
  const { instance, calls } = router({ config: without(baseConfig(), 'exa', 'firecrawl', 'tinyfish'),
    fetchImpl: async () => response });
  const result = await instance.search({ query: 'synthetic valid encoding' });
  assert.deepEqual(result.sources, [{ url: reference, snippet: content }]);
  assert.equal(calls.length, 1);
  assert.equal(response.body.locked, false);
});

test('strict UTF-8 decoding does not silently repair a BOM-prefixed invalid JSON response', async () => {
  const response = new Response(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from(JSON.stringify({ results: [{ url: 'https://example.test/bom' }] }))]));
  const { instance, calls } = router({ config: without(baseConfig(), 'exa', 'firecrawl', 'tinyfish'),
    fetchImpl: async () => response });
  await assert.rejects(instance.search({ query: 'synthetic BOM response' }), error =>
    error.code === 'SOURCE_ALL_FAILED' && error.details.failures[0].code === 'INVALID_RESPONSE');
  assert.equal(calls.length, 1);
  assert.equal(response.body.locked, false);
});

test('request contracts follow grok-search-rs v0.1.26 for every source', async () => {
  const config = { ...baseConfig(), tinyfish_api_key: 'tf-key' };
  const { instance, calls } = router({ config, fetchImpl: async () => json({}, 503) });
  await assert.rejects(() => instance.search({ query: 'hello world', maxResults: 3 }),
    error => error.code === 'SOURCE_ALL_FAILED');
  const [tavily, exa, tinyfish, firecrawl] = calls;
  assert.equal(tavily.url, 'https://tavily.test/search');
  assert.equal(tavily.init.method, 'POST');
  assert.equal(tavily.init.headers.authorization, 'Bearer tvly-key');
  assert.deepEqual(JSON.parse(tavily.init.body), { query: 'hello world', max_results: 3, include_answer: false, include_usage: true });
  assert.equal(exa.url, 'https://exa.test/search');
  assert.equal(exa.init.headers['x-api-key'], 'exa-key');
  assert.deepEqual(JSON.parse(exa.init.body), { query: 'hello world', numResults: 3 });
  assert.equal(tinyfish.init.method, 'GET');
  assert.equal(tinyfish.init.body, undefined);
  assert.equal(tinyfish.init.headers['X-API-Key'], 'tf-key');
  assert.equal(new URL(tinyfish.url).pathname, '/search');
  assert.equal(new URL(tinyfish.url).searchParams.get('query'), 'hello world');
  assert.equal(firecrawl.url, 'https://firecrawl.test/v2/search');
  assert.equal(firecrawl.init.headers.authorization, 'Bearer fc-key');
  assert.deepEqual(JSON.parse(firecrawl.init.body), { query: 'hello world', limit: 3 });
  assert.ok(calls.every(call => call.init.redirect === 'error'));
});

test('a slow first source cannot consume the whole fallback window', async () => {
  const config = without(baseConfig(), 'tinyfish', 'firecrawl');
  const { instance, calls } = router({ config, fetchImpl: (url, { signal }) => {
    if (url.includes('tavily')) return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
    return json({ results: [{ url: 'https://result.test' }] });
  } });
  const deadline = performance.now() + 250;
  const result = await instance.search({ query: 'q', remainingMs: () => deadline - performance.now() });
  assert.equal(result.search_provider, 'exa');
  assert.equal(calls.length, 2);
  assert.ok(performance.now() < deadline + 100);
});

test('empty keys do not become successful keys when another Tavily key works', async () => {
  const { instance } = router({ config: { ...baseConfig(), tavily_api_key: 'one,two' },
    fetchImpl: async (url, init, index) => json({ results: index === 1 ? [{ url: 'https://result.test' }] : [] }) });
  const result = await instance.diagnoseProvider('tavily');
  assert.equal(result.partial, true);
  assert.match(result.message, /1\/2/);
});

test('observed calls report actual retries and interface credits, never credential values', async () => {
  const observed = [];
  const config = without({ ...baseConfig(), tavily_api_key: 'first,second' }, 'exa', 'tinyfish', 'firecrawl');
  const { instance } = router({ config, fetchImpl: async (url, init, index) => index === 1
    ? json({}, 429) : json({ results: [{ url: 'https://result.test' }], usage: { credits: 1 } }) });
  await instance.search({ query: 'q', onCall: value => observed.push(value) });
  assert.equal(observed.length, 2);
  assert.deepEqual(observed.map(row => [row.keyIndex, row.operation, row.result]), [[0, 'search', 'failed'], [1, 'retry', 'ok']]);
  assert.equal(observed[1].charge.amount, 1);
  assert.equal(JSON.stringify(observed).includes('second'), false);
});

test('Tavily retry cancellation preserves the attempt operation and caller reason', async () => {
  const controller = new AbortController(), reason = new DOMException('synthetic cancellation', 'AbortError');
  const observed = [], progress = [];
  const config = { ...baseConfig(), tavily_api_key: 'synthetic-first,synthetic-second' };
  const { instance, calls } = router({ config, fetchImpl: async (_url, init, index) => {
    if (index === 1) return json({}, 429);
    return new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      controller.abort(reason);
    });
  } });
  await assert.rejects(instance.search({ query: 'retry cancellation', signal: controller.signal,
    onCall: value => observed.push(value), onProgress: value => progress.push(value) }), error => error === reason);
  assert.equal(calls.length, 2, 'cancellation does not dispatch another key or supplier');
  assert.deepEqual(progress.map(row => [row.provider, row.keyIndex, row.operation]),
    [['tavily', 0, 'search'], ['tavily', 1, 'retry']]);
  assert.deepEqual(observed.map(row => [row.provider, row.keyIndex, row.operation, row.result, row.code]),
    [['tavily', 0, 'search', 'failed', 'HTTP_429'], ['tavily', 1, 'retry', 'cancelled', 'CANCELLED']]);
  assert.doesNotMatch(JSON.stringify({ observed, progress }), /synthetic-first|synthetic-second/);
});

test('Exa dollar costs are estimates from the response, never a made-up price per result', async () => {
  const observed = [];
  const config = without(baseConfig(), 'tavily', 'tinyfish', 'firecrawl');
  const { instance } = router({ config, fetchImpl: async () =>
    json({ results: [{ url: 'https://result.test' }], costDollars: { total: 0.007 } }) });
  await instance.search({ query: 'q', onCall: value => observed.push(value) });
  assert.deepEqual(observed[0].charge, { basis: 'estimated', amount: 0.007, unit: 'USD' });
});

test('firecrawl keeps an explicit /v1 or /v2 base and reads data.web first', async () => {
  for (const [base, expected] of [['https://fc.test/v1', 'https://fc.test/v1/search'], ['https://fc.test/gw/v2/', 'https://fc.test/gw/v2/search']]) {
    const config = without({ ...baseConfig(), firecrawl_api_url: base }, 'tavily', 'exa');
    const { instance, calls } = router({ config,
      fetchImpl: async () => json({ data: { web: [{ url: 'https://example.com/a', title: 'A', description: 'alpha' }] } }) });
    const result = await instance.search({ query: 'q' });
    assert.equal(calls[0].url, expected);
    assert.equal(result.search_provider, 'firecrawl');
    assert.deepEqual(result.sources, [{ url: 'https://example.com/a', title: 'A', snippet: 'alpha' }]);
  }
});

test('tavily drops low-score results and rotates keys only on key-scoped status', async () => {
  const config = without({ ...baseConfig(), tavily_api_key: ' k1, k2 ,,k3' }, 'exa', 'firecrawl');
  const rotating = router({ config, fetchImpl: async (_url, init) =>
    init.headers.authorization === 'Bearer k1' ? json({}, 429)
      : json({ results: [{ url: 'https://low.example', score: 0.05 }, { url: 'https://high.example', title: 'H', content: 'c', score: 0.8 }, 'https://bare.example'] }) });
  const result = await rotating.instance.search({ query: 'q' });
  assert.deepEqual(rotating.calls.map(call => call.init.headers.authorization), ['Bearer k1', 'Bearer k2']);
  assert.deepEqual(result.sources.map(source => source.url), ['https://high.example', 'https://bare.example']);
  assert.equal(result.sources[0].snippet, 'c');

  const serverError = router({ config, fetchImpl: async () => json({}, 500) });
  await assert.rejects(() => serverError.instance.search({ query: 'q' }), error => error.code === 'SOURCE_ALL_FAILED'
    && error.details.failures[0].code === 'HTTP_500');
  assert.equal(serverError.calls.length, 1, 'a non key-scoped failure must not try the next key');
});

test('only tavily splits comma separated keys', async () => {
  const config = without({ ...baseConfig(), exa_api_key: 'exa,with,commas' }, 'tavily');
  const { instance, calls } = router({ config,
    fetchImpl: async () => json({ results: [{ url: 'https://exa.example', summary: 's', publishedDate: '2026-01-01' }] }) });
  const result = await instance.search({ query: 'q' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.headers['x-api-key'], 'exa,with,commas');
  assert.deepEqual(result.sources, [{ url: 'https://exa.example', snippet: 's', publishedAt: '2026-01-01' }]);
});

test('exhausted Tavily keys are all tried before the next supplier', async () => {
  const config = { ...baseConfig(), source_providers: ['tavily', 'firecrawl', 'exa', 'tinyfish'],
    tavily_api_key: 'synthetic-one,synthetic-two,synthetic-three,synthetic-four' };
  const events = [];
  const { instance, calls } = router({ config,
    fetchImpl: async url => url.startsWith('https://tavily.test/')
      ? json({}, 429) : json({ data: { web: [{ url: 'https://result.test/after-exhaustion' }] } }) });
  const result = await instance.search({ query: 'q', onCall: event => events.push(event) });
  assert.equal(result.search_provider, 'firecrawl');
  assert.deepEqual(calls.map(call => new URL(call.url).hostname),
    ['tavily.test', 'tavily.test', 'tavily.test', 'tavily.test', 'firecrawl.test']);
  assert.deepEqual(events.map(event => [event.provider, event.keyIndex, event.result]),
    [['tavily', 0, 'failed'], ['tavily', 1, 'failed'], ['tavily', 2, 'failed'],
      ['tavily', 3, 'failed'], ['firecrawl', 0, 'ok']]);
  assert.deepEqual(result.diagnostic.failures.map(row => [row.provider, row.code]), [['tavily', 'HTTP_429']]);
});

test('unusable result URLs do not count as success or prevent the next source', async () => {
  const invalid = [
    'https://[invalid-url',
    'https://synthetic-user:synthetic-pass@example.invalid/private',
    { url: 'https://[invalid-object', title: 'Malformed URL' },
    { url: 'https://synthetic-user@example.invalid/private', title: 'Credential URL' },
  ];
  const { instance, calls } = router({ fetchImpl: async url => json({
    results: url.includes('tavily') ? invalid : [{ url: 'https://example.com/valid', title: 'Valid' }],
  }) });
  const diagnosis = await instance.diagnoseProvider('tavily');
  assert.equal(diagnosis.status, 'empty');
  assert.equal(diagnosis.code, 'EMPTY');
  assert.equal(diagnosis.keys[0].results, undefined);
  calls.length = 0;
  const result = await instance.search({ query: 'offline URL validation' });
  assert.deepEqual(calls.map(call => new URL(call.url).hostname), ['tavily.test', 'exa.test']);
  assert.equal(result.search_provider, 'exa');
  assert.equal(result.sources[0].url, 'https://example.com/valid');
  assert.equal(result.diagnostic.failures[0].code, 'EMPTY');
  assert.ok(!JSON.stringify(result).includes('synthetic-pass'));
});

test('each source filters unsafe URLs before applying the result limit', async () => {
  for (const provider of ['tavily', 'exa', 'tinyfish', 'firecrawl']) {
    const config = without({ ...baseConfig(), tinyfish_api_key: 'tf-key' },
      ...['tavily', 'exa', 'tinyfish', 'firecrawl'].filter(id => id !== provider));
    const rows = [{ url: 'https://[invalid' }, { url: 'https://user:pass@example.invalid' },
      { url: 'https://example.com/valid', title: 'Valid' }];
    const { instance } = router({ config, fetchImpl: async () =>
      json(provider === 'firecrawl' ? { data: { web: rows } } : { results: rows }) });
    const result = await instance.search({ query: 'offline URL validation', maxResults: 1 });
    assert.equal(result.search_provider, provider);
    assert.deepEqual(result.sources, [{ url: 'https://example.com/valid', title: 'Valid' }]);
  }
});

test('TinyFish retains later usable links when early rows are duplicated or exceed the output budget', async t => {
  for (const mode of ['duplicate', 'output-budget']) await t.test(mode, async () => {
    const first = { url: 'https://example.invalid/first' }, recovered = { url: 'https://example.invalid/recovered' };
    const rows = mode === 'duplicate' ? [first, first, recovered]
      : [{ url: 'https://example.invalid/' + 'x'.repeat(400) }, recovered];
    const config = { ...baseConfig(), source_providers: ['tinyfish'], tinyfish_api_key: 'synthetic-tinyfish-key',
      ...(mode === 'output-budget' ? { response_max_chars: 120 } : {}) };
    const { instance, calls } = router({ config, fetchImpl: async () => json({ results: rows }) });
    const result = await instance.search({ query: 'later usable sources', maxResults: mode === 'duplicate' ? 2 : 1 });
    assert.deepEqual(result.sources.map(source => source.url),
      (mode === 'duplicate' ? [first, recovered] : [recovered]).map(source => source.url));
    assert.equal(result.search_provider, 'tinyfish');
    assert.equal(result.truncated, true);
    assert.equal(calls.length, 1);
  });
});

test('invalid URLs from every source fail explicitly instead of returning empty success', async () => {
  const { instance } = router({ fetchImpl: async () => json({ results: ['https://[invalid'] }) });
  await assert.rejects(instance.search({ query: 'offline URL validation' }), error =>
    error.code === 'SOURCE_ALL_FAILED' && error.details.failures.length === 3
    && error.details.failures.every(row => row.code === 'EMPTY'));
});

test('diagnosis covers every key, skips disabled sources and separates empty from failure', async () => {
  const config = without({ ...baseConfig(), tavily_api_key: 'good,bad' }, 'firecrawl');
  const { instance, calls } = router({ config,
    fetchImpl: async (url, init) => {
      if (url.includes('tavily')) return init.headers.authorization === 'Bearer bad' ? json({ detail: 'SECRET-BODY' }, 401)
        : json({ results: [{ url: 'https://ok.example', score: 0.9 }] });
      return json({ results: [] });
    } });
  const tavily = await instance.diagnoseProvider('tavily');
  assert.equal(tavily.status, 'ok');
  assert.equal(tavily.partial, true);
  assert.equal(tavily.keyCount, 2);
  assert.deepEqual(tavily.keys.map(key => key.status), ['ok', 'failed']);
  assert.equal(tavily.keys[1].code, 'HTTP_401');
  assert.equal(tavily.keys[1].httpStatus, 401);
  assert.ok(!JSON.stringify(tavily).includes('SECRET-BODY'));
  assert.ok(!JSON.stringify(tavily).includes('good') && !JSON.stringify(tavily).includes('Bearer'));
  const exa = await instance.diagnoseProvider('exa');
  assert.equal(exa.status, 'empty');
  assert.equal(exa.code, 'EMPTY');
  const tinyfish = await instance.diagnoseProvider('tinyfish');
  assert.equal(tinyfish.status, 'not-configured');
  const firecrawl = await instance.diagnoseProvider('firecrawl');
  assert.equal(firecrawl.status, 'disabled');
  assert.equal(calls.filter(call => call.url.includes('firecrawl') || call.url.includes('tinyfish')).length, 0);
  await assert.rejects(() => instance.diagnoseProvider('unknown'), error => error.code === 'SOURCE_UNKNOWN');
});

test('a legacy preference snapshot without read consent skips GitHub diagnostics before scheduling', async () => {
  const config = { ...baseConfig(), github_token: 'synthetic-token' };
  const { instance, calls } = router({ config, prefs: prefsOf({ sidebarShortcutEnabled: true }), fetchImpl: async () => json({}) });
  let scheduled = 0;
  const schedule = work => { scheduled++; return work(undefined, () => 1000); };
  for (const options of [{}, { schedule }]) {
    assert.equal((await instance.diagnoseProvider('github', options)).status, 'disabled');
    assert.equal(calls.length, 0);
    assert.equal(scheduled, 0);
  }
});

test('github diagnosis skips unconfigured and disabled targets and reports actual token failure', async () => {
  const prefs = prefsOf({ githubReadEnabled: true });
  const anonymous = router({ prefs, fetchImpl: async () => assert.fail('unconfigured GitHub must not be requested') });
  const open = await anonymous.instance.diagnoseProvider('github');
  assert.equal(open.status, 'not-configured');
  assert.equal(anonymous.calls.length, 0);

  const config = { ...baseConfig(), github_token: 'ghp_bad' };
  const rejected = router({ config, prefs, fetchImpl: async () => json({ message: 'Bad credentials ghp_bad' }, 401) });
  const failed = await rejected.instance.diagnoseProvider('github');
  assert.equal(failed.status, 'failed');
  assert.equal(failed.httpStatus, 401);
  assert.match(failed.message, /Token/);
  assert.ok(!JSON.stringify(failed).includes('ghp_bad'));

  const disabled = router({ config, prefs: prefsOf({ githubEnabled: false, githubReadEnabled: true }), fetchImpl: async () => assert.fail() });
  assert.equal((await disabled.instance.diagnoseProvider('github')).status, 'disabled');
  assert.equal(disabled.calls.length, 0);
});

test('fallback results are capped by fallback_sources and keep provider metadata', async () => {
  const config = { ...baseConfig(), fallback_sources: 2 };
  const { instance, calls } = router({ config, fetchImpl: async url => url.includes('tavily') ? json({}, 401)
    : json({ results: [1, 2, 3, 4].map(index => ({ url: `https://exa.example/${index}` })) }) });
  const result = await instance.search({ query: 'q', maxResults: 5 });
  assert.equal(result.search_provider, 'exa');
  assert.equal(result.fallback_used, true);
  assert.equal(result.sources.length, 2);
  assert.equal(JSON.parse(calls[1].init.body).numResults, 2);
  assert.deepEqual(result.diagnostic.failures, [{ provider: 'tavily', code: 'HTTP_401', httpStatus: 401, message: 'API Key 无效或已失效。' }]);
});

test('fallback_sources 0 sends no supplementary request; missing or invalid values still mean 5', async () => {
  const onlyTavily = without(baseConfig(), 'exa', 'firecrawl');
  const noKey = router({ config: { ...onlyTavily, tavily_api_key: '', fallback_sources: 0 },
    fetchImpl: async () => json({}) });
  await assert.rejects(noKey.instance.search({ query: 'q' }), { code: 'FALLBACK_SOURCES_ZERO' });
  assert.equal(noKey.calls.length, 0);
  const zero = router({ config: { ...onlyTavily, fallback_sources: 0 },
    fetchImpl: async () => json({ results: [{ url: 'https://unexpected.example' }] }) });
  await assert.rejects(zero.instance.search({ query: 'q', maxResults: 3 }), error => {
    assert.equal(error.code, 'FALLBACK_SOURCES_ZERO');
    assert.match(error.message, /fallback_sources/);
    assert.doesNotMatch(error.message, /https?:|tvly-key/);
    return true;
  });
  assert.equal(zero.calls.length, 0);
  // Diagnostics are explicit user tests with their own fixed limit.
  assert.equal((await zero.instance.diagnoseProvider('tavily')).status, 'ok');
  assert.equal(zero.calls.length, 1);
  assert.equal((await zero.instance.diagnose()).find(row => row.provider === 'tavily').status, 'ok');
  assert.equal(zero.calls.length, 2);
  for (const fallbackSources of [undefined, -1, 2.5, '3', Number.MAX_SAFE_INTEGER + 1]) {
    const { instance, calls } = router({ config: { ...onlyTavily, fallback_sources: fallbackSources },
      fetchImpl: async () => json({ results: [{ url: 'https://served.example' }] }) });
    const result = await instance.search({ query: 'q', maxResults: 10 });
    assert.equal(result.search_provider, 'tavily');
    assert.equal(calls.length, 1);
    assert.equal(JSON.parse(calls[0].init.body).max_results, 5, String(fallbackSources));
  }
});

test('fallback serializes within shared character budget without routing metadata consuming it', async () => {
  const { instance } = router({ config: { ...baseConfig(), response_max_chars: 500 },
    fetchImpl: async () => json({ results: [{ url: 'https://a.test', title: 'x'.repeat(200),
      content: '\\"🙂'.repeat(2000), score: .8 }] }) });
  const answer = await instance.search({ query: 'budget', maxResults: 1 });
  assert.ok(JSON.stringify(answer).length <= 500);
  assert.equal(answer.truncated, true);
  assert.equal(answer.search_provider, 'tavily');
  assert.equal(answer.fallback_used, true);
  assert.deepEqual(Object.keys(answer), ['content', 'sources', 'truncated']);
  const bad = router({ config: { ...baseConfig(), response_max_chars: 0 },
    fetchImpl: async () => { throw new Error('must not run'); } });
  await assert.rejects(bad.instance.search({ query: 'q' }), { code: 'GROK_CONFIG_INVALID' });
  assert.equal(bad.calls.length, 0);
});

test('sources removed by the output budget cannot stop fallback as an empty success', async () => {
  const config = { ...baseConfig(), source_providers: ['tavily', 'exa'], response_max_chars: 100 };
  const longUrl = 'https://example.test/' + 'a'.repeat(1000);
  const { instance, calls } = router({ config, fetchImpl: async url =>
    json({ results: [{ url: url.includes('tavily') ? longUrl : 'https://a.test' }] }) });
  const result = await instance.search({ query: 'bounded links' });
  assert.equal(result.search_provider, 'exa');
  assert.deepEqual(result.sources, [{ url: 'https://a.test' }]);
  assert.equal(result.diagnostic.failures[0].code, 'OUTPUT_LIMIT');
  assert.equal(calls.length, 2);
  assert.ok(JSON.stringify(result).length <= 100);
  const allLong = router({ config, fetchImpl: async () => json({ results: [{ url: longUrl }] }) });
  await assert.rejects(allLong.instance.search({ query: 'bounded links' }), error =>
    error.code === 'SOURCE_ALL_FAILED' && error.details.failures.length === 2
      && error.details.failures.every(row => row.code === 'OUTPUT_LIMIT'));
});

test('network, redirect, invalid URL and oversized responses fail closed with fixed messages', async () => {
  const onlyTavily = without(baseConfig(), 'exa', 'firecrawl');
  const network = router({ config: onlyTavily, fetchImpl: async () => {
    throw Object.assign(new TypeError('fetch failed https://tavily.test?key=tvly-key'), { cause: { code: 'ENOTFOUND' } });
  } });
  await assert.rejects(() => network.instance.search({ query: 'q' }), error => {
    const failure = error.details.failures[0];
    return error.code === 'SOURCE_ALL_FAILED' && failure.code === 'NETWORK' && !failure.message.includes('tvly-key');
  });
  const diagnosis = await network.instance.diagnoseProvider('tavily');
  assert.equal(diagnosis.keys[0].cause, 'ENOTFOUND');

  const invalid = router({ config: { ...onlyTavily, tavily_api_url: 'file:///etc/passwd' },
    fetchImpl: async () => json({}) });
  assert.equal((await invalid.instance.diagnoseProvider('tavily')).code, 'URL_INVALID');
  await assert.rejects(() => invalid.instance.search({ query: 'q' }), error => error.code === 'SOURCE_NOT_CONFIGURED');
  assert.equal(invalid.calls.length, 0);

  const huge = router({ config: onlyTavily, fetchImpl: async () => new Response('x'.repeat(2 * 1024 * 1024 + 16)) });
  assert.equal((await huge.instance.diagnoseProvider('tavily')).code, 'RESPONSE_TOO_LARGE');
});

test('an empty query and a fully unconfigured router are explicit errors', async () => {
  const config = { ...baseConfig(), tavily_api_key: '', exa_api_key: '', firecrawl_api_key: '' };
  const { instance, calls } = router({ config, fetchImpl: async () => json({}) });
  assert.equal(instance.snapshot().available, false);
  await assert.rejects(() => instance.search({ query: '  ' }), error => error.code === 'SOURCE_QUERY_INVALID');
  await assert.rejects(() => instance.search({ query: 'q' }), error => error.code === 'SOURCE_NOT_CONFIGURED');
  assert.equal(calls.length, 0);
});

test('config and preference failures are not disguised as missing keys or default switches', async () => {
  for (const which of ['configuration', 'preferences']) {
    let requests = 0;
    const error = new GrokSearchError(which === 'configuration' ? 'CONFIG_PARSE_FAILED' : 'PREFERENCES_READ_FAILED',
      which === 'configuration' ? '配置语法无效。' : '偏好无法读取。');
    const instance = createSourceRouter({
      getConfig: () => { if (which === 'configuration') throw error; return asFields(baseConfig()); },
      getPreferences: () => { if (which === 'preferences') throw error; return prefsOf(); },
      fetchImpl: async () => { requests++; return json({}); },
    });
    assert.throws(instance.snapshot, caught => caught === error);
    await assert.rejects(instance.search({ query: 'q' }), caught => caught === error);
    await assert.rejects(instance.diagnoseProvider('exa'), caught => caught === error);
    await assert.rejects(instance.diagnoseProvider('github'), caught => caught === error);
    assert.equal(requests, 0);
  }
});

test('the chain order and on/off come from the shared source_providers and *_enabled fields', async () => {
  const ok = json({ results: [{ url: 'https://served.example', score: 0.9 }] });
  // An explicit list sets the order and excludes unnamed sources, as grok-search-rs does.
  const ordered = router({ config: { ...baseConfig(), source_providers: ['firecrawl', 'exa'] },
    fetchImpl: async url => url.includes('firecrawl') ? json({}, 503) : json({ results: [{ url: 'https://exa.example' }] }) });
  assert.deepEqual(ordered.instance.snapshot().order, ['firecrawl', 'exa', 'tavily', 'tinyfish', 'keenable']);
  assert.equal(ordered.instance.snapshot().states.tavily, 'disabled');
  const result = await ordered.instance.search({ query: 'q' });
  assert.equal(result.search_provider, 'exa');
  assert.deepEqual(ordered.calls.map(call => new URL(call.url).hostname), ['firecrawl.test', 'exa.test']);
  // The environment form is a comma separated list; an unknown name is ignored.
  const csv = router({ config: { ...baseConfig(), source_providers: ' exa , unknown,tavily' }, fetchImpl: async () => ok.clone() });
  assert.deepEqual(csv.instance.snapshot().enabled, ['exa', 'tavily']);
  // Old plugin-private order/on-off fields cannot create a second chain.
  const legacy = router({ prefs: { value: { sourceOrder: ['firecrawl', 'exa', 'tinyfish', 'tavily'],
    sourceEnabled: { tavily: false, exa: false, tinyfish: false, firecrawl: false } } }, fetchImpl: async () => ok.clone() });
  assert.deepEqual(legacy.instance.snapshot().enabled, ['tavily', 'exa', 'firecrawl']);
});

test('maxResults: 0 probes upstream with minimum valid limit and returns empty sources; OUTPUT_LIMIT fails before onCall', async () => {
  let upstreamLimit = null;
  const zero = router({
    config: { ...baseConfig(), source_providers: ['exa'] },
    fetchImpl: async (_url, init) => {
      upstreamLimit = JSON.parse(init.body).numResults;
      return json({ results: [{ url: 'https://exa.example/1', title: 'One' }] });
    },
  });
  const empty = await zero.instance.search({ query: 'probe', maxResults: 0 });
  assert.equal(upstreamLimit, 1);
  assert.deepEqual(empty.sources, []);

  const events = [];
  const tiny = router({
    config: { ...baseConfig(), source_providers: ['exa'], response_max_chars: 100 },
    fetchImpl: async () => json({ results: [{ url: 'https://exa.example/' + 'long-path-'.repeat(12), title: 'Long' }] }),
  });
  await assert.rejects(
    tiny.instance.search({ query: 'tiny', onCall: event => events.push(event) }),
    error => error.code === 'SOURCE_ALL_FAILED' && error.details?.failures?.[0]?.code === 'OUTPUT_LIMIT',
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].result, 'failed');
  assert.equal(events[0].code, 'OUTPUT_LIMIT');
});


test('network diagnostics retain known transport codes but never arbitrary token-shaped causes', async () => {
  const { instance } = router({ config: without(baseConfig(), 'exa', 'firecrawl', 'tinyfish'),
    fetchImpl: async () => { throw Object.assign(new TypeError('private upstream body'), {
      cause: { code: 'TOKEN_SHAPED_PRIVATE_VALUE' },
    }); } });
  const result = await instance.diagnoseProvider('tavily');
  assert.equal(result.code, 'NETWORK');
  assert.equal(result.keys[0].cause, undefined);
  assert.doesNotMatch(JSON.stringify(result), /TOKEN_SHAPED_PRIVATE_VALUE|private upstream body/);
});

test('Keenable uses the keyed v1 endpoint and maps results and reported credits', async () => {
  const config = without({ ...baseConfig(), keenable_api_key: 'keen_synthetic' },
    'tavily', 'exa', 'tinyfish', 'firecrawl');
  const events = [];
  const { instance, calls } = router({ config, fetchImpl: async () => json({
    query: 'q', mode: 'pro', results: [
      { title: 'Keenable result', url: 'https://example.test/a', snippet: 'alpha',
        published_at: '2026-10-30T00:00:00Z', acquired_at: '2026-11-03T08:57:22Z' },
      { title: 'No date', url: 'https://example.test/b', snippet: 'beta' },
    ],
    usage: { sku: 'search.pro', amount: 1, credits: 1, paid: false, credits_remaining: 99999 },
  }) });
  const result = await instance.search({ query: 'q', maxResults: 3, onCall: value => events.push(value) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://keenable.test/v1/search');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['x-api-key'], 'keen_synthetic');
  assert.equal(calls[0].init.headers['content-type'], 'application/json');
  assert.equal(calls[0].init.redirect, 'error');
  assert.deepEqual(JSON.parse(calls[0].init.body), { query: 'q', max_results: 3, snippet_max_length: 1200 });
  assert.equal(result.search_provider, 'keenable');
  assert.equal(result.fallback_used, true);
  assert.deepEqual(result.sources, [
    { url: 'https://example.test/a', title: 'Keenable result', snippet: 'alpha', publishedAt: '2026-10-30T00:00:00Z' },
    { url: 'https://example.test/b', title: 'No date', snippet: 'beta' },
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].provider, 'keenable');
  assert.equal(events[0].keyIndex, 0);
  assert.equal(events[0].result, 'ok');
  assert.deepEqual(events[0].charge, { amount: 1, unit: 'credits', basis: 'reported' });
  assert.ok(!JSON.stringify(result).includes('keen_synthetic'));
  const diagnosis = await instance.diagnoseProvider('keenable');
  assert.equal(diagnosis.status, 'ok');
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[1].init.body).max_results, 1);
});

test('Keenable accepts a /v1 base without doubling it and surfaces 402 credit exhaustion', async () => {
  const config = without({ ...baseConfig(), keenable_api_key: 'keen_synthetic', keenable_api_url: 'https://keenable.test/v1/' },
    'tavily', 'exa', 'tinyfish', 'firecrawl');
  const okRouter = router({ config, fetchImpl: async () => json({ results: [{ url: 'https://example.test/ok' }] }) });
  const ok = await okRouter.instance.search({ query: 'q' });
  assert.equal(okRouter.calls[0].url, 'https://keenable.test/v1/search');
  assert.equal(ok.search_provider, 'keenable');
  assert.deepEqual(ok.sources, [{ url: 'https://example.test/ok' }]);
  const exhausted = router({ config, fetchImpl: async () => json({ error: 'Payment required', code: 'insufficient_credits' }, 402) });
  await assert.rejects(exhausted.instance.search({ query: 'q' }), error => {
    const failure = error.details.failures[0];
    return error.code === 'SOURCE_ALL_FAILED' && failure.provider === 'keenable' && failure.code === 'HTTP_402'
      && failure.httpStatus === 402 && /额度/.test(failure.message);
  });
  const limited = router({ config, fetchImpl: async () => json({ error: 'Rate limited', code: 'rate_limit_per_second' }, 429) });
  await assert.rejects(limited.instance.search({ query: 'q' }), error =>
    error.code === 'SOURCE_ALL_FAILED' && error.details.failures[0].code === 'HTTP_429');
});

test('Rust env overrides never receive plugin-only Keenable fields or its source name', () => {
  const config = { ...baseConfig(), source_providers: ['exa', 'tavily', 'keenable'],
    keenable_api_key: 'keen_synthetic', keenable_enabled: true };
  const execution = capturedExecution({ execution: { executable: 'synthetic', envOverrides: { EXISTING: '1' } } }, config);
  assert.equal(execution.envOverrides.EXISTING, '1');
  assert.equal(execution.envOverrides.GROK_SEARCH_SOURCE_PROVIDERS, 'exa,tavily');
  assert.equal('KEENABLE_API_KEY' in execution.envOverrides, false);
  assert.equal('KEENABLE_API_URL' in execution.envOverrides, false);
  assert.equal('KEENABLE_ENABLED' in execution.envOverrides, false);
  assert.equal(execution.envOverrides.EXA_ENABLED, 'true');
  const onlyKeenable = capturedExecution({ execution: { envOverrides: {} } },
    { ...baseConfig(), source_providers: ['keenable'], keenable_api_key: 'keen_synthetic' });
  assert.equal(onlyKeenable.envOverrides.GROK_SEARCH_SOURCE_PROVIDERS, '');
  for (const id of ['TAVILY_ENABLED', 'EXA_ENABLED', 'TINYFISH_ENABLED', 'FIRECRAWL_ENABLED']) {
    assert.equal(onlyKeenable.envOverrides[id], 'false', id);
  }
  // Native sources ranked after an active Keenable stay with the plugin chain.
  const middle = capturedExecution({ execution: { envOverrides: {} } },
    { ...baseConfig(), source_providers: ['exa', 'keenable', 'tavily'], keenable_api_key: 'keen_synthetic' });
  assert.equal(middle.envOverrides.GROK_SEARCH_SOURCE_PROVIDERS, 'exa');
  assert.equal(middle.envOverrides.EXA_ENABLED, 'true');
  // A configured but switched-off or keyless Keenable does not change Rust's chain.
  for (const off of [
    { ...baseConfig(), source_providers: ['keenable', 'exa', 'tavily'], keenable_api_key: 'keen_synthetic', keenable_enabled: false },
    { ...baseConfig(), source_providers: ['keenable', 'exa', 'tavily'], keenable_api_key: '' },
  ]) {
    const fallback = capturedExecution({ execution: { envOverrides: {} } }, off);
    assert.equal(fallback.envOverrides.GROK_SEARCH_SOURCE_PROVIDERS, 'exa,tavily');
  }
});
