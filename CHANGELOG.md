# Changelog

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
