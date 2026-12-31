import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSemver, listSemverTagsFromApi, parseGiteeSource, parseSemver, selectLatestTag, selectLatestTagFromApi } from '../lib/gitee.js';

test('parseGiteeSource reads a pinned Gitee source and rejects other hosts', () => {
  const parsed = parseGiteeSource('https://gitee.com/iJetLi/deepseek-harness-codearts.git#f5870b07f6638a6b3451e3c482aa0aabdfd7719e');
  assert.deepEqual(parsed, {
    owner: 'iJetLi',
    repo: 'deepseek-harness-codearts',
    repository: 'https://gitee.com/iJetLi/deepseek-harness-codearts.git',
    commit: 'f5870b07f6638a6b3451e3c482aa0aabdfd7719e',
  });
  assert.equal(parseGiteeSource('git+https://gitee.com/iJetLi/deepseek-harness-codearts.git#75c33e8c33f8614f239cc089797c588ed8db3762').repository, 'https://gitee.com/iJetLi/deepseek-harness-codearts.git');
  assert.equal(parseGiteeSource('https://github.com/iJetLi/deepseek-harness-codearts.git#f5870b07f6638a6b3451e3c482aa0aabdfd7719e'), undefined);
  assert.equal(parseGiteeSource('dsh-providers-hub'), undefined);
  assert.deepEqual(parseGiteeSource('https://gitee.com/iJetLi/deepseek-harness-codearts.git'), {
    owner: 'iJetLi', repo: 'deepseek-harness-codearts', repository: 'https://gitee.com/iJetLi/deepseek-harness-codearts.git', commit: undefined,
  });
});

test('SemVer ordering handles prereleases like the registry', () => {
  assert.ok(compareSemver('0.3.0-rc.38', '0.3.0-rc.27') > 0);
  assert.ok(compareSemver('0.3.0-rc.27', '0.3.0-rc.9') > 0);
  assert.ok(compareSemver('0.3.0', '0.3.0-rc.38') > 0);
  assert.ok(compareSemver('v0.3.0-rc.38', '0.3.0-rc.38') === 0);
  assert.ok(compareSemver('0.3.0-rc.38', '0.4.0-alpha.1') < 0);
  assert.equal(parseSemver('wip/rate-limit-rc2'), undefined);
});

test('selectLatestTag picks the highest SemVer tag and its peeled commit', () => {
  const output = [
    '1111111111111111111111111111111111111111\trefs/tags/v0.3.0-rc.27',
    '2222222222222222222222222222222222222222\trefs/tags/v0.3.0-rc.27^{}',
    '3333333333333333333333333333333333333333\trefs/tags/v0.3.0-rc.38',
    '4444444444444444444444444444444444444444\trefs/tags/v0.3.0-rc.38^{}',
    '5555555555555555555555555555555555555555\trefs/tags/v0.3.0-rc.9',
    '6666666666666666666666666666666666666666\trefs/tags/wip/rate-limit-rc2',
  ].join('\n');
  assert.deepEqual(selectLatestTag(output), {
    tag: 'v0.3.0-rc.38',
    version: '0.3.0-rc.38',
    commit: '4444444444444444444444444444444444444444',
  });
});

test('selectLatestTag uses the tag object for lightweight tags', () => {
  const output = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\trefs/tags/v1.2.3\n';
  assert.deepEqual(selectLatestTag(output), {
    tag: 'v1.2.3', version: '1.2.3', commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  });
});
test('Gitee API tag objects give versions, commits and dates newest first', () => {
  const payload = [
    { name: 'v0.4.0-rc.9', commit: { sha: '1ba0f5ed42dba33a3f142786f0f1075f11529ace', date: '2026-12-28T10:00:00+08:00' }, tagger: { name: 'a', date: '2026-12-28T10:05:00+08:00' } },
    { name: 'wip/rate-limit-rc2', commit: { sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', date: '2026-12-29T10:00:00+08:00' } },
    { name: 'v0.4.0-rc.10', commit: { sha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }, tagger: { date: 'not-a-date' } },
    { name: 'v0.4.0-rc.2', commit: { sha: 'cccccccccccccccccccccccccccccccccccccccc' } },
    { name: 'v0.4.0', commit: { sha: 'dddddddddddddddddddddddddddddddddddddddd' } },
    { name: 'v0.4.0-rc.9', commit: { sha: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee' } },
    { name: 'bad', commit: { sha: 'xyz' } },
    null,
  ];
  const tags = listSemverTagsFromApi(payload);
  assert.deepEqual(tags.map(t => t.version), ['0.4.0', '0.4.0-rc.10', '0.4.0-rc.9', '0.4.0-rc.9', '0.4.0-rc.2']);
  assert.equal(tags[0].tag, 'v0.4.0');
  assert.equal(tags[1].commit, 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
  assert.equal(tags[1].publishedAt, undefined);
  assert.equal(tags[2].commit, '1ba0f5ed42dba33a3f142786f0f1075f11529ace');
  assert.equal(tags[2].publishedAt, '2026-12-28T02:05:00.000Z');
  assert.equal(tags[2].prerelease, true);
  assert.equal(tags[0].prerelease, false);
  assert.deepEqual(selectLatestTagFromApi(payload), tags[0]);
  assert.equal(selectLatestTagFromApi({}), undefined);
  assert.deepEqual(listSemverTagsFromApi('not-an-array'), []);
});
