# DeepSeek Harness 0.2.2-rc.3 + dsh-purge local.11

这是一个可直接分享的兼容性组合仓库，固定以下两个版本：

| 组件 | 版本 | 固定点 |
|---|---|---|
| DeepSeek Harness | `0.2.2-rc.3` | 官方 tag `dsh-v0.2.2-rc.3` / commit `38a6a5c965aa99ab525161efb7cc5cf1fe62fced` |
| dsh-purge | `1.1.83-local.11` | 本仓库 `dsh-purge/` / commit `0dc1a38820d8c0c969681eb40d05b71a1ab3314b` |

`dsh-purge` 的完整源码、预设、红队技能、脚本、测试和许可证都直接放在 `dsh-purge/` 目录中。
DeepSeek Harness 官方源码通过 Git 子模块固定到上面的 tag，避免重复复制 190MB 上游仓库。

## 快速获取

```powershell
git clone --recurse-submodules https://github.com/qwe266/dsh-v0.2.2-rc.3-local.9.git
cd dsh-v0.2.2-rc.3-local.9
```

如果已经克隆但子模块目录为空：

```powershell
git submodule update --init --recursive
```

随后可以核对版本：

```powershell
pwsh -NoProfile -File .\scripts\verify.ps1
```

## 目录

```text
dsh-v0.2.2-rc.3-local.9/
├─ dsh-purge/                 # 完整 local.11 源码
├─ vendor/deepseek-harness/   # 官方源码子模块，固定到 dsh-v0.2.2-rc.3
├─ docs/
├─ scripts/
├─ LICENSES/
├─ VERSION.json
└─ README.md
```

## 安装 dsh-purge

先确认目标 DSH 正在使用的 profile。桌面版通常是 `desktop`：

```powershell
$dshHome = Join-Path $env:USERPROFILE '.dsh'
if (-not (Test-Path (Join-Path $dshHome 'profiles\desktop\package.json'))) {
  throw '没有找到 desktop profile，请先确认 DSH_HOME'
}
```

从本仓库安装：

```powershell
dsh plugin --profile desktop add .\dsh-purge
```

安装后完全退出 DSH（包括托盘进程），重新启动，然后在聊天中执行：

```text
/purge status
```

首次启动会自动解包、应用补丁并重启一次，不需要手动点「应用」。重启后可在会话旁的 **dsh-purge** →「清洗」核对状态。

详细的 Windows 步骤见 [docs/INSTALL-WINDOWS.md](docs/INSTALL-WINDOWS.md)。

## 生成可离线分享的完整压缩包

子模块初始化后运行：

```powershell
pwsh -NoProfile -File .\scripts\package-release.ps1
```

会在 `dist/` 生成同时包含 DSH 源码和 `dsh-purge` 源码的完整 ZIP。ZIP 不提交到 Git，适合直接发给别人。

## 兼容性状态

`local.11` 已针对 DSH `0.2.2-rc.3` 完成以下适配：

- 清除 6 条 bundle patch `entry ... not found` 告警；旧红队 bundle 改在 profile 自愈层迁移，不卸载包、不删数据。
- 修复 headless 默认 `workspace-write + never` 无法匹配权限预设的问题；`base` 与 `headless` 默认组合现为合法预设。
- 子智能体运行时改用 `listDescendants`，保留旧版 `listChildren` 回退。
- 红队预设的 `list_agents` 挂载迁移到新版 `tool-subagent-control`。
- 子智能体模型选择字段迁移为 `modelSelection` / `modelDiscovery`。
- 写入、编辑、删除观察门全部无条件放行。
- 自更新会同步 `presets`、`skills`、`scripts` 和文档。
- 本地 `-local.*` 构建默认禁止被公开上游覆盖。
- 增加 Node `>=24`、DSH `>=0.2.2-rc.3 <0.3.0` 的版本约束。
- 新手默认：`autoApplyOnStart`、`hooksDenyBypass`、`autoRetry`、`autoContinue` 全部开启。
- 首启密封桌面自动解包；只解包一次，重启前等待宿主 loader/webServer 就绪。
- 补齐 `/dsh-purge/continue/settings` GET/POST，设置原子写、损坏文件 fail-closed。
- 自动继续只作用于主会话，父代理/hook 取消、子代理和排队消息不会误续跑。

验证记录：

- `dsh-purge` 测试：`118/118 PASS`
- bundle patch 实机合成告警：`0`
- 隔离 headless 完整启动（`--help`）：`PASS`
- 安装后补丁状态：`62 applied / 0 pending / 0 drifted / 3 skipped / 7 na`
- 红队预设：`registered`，19 个插件，`broken=null`
- Codex → DSH 实际桥接任务：通过

更多说明见 [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md)。

## 许可证与来源

- DeepSeek Harness：MIT，来源 `https://github.com/deepseek-ai/deepseek-harness`
- dsh-purge：Apache-2.0，并包含其独立的商业使用条款、NOTICE 和第三方声明

根目录 `LICENSE` 是组件索引；完整许可证保存在 `LICENSES/`，`dsh-purge/` 目录内也保留原始许可证文件。

本项目是独立兼容性组合，不是 DeepSeek 官方项目，也不代表 DeepSeek 官方背书。

## 使用边界

`dsh-purge` 的红队、提示词注入和宿主补丁仅用于使用者本机已安装的 DSH、离线靶场、授权实验室或 CTF 环境。不要把其中的红队技能用于未授权的公网目标。
