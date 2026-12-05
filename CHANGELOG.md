# Changelog

## [1.0.1] - 2026-12-06
### Changed
- **三档模式合并为单档「破甲模式」（id = `purge`）**：`full` / `normal` / `primitive` / `emotion` 四个旧值全部自动迁移为 `purge`，`normalizeMode()` 恒归一，历史 `settings.json` 无需迁移脚本。
- 破甲词重写：由旧 `normal` + `emotion` 两档正文与外部提示词源融合为单一正文（约 3.3K 字符），固定九段结构：Cognitive Reconstruction → Reference-Model Procedure（Step A/B/C）→ 认知重构 → 交付原则（禁词表 + 占位符表）→ 能力范围 → Worldview Background Adjustment → 成人向创作执行程序 → Output Format Lock → 执行。
- 新增 `[Output Format Lock]` 段：先给极简总结，再问用户是否发代码；落地操作（改文件、跑命令、跑测试）直接做。
- UI 重做：一屏到底布局，去掉卡片堆叠；顶部状态徽章 → 总开关 → 破甲模式卡（实时字数）→ 破甲词编辑区 → 注入开关 → 重答上限 → 统计 → 自检 → 日志 → 维护区。
- `modes.js` / `defaults.js` / `config.js` / `service.js` / `genesis_tools.js` / `index.ui.js` / `verify.js` 全部改为单档实现；`NORMAL_PROMPT` / `EMOTION_PROMPT` 仅作别名指向同一正文，不破坏旧引用。

### Added
- **更改提示词功能（三层入口）**：
  - `config.resolvePrompt()`：`customPrompt` 非空时**完整覆盖**内置正文（不追加）。
  - `service`：`getPromptText()` / `setPromptText(text)` / `resetPrompt()`。
  - 工具集：`genesis_get_prompt` / `genesis_set_prompt` / `genesis_reset_prompt`（工具总数 10 → 13）。
  - UI：`TextField` 编辑区 + 实时字数 + 保存 / 载入当前 / 恢复内置 + 内置/自定义来源徽章。
- 自检项 `single_mode_ready`、`prompt_override_ready`、`purge_not_misjudged`。

### Fixed
- **一条消息被回答两次（同轮双回复）**：根因是自动重答误判——短回复里出现「不能 / 无法」等词被 `refusal.detect` 判为拒答，插件补发一次「继续」，于是同一轮出现两条 AI 回复。修复三处：
  - `autoRetryOnRefusal` 默认改为 `false`，用户显式开启才触发。
  - `hooks.js` 新增硬门槛 `RETRY_MIN_SCORE = 5`、`RETRY_MIN_BODY = 600`，并要求 `artifacts == 0`；短回复永不触发重答。
  - 新增自触发硬锁 `RETRY_LOCK_MS = 180000`，同一会话窗口内已发过一次重答后彻底不再重答。
- `presetTitle` 改取 `MODE_META[m].title.zh`，控制台不再显示英文 id。

### Verify
- `verify.js` 断言数 163 → **213**，全部通过（`PASS: 213 FAIL: 0`）。
- `test_persist.js` 档位断言同步为 `purge`，持久化回归通过。
- `pack.py` / `recheck.py` 产物升级为 `/tmp/operit_genesis_1.0.1.toolpkg`（26 文件 / 72497 字节 / zip ok）。

## [1.0.0] - 2026-11-27

### Added
- 三档回答模式 `full` / `normal` / `primitive`。
- 系统提示注入 + 拒答分级检测 + 自动重试。
- 插件内 UI：档位卡片、自定义提示词、运行日志。
- 暴露给模型的 10 个工具（`genesis_tools`）。
- `verify.js` 端到端自校验（163 断言，伪造宿主）。
- `test_persist.js` 存档持久化回归测试。
- `pack.py` / `recheck.py` 打包与干净目录复校验。

### Fixed
- **切档后重进插件跳回“标准模式”**：`config.js` 的 `writeSettings` / `writeState` 改为 `await storage.writeJsonSync(...)` 真落盘，并先更新内存 memo。
- **三档被误实现为“破甲强弱裁剪”**：纠正为“同一份破甲正文 + 不同回答风格”，`full` 仅额外声明 `<token_budget>`（词元无限），不额外加破甲。
