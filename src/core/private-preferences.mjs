import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, openSync, closeSync, readFileSync, renameSync, unlinkSync, writeFileSync, fsyncSync, fstatSync, lstatSync } from 'node:fs';
import { dirname, isAbsolute } from 'node:path';
import { GrokSearchError } from './errors.mjs';
import { acquireOwnedLock, DEFAULT_STALE_LOCK_MS } from './owned-lock.mjs';

const SOURCES = Object.freeze(['tavily', 'exa', 'tinyfish', 'firecrawl']);
const DEFAULTS = Object.freeze({
  schemaVersion: 1,
  grokEnabled: true,
  githubEnabled: true,
  githubReadEnabled: false,
  sidebarShortcutEnabled: false,
  sourceOrder: SOURCES,
  sourceEnabled: Object.freeze({ tavily: true, exa: true, tinyfish: true, firecrawl: true }),
});
const digest = value => createHash('sha256').update(value).digest('hex');
const fail = (code, message) => { throw new GrokSearchError(code, message); };
const receipt = ({ value, revision }) => ({ value, revision });

function validate(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('PREFERENCES_INVALID', '插件偏好格式无效。');
  if (value.schemaVersion !== 1) fail('PREFERENCES_INVALID', '插件偏好版本不受支持。');
  if (typeof value.grokEnabled !== 'boolean') fail('PREFERENCES_INVALID', 'Grok 开关值无效。');
  if (value.githubEnabled !== undefined && typeof value.githubEnabled !== 'boolean') fail('PREFERENCES_INVALID', 'GitHub 开关值无效。');
  if (value.githubReadEnabled !== undefined && typeof value.githubReadEnabled !== 'boolean') fail('PREFERENCES_INVALID', 'GitHub 读取开关值无效。');
  if (value.deferStartupEnabled !== undefined && typeof value.deferStartupEnabled !== 'boolean') fail('PREFERENCES_INVALID', '延迟启动开关值无效。');
  if (!Array.isArray(value.sourceOrder) || value.sourceOrder.length !== SOURCES.length
    || new Set(value.sourceOrder).size !== SOURCES.length
    || value.sourceOrder.some(source => !SOURCES.includes(source))) {
    fail('PREFERENCES_INVALID', '补充来源顺序无效。');
  }
  if (!value.sourceEnabled || typeof value.sourceEnabled !== 'object' || Array.isArray(value.sourceEnabled)
    || SOURCES.some(source => typeof value.sourceEnabled[source] !== 'boolean')) {
    fail('PREFERENCES_INVALID', '补充来源开关无效。');
  }
  return {
    schemaVersion: 1,
    grokEnabled: value.grokEnabled,
    githubEnabled: value.githubEnabled ?? true,
    githubReadEnabled: value.githubReadEnabled ?? false,
    sidebarShortcutEnabled: value.sidebarShortcutEnabled === true,
    ...(value.deferStartupEnabled === undefined ? {} : { deferStartupEnabled: value.deferStartupEnabled }),
    sourceOrder: [...value.sourceOrder],
    sourceEnabled: Object.fromEntries(SOURCES.map(source => [source, value.sourceEnabled[source]])),
  };
}

