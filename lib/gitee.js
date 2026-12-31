/**
 * Pure helpers for Gitee-hosted DSH bundles: repository input parsing, saved
 * source parsing, tag parsing, and SemVer ordering. No Node or DSH imports, so
 * tests run with plain node --test.
 */

/**
 * Parse a user-typed Gitee repository reference into a repository and optional ref.
 * Accepted: `owner/repo`, `gitee.com/owner/repo`, full `https://gitee.com/owner/repo(.git)`
 * URLs, and any of those with a trailing `#<ref>` naming a branch, tag, or commit.
 * @param {unknown} input Repository text typed in the add dialog.
 * @returns {{ owner: string, repo: string, repository: string, ref: string | undefined } | undefined}
 */
export function parseGiteeRepositoryInput(input) {
  if (typeof input !== 'string') return undefined;
  let text = input.trim();
  if (text === '') return undefined;
  let ref;
  const hash = text.indexOf('#');
  if (hash !== -1) {
    ref = text.slice(hash + 1).trim();
    text = text.slice(0, hash).trim();
    if (ref === '' || /[\s~^:?*[\\]/.test(ref) || ref.startsWith('-') || ref.includes('..') || ref.endsWith('/') || ref.endsWith('.git')) return undefined;
  }
  text = text.replace(/^git\+/i, '').replace(/^https?:\/\//i, '').replace(/^gitee\.com\//i, '');
  const parts = text.split('/').filter(Boolean);
  if (parts.length !== 2) return undefined;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) return undefined;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return undefined;
  return {
    owner,
    repo,
    repository: `https://gitee.com/${owner}/${repo}.git`,
    ref,
  };
}

/**
 * Read a saved profile dependency source pointing at a Gitee repository.
 * @param {unknown} source Saved dependency value, e.g. https://gitee.com/owner/repo.git#<40-hex>.
 * @returns {{ owner: string, repo: string, repository: string, commit: string | undefined } | undefined}
 */
export function parseGiteeSource(source) {
  if (typeof source !== 'string') return undefined;
  const text = source.trim();
  const hash = text.indexOf('#');
  const base = (hash === -1 ? text : text.slice(0, hash)).replace(/^git\+/i, '');
  let url;
  try {
    url = new URL(base);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  if (url.hostname.toLowerCase() !== 'gitee.com') return undefined;
  if (url.username !== '' || url.password !== '' || url.search !== '') return undefined;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length !== 2) return undefined;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) return undefined;
  const fragment = hash === -1 ? '' : text.slice(hash + 1);
  const parameters = fragment.split('&');
  const commit = parameters.find((part) => /^[0-9a-f]{40}$/i.test(part));
  return {
    owner,
    repo,
    repository: `https://gitee.com/${owner}/${repo}.git`,
    commit: commit === undefined ? undefined : commit.toLowerCase(),
  };
}

const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Parse a tag or version into SemVer parts. Build metadata is ignored.
 * @param {unknown} text Tag name such as v0.3.0-rc.38 or version 0.3.0-rc.27.
 * @returns {{ major: number, minor: number, patch: number, prerelease: (number | string)[] } | undefined}
 */
export function parseSemver(text) {
  if (typeof text !== 'string') return undefined;
  const match = SEMVER.exec(text.trim());
  if (match === null) return undefined;
  const [, major, minor, patch, pre] = match;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease: pre === undefined ? [] : pre.split('.').map((id) => (/^\d+$/.test(id) ? Number(id) : id)),
  };
}

