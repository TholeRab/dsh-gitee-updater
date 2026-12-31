# dsh-gitee-updater

DSH 插件：让插件页原生支持 Gitee 仓库。

> **兼容性**：`package.json` 通过 `engines.dsh` 声明为 `>=0.4.0-rc.1 <0.4.2-0`，覆盖 DSH 0.4.0 发布线（`0.4.0-rc.1`、`0.4.0-rc.2`、`0.4.0`）与 `0.4.1-alpha.1`。已在 `0.4.0-rc.2` 和 `0.4.1-alpha.1` 的 web profile 中实测界面与检查流程；`0.4.0-rc.1` 未单独复测。其它 DSH 版本尚未测试，安装与启动时 DSH 会拒绝不满足该范围的运行版本。

## 功能

### 1. 从 Gitee 仓库添加（插件页 → **添加插件 ▾ 下拉菜单** → **从 Gitee 仓库添加**）

入口在插件页右上角「添加插件」按钮右侧的 **▾ 下拉箭头** 里：点击「添加插件」旁边的下拉箭头，菜单中第一项是原生的「安装第三方插件」，其下方第二项就是本插件提供的「从 Gitee 仓库添加」。

- 输入 `owner/repo`、`gitee.com/owner/repo` 或完整仓库地址即可；末尾加 `#tag`、`#分支` 可指定引用。
- 未指定引用时优先读 Gitee REST tags 接口，一次请求拿到每个 tag 的提交与日期；接口不可用时回退 `git ls-remote`。自动选择 SemVer 最高的 tag（附注 tag 取 `^{}` 指向的提交），没有 SemVer tag 时回退到默认分支 HEAD。
- 读取该提交下 `package.json` 的 `name`、`version` 和 `dsh.bundle` 声明，生成固定到 40 位提交的 Git spec：`git+https://gitee.com/<owner>/<repo>.git#<commit>`。
- 确认框展示包名、版本、tag、提交；确认后调用 `pluginManager.installBundle(spec, { enabled: true, requestId, expected })` 安装并启用，实时显示 pnpm 输出，失败可重试，完成后可直接跳到已安装插件的详情页。

### 2. 版本信息里检查并更新 Gitee 插件（插件详情页）

- 已安装的 Gitee 插件在详情页右侧「版本信息」栏内显示「Gitee 版本」面板：位置在原生「版本信息」标题与「当前版本」「代码来源」「包名」之间，非 Gitee 来源的插件不显示。
- 面板摘要显示状态：已是最新版本、可更新到 `<版本>`（附发布日期与「N 个新版本」），点击摘要展开新版本列表：每行含版本号、`tag` 标签、发布日期和「更新」按钮；列表底部显示仓库地址、检查时间与「显示预发布版本」开关。
- 有新版本时，标题旁出现「Gitee · 有新版本」标签，同时在页头操作区「停用插件」左侧出现黑色主按钮「更新到 v`<tag>`」；点击任一「更新」按钮或该主按钮都会打开与原生插件管理器一致的更新确认框（旧版本 → 新版本、安装来源、说明文字），确认后调用 `pluginManager.updateBundle(name, version, { spec, requestId })`，走原生 Git 更新流程（先移除旧版、安装失败自动恢复旧版），逐步显示「检查 / 停止并移除 / 从来源安装 / 重新安装」与实时输出，完成后自动重新检查。
- 「重新检查」按钮绕过 30 秒标签缓存强制刷新；打开详情页时同一仓库的并发检查共享一次请求。

### Host 路由（均要求 owner 登录）

| 路径 | 作用 |
|---|---|
| `GET /api/gitee-updater/resolve?repo=<输入>` | 解析 Gitee 仓库输入，返回固定提交的安装 spec 与包信息 |
| `GET /api/gitee-updater/check?name=<包名>[&refresh=1]` | 检查一个已安装 Gitee 插件的版本状态；`refresh=1` 跳过缓存 |
| `GET /api/gitee-updater/status[?refresh=1]` | 一次检查全部已安装 Gitee 插件 |

## 安装

### 从 GitHub 仓库安装（推荐，可用本插件的 Gitee 更新能力需另配 Gitee 源）

```sh
dsh plugin --profile web add https://github.com/TholeRab/dsh-gitee-updater.git
```

或固定到 tag：

```sh
dsh plugin --profile web add "https://github.com/TholeRab/dsh-gitee-updater.git#v0.2.0"
```

### 从本地源码目录安装

```sh
dsh plugin --profile web add <本地路径>/dsh-gitee-updater
```

更新代码后（以 `link:` 方式安装时）需要重启 `dsh web` 生效；如果浏览器仍加载旧脚本，刷新页面。

卸载：

```sh
dsh plugin --profile web remove dsh-gitee-updater
```

## 测试

```sh
node --test test/
```

## 已知边界

- 只处理 `gitee.com` 的 HTTPS/HTTP 源。
- 更新只支持 profile 中固定到 40 位提交的 Git 副本（`update: 'git'`）；以分支或 tag 保存的副本没有原生回滚更新，详情页会提示重新从 Gitee 安装。
- 版本比较按 SemVer，预发布 tag（如 `v0.4.0-rc.9`）会参与并可能被选中；列表默认只展示稳定版，打开「显示预发布版本」后包含预发布 tag。
- 标签列表优先读 Gitee REST tags 接口（`/api/v5/repos/<owner>/<repo>/tags`，每页 100 条、最多 10 页，超时 15 秒），失败时回退 `git ls-remote --tags`（超时 20 秒）；读取 `package.json` 走 Gitee raw 端点，超时 15 秒。
- 标签结果缓存 30 秒；同一仓库并发检查只发一次请求。
- 安装与更新由 DSH `pluginManager` 执行（pnpm 克隆仓库的耗时取决于 Gitee 网络与 pnpm 本身），本插件只提供 Gitee 仓库解析、版本比较和界面。

## 许可证

[MIT](./LICENSE)