export function createPrivatePreferences({ path, fault }) {
  if (typeof path !== 'string' || !isAbsolute(path)) fail('PREFERENCES_PATH_INVALID', '偏好文件必须使用绝对路径。');
  const searchIdentity = (value, generation) => JSON.stringify([path, generation, value.grokEnabled,
    value.githubEnabled, value.githubReadEnabled, value.sourceOrder, value.sourceEnabled]);
  const read = () => {
    try {
      let stat;
      try { stat = lstatSync(path); }
      catch (error) {
        // Only an absent entry permits first-run defaults, never an unreadable or dangling link.
        if (error.code === 'ENOENT') return { value: structuredClone(DEFAULTS), revision: 'missing', searchGeneration: null };
        throw error;
      }
      if (!stat.isFile() || stat.isSymbolicLink()) fail('PREFERENCES_PATH_UNSAFE', '偏好目标不是普通文件。');
      if (stat.size > 65536) fail('PREFERENCES_READ_FAILED', '插件偏好超过 64 KiB。');
      const bytes = readFileSync(path);
      const text = bytes.toString('utf8');
      if (!Buffer.from(text).equals(bytes)) fail('PREFERENCES_READ_FAILED', '插件偏好必须使用 UTF-8。');
      const stored = JSON.parse(text);
      const value = validate(stored);
      return { value, revision: digest(text), searchGeneration: typeof stored.searchGeneration === 'string' ? stored.searchGeneration : null };
    } catch (error) {
      if (error instanceof GrokSearchError) throw error;
      fail('PREFERENCES_READ_FAILED', '无法读取插件偏好。');
    }
  };
  return Object.freeze({
    snapshot() {
      return receipt(read());
    },
    diagnosisSnapshot() {
      const { value, searchGeneration } = read();
      return { value, identity: searchIdentity(value, searchGeneration) };
    },
    save(expectedRevision, value, verify) {
      if (expectedRevision !== 'missing' && !/^[a-f0-9]{64}$/.test(expectedRevision ?? '')) {
        fail('PREFERENCES_REVISION_REQUIRED', '保存偏好前必须读取当前修订。');
      }
      validate(value);
      if (Object.hasOwn(value, 'sidebarShortcutEnabled') && typeof value.sidebarShortcutEnabled !== 'boolean') {
        fail('PREFERENCES_INVALID', '侧栏开关值无效。');
      }
      if (Object.hasOwn(value, 'deferStartupEnabled') && typeof value.deferStartupEnabled !== 'boolean') {
        fail('PREFERENCES_INVALID', '延迟启动开关值无效。');
      }
      const lockPath = path + '.dsh-grok-search.lock';
      let lock, stage, stageIdentity, published = false;
      try {
        mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
        try { lock = acquireOwnedLock(lockPath, { reclaimStaleAfterMs: DEFAULT_STALE_LOCK_MS }); }
        catch (error) {
          if (error.code === 'EEXIST') fail('PREFERENCES_BUSY', '插件偏好正在保存或上次保存被中断，请稍后检查。');
          throw error;
        }
        const before = read();
        if (before.revision !== expectedRevision) fail('PREFERENCES_CONFLICT', '插件偏好已被其他窗口修改，请重新读取。');
        const next = validate({ ...value,
          githubEnabled: Object.hasOwn(value, 'githubEnabled') ? value.githubEnabled : before.value.githubEnabled,
          githubReadEnabled: Object.hasOwn(value, 'githubReadEnabled') ? value.githubReadEnabled : before.value.githubReadEnabled,
          sidebarShortcutEnabled: Object.hasOwn(value, 'sidebarShortcutEnabled') ? value.sidebarShortcutEnabled : before.value.sidebarShortcutEnabled,
          deferStartupEnabled: Object.hasOwn(value, 'deferStartupEnabled') ? value.deferStartupEnabled : before.value.deferStartupEnabled,
        });
        const searchChanged = searchIdentity(next, before.searchGeneration) !== searchIdentity(before.value, before.searchGeneration);
        verify?.(before.value, next, searchChanged);
        // Store-owned, not accepted from the RPC: A -> B -> A must retire tests even across writers.
        const searchGeneration = searchChanged ? randomUUID() : before.searchGeneration;
        const text = JSON.stringify(searchGeneration === null ? next : { ...next, searchGeneration }, null, 2) + '\n';
        const intendedRevision = digest(text);
        if (before.revision === intendedRevision) {
          const current = read();
          if (current.revision !== expectedRevision) fail('PREFERENCES_CONFLICT', '插件偏好已被其他窗口修改，请重新读取。');
          return receipt(current);
        }
        stage = `${path}.${randomUUID()}.tmp`;
        const fd = openSync(stage, 'wx', 0o600);
        try {
          stageIdentity = fstatSync(fd);
          writeFileSync(fd, text); fsyncSync(fd);
        } finally { closeSync(fd); }
        fault?.('before-publish');
        if (read().revision !== expectedRevision) fail('PREFERENCES_CONFLICT', '插件偏好已被其他窗口修改，请重新读取。');
        const staged = lstatSync(stage);
        if (!staged.isFile() || staged.isSymbolicLink() || staged.size > 65536
          || staged.dev !== stageIdentity.dev || staged.ino !== stageIdentity.ino
          || !readFileSync(stage).equals(Buffer.from(text))) {
          fail('PREFERENCES_PATH_UNSAFE', '偏好暂存文件已改变，保存未发布。');
        }
        renameSync(stage, path);
        published = true;
        fault?.('after-publish');
        const current = read();
        if (current.revision !== intendedRevision) fail('PREFERENCES_COMMIT_UNCERTAIN', '插件偏好写入后再次发生变化，请重新读取确认。');
        return receipt(current);
      } catch (error) {
        if (published && error?.code !== 'PREFERENCES_COMMIT_UNCERTAIN') fail('PREFERENCES_COMMIT_UNCERTAIN', '插件偏好已写入，但回读未完成，请重新读取后确认。');
        if (error instanceof GrokSearchError) throw error;
        fail('PREFERENCES_WRITE_FAILED', '无法保存插件偏好；原文件未由本次操作替换。');
      } finally {
        if (stageIdentity && !published) {
          try {
            const current = lstatSync(stage);
            if (current.isFile() && !current.isSymbolicLink()
              && current.dev === stageIdentity.dev && current.ino === stageIdentity.ino) unlinkSync(stage);
          } catch {}
        }
        if (lock) lock.release();
      }
    },
  });
}
