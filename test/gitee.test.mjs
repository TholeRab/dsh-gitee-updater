import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSemver, parseGiteeSource, parseSemver, selectLatestTag } from '../lib/gitee.js';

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
