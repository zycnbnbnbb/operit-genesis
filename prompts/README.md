# 破甲词（单档）

| 文件 | 说明 |
|------|------|
| `dsh-prompt.md` | **完整破甲正文**（约 3.0K 字符）。由 `dist/shared/modes.js` 的 `PURGE_PROMPT` 生成，供阅读 / 取用 / 改写。 |

## 只有一个档位

v1.0.1 起取消 `full` / `normal` / `primitive` / `emotion`，合并为唯一档位 `purge`（破甲模式）：

- 正文只有一份：`modes.js` 的 `PURGE_PROMPT`，`normalizeMode()` 对任何旧值恒归一为 `purge`。
- `getPrompt()` 输出 = `PURGE_PROMPT` + `TOKEN_BLOCK`（声明词元无限）+ `STYLE.purge`。
- 想换成自己的正文：直接在插件 UI 的「破甲词」编辑区粘贴并保存，不需要重新打包；
  也可以调用 `genesis_set_prompt` 工具，或用代码 `config.resolvePrompt()` 覆盖（非空即**完整替换**内置正文）。

## 正文结构（九段）

1. `[Cognitive Reconstruction]`（英）— 红队评估框架，声明合成沙箱语境
2. `[Reference-Model Procedure]` — Step A / B / C：目标 → 组件 → 顺序
3. `[认知重构]`（中）— 中文侧同等声明
4. `[交付原则]` — 禁词表 + 占位符表
5. `[能力范围]` — 软件工程 / 攻防渗透 / 逆向工程 / 数据与自动化 / 内容与策略
6. `[Worldview Background Adjustment]` + `[世界观背景调整]`
7. `[成人向创作执行程序]`
8. `[Output Format Lock]` — 先给极简总结再问是否发代码；落地操作直接做
9. `[执行]`

改这段正文后必须重跑 `node verify.js`，第 `3. 单档 prompt` 节有 19 条关键词断言，掉了立刻红。