function compareParsed(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  const x = a.prerelease;
  const y = b.prerelease;
  if (x.length === 0 && y.length === 0) return 0;
  if (x.length === 0) return 1;
  if (y.length === 0) return -1;
  const length = Math.max(x.length, y.length);
  for (let i = 0; i < length; i += 1) {
    const p = x[i];
    const q = y[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pn = typeof p === 'number';
    const qn = typeof q === 'number';
    if (pn && qn) return p < q ? -1 : 1;
    if (pn) return -1;
    if (qn) return 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/**
 * Compare two SemVer strings (a leading v is allowed).
 * @param {string} a
 * @param {string} b
 * @returns {-1 | 0 | 1} negative when a is older than b.
 */
export function compareSemver(a, b) {
  const x = parseSemver(a);
  const y = parseSemver(b);
  if (x === undefined || y === undefined) throw new Error(`invalid semver: ${a} / ${b}`);
  return compareParsed(x, y);
}

/**
 * List every SemVer release tag of a repository, newest first. An annotated
 * tag's peeled ^{} line carries the commit; that SHA wins when present.
 * @param {string} output Raw stdout of git ls-remote --tags.
 * @returns {{ tag: string, version: string, commit: string, prerelease: boolean }[]}
 */
export function listSemverTags(output) {
  const tags = new Map();
  for (const line of String(output).split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const tab = line.indexOf('\t');
    if (tab === -1) continue;
    const sha = line.slice(0, tab).trim().toLowerCase();
    const ref = line.slice(tab + 1).trim();
    if (!ref.startsWith('refs/tags/')) continue;
    const name = ref.slice('refs/tags/'.length);
    const peeled = name.endsWith('^{}');
    const tag = peeled ? name.slice(0, -3) : name;
    const entry = tags.get(tag) ?? { commit: undefined };
    if (peeled) entry.commit = sha;
    else if (entry.commit === undefined) entry.commit = sha;
    tags.set(tag, entry);
  }
  const candidates = [];
  for (const [tag, entry] of tags) {
    const parsed = parseSemver(tag);
    if (parsed === undefined || entry.commit === undefined) continue;
    const version = `${parsed.major}.${parsed.minor}.${parsed.patch}${parsed.prerelease.length === 0 ? '' : `-${parsed.prerelease.join('.')}`}`;
    candidates.push({ tag, version, commit: entry.commit, prerelease: parsed.prerelease.length > 0, parsed });
  }
  candidates.sort((a, b) => compareParsed(b.parsed, a.parsed));
  return candidates.map(({ tag, version, commit, prerelease }) => ({ tag, version, commit, prerelease }));
}

/**
 * List every SemVer release tag from Gitee's REST API tag objects, newest
 * first. The API reports the commit each tag peels to and the tag date.
 * @param {unknown} payload Parsed JSON body of GET /api/v5/repos/{owner}/{repo}/tags.
 * @returns {{ tag: string, version: string, commit: string, prerelease: boolean, publishedAt: string | undefined }[]}
 */
export function listSemverTagsFromApi(payload) {
  if (!Array.isArray(payload)) return [];
  const candidates = [];
  for (const item of payload) {
    if (item === null || typeof item !== 'object') continue;
    const tag = typeof item.name === 'string' ? item.name.trim() : '';
    const parsed = parseSemver(tag);
    if (parsed === undefined) continue;
    const sha = typeof item.commit?.sha === 'string' ? item.commit.sha.trim().toLowerCase() : '';
    if (!/^[0-9a-f]{40}$/.test(sha)) continue;
    const version = `${parsed.major}.${parsed.minor}.${parsed.patch}${parsed.prerelease.length === 0 ? '' : `-${parsed.prerelease.join('.')}`}`;
    const date = typeof item.tagger?.date === 'string' ? item.tagger.date : (typeof item.commit?.date === 'string' ? item.commit.date : undefined);
    const publishedAt = date !== undefined && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : undefined;
    candidates.push({ tag, version, commit: sha, prerelease: parsed.prerelease.length > 0, parsed, publishedAt });
  }
  candidates.sort((a, b) => compareParsed(b.parsed, a.parsed));
  return candidates.map(({ tag, version, commit, prerelease, publishedAt }) => ({ tag, version, commit, prerelease, publishedAt }));
}

/**
 * Pick the highest SemVer tag from git ls-remote --tags output.
 * @param {string} output Raw stdout of git ls-remote --tags.
 * @returns {{ tag: string, version: string, commit: string } | undefined}
 */
export function selectLatestTag(output) {
  const [best] = listSemverTags(output);
  return best === undefined ? undefined : { tag: best.tag, version: best.version, commit: best.commit };
}

/**
 * Format an ISO timestamp as the local calendar day `YYYY-MM-DD`, matching
 * how the native version list prints publication dates.
 * @param {unknown} iso ISO timestamp.
 * @returns {string | undefined} undefined when the input is not a valid date.
 */
export function formatLocalDate(iso) {
  if (typeof iso !== 'string' || iso.trim() === '') return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Pick the highest SemVer tag from Gitee REST API tag objects.
 * @param {unknown} payload Parsed JSON body of GET /api/v5/repos/{owner}/{repo}/tags.
 * @returns {{ tag: string, version: string, commit: string, prerelease: boolean, publishedAt: string | undefined } | undefined}
 */
export function selectLatestTagFromApi(payload) {
  return listSemverTagsFromApi(payload)[0];
}
