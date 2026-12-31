/**
 * Host half of dsh-gitee-updater: resolves user-typed Gitee repository names to
 * pinned Git specs, reads installed Gitee bundles, and asks Gitee for release
 * tags over git ls-remote. Installs and updates stay on pluginManager's own
 * flows; this module only supplies the Gitee-specific version facts.
 */
import { execFile } from 'node:child_process';
import { compareSemver, listSemverTags, listSemverTagsFromApi, parseGiteeRepositoryInput, parseGiteeSource, parseSemver, selectLatestTag, selectLatestTagFromApi } from './gitee.js';

export const name = 'gitee-updater';
export const inject = ['pluginManager', 'connection'];

const STATUS_PATH = '/api/gitee-updater/status';
const CHECK_PATH = '/api/gitee-updater/check';
const RESOLVE_PATH = '/api/gitee-updater/resolve';
const GIT_TIMEOUT_MS = 20000;
const RAW_TIMEOUT_MS = 15000;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

function gitEnv() {
  return {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
    GIT_ASKPASS: '',
    SSH_ASKPASS: '',
    SSH_ASKPASS_REQUIRE: 'never',
    LC_ALL: 'C',
  };
}

function git(args) {
  return new Promise((resolve, reject) => {
    execFile('git', ['-c', 'core.askPass=', ...args], {
      timeout: GIT_TIMEOUT_MS,
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
      env: gitEnv(),
    }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

/** Read all refs (heads and tags) of a repository. */
async function listRemoteRefs(repository) {
  return git(['ls-remote', '--', repository]);
}

const TAGS_PER_PAGE = 100;
const TAGS_MAX_PAGES = 10;

/** Read a repository's tag objects from Gitee's REST API (faster than git ls-remote). */
async function fetchGiteeTags(owner, repo) {
  const collected = [];
  for (let page = 1; page <= TAGS_MAX_PAGES; page += 1) {
    const url = `https://gitee.com/api/v5/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tags?per_page=${TAGS_PER_PAGE}&page=${page}`;
    const response = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(RAW_TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`gitee tags API answered HTTP ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload)) throw new Error('gitee tags API returned an unexpected body');
    collected.push(...payload);
    if (payload.length < TAGS_PER_PAGE) break;
  }
  return collected;
}

/** Short-lived cache of tag lists keyed by repository, so opening the same plugin page again answers instantly. */
const TAG_CACHE_TTL_MS = 30000;
const tagCache = new Map();
/** In-flight tag lookups keyed by repository, so concurrent checks of one repository share one request. */
const tagLookups = new Map();

/**
 * List the SemVer release tags of a Gitee repository, newest first. Gitee's
 * REST API answers in one HTTP request with each tag's commit and date; when it
 * is unavailable (rate limit, older API, network) fall back to git ls-remote.
 * Results are cached for a short time; `force` bypasses the cache.
 * @param {string} owner Repository owner.
 * @param {string} repo Repository name.
 * @param {string} repository Repository URL.
 * @param {boolean} [force] Skip the cached answer.
 * @returns {Promise<{ tags: { tag: string, version: string, commit: string, prerelease: boolean, publishedAt?: string }[], source: 'api' | 'git' }>}
 */
export function listReleaseTags(owner, repo, repository, force = false) {
  const key = repository;
  const cached = tagCache.get(key);
  if (!force && cached !== undefined && Date.now() - cached.at < TAG_CACHE_TTL_MS) return Promise.resolve(cached.value);
  const running = tagLookups.get(key);
  if (running !== undefined) return running;
  const lookup = (async () => {
    try {
      const tags = listSemverTagsFromApi(await fetchGiteeTags(owner, repo));
      return { tags, source: 'api' };
    } catch {
      const tags = listSemverTags(await git(['ls-remote', '--tags', '--', repository]));
      return { tags, source: 'git' };
    }
  })().then((value) => {
    tagCache.set(key, { at: Date.now(), value });
    return value;
  }).finally(() => { tagLookups.delete(key); });
  tagLookups.set(key, lookup);
  return lookup;
}

function titleOf(bundle) {
  const title = bundle.meta?.title;
  if (typeof title === 'string') return title;
  if (title !== null && typeof title === 'object') return title.zh ?? title.en ?? bundle.name;
  return bundle.name;
}

/**
 * Check one installed bundle whose saved source points at Gitee.
 * @param {object} bundle BundleInfo from pluginManager.listBundles.
 * @param {{ force?: boolean }} [options] force bypasses the short-lived tag cache.
 * @returns {Promise<object | undefined>} undefined when the source is not a Gitee repository.
 */
export async function checkBundle(bundle, options = {}) {
  const source = parseGiteeSource(bundle.source);
  if (source === undefined) return undefined;
  const base = {
    name: bundle.name,
    title: titleOf(bundle),
    description: typeof bundle.description === 'string' ? bundle.description : '',
    repository: source.repository,
    installedVersion: bundle.version ?? null,
    installedCommit: source.commit ?? null,
    updateEligible: bundle.update === 'git',
  };
  try {
    const { tags, source: tagSource } = await listReleaseTags(source.owner, source.repo, source.repository, options.force === true);
    const latest = tags[0];
    if (latest === undefined) {
      return { ...base, status: 'no-tags', latestVersion: null, tag: null, commit: null, spec: null, publishedAt: null, tagSource };
    }
    if (bundle.version === undefined || parseSemver(bundle.version) === undefined) {
      return { ...base, status: 'unknown-version', latestVersion: latest.version, tag: latest.tag, commit: latest.commit, spec: null, publishedAt: latest.publishedAt ?? null, tagSource };
    }
    const newer = compareSemver(latest.version, bundle.version) > 0;
    const newerTags = tags.filter((item) => compareSemver(item.version, bundle.version) > 0).map((item) => ({
      tag: item.tag,
      version: item.version,
      commit: item.commit,
      prerelease: item.prerelease,
      publishedAt: item.publishedAt ?? null,
      spec: `git+${source.repository}#${item.commit}`,
    }));
    return {
      ...base,
      status: newer ? 'update-available' : 'up-to-date',
      latestVersion: latest.version,
      tag: latest.tag,
      commit: latest.commit,
      publishedAt: latest.publishedAt ?? null,
      tagSource,
      newerTags,
      spec: newer ? `git+${source.repository}#${latest.commit}` : null,
    };
  } catch (error) {
    return { ...base, status: 'error', error: messageOf(error), latestVersion: null, tag: null, commit: null, spec: null, publishedAt: null, tagSource: null };
  }
}

/**
 * Check every installed bundle that came from Gitee.
 * @param {{ listBundles(options?: object): Promise<object[]> }} manager pluginManager service.
 */
export async function checkAll(manager, options = {}) {
  const bundles = await manager.listBundles({});
  const candidates = bundles.filter((bundle) => bundle.installed && parseGiteeSource(bundle.source) !== undefined);
  const checked = await Promise.all(candidates.map((bundle) => checkBundle(bundle, options)));
  return { checkedAt: new Date().toISOString(), bundles: checked.filter((item) => item !== undefined) };
}

/** Parse ls-remote output into a map of ref name -> commit SHA, preferring peeled tag commits. */
export function readRefs(output) {
  const refs = new Map();
  for (const line of String(output).split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const tab = line.indexOf('\t');
    if (tab === -1) continue;
    const sha = line.slice(0, tab).trim().toLowerCase();
    const ref = line.slice(tab + 1).trim();
    if (!/^[0-9a-f]{40}$/.test(sha)) continue;
    if (ref.endsWith('^{}')) refs.set(ref.slice(0, -3), sha);
    else if (!refs.has(ref)) refs.set(ref, sha);
  }
  return refs;
}

/** Read the raw manifest at a commit from Gitee's raw endpoint. */
async function fetchManifest(owner, repo, ref) {
  const url = `https://gitee.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/raw/${encodeURIComponent(ref)}/package.json`;
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(RAW_TIMEOUT_MS),
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`gitee raw answered HTTP ${response.status}`);
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('package.json at the resolved commit is not valid JSON');
  }
}

