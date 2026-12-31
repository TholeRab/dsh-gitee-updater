import test from 'node:test';
import assert from 'node:assert/strict';

/** Minimal React + primitives stubs that keep the client bundle loadable without a DOM. */
let cached;
async function loadClient() {
  if (cached !== undefined) return cached;
  const registrations = [];
  globalThis.window = { __ModuleLoader__: { load(r) { registrations.push(r); } } };
  await import('../lib/client.js');
  cached = { registrations };
  return cached;
}

const React = {
  Fragment: 'fragment',
  createElement(type, props, ...children) { return { type, props: props ?? {}, children }; },
  useState(value) { return [value, () => {}]; },
  useCallback(fn) { return fn; },
  useEffect() {},
  useSyncExternalStore(_subscribe, get) { return get(); },
};
const prim = {
  Button: 'Button', Tag: 'Tag', Modal: 'Modal', Input: 'Input', StateDot: 'StateDot',
  Tooltip: 'Tooltip', MenuItemButton: 'MenuItemButton', FailureNotice: 'FailureNotice',
};

test('client bundle registers add-menu item, detail badge, version panel, hero action and dialog overlay', async () => {
  const { registrations } = await loadClient();
  assert.equal(registrations.length, 1);
  const reg = registrations[0];
  assert.equal(reg.id, 'dsh-gitee-updater');
  const mod = reg.factory(name => {
    if (name === 'react') return React;
    if (name.startsWith('@deepseek-ai/dsh-client-ui-primitives')) return prim;
    throw new Error('unexpected require ' + name);
  });
  assert.deepEqual(mod.inject, ['slots']);
  const registered = [];
  const remote = {
    pluginManager: {},
    $on() { return () => {}; },
  };
  const ctx = {
    effect(fn) { fn(); },
    inject(names, fn) {
      if (names.includes('remote')) fn({ remote, effect(f) { f(); } });
    },
    slots: {
      inject(_name, fn) { return fn(); },
      register(opts, comp) { registered.push({ opts, comp }); return () => {}; },
    },
  };
  mod.apply(ctx);
  const keys = registered.map(r => r.opts.name + '#' + r.opts.id);
  assert.deepEqual(keys, [
    'plugins.add.actions#gitee-add',
    'plugins.detail.badge#gitee-badge',
    'plugins.detail.section#gitee-versions',
    'plugins.detail.actions#gitee-hero-action',
    'shell.overlay#gitee-dialogs',
  ]);
});

test('detail section renders null for non-Gitee or non-bundle subjects', async () => {
  const { registrations } = await loadClient();
  const mod = registrations[0].factory(name => {
    if (name === 'react') return React;
    if (name.startsWith('@deepseek-ai/dsh-client-ui-primitives')) return prim;
    throw new Error('unexpected require ' + name);
  });
  const registered = [];
  const ctx = {
    effect(fn) { fn(); },
    inject() {},
    slots: {
      inject(_name, fn) { return fn(); },
      register(opts, comp) { registered.push({ opts, comp }); return () => {}; },
    },
  };
  mod.apply(ctx);
  const section = registered.find(r => r.opts.id === 'gitee-versions').comp;
  assert.equal(section({ subject: { kind: 'item', id: 'ui-cua' } }), null);
  assert.equal(section({ subject: { kind: 'row', pkg: { name: 'x', installed: true }, row: {} } }), null);
  assert.equal(section({ subject: { kind: 'bundle', pkg: { name: 'x', installed: false } } }), null);
});
