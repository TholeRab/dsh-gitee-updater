/**
 * Browser half of dsh-gitee-updater:
 * - adds a "从 Gitee 仓库添加" item to the Add plugin menu that resolves a typed
 *   Gitee repository name (owner/repo or URL) to a pinned Git spec and installs it
 *   through pluginManager.installBundle;
 * - adds a Gitee version-check section (and a small badge) to installed bundle
 *   pages, comparing the installed version with the repository's highest SemVer
 *   tag, and updating through pluginManager.updateBundle's Git update flow.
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
    const IconLink = prim.IconLinkOutlineRegular || (() => null);

    const RESOLVE_ROUTE = 'api/gitee-updater/resolve';
    const CHECK_ROUTE = 'api/gitee-updater/check';
    const OUTPUT_LIMIT = 12000;
    const STYLE_ID = 'dsh-gitee-updater-style';

    const CSS = [
      '.dsh-gitee-dialog{width:min(560px,100%)}',
      '.dsh-gitee-section{display:flex;flex-direction:column;gap:12px;margin-top:32px;min-width:0}',
      '.dsh-gitee-head{display:flex;align-items:center;gap:8px}',
      '.dsh-gitee-title{margin:0;font-size:14px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary)}',
      '.dsh-gitee-spacer{flex:1}',
      '.dsh-gitee-card{border:0.5px solid var(--dsw-alias-settings-card-stroke,var(--dsw-alias-border-l3,rgba(128,128,128,.28)));border-radius:var(--dsw-radius-xl,16px);background:var(--dsw-alias-settings-card-fill,transparent);display:flex;flex-direction:column;gap:10px;min-width:0;overflow:hidden}',
      '.dsh-gitee-summary{display:flex;align-items:center;gap:12px;padding:12px 16px;min-width:0}',
      '.dsh-gitee-glyph{display:inline-flex;flex:none;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:var(--dsw-alias-bg-module-platform,rgba(128,128,128,.12))}',
      '.dsh-gitee-glyph[data-tone=success]{color:var(--dsw-alias-state-success-primary,#1f9d55);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#1f9d55) 12%,transparent)}',
      '.dsh-gitee-glyph[data-tone=info]{color:var(--dsw-alias-state-business-primary,#4074e4);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4074e4) 12%,transparent)}',
      '.dsh-gitee-glyph[data-tone=warn]{color:var(--dsw-alias-state-warn-primary,#b7791f)}',
      '.dsh-gitee-glyph[data-tone=error]{color:var(--dsw-alias-state-error-primary,#d93025);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d93025) 12%,transparent)}',
      '.dsh-gitee-summary-text{display:flex;flex:1;flex-direction:column;gap:2px;min-width:0}',
      '.dsh-gitee-summary-title{font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary)}',
      '.dsh-gitee-summary-sub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.dsh-gitee-card-body{display:flex;flex-direction:column;gap:10px;padding:0 16px 14px;min-width:0}',
      '.dsh-gitee-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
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
      '.dsh-gitee-output{max-height:180px;overflow:auto;margin:0;padding:10px 12px;border-radius:8px;background:var(--dsw-alias-bg-module-platform,rgba(128,128,128,.08));font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:16px;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-secondary)}',
      '.dsh-gitee-toggle{display:inline-flex;align-items:center;gap:4px;align-self:flex-start;border:none;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;cursor:pointer;padding:0}',
      '.dsh-gitee-steps{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}',
      '.dsh-gitee-step{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.dsh-gitee-step[data-state=done]{color:var(--dsw-alias-label-secondary)}',
      '.dsh-gitee-step[data-state=todo]{color:var(--dsw-alias-label-tertiary)}',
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
    ].join('\n');

    function messageOf(error) { return error instanceof Error ? error.message : String(error); }
    function newRequestId() {
      try { return crypto.randomUUID(); } catch (error) { return 'gitee-' + Date.now() + '-' + Math.random().toString(16).slice(2); }
    }
    function failedChange(change) { return change !== undefined && change !== null && (change.application === 'failed' || change.application === 'cancelled'); }
    function reasonOf(change) {
      if (!change) return '未知错误';
      const error = change.error;
      if (!error) return '未知错误';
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
      let body;
      try { body = JSON.parse(text); } catch (error) { throw new Error('HTTP ' + response.status + ': ' + text.slice(0, 160)); }
      if (!response.ok) throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
      return body;
    }
    function formatClock(iso) {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '';
      const pad = value => String(value).padStart(2, '0');
      return pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
    }

    const INITIAL_ADD = { open: false, input: '', phase: 'idle', resolved: null, error: null, requestId: null, output: '', result: null, phaseNote: null, doneName: null, doneVersion: null };
    const store = createStore({ checks: {}, add: INITIAL_ADD, update: null });
    let remote = null;
    let navigation = null;
    let addToken = 0;
    let checkToken = 0;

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
        controller.runCheck(change.bundle || resolved.name);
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
        void controller.runCheck(name, version);
      },
      recheck(name, version) { void controller.runCheck(name, version); },
      async runCheck(name, version) {
        const token = ++checkToken;
        const previous = store.get().checks[name];
        store.set(state => ({ ...state, checks: { ...state.checks, [name]: { ...(previous || {}), phase: 'checking', version: version !== undefined ? version : (previous ? previous.version : undefined) } } }));
        try {
          const answer = await getJson(CHECK_ROUTE + '?name=' + encodeURIComponent(name));
          if (token !== checkToken) return;
          if (answer.matched === false) {
            store.set(state => ({ ...state, checks: { ...state.checks, [name]: { phase: 'done', matched: false, version } } }));
            return;
          }
          store.set(state => ({ ...state, checks: { ...state.checks, [name]: { phase: 'done', matched: true, version, data: answer } } }));
        } catch (error) {
          if (token !== checkToken) return;
          store.set(state => ({ ...state, checks: { ...state.checks, [name]: { phase: 'error', matched: true, version, error: messageOf(error) } } }));
        }
      },
      openUpdate(data) {
        if (!data || data.status !== 'update-available' || !data.updateEligible || typeof data.spec !== 'string') return;
        store.set(state => ({ ...state, update: { name: data.name, title: data.title || data.name, from: data.installedVersion, to: data.latestVersion, tag: data.tag, spec: data.spec, repository: data.repository, phase: 'confirm', requestId: null, steps: [], output: '', result: null, error: null, restart: false } }));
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
          store.set(state => ({ ...state, update: { ...state.update, phase: 'failed', error: '更新失败：' + messageOf(answer.error && answer.error.message ? answer.error.message : answer.error) } }));
          return;
        }
        const result = answer.value;
        if (result.step === 'install' && !failedChange(result.result)) {
          store.set(state => ({ ...state, update: { ...state.update, phase: 'done', result, restart: result.result.application === 'restart-required', restartReason: result.result.restartReason || null } }));
          controller.runCheck(update.name);
          return;
        }
        let message;
        if (result.step === 'check') message = '更新被拒绝：' + reasonOf(result.result);
        else if (result.step === 'remove') message = '移除旧版本失败：' + reasonOf(result.result);
        else if (result.restore === undefined) message = '安装失败，已保留原版本：' + reasonOf(result.result);
        else if (failedChange(result.restore)) message = '安装失败，且恢复旧版本失败：' + reasonOf(result.result);
        else message = '安装失败，已恢复旧版本 ' + result.from + '：' + reasonOf(result.result);
        store.set(state => ({ ...state, update: { ...state.update, phase: 'failed', result, error: message } }));
        controller.runCheck(update.name);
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

    const STEP_LABELS = { checking: '检查目标版本', removing: '移除已安装的旧版本', installing: '安装新版本', restoring: '恢复旧版本' };
    function stepState(step, steps, phase, done) {
      if (done) return 'done';
      if (step === 'restoring') return steps.includes('restoring') ? 'active' : 'todo';
      if (steps.includes(step)) {
        const order = ['checking', 'removing', 'installing'];
        const nextIndex = order.indexOf(step) + 1;
        const next = order[nextIndex];
        if (next === undefined || steps.includes(next)) return 'done';
        return 'active';
      }
      return 'todo';
    }

    function VersionGlyph({ tone, children }) {
      return h('span', { className: 'dsh-gitee-glyph', 'data-tone': tone, 'aria-hidden': 'true' }, children);
    }

    function GiteeBadge(props) {
      const state = useStore(store);
      const subject = props.subject;
      if (!subject || subject.kind !== 'bundle') return null;
      const name = subject.pkg.name;
      const check = state.checks[name];
      if (!check || check.phase !== 'done' || !check.matched) return null;
      const data = check.data || {};
      const tone = data.status === 'update-available' ? 'info' : data.status === 'error' ? 'danger' : 'neutral';
      const label = data.status === 'update-available' ? 'Gitee · 有新版本' : data.status === 'error' ? 'Gitee · 检查失败' : 'Gitee';
      return h(Tag, { tone }, label);
    }

    function GiteeVersionSection(props) {
      const state = useStore(store);
      const subject = props.subject;
      const isBundle = !!subject && subject.kind === 'bundle' && subject.pkg.installed === true;
      const name = isBundle ? subject.pkg.name : '';
      const version = isBundle ? subject.pkg.version : undefined;
      React.useEffect(() => { if (isBundle) controller.ensureCheck(name, version); }, [isBundle, name, version]);
      if (!isBundle) return null;
      const check = state.checks[name];
      if (!check) return null;
      const checking = check.phase === 'checking';
      const header = h('div', { className: 'dsh-gitee-head' },
        h('h4', { className: 'dsh-gitee-title' }, 'Gitee 版本检查'),
        h('span', { className: 'dsh-gitee-spacer' }),
        h(Tooltip, { label: '重新检查', side: 'bottom', delayMs: 500, focusDelayMs: 500, portal: true, disabled: checking },
          h(Button, { variant: 'ghost', size: 'sm', 'aria-label': '重新检查 Gitee 版本', disabled: checking, onClick: () => controller.recheck(name, version), icon: checking ? h(StateDot, { state: 'ongoing', size: 13 }) : h(IconRefresh, { size: 13 }) }, '重新检查'),
        ),
      );
      if (checking) {
        return h('section', { className: 'dsh-gitee-section', 'data-gitee-version-check': name, 'data-phase': 'checking' },
          header,
          h('div', { className: 'dsh-gitee-card' },
            h('div', { className: 'dsh-gitee-summary', role: 'status' },
              h(StateDot, { state: 'ongoing' }),
              h('span', { className: 'dsh-gitee-summary-text' },
                h('span', { className: 'dsh-gitee-summary-title' }, '正在检查 Gitee 仓库的最新 tag…'),
                h('span', { className: 'dsh-gitee-summary-sub' }, '通过 git ls-remote 读取 ' + (version ? '已装 ' + version : name)),
              ),
            ),
          ),
        );
      }
      if (check.phase === 'error') {
        return h('section', { className: 'dsh-gitee-section', 'data-gitee-version-check': name, 'data-phase': 'error' }, header, h(FailureNotice, { message: 'Gitee 版本检查失败：' + check.error, retryLabel: '重试', onRetry: () => controller.recheck(name, version) }));
      }
      if (!check.matched) return null;
      const data = check.data || {};
      let tone = 'neutral';
      let glyph = h(IconCheck, { size: 15 });
      let title = '已是最新';
      let sub = '';
      if (data.status === 'update-available') {
        tone = 'info'; glyph = h(IconArrowUp, { size: 15 });
        title = '发现新版本 ' + (data.tag || data.latestVersion);
        sub = '当前 ' + (data.installedVersion || '未知') + ' → 最新 ' + (data.tag || data.latestVersion) + '（' + data.latestVersion + '）';
      } else if (data.status === 'up-to-date') {
        tone = 'success'; glyph = h(IconCheck, { size: 15 });
        title = '已是最新';
        sub = '已安装 ' + data.installedVersion + '，仓库最高 tag 为 ' + data.tag;
      } else if (data.status === 'no-tags') {
        tone = 'warn'; glyph = h(IconWarning, { size: 15 });
        title = '仓库没有可用的 SemVer tag';
        sub = '无法比较版本；已安装 ' + (data.installedVersion || '未知');
      } else if (data.status === 'unknown-version') {
        tone = 'warn'; glyph = h(IconWarning, { size: 15 });
        title = '已安装版本不是 SemVer';
        sub = '仓库最高 tag 为 ' + data.tag + '，无法判断是否更新';
      } else if (data.status === 'error') {
        tone = 'error'; glyph = h(IconWarning, { size: 15 });
        title = '检查失败';
        sub = data.error || '无法读取仓库 tag';
      }
      const canUpdate = data.status === 'update-available' && data.updateEligible === true && typeof data.spec === 'string';
      const body = h('div', { className: 'dsh-gitee-card-body' },
        canUpdate ? h('div', { className: 'dsh-gitee-actions' },
          h(Button, { variant: 'primary', size: 'sm', 'aria-label': '更新 ' + (data.title || name) + ' 到 ' + (data.tag || data.latestVersion), 'data-gitee-update': name, onClick: () => controller.openUpdate(data) }, '更新到 ' + (data.tag || data.latestVersion)),
          h('span', { className: 'dsh-gitee-note' }, '使用插件管理器原生更新流程：先移除旧版本，安装失败会自动恢复旧版本。'),
        ) : null,
        data.status === 'update-available' && data.updateEligible !== true
          ? h('p', { className: 'dsh-gitee-note' }, '该副本在 profile 里没有固定到 40 位提交的 Git 源，无法使用原生回滚更新；请重新从 Gitee 仓库安装。')
          : null,
        data.status === 'error' ? h('p', { className: 'dsh-gitee-error' }, data.error || '') : null,
        h('p', { className: 'dsh-gitee-note' },
          '仓库 ',
          h('span', { className: 'dsh-gitee-code' }, data.repository || ''),
          data.tag ? ' · tag ' : '',
          data.tag ? h('span', { className: 'dsh-gitee-code' }, data.tag) : '',
          data.commit ? ' · 提交 ' : '',
          data.commit ? h('span', { className: 'dsh-gitee-code' }, String(data.commit).slice(0, 12)) : '',
          data.checkedAt ? ' · 检查于 ' + formatClock(data.checkedAt) : '',
        ),
      );
      return h('section', { className: 'dsh-gitee-section', 'data-gitee-version-check': name, 'data-phase': 'done', 'data-status': data.status },
        header,
        h('div', { className: 'dsh-gitee-card' },
          h('div', { className: 'dsh-gitee-summary', role: 'status' },
            h(VersionGlyph, { tone }, glyph),
            h('span', { className: 'dsh-gitee-summary-text' },
              h('span', { className: 'dsh-gitee-summary-title' }, title),
              sub ? h('span', { className: 'dsh-gitee-summary-sub' }, sub) : null,
            ),
          ),
          body,
        ),
      );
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
        h('button', { type: 'button', className: 'dsh-gitee-toggle', 'aria-expanded': open, onClick: onToggle }, (open ? '收起输出' : '查看输出'), h(IconChevronDown, { size: 12, 'aria-hidden': 'true' })),
        open ? h('pre', { className: 'dsh-gitee-output' }, output) : null,
      );
    }

    function AddDialog({ add }) {
      const [outputOpen, setOutputOpen] = React.useState(false);
      React.useEffect(() => { if (add.phase === 'installing' || add.phase === 'failed') setOutputOpen(add.phase === 'failed' && add.output !== ''); }, [add.phase]);
      const phase = add.phase;
      const busy = phase === 'checking' || phase === 'installing';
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
        body = h(React.Fragment, null,
          h('div', { className: 'dsh-gitee-outcome', 'data-tone': 'success', role: 'status' },
            h(IconCheck, { size: 16 }),
            h('span', { className: 'dsh-gitee-outcome-text' },
              h('span', { className: 'dsh-gitee-outcome-title' }, '已安装 ' + (add.doneName || '') + (add.doneVersion ? ' ' + add.doneVersion : '')),
              h('span', { className: 'dsh-gitee-outcome-sub' }, add.result && add.result.application === 'restart-required' ? '需要重启 DSH 后生效。' : '插件已启用；如果界面尚未刷新，可在插件列表中查看。'),
            ),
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

    function UpdateDialog({ update }) {
      const [outputOpen, setOutputOpen] = React.useState(false);
      const running = update.phase === 'running';
      const close = () => { controller.closeUpdate(); };
      const title = '更新 ' + (update.title || update.name);
      let body;
      let footer;
      if (update.phase === 'confirm') {
        body = h(React.Fragment, null,
          h('div', { className: 'dsh-gitee-versions' },
            h('span', { className: 'dsh-gitee-code' }, update.from),
            '→',
            h('span', { className: 'dsh-gitee-code' }, update.to),
          ),
          h('dl', { className: 'dsh-gitee-facts' },
            h('div', { className: 'dsh-gitee-fact' }, h('dt', null, '来源'), h('dd', null, 'gitee.com/' + String(update.repository || '').replace(/^https?:\/\/gitee\.com\//i, '').replace(/\.git$/i, ''))),
            h('div', { className: 'dsh-gitee-fact' }, h('dt', null, 'tag'), h('dd', { className: 'dsh-gitee-code' }, update.tag || update.to)),
            h('div', { className: 'dsh-gitee-fact' }, h('dt', null, '提交'), h('dd', { className: 'dsh-gitee-code' }, String(update.spec || '').replace(/^.*#/, ''))),
          ),
          h('p', { className: 'dsh-gitee-note' }, '将从 ' + update.from + ' 更新到 ' + update.to + '，期间插件可能短暂停止。安装失败时会保留或重新安装 ' + update.from + '。'),
        );
        footer = h(React.Fragment, null,
          h(Button, { variant: 'outline', onClick: close }, '取消'),
          h(Button, { variant: 'primary', onClick: () => { void controller.confirmUpdate(); } }, '更新'),
        );
      } else if (update.phase === 'running') {
        const order = ['checking', 'removing', 'installing'];
        const steps = order.slice();
        if (update.steps.includes('restoring')) steps.push('restoring');
        body = h(React.Fragment, null,
          h('div', { className: 'dsh-gitee-versions' }, h('span', { className: 'dsh-gitee-code' }, update.from), '→', h('span', { className: 'dsh-gitee-code' }, update.to)),
          h('ul', { className: 'dsh-gitee-steps', 'aria-live': 'polite' }, steps.map(step => {
            const state = stepState(step, update.steps, update.phase, false);
            return h('li', { key: step, className: 'dsh-gitee-step', 'data-state': state },
              state === 'active' ? h(StateDot, { state: 'ongoing', size: 13 }) : state === 'done' ? h(IconCheck, { size: 13, 'aria-hidden': 'true' }) : h(StateDot, { state: 'idle', size: 10 }),
              h('span', null, STEP_LABELS[step] || step),
            );
          })),
          h(OutputToggle, { output: update.output, open: outputOpen, onToggle: () => setOutputOpen(!outputOpen) }),
        );
        footer = h(Button, { variant: 'outline', disabled: true }, '更新中…');
      } else if (update.phase === 'done') {
        const restart = update.restart === true;
        body = h('div', { className: 'dsh-gitee-outcome', 'data-tone': restart ? 'warn' : 'success', role: 'status' },
          restart ? h(IconWarning, { size: 16 }) : h(IconCheck, { size: 16 }),
          h('span', { className: 'dsh-gitee-outcome-text' },
            h('span', { className: 'dsh-gitee-outcome-title' }, restart ? '已更新到 ' + update.to + '，需要重启 DSH 生效' : '已更新到 ' + update.to),
            h('span', { className: 'dsh-gitee-outcome-sub' }, restart ? '重启后运行新版本。' : '插件已切换到新版本；版本检查会重新读取已安装版本。'),
          ),
        );
        footer = h(Button, { variant: 'primary', onClick: close }, '完成');
      } else {
        body = h(React.Fragment, null,
          h('div', { className: 'dsh-gitee-outcome', 'data-tone': 'error', role: 'alert' },
            h(IconWarning, { size: 16 }),
            h('span', { className: 'dsh-gitee-outcome-text' },
              h('span', { className: 'dsh-gitee-outcome-title' }, '更新未完成'),
              h('span', { className: 'dsh-gitee-outcome-sub' }, update.error || '未知错误'),
            ),
          ),
          h(OutputToggle, { output: update.output, open: outputOpen, onToggle: () => setOutputOpen(!outputOpen) }),
        );
        footer = h(Button, { variant: 'primary', onClick: close }, '完成');
      }
      return h(Modal, { open: true, onClose: close, title, closeLabel: '关闭', className: 'dsh-gitee-dialog', footer },
        h('div', { 'data-gitee-update-dialog': update.phase, style: { display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 } }, body),
      );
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
        ctx.effect(() => ctx.slots.inject('plugins.detail.section', () => ctx.slots.register({ name: 'plugins.detail.section', id: 'gitee-versions', order: 50 }, GiteeVersionSection)), 'gitee-updater: detail section');
        ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'gitee-dialogs' }, GiteeDialogs)), 'gitee-updater: dialogs');
      },
    };
  },
});
