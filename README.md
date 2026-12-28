# dsh-gitee-updater

DSH 插件：让插件页原生支持 Gitee 仓库。

> **兼容性**：本插件在 DSH `0.4.0-rc.1` 上开发并测试，`package.json` 通过 `engines.dsh` 声明为 `>=0.4.0-rc.1 <0.4.1-0`。当前明确只兼容 DSH 0.4.0 这一条发布线（含 `0.4.0-rc.1`、`0.4.0-rc.2` 与 `0.4.0` 正式版），其它 DSH 版本尚未测试；安装与启动时 DSH 会拒绝不满足该范围的运行版本。

## 功能

### 1. 从 Gitee 仓库添加（插件页 → **添加插件 ▾ 下拉菜单** → **从 Gitee 仓库添加**）

入口在插件页右上角「添加插件」按钮右侧的 **▾ 下拉箭头** 里：点击「添加插件」旁边的下拉箭头，菜单中第一项是原生的「安装第三方插件」，其下方第二项就是本插件提供的「从 Gitee 仓库添加」。

- 输入 `owner/repo`、`gitee.com/owner/repo` 或完整仓库地址即可；末尾加 `#tag`、`#分支` 可指定引用。
- Host 用 `git ls-remote` 读取仓库全部引用，自动选择 SemVer 最高的 tag（附注 tag 取 `^{}` 指向的提交），没有 SemVer tag 时回退到默认分支 HEAD。
- 读取该提交下 `package.json` 的 `name`、`version` 和 `dsh.bundle` 声明，生成固定到 40 位提交的 Git spec：`git+https://gitee.com/<owner>/<repo>.git#<commit>`。
- 确认框展示包名、版本、tag、提交；确认后调用 `pluginManager.installBundle(spec, { enabled: true, requestId, expected })` 安装并启用，实时显示 pnpm 输出，失败可重试，完成后可直接跳到已安装插件的详情页。

### 2. 版本信息里检查 Gitee 更新（插件详情页）

- 对每个已安装的 bundle，详情页出现「Gitee 版本检查」区块和标题旁的 Gitee 标签；非 Gitee 来源的插件不显示。
- 通过 `GET /api/gitee-updater/check?name=<包名>` 读取已装版本与仓库最高 SemVer tag 比较：已是最新、发现新版本、无可用 tag、版本不是 SemVer、检查失败。
- 有新版本时显示「更新到 vX.Y.Z」：确认后调用 `pluginManager.updateBundle(name, version, { spec, requestId })`，走原生 Git 更新流程（先移除旧版、安装失败自动恢复旧版），显示 checking / removing / installing / restoring 步骤与实时输出，完成后自动重新检查。

### Host 路由（均要求 owner 登录）

| 路径 | 作用 |
|---|---|
| `GET /api/gitee-updater/resolve?repo=<输入>` | 解析 Gitee 仓库输入，返回固定提交的安装 spec 与包信息 |
| `GET /api/gitee-updater/check?name=<包名>` | 检查一个已安装 Gitee 插件的版本状态 |
| `GET /api/gitee-updater/status` | 一次检查全部已安装 Gitee 插件 |

## 安装

### 从 GitHub 仓库安装（推荐，可用本插件的 Gitee 更新能力需另配 Gitee 源）

```sh
dsh plugin --profile web add https://github.com/TholeRab/dsh-gitee-updater.git
```

或固定到 tag：

```sh
dsh plugin --profile web add "https://github.com/TholeRab/dsh-gitee-updater.git#v0.1.0"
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
- 版本比较按 SemVer，预发布 tag（如 `v0.3.0-rc.38`）会参与并可能被选中。
- `git ls-remote` 使用 Host 进程的 Git 与网络配置，单仓库超时 20 秒；读取 `package.json` 走 Gitee raw 端点，超时 15 秒。
- 安装与更新由 DSH `pluginManager` 执行，本插件只提供 Gitee 仓库解析、版本比较和界面。

## 许可证

[MIT](./LICENSE)
