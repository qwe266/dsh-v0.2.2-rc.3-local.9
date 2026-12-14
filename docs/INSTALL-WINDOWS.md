# Windows 安装说明

## 1. 准备

- Windows 10/11
- Git
- Node.js `>= 24`（构建 DSH 源码时需要 `>= 24.9.0`）
- pnpm `11.28.5`（仅构建 DSH 源码时需要）
- 已安装 DeepSeek Harness `0.2.2-rc.3`

## 2. 获取仓库

```powershell
git clone --recurse-submodules https://github.com/qwe266/dsh-v0.2.2-rc.3-local.9.git
cd dsh-v0.2.2-rc.3-local.9
```

如果子模块为空：

```powershell
git submodule update --init --recursive
```

检查版本：

```powershell
pwsh -NoProfile -File .\scripts\verify.ps1
```

## 3. 安装 dsh-purge 到桌面版

先确认桌面 profile：

```powershell
$dshHome = Join-Path $env:USERPROFILE '.dsh'
Test-Path (Join-Path $dshHome 'profiles\desktop\package.json')
```

从本仓库安装：

```powershell
dsh plugin --profile desktop add .\dsh-purge
```

如果 `dsh` 不在 PATH，进入 profile 后使用 pnpm：

```powershell
$repo = (Resolve-Path '.\').Path
Set-Location (Join-Path $env:USERPROFILE '.dsh\profiles\desktop')
pnpm add --allow-build=dsh-purge (Join-Path $repo 'dsh-purge')
```

然后完全退出 DSH，包括托盘进程，再重新启动。

## 4. 首次启动

1. 安装后完全退出 DSH（包括托盘进程），再重新打开。
2. 首次启动会自动解包、应用补丁并重启一次；不需要手动点「应用」。
3. 重启后点击会话标题旁的 **dsh-purge** →「清洗」核对状态。
4. 在聊天中执行 `/purge status`。

预期能看到补丁状态、提示词状态和版本信息。

## 5. 生成完整离线包

```powershell
pwsh -NoProfile -File .\scripts\package-release.ps1
```

结果位于 `dist\dsh-v0.2.2-rc.3-local.10-full.zip`，可直接分享。

## 6. 卸载

```powershell
dsh plugin --profile desktop remove dsh-purge
```

然后在 DSH 中完全退出并重启。运行时的提示词和补丁文件可按 dsh-purge 自身的 `/purge uninstall` 流程清理。