/**
 * Turn typed repository text into a pinned Git install spec. The highest
 * SemVer tag is preferred; a repository without SemVer tags falls back to the
 * commit the default branch points at. `#<ref>` on the input pins that tag,
 * branch, or commit instead.
 * @param {string} input Typed repository reference.
 * @returns {Promise<{ ok: true, name: string, version: string | null, repository: string, ref: string, commit: string, spec: string, selection: 'tag' | 'head' | 'explicit', tag: string | null } | { ok: false, error: string }>}
 */
export async function resolveGiteeInput(input) {
  const parsed = parseGiteeRepositoryInput(input);
  if (parsed === undefined) {
    return { ok: false, error: '请输入 Gitee 仓库，例如 iJetLi/deepseek-harness-codearts 或 https://gitee.com/iJetLi/deepseek-harness-codearts' };
  }
  let commit;
  let tag = null;
  let selection;
  if (parsed.ref === undefined) {
    // No explicit ref: the API tag list answers both the tag and its commit in one request.
    let tags;
    try {
      tags = (await listReleaseTags(parsed.owner, parsed.repo, parsed.repository)).tags;
    } catch (error) {
      return { ok: false, error: `无法读取仓库 ${parsed.owner}/${parsed.repo}：${messageOf(error).split('\n')[0]}` };
    }
    if (tags.length > 0) {
      tag = tags[0].tag;
      commit = tags[0].commit;
      selection = 'tag';
    } else {
      let refs;
      try {
        refs = readRefs(await listRemoteRefs(parsed.repository));
      } catch (error) {
        return { ok: false, error: `无法读取仓库 ${parsed.owner}/${parsed.repo}：${messageOf(error).split('\n')[0]}` };
      }
      commit = refs.get('HEAD') ?? refs.get('refs/heads/master') ?? refs.get('refs/heads/main');
      if (commit === undefined) return { ok: false, error: `仓库 ${parsed.owner}/${parsed.repo} 没有可用的 tag 或默认分支提交` };
      selection = 'head';
    }
  } else {
    let refs;
    try {
      refs = readRefs(await listRemoteRefs(parsed.repository));
    } catch (error) {
      return { ok: false, error: `无法读取仓库 ${parsed.owner}/${parsed.repo}：${messageOf(error).split('\n')[0]}` };
    }
    commit = refs.get(`refs/tags/${parsed.ref}`) ?? refs.get(`refs/heads/${parsed.ref}`) ?? (/^[0-9a-f]{40}$/i.test(parsed.ref) ? parsed.ref.toLowerCase() : undefined);
    if (commit === undefined) {
      const known = [...refs.keys()].filter((key) => key.startsWith('refs/tags/') || key.startsWith('refs/heads/')).map((key) => key.replace(/^refs\/(tags|heads)\//, ''));
      return { ok: false, error: `找不到引用 ${parsed.ref}。可用引用：${known.slice(0, 20).join(', ')}${known.length > 20 ? ' …' : ''}` };
    }
    selection = 'explicit';
    if (refs.get(`refs/tags/${parsed.ref}`) === commit) tag = parsed.ref;
  }
  let manifest;
  try {
    manifest = await fetchManifest(parsed.owner, parsed.repo, commit);
  } catch (error) {
    return { ok: false, error: `无法读取 ${parsed.owner}/${parsed.repo}@${commit.slice(0, 12)} 的 package.json：${messageOf(error)}` };
  }
  const packageName = typeof manifest.name === 'string' ? manifest.name : '';
  if (packageName === '') return { ok: false, error: '该仓库的 package.json 没有声明 name' };
  if (manifest.dsh?.bundle === undefined) return { ok: false, error: `${packageName} 的 package.json 没有声明 dsh.bundle，不能作为 DSH 插件安装` };
  const version = typeof manifest.version === 'string' && manifest.version.trim() !== '' ? manifest.version.trim() : null;
  return {
    ok: true,
    name: packageName,
    version,
    repository: parsed.repository,
    ref: tag ?? (selection === 'explicit' ? parsed.ref : commit),
    commit,
    spec: `git+${parsed.repository}#${commit}`,
    selection,
    tag,
  };
}

/**
 * Check one installed bundle by package name. Returns matched: false for
 * bundles that are not installed from a Gitee repository.
 * @param {{ listBundles(options?: object): Promise<object[]> }} manager pluginManager service.
 * @param {string} name Bundle package name.
 */
export async function checkByName(manager, name, options = {}) {
  if (typeof name !== 'string' || name.trim() === '') return { matched: false };
  const bundles = await manager.listBundles({ names: [name] });
  const bundle = bundles.find((item) => item.name === name);
  if (bundle === undefined || !bundle.installed) return { matched: false };
  const result = await checkBundle(bundle, options);
  if (result === undefined) return { matched: false };
  return { matched: true, checkedAt: new Date().toISOString(), ...result };
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx Host plugin context.
 */
export function apply(ctx) {
  ctx.effect(() => ctx.connection.fetch.register({
    path: STATUS_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const force = new URL(request.url).searchParams.get('refresh') === '1';
      try {
        return json(200, await checkAll(ctx.pluginManager, { force }));
      } catch (error) {
        return json(500, { error: messageOf(error) });
      }
    },
  }), 'gitee-updater: status route');
  ctx.effect(() => ctx.connection.fetch.register({
    path: CHECK_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const params = new URL(request.url).searchParams;
      const name = params.get('name') ?? '';
      const force = params.get('refresh') === '1';
      try {
        return json(200, await checkByName(ctx.pluginManager, name, { force }));
      } catch (error) {
        return json(500, { error: messageOf(error) });
      }
    },
  }), 'gitee-updater: check route');
  ctx.effect(() => ctx.connection.fetch.register({
    path: RESOLVE_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const input = new URL(request.url).searchParams.get('repo') ?? '';
      try {
        return json(200, await resolveGiteeInput(input));
      } catch (error) {
        return json(500, { error: messageOf(error) });
      }
    },
  }), 'gitee-updater: resolve route');
}
