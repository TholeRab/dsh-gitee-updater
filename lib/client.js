
/**
 * Browser half of dsh-gitee-updater:
 * - adds a "从 Gitee 仓库添加" item to the Add plugin menu that resolves a typed
 *   Gitee repository name (owner/repo or URL) to a pinned Git spec and installs it
 *   through pluginManager.installBundle;
 * - aligns with the native plugin manager UI of DSH 0.4.1-alpha.1: a Gitee version
 *   panel rendered inside the native "版本信息" rail between its heading and the
 *   "当前版本" facts, a black primary update button placed in the hero action row
 *   where the native disable button sits while an update is available, and a native
 *   looking update dialog following pluginManager.updateBundle's Git update flow.
 * Falls back to inline rendering when react-dom portals are unavailable (DSH 0.4.0).
 */
window.__ModuleLoader__.load({
  id: 'dsh-gitee-updater',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    let prim = {};
    try { prim = require('@deepseek-ai/dsh-client-ui-primitives/client'); } catch (first) {
      try { prim = require('@deepseek-ai/dsh-client-ui-primitives'); } catch (second) { prim = {}; }
    }
    const Button = prim.Button;
    const Tag = prim.Tag;
    const Modal = prim.Modal;
    const Input = prim.Input;
    const Checkbox = prim.Checkbox;
    const StateDot = prim.StateDot;
    const Tooltip = prim.Tooltip;
    const MenuItemButton = prim.MenuItemButton;
    const FailureNotice = prim.FailureNotice;
    const IconDownload = prim.IconDownloadOutlineRegular || (() => null);
    const IconRefresh = prim.IconRefreshOutlineRegular || (() => null);
    const IconCheck = prim.IconCheckOutlineRegular || (() => null);
    const IconWarning = prim.IconWarningOutlineRegular || (() => null);
    const IconArrowUp = prim.IconArrowBigUpOutlineRegular || (() => null);
    const IconChevronDown = prim.IconChevronDownOutlineRegular || (() => null);
    const IconChevronRight = prim.IconChevronRightOutlineRegular || (() => null);
    const IconClose = prim.IconCloseOutlineRegular || (() => null);
    let createPortal = null;
    try {
      const reactDom = require('react-dom');
      if (reactDom && typeof reactDom.createPortal === 'function') createPortal = reactDom.createPortal;
    } catch (error) { createPortal = null; }

    const RESOLVE_ROUTE = 'api/gitee-updater/resolve';
    const CHECK_ROUTE = 'api/gitee-updater/check';
    const OUTPUT_LIMIT = 12000;
    const STYLE_ID = 'dsh-gitee-updater-style';

    const CSS = [
      // --- Shared dialog pieces (Add dialog keeps its own compact layout) ---
      '.dsh-gitee-dialog{width:min(560px,100%)}',
      '.dsh-gitee-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);margin:0}',
      '.dsh-gitee-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary,#d93025);margin:0;overflow-wrap:anywhere}',
      '.dsh-gitee-field{display:flex;flex-direction:column;gap:6px;min-width:0}',
      '.dsh-gitee-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gitee-input{display:flex;width:100%;box-sizing:border-box}',
      '.dsh-gitee-facts{display:flex;flex-direction:column;gap:6px;margin:0;font-size:12px;line-height:18px}',
      '.dsh-gitee-fact{display:flex;gap:10px;min-width:0}',
      '.dsh-gitee-fact dt{flex:none;width:72px;color:var(--dsw-alias-label-tertiary)}',
      '.dsh-gitee-fact dd{margin:0;min-width:0;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dsh-gitee-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;overflow-wrap:anywhere}',
      '.dsh-gitee-versions{display:flex;align-items:center;justify-content:center;gap:10px;padding:12px 16px;border-radius:10px;background:var(--dsw-alias-bg-module-platform,rgba(128,128,128,.08));font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.dsh-gitee-additem{display:flex;flex-direction:column;gap:2px;min-width:0;text-align:left}',
      '.dsh-gitee-additem-title{font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary)}',
      '.dsh-gitee-additem-desc{font-size:12px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}',
      '.dsh-gitee-outcome{display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:20px}',
      '.dsh-gitee-outcome[data-tone=success]{color:var(--dsw-alias-state-success-primary,#1f9d55)}',
      '.dsh-gitee-outcome[data-tone=warn]{color:var(--dsw-alias-state-warn-primary,#b7791f)}',
      '.dsh-gitee-outcome[data-tone=error]{color:var(--dsw-alias-state-error-primary,#d93025)}',
      '.dsh-gitee-outcome-text{display:flex;flex-direction:column;gap:2px;min-width:0;color:var(--dsw-alias-label-primary)}',
      '.dsh-gitee-outcome-title{font-weight:500}',
      '.dsh-gitee-outcome-sub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      // --- Native-aligned version panel: rendered inside the native "版本信息" rail between its heading and "当前版本" facts ---
      '.dsh-gitee-rail{display:flex;flex-direction:column;min-width:0;gap:12px}',
      '.dsh-gitee-vhead{display:flex;align-items:baseline;gap:10px}',
      '.dsh-gitee-vspacer{flex:1}',
      '.dsh-gitee-vpanel{container-type:inline-size;container-name:gitee-version-panel;overflow:hidden;border:0.5px solid var(--dsw-alias-settings-card-stroke,var(--dsw-alias-border-l3));border-radius:var(--dsw-radius-xl,16px);background:var(--dsw-alias-settings-card-fill,transparent)}',
      '.dsh-gitee-vsummary{display:flex;align-items:center;gap:12px;box-sizing:border-box;width:100%;min-height:64px;padding:12px 16px;border:0;background:transparent;color:inherit;font:inherit;text-align:left}',
      'button.dsh-gitee-vsummary{cursor:pointer}',
      '@media (hover:hover){button.dsh-gitee-vsummary:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dsh-gitee-vsummary[aria-expanded=true]{background:var(--dsw-alias-bg-module-platform)}',
      'button.dsh-gitee-vsummary:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '.dsh-gitee-vglyph{display:inline-flex;flex:none;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary)}',
      '.dsh-gitee-vglyph[data-tone=info]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);color:var(--dsw-alias-state-business-primary)}',
      '.dsh-gitee-vglyph[data-tone=success]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.dsh-gitee-vglyph[data-tone=warn]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 12%,transparent);color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-gitee-vglyph[data-tone=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gitee-vtext{display:flex;flex:1;flex-direction:column;gap:2px;min-width:0}',
      '.dsh-gitee-vtitle{margin:0;font-size:13px;line-height:20px;font-weight:500}',
      '.dsh-gitee-vsub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.dsh-gitee-vend{display:inline-flex;flex:none;align-items:center;gap:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}',
      '.dsh-gitee-vchev{transition:transform .16s}',
      '.dsh-gitee-vsummary[aria-expanded=true] .dsh-gitee-vchev{transform:rotate(180deg)}',
      '.dsh-gitee-vbody{padding:0 16px;border-top:0.5px solid var(--dsw-alias-border-l2)}',
      '.dsh-gitee-vrows{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}',
      '.dsh-gitee-vrow{display:grid;grid-template-columns:minmax(0,1fr) max-content 56px;align-items:center;gap:16px;min-height:28px;padding:12px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2)}',
      '.dsh-gitee-vrow:last-child{border-bottom:0}',
      '.dsh-gitee-vmain{display:flex;flex:1;flex-direction:column;gap:2px;min-width:0}',
      '.dsh-gitee-vrtitle{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
      '.dsh-gitee-vnumber{font-family:var(--ds-font-family-code,var(--dsw-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace));font-size:13px;line-height:20px;font-weight:500;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}',
      '.dsh-gitee-vnumber[data-old]{color:var(--dsw-alias-label-tertiary)}',
      '.dsh-gitee-vtag{height:18px;padding:0 7px;font-size:10px;line-height:1}',
      '.dsh-gitee-vdate{flex:none;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
      '.dsh-gitee-vaction{display:flex;flex:none;justify-content:flex-end;min-width:56px}',
      '.dsh-gitee-vmeta{display:flex;flex-wrap:wrap;align-items:center;gap:8px 24px;padding:12px 0;border-top:0.5px solid var(--dsw-alias-border-l2)}',
      '.dsh-gitee-vmeta>label{flex-basis:100%}',
      '.dsh-gitee-vfact{display:inline-flex;align-items:center;gap:8px;margin:0;min-width:0;max-width:100%;font-size:12px;line-height:18px}',
      '.dsh-gitee-vfact dt{flex:none;white-space:nowrap;color:var(--dsw-alias-label-tertiary)}',
      '.dsh-gitee-vfact dd{display:inline-flex;align-items:center;gap:6px;margin:0;min-width:0;max-width:100%;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}',
      '@container gitee-version-panel (max-width:320px){.dsh-gitee-vsummary{display:grid;grid-template-columns:32px minmax(0,1fr);column-gap:10px;row-gap:12px}.dsh-gitee-vsummary>.dsh-gitee-vglyph{grid-column:1;grid-row:1;align-self:center}.dsh-gitee-vsummary>.dsh-gitee-vtext{grid-column:2;grid-row:1}.dsh-gitee-vsummary>.dsh-gitee-vend{grid-column:2;grid-row:2;gap:6px;justify-self:start;justify-content:flex-start;max-width:100%;flex-wrap:wrap;white-space:normal}}',
      '.dsh-gitee-vinline{margin-top:32px}',
      '.dsh-gitee-vgroup{display:flex;flex-direction:column;gap:12px;min-width:0}',
      '.dsh-gitee-vheading{margin:0;font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary)}',
      // --- Hero update button: inserted into the native action row right where the disable button sits ---
      '.dsh-gitee-hero-host{display:contents}',
      '.dsh-gitee-hero-button{box-sizing:border-box;height:36px;min-height:36px;padding:0 12px;font-size:13px;line-height:20px;gap:6px}',
      // --- Native-aligned update dialog ---
      '.dsh-gitee-udialog{width:min(460px,100%);max-height:min(800px,100%)}',
      '.dsh-gitee-ubody{display:flex;flex-direction:column;gap:16px;min-width:0}',
      '.dsh-gitee-uversions{display:flex;align-items:center;justify-content:center;gap:16px;padding:20px 16px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-tertiary)}',
      '.dsh-gitee-uversions .dsh-gitee-vnumber{font-size:16px;line-height:24px;color:var(--dsw-alias-label-primary)}',
      '.dsh-gitee-uversions .dsh-gitee-vnumber[data-old]{color:var(--dsw-alias-label-tertiary)}',
      '.dsh-gitee-utext{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gitee-uoutcome{display:flex;align-items:flex-start;gap:12px}',
      '.dsh-gitee-uoutput{margin:0;max-height:200px;overflow:auto;padding:10px 12px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);font-family:var(--ds-font-family-code,var(--dsw-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace));font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
      '.dsh-gitee-usteps{display:flex;flex-direction:column;gap:12px;margin:0;padding:12px 16px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);list-style:none}',
      '.dsh-gitee-ustep{display:flex;align-items:center;gap:10px;font-size:13px;line-height:20px}',
      '.dsh-gitee-ustep>span:last-child{min-width:0;overflow-wrap:anywhere}',
      '.dsh-gitee-ustepdot{display:inline-flex;flex:none;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gitee-ustep[data-state=done] .dsh-gitee-ustepdot{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.dsh-gitee-ustep[data-state=failed] .dsh-gitee-ustepdot{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}',
      '.dsh-gitee-ustep[data-state=unknown] .dsh-gitee-ustepdot{border:0.5px solid var(--dsw-alias-border-l3)}',
      '.dsh-gitee-dtoggle{display:inline-flex;align-items:center;gap:4px;align-self:flex-start;border:none;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;cursor:pointer;padding:0}',
      '.dsh-gitee-dtoggle .dsh-gitee-vchev{transition:transform .16s}',
      '.dsh-gitee-dtoggle[aria-expanded=true] .dsh-gitee-vchev{transform:rotate(180deg)}',
    ].join('\n');


    function messageOf(error) { return error instanceof Error ? error.message : String(error); }
    function newRequestId() {
      try { return crypto.randomUUID(); } catch (error) { return 'gitee-' + Date.now() + '-' + Math.random().toString(16).slice(2); }
    }
    function failedChange(change) { return change !== undefined && change !== null && (change.application === 'failed' || change.application === 'cancelled'); }
    function reasonOf(change) {
      if (!change || !change.error) return '未知错误';
      const error = change.error;
      const text = typeof error.diagnostic === 'string' && error.diagnostic.trim() !== '' ? error.diagnostic.trim() : String(error.code || '未知错误');
      return text.length > 800 ? text.slice(-800) : text;
    }
    function tail(current, addition) {
      const next = current + addition;
      return next.length > OUTPUT_LIMIT ? next.slice(next.length - OUTPUT_LIMIT) : next;
    }
    function createStore(initial) {
      let snapshot = initial;
      const listeners = new Set();
      return {
        get() { return snapshot; },
        set(next) { snapshot = typeof next === 'function' ? next(snapshot) : next; for (const listener of [...listeners]) listener(); },
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
      };
    }
    function useStore(store) {
      if (typeof React.useSyncExternalStore === 'function') return React.useSyncExternalStore(store.subscribe, store.get);
      const [, force] = React.useState(0);
      React.useEffect(() => store.subscribe(() => force(n => n + 1)), [store]);
      return store.get();
    }
    async function getJson(route) {
      const url = new URL(route, document.baseURI).href;
      const response = await fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' }, cache: 'no-store' });
      const text = await response.text();
      let parsed;
      try { parsed = JSON.parse(text); } catch (error) { throw new Error('HTTP ' + response.status + ': ' + text.slice(0, 160)); }
      if (!response.ok) throw new Error(parsed && parsed.error ? parsed.error : 'HTTP ' + response.status);
      return parsed;
    }
    /** Local publication day YYYY-MM-DD, as the native version list prints it. */
    function formatLocalDate(iso) {
      if (typeof iso !== 'string' || iso.trim() === '') return undefined;
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return undefined;
      const pad = value => String(value).padStart(2, '0');
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
    }
    /** Local time of day HH:MM, as the native version panel prints its last check. */
    function formatClock(iso) {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '';
      const pad = value => String(value).padStart(2, '0');
      return pad(date.getHours()) + ':' + pad(date.getMinutes());
    }
    /** Where an update installs from: the pinned Git spec's repository as host and path, like the native dialog. */
    function sourceName(spec) {
      return String(spec || '').replace(/^git\+/i, '').replace(/#.*$/s, '').replace(/^[a-z]+:\/\//i, '').replace(/\.git$/i, '');
    }
    const RESTART_REASON_TEXT = {
      'no-hmr': '这个 profile 只在启动时应用更改。',
      'package-moved': '已安装的插件包解析到了另一个目录，或者更改替换了 DSH 安装自带的包。从其他位置安装前请先卸载。',
      'host-module': '更改涉及 DSH 自身已加载的模块。',
      'unmanaged-plugin': '更改涉及一个不受插件列表管理的插件。',
      'module-comparison': 'DSH 无法将已加载的插件与磁盘上的文件进行比较。',
    };
    function restartDetail(reason) {
      const extra = reason && RESTART_REASON_TEXT[reason] ? RESTART_REASON_TEXT[reason] : '';
      return ('请重启 DSH 使更改生效。' + extra).trim();
    }

    const INITIAL_ADD = { open: false, input: '', phase: 'idle', resolved: null, error: null, requestId: null, output: '', result: null, phaseNote: null, doneName: null, doneVersion: null };
    const store = createStore({ checks: {}, add: INITIAL_ADD, update: null });
    let remote = null;
    let navigation = null;
    let addToken = 0;
    // Per-package check tokens: concurrent checks of different packages never cancel each other.
    const checkTokens = {};

    /** The newest stable, non-deprecated tag; prereleases are only offered when nothing stable is newer. */
    function preferredTag(data) {
      const tags = Array.isArray(data && data.newerTags) ? data.newerTags : [];
      if (tags.length === 0) return null;
      return tags.find(item => !item.prerelease) || tags[0];
    }
    /** A check is shown as "up to date" only when no newer stable tag exists, matching native updateCandidate. */
    function displayStatus(data) {
      if (!data) return 'error';
      if (data.status !== 'update-available') return data.status;
      return preferredTag(data) ? 'update-available' : 'prerelease-only';
    }

    const controller = {
      openAdd() {
        addToken += 1;
        store.set(state => ({ ...state, add: { ...INITIAL_ADD, open: true } }));
      },
      closeAdd() {
        const { add } = store.get();
        if (add.phase === 'installing') return;
        addToken += 1;
        store.set(state => ({ ...state, add: { ...INITIAL_ADD, open: false } }));
      },
      editAddInput(text) {
        const { add } = store.get();
        if (add.phase === 'checking' || add.phase === 'installing') return;
        store.set(state => ({ ...state, add: { ...state.add, input: text, error: null } }));
      },
      async submitAdd() {
        const { add } = store.get();
        const text = add.input.trim();
        if (text === '' || add.phase === 'checking' || add.phase === 'installing') return;
        const token = ++addToken;
        store.set(state => ({ ...state, add: { ...state.add, phase: 'checking', error: null, resolved: null, result: null, output: '', phaseNote: null } }));
        try {
          const resolved = await getJson(RESOLVE_ROUTE + '?repo=' + encodeURIComponent(text));
          if (token !== addToken) return;
          if (!resolved.ok) {
            store.set(state => ({ ...state, add: { ...state.add, phase: 'idle', error: resolved.error || '解析仓库失败' } }));
            return;
          }
          store.set(state => ({ ...state, add: { ...state.add, phase: 'confirm', resolved } }));
        } catch (error) {
          if (token !== addToken) return;
          store.set(state => ({ ...state, add: { ...state.add, phase: 'idle', error: '解析仓库失败：' + messageOf(error) } }));
        }
      },
      async confirmAddInstall() {
        const { add } = store.get();
        if (!add.resolved || add.phase !== 'confirm') return;
        if (remote === null) { store.set(state => ({ ...state, add: { ...state.add, phase: 'failed', error: '插件管理器连接尚未就绪，请稍后重试' } })); return; }
        const resolved = add.resolved;
        const requestId = newRequestId();
        store.set(state => ({ ...state, add: { ...state.add, phase: 'installing', requestId, output: '', error: null, result: null, phaseNote: '正在安装 ' + resolved.name + (resolved.version ? ' ' + resolved.version : '') + '…' } }));
        const options = { enabled: true, requestId, ...(resolved.version ? { expected: { name: resolved.name, version: resolved.version } } : {}) };
        let answer;
        try { answer = await remote.installBundle(resolved.spec, options); } catch (error) { answer = { ok: false, error: { message: messageOf(error) } }; }
        const current = store.get().add;
        if (current.requestId !== requestId) return;
        if (!answer.ok) {
          store.set(state => ({ ...state, add: { ...state.add, phase: 'failed', error: '安装失败：' + messageOf(answer.error && answer.error.message ? answer.error.message : answer.error) } }));
          return;
        }
        const change = answer.value;
        if (failedChange(change)) {
          const pending = Array.isArray(change.pendingBuilds) && change.pendingBuilds.length > 0 ? '待批准的构建脚本：' + change.pendingBuilds.join(', ') : '';
          store.set(state => ({ ...state, add: { ...state.add, phase: 'failed', result: change, error: '安装失败：' + reasonOf(change) + (pending ? '（' + pending + '）' : '') } }));
          return;
        }
        store.set(state => ({ ...state, add: { ...state.add, phase: 'done', result: change, doneName: change.bundle || resolved.name, doneVersion: change.version || resolved.version || null, phaseNote: null } }));
        controller.runCheck(change.bundle || resolved.name, undefined, true);
      },
      retryAddInstall() {
        const { add } = store.get();
        if (!add.resolved) return;
        store.set(state => ({ ...state, add: { ...state.add, phase: 'confirm', error: null, output: '', result: null } }));
      },
      viewInstalled(name) {
        const { add } = store.get();
        if (add.phase === 'installing') return;
        controller.closeAdd();
        try { if (navigation && typeof navigation.openBundle === 'function') navigation.openBundle(name); } catch (error) { /* navigation is best-effort */ }
      },
      ensureCheck(name, version) {
        const check = store.get().checks[name];
        if (check && (check.phase === 'checking' || (check.phase === 'done' && check.version === version))) return;
        void controller.runCheck(name, version, false);
      },
      recheck(name, version) { void controller.runCheck(name, version, true); },
      async runCheck(name, version, force) {
        const token = (checkTokens[name] || 0) + 1;
        checkTokens[name] = token;
        const previous = store.get().checks[name];
        store.set(state => ({ ...state, checks: { ...state.checks, [name]: { ...(previous || {}), phase: 'checking', version: version !== undefined ? version : (previous ? previous.version : undefined) } } }));
        try {
          const answer = await getJson(CHECK_ROUTE + '?name=' + encodeURIComponent(name) + (force === true ? '&refresh=1' : ''));
          if (token !== checkTokens[name]) return;
          if (answer.matched === false) {
            store.set(state => ({ ...state, checks: { ...state.checks, [name]: { phase: 'done', matched: false, version } } }));
            return;
          }
          store.set(state => ({ ...state, checks: { ...state.checks, [name]: { phase: 'done', matched: true, version, data: answer } } }));
        } catch (error) {
          if (token !== checkTokens[name]) return;
          store.set(state => ({ ...state, checks: { ...state.checks, [name]: { phase: 'error', matched: true, version, error: messageOf(error) } } }));
        }
      },
      openUpdate(data, target) {
        if (!data || data.status !== 'update-available' || !data.updateEligible) return;
        const chosen = target && typeof target.spec === 'string' ? target : preferredTag(data);
        if (!chosen || typeof chosen.spec !== 'string' || typeof chosen.version !== 'string') return;
        store.set(state => ({ ...state, update: { name: data.name, title: data.title || data.name, from: data.installedVersion, to: chosen.version, tag: chosen.tag, spec: chosen.spec, commit: chosen.commit || String(chosen.spec).replace(/^.*#/, ''), repository: data.repository, phase: 'confirm', requestId: null, steps: [], output: '', result: null, error: null, restart: false } }));
      },
      closeUpdate() {
        const { update } = store.get();
        if (update && update.phase === 'running') return;
        store.set(state => ({ ...state, update: null }));
      },
      async confirmUpdate() {
        const { update } = store.get();
        if (!update || update.phase !== 'confirm') return;
        if (remote === null) { store.set(state => ({ ...state, update: { ...state.update, phase: 'failed', error: '插件管理器连接尚未就绪，请稍后重试' } })); return; }
        const requestId = newRequestId();
        store.set(state => ({ ...state, update: { ...state.update, phase: 'running', requestId, steps: [], output: '', result: null, error: null, restart: false } }));
        let answer;
        try { answer = await remote.updateBundle(update.name, update.to, { spec: update.spec, requestId }); } catch (error) { answer = { ok: false, error: { message: messageOf(error) } }; }
        const current = store.get().update;
        if (!current || current.requestId !== requestId) return;
        if (!answer.ok) {
          store.set(state => ({ ...state, update: { ...state.update, phase: 'done', result: { step: 'check', result: { application: 'failed', error: { code: 'operation-error', message: messageOf(answer.error && answer.error.message ? answer.error.message : answer.error) } } } } }));
          return;
        }
        const result = answer.value;
        if (result.step === 'install' && !failedChange(result.result)) {
          store.set(state => ({ ...state, update: { ...state.update, phase: 'done', result, restart: result.result.application === 'restart-required', restartReason: result.result.restartReason || null } }));
          controller.runCheck(update.name, update.to, true);
          return;
        }
        store.set(state => ({ ...state, update: { ...state.update, phase: 'done', result, restart: false } }));
        controller.runCheck(update.name, update.from, true);
      },
      onInstallLog(chunk) {
        if (!chunk || typeof chunk.text !== 'string') return;
        const { add, update } = store.get();
        if (add.phase === 'installing' && add.requestId !== null && chunk.requestId === add.requestId) {
          store.set(state => ({ ...state, add: { ...state.add, output: tail(state.add.output, chunk.text) } }));
        }
        if (update && update.phase === 'running' && update.requestId !== null && chunk.requestId === update.requestId) {
          store.set(state => ({ ...state, update: { ...state.update, output: tail(state.update.output, chunk.text) } }));
        }
      },
      onInstallState(progress) {
        if (!progress) return;
        const { add } = store.get();
        if (add.phase === 'installing' && add.requestId === progress.requestId) {
          const note = progress.phase === 'applying' ? '正在应用更改…' : progress.phase === 'cancelling' ? '正在取消…' : '正在安装 ' + (add.resolved ? add.resolved.name : '') + '…';
          store.set(state => ({ ...state, add: { ...state.add, phaseNote: note } }));
        }
      },
      onUpdateState(progress) {
        if (!progress) return;
        const { update } = store.get();
        if (update && update.phase === 'running' && update.requestId === progress.requestId && !update.steps.includes(progress.step)) {
          store.set(state => ({ ...state, update: { ...state.update, steps: [...state.update.steps, progress.step] } }));
        }
      },
    };

    // ---- Native-aligned step and outcome helpers (mirroring the native versions.tsx) ----
    const STEP_ORDER = ['checking', 'removing', 'installing', 'restoring'];
    function settledSteps(announced, result) {
      const implied = new Set(['checking', ...announced]);
      if (result.step === 'remove') implied.add('removing');
      if (result.step === 'install') implied.add('installing');
      if (result.restore !== undefined) implied.add('restoring');
      return STEP_ORDER.filter(step => implied.has(step));
    }
    function stepState(step, update, last) {
      const result = update.result;
      if (update.phase === 'running') return last ? 'running' : 'done';
      if (result === null || result === undefined) return last ? 'unknown' : 'done';
      switch (step) {
        case 'checking': return result.step === 'check' ? 'failed' : 'done';
        case 'removing': return result.step === 'remove' ? 'failed' : 'done';
        case 'installing': return failedChange(result.result) ? 'failed' : 'done';
        case 'restoring': return result.restore !== undefined && failedChange(result.restore) ? 'failed' : 'done';
        default: return 'unknown';
      }
    }
    function stepLabel(step, update) {
      switch (step) {
        case 'checking': return '检查 ' + update.to;
        case 'removing': return '停止并移除 ' + update.from;
        case 'installing': return '从 ' + sourceName(update.spec) + ' 安装 ' + update.to;
        case 'restoring': return '重新安装 ' + update.from;
        default: return step;
      }
    }
    /** The outcome of an update as the native dialog reads it: glyph tone, icon, title and detail. */
    function outcomeOf(update) {
      const result = update.result;
      const error = { tone: 'error', glyph: h(IconClose, { size: 14 }) };
      if (!result) return { ...error, title: '无法确认更新结果', detail: '更新请求未返回结果。' };
      if (result.step === 'check') return { ...error, title: '无法更新到 ' + update.to, detail: reasonOf(result.result) };
      if (result.step === 'remove') return { ...error, title: '无法移除 ' + update.from, detail: reasonOf(result.result) };
      if (!failedChange(result.result)) {
        return result.result.application === 'restart-required'
          ? { tone: 'warn', glyph: h(IconWarning, { size: 14 }), title: '已安装 ' + update.to + '，重启后生效', detail: restartDetail(result.result.restartReason) }
          : { tone: 'success', glyph: h(IconCheck, { size: 14 }), title: '已更新到 ' + update.to, detail: '新版本已经开始运行。' };
      }
      if (result.restore === undefined) {
        return { ...error, title: '无法更新到 ' + update.to, detail: update.from + ' 未被移除，仍在使用。' + reasonOf(result.result) };
      }
      return failedChange(result.restore)
        ? { ...error, title: '更新失败，插件未安装', detail: update.to + ' 安装失败，重新安装 ' + update.from + ' 也未成功。请从“添加插件”重新安装 ' + (update.title || update.name) + '。' }
        : { ...error, title: '更新失败，已恢复到 ' + update.from, detail: update.to + ' 安装失败，插件已重新安装 ' + update.from + '。' };
    }

    function VersionGlyph({ tone, children }) {
      return h('span', { className: 'dsh-gitee-vglyph', 'data-tone': tone, 'aria-hidden': 'true' }, children);
    }

    function GiteeBadge(props) {
      const state = useStore(store);
      const subject = props.subject;
      if (!subject || subject.kind !== 'bundle') return null;
      const name = subject.pkg.name;
      const check = state.checks[name];
      if (!check || check.phase !== 'done' || !check.matched) return null;
      const data = check.data || {};
      const status = displayStatus(data);
      if (status === 'up-to-date') return null;
      const tone = status === 'update-available' ? 'info' : status === 'error' ? 'danger' : 'neutral';
      const label = status === 'update-available' ? 'Gitee · 有新版本' : status === 'error' ? 'Gitee · 检查失败' : 'Gitee';
      return h(Tag, { tone }, label);
    }

    // ---- Gitee version panel, rendered inside the native "版本信息" rail between its heading and the "当前版本" facts ----
    function GiteeVersionPanel(props) {
      const state = useStore(store);
      const subject = props.subject;
      const isBundle = !!subject && subject.kind === 'bundle' && subject.pkg.installed === true;
      const name = isBundle ? subject.pkg.name : '';
      const version = isBundle ? subject.pkg.version : undefined;
      React.useEffect(() => { if (isBundle) controller.ensureCheck(name, version); }, [isBundle, name, version]);
      const [open, setOpen] = React.useState(false);
      const [prereleases, setPrereleases] = React.useState(false);
      if (!isBundle) return null;
      const check = state.checks[name];
      if (!check || check.matched === false) return null;
      const checking = check.phase === 'checking';
      const data = check.data || {};
      const status = check.phase === 'error' ? 'error' : checking ? 'checking' : displayStatus(data);
      let tone = 'neutral';
      let glyph = h(StateDot, { state: 'ongoing', size: 14 });
      let title = '正在检查更新';
      let sub;
      if (check.phase === 'error') { tone = 'error'; glyph = h(IconClose, { size: 14 }); title = '无法检查更新'; sub = check.error || '请求失败'; }
      else if (status === 'update-available') {
        const target = preferredTag(data);
        tone = 'info'; glyph = h(IconDownload, { size: 14 });
        title = '可更新到 ' + target.version;
        const day = formatLocalDate(target.publishedAt);
        sub = day ? '发布于 ' + day : undefined;
      } else if (status === 'up-to-date') { tone = 'success'; glyph = h(IconCheck, { size: 14 }); title = '已是最新版本'; sub = '上次检查于 ' + formatClock(data.checkedAt); }
      else if (status === 'prerelease-only') { tone = 'warn'; glyph = h(IconWarning, { size: 14 }); title = '没有可直接安装的新版本'; sub = '仅发现预发布 tag ' + data.tag + '，已安装 ' + (data.installedVersion || '未知'); }
      else if (status === 'no-tags') { tone = 'warn'; glyph = h(IconWarning, { size: 14 }); title = '仓库没有可用的 SemVer tag'; sub = '无法比较版本；已安装 ' + (data.installedVersion || '未知'); }
      else if (status === 'unknown-version') { tone = 'warn'; glyph = h(IconWarning, { size: 14 }); title = '已安装版本不是 SemVer'; sub = '仓库最高 tag 为 ' + data.tag + '，无法判断是否更新'; }
      else if (status === 'error') { tone = 'error'; glyph = h(IconWarning, { size: 14 }); title = '无法检查更新'; sub = data.error || '无法读取仓库 tag'; }
      const newer = Array.isArray(data.newerTags) ? data.newerTags : [];
      const canUpdate = status === 'update-available' && data.updateEligible === true;
      const busy = state.update !== null && state.update.phase === 'running' && state.update.name === name;
      const visible = prereleases ? newer : newer.filter(item => !item.prerelease);
      const hasPrerelease = newer.some(item => item.prerelease);
      const header = h('div', { className: 'dsh-gitee-vhead' },
        h('h4', { className: 'dsh-gitee-vheading' }, 'Gitee 版本'),
        h('span', { className: 'dsh-gitee-vspacer' }),
        h(Tooltip, { label: '重新检查', side: 'bottom', delayMs: 500, focusDelayMs: 500, portal: true, disabled: checking },
          h(Button, { variant: 'ghost', size: 'sm', 'aria-label': '重新检查 Gitee 版本', disabled: checking, onClick: () => controller.recheck(name, version), icon: checking ? h(StateDot, { state: 'ongoing', size: 13 }) : h(IconRefresh, { size: 13 }) }, '重新检查'),
        ),
      );
      const summaryText = h('span', { className: 'dsh-gitee-vtext' },
        h('span', { className: 'dsh-gitee-vtitle' }, title),
        sub ? h('span', { className: 'dsh-gitee-vsub' }, sub) : null,
      );
      let summary;
      if (status === 'update-available' && newer.length > 0) {
        summary = h('button', { type: 'button', className: 'dsh-gitee-vsummary', 'aria-expanded': open, onClick: () => setOpen(!open) },
          h(VersionGlyph, { tone }, glyph), summaryText,
          h('span', { className: 'dsh-gitee-vend' }, open ? '收起' : newer.length + ' 个新版本', h(IconChevronDown, { className: 'dsh-gitee-vchev', size: 13, 'aria-hidden': 'true' })),
        );
      } else {
        summary = h('div', { className: 'dsh-gitee-vsummary', role: 'status' }, h(VersionGlyph, { tone }, glyph), summaryText);
      }
      let body = null;
      if (open && status === 'update-available') {
        body = h('div', { className: 'dsh-gitee-vbody' },
          h('ul', { className: 'dsh-gitee-vrows' },
            visible.map(item => h('li', { key: item.tag, className: 'dsh-gitee-vrow', 'data-gitee-tag': item.tag },
              h('div', { className: 'dsh-gitee-vmain' },
                h('div', { className: 'dsh-gitee-vrtitle' },
                  h('span', { className: 'dsh-gitee-vnumber' }, item.version),
                  item.prerelease ? h(Tag, { className: 'dsh-gitee-vtag', tone: 'outline' }, '预发布') : null,
                  h(Tag, { className: 'dsh-gitee-vtag', tone: 'outline' }, item.tag),
                ),
              ),
              item.publishedAt ? h('span', { className: 'dsh-gitee-vdate' }, formatLocalDate(item.publishedAt)) : null,
              h('span', { className: 'dsh-gitee-vaction' },
                canUpdate ? h(Button, { variant: 'outline', size: 'sm', disabled: busy, 'aria-label': '更新到 ' + item.version, 'data-gitee-update': name, onClick: () => controller.openUpdate(data, item) }, '更新') : null,
              ),
            )),
          ),
          h('div', { className: 'dsh-gitee-vmeta' },
            h('dl', { className: 'dsh-gitee-vfact', style: { flexBasis: '100%', alignItems: 'flex-start' } }, h('dt', null, '仓库'), h('dd', { className: 'dsh-gitee-code' }, data.repository || '')),
            h('dl', { className: 'dsh-gitee-vfact' }, h('dt', null, '检查于'), h('dd', null, formatClock(data.checkedAt))),
            h('span', { className: 'dsh-gitee-vspacer' }),
            hasPrerelease ? h(Checkbox, { checked: prereleases, onChange: setPrereleases, label: '显示预发布版本' }) : null,
          ),
        );
      }
      return h('div', { className: 'dsh-gitee-vgroup', 'data-gitee-version-check': name, 'data-phase': check.phase === 'error' ? 'error' : checking ? 'checking' : 'done', 'data-status': status },
        header,
        h('div', { className: 'dsh-gitee-vpanel' }, summary, body),
      );
    }

    // ---- Portal that places the Gitee panel between the native "版本信息" heading and the "当前版本" facts ----
    function GiteeVersionSection(props) {
      const subject = props.subject;
      const isBundle = !!subject && subject.kind === 'bundle' && subject.pkg.installed === true;
      const name = isBundle ? subject.pkg.name : '';
      const [host, setHost] = React.useState(null);
      React.useEffect(() => {
        if (!isBundle || typeof document === 'undefined') return undefined;
        let cancelled = false;
        let tries = 0;
        let timer = null;
        const locate = () => {
          if (cancelled) return;
          const root = document.querySelector('[data-plugin-detail="' + (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(name) : name) + '"]');
          const facts = root ? root.querySelector('dl[data-plugin-source]') : null;
          if (facts && facts.parentElement) {
            const parent = facts.parentElement;
            let slot = parent.querySelector('[data-gitee-rail-slot]');
            if (!slot) {
              slot = document.createElement('div');
              slot.className = 'dsh-gitee-rail';
              slot.setAttribute('data-gitee-rail-slot', name);
              parent.insertBefore(slot, facts);
            }
            setHost(slot);
            return;
          }
          tries += 1;
          if (tries < 60) timer = setTimeout(locate, 50);
        };
        locate();
        return () => { cancelled = true; if (timer !== null) clearTimeout(timer); };
      }, [isBundle, name]);
      if (!isBundle) return null;
      const panel = h(GiteeVersionPanel, { subject });
      if (host && createPortal) return createPortal(panel, host);
      return h('section', { className: 'dsh-gitee-vinline', 'data-gitee-inline': name }, panel);
    }

    // ---- Hero update button: portaled into the native action row right before the disable/enable switch ----
    function GiteeHeroAction(props) {
      const state = useStore(store);
      const subject = props.subject;
      const isBundle = !!subject && subject.kind === 'bundle' && subject.pkg.installed === true;
      const name = isBundle ? subject.pkg.name : '';
      const version = isBundle ? subject.pkg.version : undefined;
      const [host, setHost] = React.useState(null);
      React.useEffect(() => {
        if (!isBundle || typeof document === 'undefined') return undefined;
        let cancelled = false;
        let tries = 0;
        let timer = null;
        const locate = () => {
          if (cancelled) return;
          const root = document.querySelector('[data-plugin-detail="' + (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(name) : name) + '"]');
          const toggle = root ? root.querySelector('button[role="switch"]') : null;
          if (toggle && toggle.parentElement) {
            let slot = toggle.parentElement.querySelector('[data-gitee-hero-slot]');
            if (!slot) {
              slot = document.createElement('span');
              slot.className = 'dsh-gitee-hero-host';
              slot.setAttribute('data-gitee-hero-slot', name);
              toggle.parentElement.insertBefore(slot, toggle);
            }
            setHost(slot);
            return;
          }
          tries += 1;
          if (tries < 60) timer = setTimeout(locate, 50);
        };
        locate();
        return () => { cancelled = true; if (timer !== null) clearTimeout(timer); };
      }, [isBundle, name]);
      React.useEffect(() => { if (isBundle) controller.ensureCheck(name, version); }, [isBundle, name, version]);
      if (!isBundle || !host || !createPortal) return null;
      const check = state.checks[name];
      if (!check || check.phase !== 'done' || !check.matched) return null;
      const data = check.data || {};
      if (displayStatus(data) !== 'update-available' || data.updateEligible !== true) return null;
      const target = preferredTag(data);
      if (!target) return null;
      const busy = state.update !== null && state.update.phase === 'running';
      return createPortal(h(Button, { variant: 'primary', size: 'md', className: 'dsh-gitee-hero-button', disabled: busy, 'data-gitee-hero-update': name, 'aria-label': '更新 ' + (data.title || name) + ' 到 ' + target.tag, icon: h(IconArrowUp, { size: 13 }), onClick: () => controller.openUpdate(data) }, '更新到 ' + target.tag), host);
    }

    function GiteeAddMenuItem(props) {
      const onSelect = React.useCallback(() => { props.onDismiss(); controller.openAdd(); }, [props.onDismiss]);
      return h(MenuItemButton, { icon: h(IconDownload, { size: 14 }), onSelect },
        h('span', { className: 'dsh-gitee-additem' },
          h('span', { className: 'dsh-gitee-additem-title' }, '从 Gitee 仓库添加'),
          h('span', { className: 'dsh-gitee-additem-desc' }, '输入 owner/repo，自动取最高 tag'),
        ),
      );
    }

    function OutputToggle({ output, open, onToggle }) {
      if (!output) return null;
      return h(React.Fragment, null,
        h('button', { type: 'button', className: 'dsh-gitee-dtoggle', 'aria-expanded': open, onClick: onToggle }, '查看安装输出', h(IconChevronDown, { className: 'dsh-gitee-vchev', size: 12, 'aria-hidden': 'true' })),
        open ? h('pre', { className: 'dsh-gitee-uoutput' }, output) : null,
      );
    }

    // ---- Add dialog (unchanged flow, native-styled modal) ----
    function AddDialog({ add }) {
      const [outputOpen, setOutputOpen] = React.useState(false);
      React.useEffect(() => { if (add.phase === 'installing' || add.phase === 'failed') setOutputOpen(add.phase === 'failed' && add.output !== ''); }, [add.phase]);
      const phase = add.phase;
      const close = () => { controller.closeAdd(); };
      let body;
      let footer;
      if (phase === 'idle' || phase === 'checking') {
        body = h(React.Fragment, null,
          h('div', { className: 'dsh-gitee-field' },
            h('label', { className: 'dsh-gitee-label', htmlFor: 'dsh-gitee-repo-input' }, 'Gitee 仓库'),
            h(Input, { id: 'dsh-gitee-repo-input', className: 'dsh-gitee-input', type: 'text', value: add.input, disabled: phase === 'checking', placeholder: '例如 iJetLi/deepseek-harness-codearts', spellCheck: false, autoComplete: 'off', 'data-modal-autofocus': '', onChange: event => controller.editAddInput(event.target.value), onKeyDown: event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); void controller.submitAdd(); } } }),
            h('p', { className: 'dsh-gitee-note' }, '支持 owner/repo、gitee.com/owner/repo 或完整仓库地址；在末尾加 #tag 或 #分支 可指定版本。未指定时自动取 SemVer 最高的 tag，并固定到该提交安装。'),
          ),
          phase === 'checking' ? h('p', { className: 'dsh-gitee-note', role: 'status' }, h(StateDot, { state: 'ongoing', size: 12 }), ' 正在读取仓库 tag 与 package.json…') : null,
          add.error ? h('p', { className: 'dsh-gitee-error', role: 'alert' }, add.error) : null,
        );
        footer = h(React.Fragment, null,
          h(Button, { variant: 'outline', onClick: close }, '取消'),
          h(Button, { variant: 'primary', disabled: phase === 'checking' || add.input.trim() === '', onClick: () => { void controller.submitAdd(); } }, phase === 'checking' ? '解析中…' : '解析'),
        );
      } else if (phase === 'confirm') {
        const resolved = add.resolved;
        body = h(React.Fragment, null,
          h('div', { className: 'dsh-gitee-versions' }, h('span', { className: 'dsh-gitee-code' }, resolved.name + (resolved.version ? ' ' + resolved.version : '')), '→', h('span', { className: 'dsh-gitee-code' }, resolved.tag ? resolved.tag : (resolved.selection === 'head' ? '默认分支 HEAD' : resolved.ref))),
          h('dl', { className: 'dsh-gitee-facts' },
            h('div', { className: 'dsh-gitee-fact' }, h('dt', null, '仓库'), h('dd', { className: 'dsh-gitee-code' }, resolved.repository)),
            h('div', { className: 'dsh-gitee-fact' }, h('dt', null, '版本'), h('dd', null, resolved.version || '未声明版本')),
            h('div', { className: 'dsh-gitee-fact' }, h('dt', null, '来源'), h('dd', null, resolved.tag ? 'tag ' + resolved.tag : resolved.selection === 'head' ? '默认分支 HEAD（仓库没有 SemVer tag）' : '指定的引用 ' + resolved.ref)),
            h('div', { className: 'dsh-gitee-fact' }, h('dt', null, '提交'), h('dd', { className: 'dsh-gitee-code' }, resolved.commit)),
          ),
          h('p', { className: 'dsh-gitee-note' }, '将按固定的 Git 提交安装并启用该插件；安装后会重新组合 profile。'),
        );
        footer = h(React.Fragment, null,
          h(Button, { variant: 'outline', onClick: close }, '取消'),
          h(Button, { variant: 'primary', onClick: () => { void controller.confirmAddInstall(); } }, '安装'),
        );
      } else if (phase === 'installing') {
        body = h(React.Fragment, null,
          h('div', { className: 'dsh-gitee-versions' }, h('span', { className: 'dsh-gitee-code' }, (add.resolved ? add.resolved.name : '') + (add.resolved && add.resolved.version ? ' ' + add.resolved.version : ''))),
          h('p', { className: 'dsh-gitee-note', role: 'status' }, h(StateDot, { state: 'ongoing', size: 12 }), ' ' + (add.phaseNote || '正在安装…')),
          h(OutputToggle, { output: add.output, open: outputOpen, onToggle: () => setOutputOpen(!outputOpen) }),
        );
        footer = h(Button, { variant: 'outline', disabled: true }, '安装中…');
      } else if (phase === 'done') {
        body = h('div', { className: 'dsh-gitee-outcome', 'data-tone': 'success', role: 'status' },
          h(IconCheck, { size: 16 }),
          h('span', { className: 'dsh-gitee-outcome-text' },
            h('span', { className: 'dsh-gitee-outcome-title' }, '已安装 ' + (add.doneName || '') + (add.doneVersion ? ' ' + add.doneVersion : '')),
            h('span', { className: 'dsh-gitee-outcome-sub' }, add.result && add.result.application === 'restart-required' ? '需要重启 DSH 后生效。' : '插件已启用；如果界面尚未刷新，可在插件列表中查看。'),
          ),
        );
        footer = h(React.Fragment, null,
          h(Button, { variant: 'outline', onClick: () => { controller.closeAdd(); } }, '完成'),
          h(Button, { variant: 'primary', onClick: () => { controller.viewInstalled(add.doneName || (add.resolved && add.resolved.name) || ''); } }, '查看插件'),
        );
      } else {
        body = h(React.Fragment, null,
          h('div', { className: 'dsh-gitee-outcome', 'data-tone': 'error', role: 'alert' },
            h(IconWarning, { size: 16 }),
            h('span', { className: 'dsh-gitee-outcome-text' },
              h('span', { className: 'dsh-gitee-outcome-title' }, '安装失败'),
              h('span', { className: 'dsh-gitee-outcome-sub' }, add.error || '未知错误'),
            ),
          ),
          h(OutputToggle, { output: add.output, open: outputOpen, onToggle: () => setOutputOpen(!outputOpen) }),
        );
        footer = h(React.Fragment, null,
          h(Button, { variant: 'outline', onClick: close }, '关闭'),
          h(Button, { variant: 'primary', onClick: () => controller.retryAddInstall() }, '重试'),
        );
      }
      return h(Modal, { open: true, onClose: close, title: '从 Gitee 仓库添加插件', closeLabel: '关闭', className: 'dsh-gitee-dialog', footer },
        h('div', { 'data-gitee-add-dialog': phase, style: { display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 } }, body),
      );
    }

    // ---- Native-aligned update dialog ----
    function UpdateDialog({ update }) {
      const [outputOpen, setOutputOpen] = React.useState(false);
      const running = update.phase === 'running';
      const close = () => { controller.closeUpdate(); };
      const title = '更新 ' + (update.title || update.name);
      const steps = update.result === null ? update.steps : settledSteps(update.steps, update.result);
      const outcome = update.phase === 'done' ? outcomeOf(update) : undefined;
      let body;
      let footer;
      if (update.phase === 'confirm') {
        body = h('div', { className: 'dsh-gitee-ubody', 'data-gitee-update-dialog': 'confirm' },
          h('div', { className: 'dsh-gitee-uversions' },
            h('span', { className: 'dsh-gitee-vnumber', 'data-old': '' }, update.from),
            h(IconChevronRight, { size: 14, 'aria-hidden': 'true' }),
            h('span', { className: 'dsh-gitee-vnumber' }, update.to),
          ),
          h('dl', { className: 'dsh-gitee-vfact' }, h('dt', null, '安装来源'), h('dd', null, sourceName(update.spec))),
          h('p', { className: 'dsh-gitee-utext' }, '将从 ' + update.from + ' 更新到 ' + update.to + '，期间插件可能短暂停止。安装失败时会保留或重新安装 ' + update.from + '。'),
        );
        footer = h(React.Fragment, null,
          h(Button, { variant: 'outline', onClick: close }, '取消'),
          h(Button, { variant: 'primary', onClick: () => { void controller.confirmUpdate(); } }, '更新'),
        );
      } else {
        body = h('div', { className: 'dsh-gitee-ubody', 'data-gitee-update-dialog': update.phase },
          outcome ? h('div', { className: 'dsh-gitee-uoutcome', role: 'status' },
            h(VersionGlyph, { tone: outcome.tone }, outcome.glyph),
            h('span', { className: 'dsh-gitee-vtext' },
              h('span', { className: 'dsh-gitee-vtitle' }, outcome.title),
              h('span', { className: 'dsh-gitee-vsub' }, outcome.detail),
            ),
          ) : null,
          h(OutputToggle, { output: update.output, open: outputOpen, onToggle: () => setOutputOpen(!outputOpen) }),
          h('ol', { className: 'dsh-gitee-usteps', 'aria-live': 'polite' }, steps.map((step, index) => {
            const state = stepState(step, update, index === steps.length - 1);
            return h('li', { key: step, className: 'dsh-gitee-ustep', 'data-state': state },
              h('span', { className: 'dsh-gitee-ustepdot', 'aria-hidden': 'true' },
                state === 'running' ? h(StateDot, { state: 'ongoing', size: 12 }) : state === 'done' ? h(IconCheck, { size: 12 }) : state === 'failed' ? h(IconClose, { size: 12 }) : null,
              ),
              h('span', null, stepLabel(step, update)),
            );
          })),
        );
        if (running) footer = h(Button, { variant: 'outline', disabled: true }, '正在更新');
        else footer = h(Button, { variant: 'primary', onClick: close }, '完成');
      }
      return h(Modal, { open: true, onClose: close, title, closeLabel: '关闭', className: 'dsh-gitee-udialog', footer }, body);
    }

    function GiteeDialogs() {
      const state = useStore(store);
      return h(React.Fragment, null,
        state.add.open ? h(AddDialog, { add: state.add }) : null,
        state.update !== null ? h(UpdateDialog, { key: state.update.name + ':' + state.update.phase, update: state.update }) : null,
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        if (typeof document !== 'undefined') {
          const style = document.createElement('style');
          style.id = STYLE_ID;
          style.textContent = CSS;
          document.head.appendChild(style);
          ctx.effect(() => () => { try { style.remove(); } catch (error) { /* ignore */ } }, 'gitee-updater: styles');
        }
        ctx.inject(['remote', 'remote:pluginManager'], scope => {
          remote = scope.remote.pluginManager;
          scope.effect(() => {
            const disposers = [];
            try { disposers.push(scope.remote.$on('plugin-manager/install-log', chunk => controller.onInstallLog(chunk))); } catch (error) { /* events unavailable */ }
            try { disposers.push(scope.remote.$on('plugin-manager/install-state', progress => controller.onInstallState(progress))); } catch (error) { /* events unavailable */ }
            try { disposers.push(scope.remote.$on('plugin-manager/update-state', progress => controller.onUpdateState(progress))); } catch (error) { /* events unavailable */ }
            return () => { for (const dispose of disposers) { try { dispose(); } catch (error) { /* ignore */ } } remote = null; };
          }, 'gitee-updater: remote events');
        });
        ctx.inject(['pluginNavigation'], scope => {
          navigation = scope.pluginNavigation;
          scope.effect(() => () => { navigation = null; }, 'gitee-updater: navigation');
        });
        ctx.effect(() => ctx.slots.inject('plugins.add.actions', () => ctx.slots.register({ name: 'plugins.add.actions', id: 'gitee-add', order: 50 }, GiteeAddMenuItem)), 'gitee-updater: add menu item');
        ctx.effect(() => ctx.slots.inject('plugins.detail.badge', () => ctx.slots.register({ name: 'plugins.detail.badge', id: 'gitee-badge', order: 50 }, GiteeBadge)), 'gitee-updater: detail badge');
        ctx.effect(() => ctx.slots.inject('plugins.detail.section', () => ctx.slots.register({ name: 'plugins.detail.section', id: 'gitee-versions', order: 50 }, GiteeVersionSection)), 'gitee-updater: detail version panel');
        ctx.effect(() => ctx.slots.inject('plugins.detail.actions', () => ctx.slots.register({ name: 'plugins.detail.actions', id: 'gitee-hero-action', order: 50 }, GiteeHeroAction)), 'gitee-updater: hero update button');
        ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'gitee-dialogs' }, GiteeDialogs)), 'gitee-updater: dialogs');
      },
    };
  },
});