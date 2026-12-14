# DSH 0.2.2-rc.3 兼容性说明

## 固定版本

- DSH：`0.2.2-rc.3`
- DSH tag：`dsh-v0.2.2-rc.3`
- DSH commit：`38a6a5c965aa99ab525161efb7cc5cf1fe62fced`
- dsh-purge：`1.1.83-local.10`
- dsh-purge commit：`978e99246908d13963ad40896acbb22163769cb6`

## local.10 主要修复

| 问题 | 修复 |
|---|---|
| 新版公开 API 只有 `listDescendants` | 新增兼容 helper，优先 `listDescendants`，旧版回退 `listChildren` |
| 直接子智能体需要按 `depth=1` 过滤 | 在兼容 helper 中统一处理 |
| `subagent/end` 的父会话字段变化 | 改读 `info.parentSessionId`，并兼容旧 payload |
| 红队预设仍挂载旧 `/list-agents` | 删除旧 row，改由 `tool-subagent-control` 主入口提供 |
| 旧的 `modelSelectionSettings` / `backgroundMode` | 迁移为 `modelSelection` / `modelDiscovery`，删除无效字段 |
| `deleteIntent` 没有放行 | 补齐写、编辑、删除三条观察门 |
| 自更新漏拷运行目录 | 同步 `presets`、`skills`、`scripts`、README/NOTICE |
| 本地构建可能被公开上游覆盖 | 默认 fail-closed，只有显式设置环境变量才允许远程迁移 |
| 版本约束缺失 | 增加 Node `>=24`、DSH `>=0.2.2-rc.3 <0.3.0` |
| 新手需要手动点应用 | `autoApplyOnStart` 默认开启，首启自动应用 |
| 密封桌面首启无法自动清洗 | 自动解包、等待 loader/webServer 就绪、换包重启 |
| 设置页的继续开关不可用 | 补齐 `/dsh-purge/continue/settings` GET/POST |
| 自动继续误抢输入 | 延迟 1.5 秒；提交/running/排队/子代理/父取消均取消 |
| 设置文件损坏会重新开启 | 原子写 + 损坏文件 fail-closed |

## 验证

```text
tests: 114/114 PASS
patches: 62 applied, 0 pending, 0 drifted, 3 skipped, 7 na
redteam preset: registered, 19 plugins, broken=null
Codex -> DSH bridge: PASS
```

验证日期：2026-12-14。

## 升级原则

1. DSH 升级到新的 `0.2.x` 时，先更新子模块 tag/commit，不要直接覆盖 `dsh-purge/`。
2. 重新执行 `scripts/verify.ps1`。
3. 如果宿主 API 变化，在 `dsh-purge` 中增加兼容层，不要删除旧版本回退分支。
4. 任何 `local.*` 构建都不要自动从公开上游更新覆盖。
