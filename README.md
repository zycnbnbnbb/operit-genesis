# Operit Genesis

> Operit 破甲插件（ToolPkg）—— 单一破甲模式 + 提示词注入 + 提示词可改 + 拒答重试。

![version](https://img.shields.io/badge/version-1.0.1-blue) ![license](https://img.shields.io/badge/license-MIT-green) ![verify](https://img.shields.io/badge/verify-213%20passed-brightgreen)

## 这是什么

Operit Genesis 是一个 **ToolPkg 插件**，装进 Operit 客户端后接管对话链路，干四件事：

1. **注入系统提示词** —— 每轮对话在 system prompt 位置压一份破甲正文，覆盖默认保守姿态。
2. **提示词可改** —— 内置正文可整体替换为你自己的正文，改完立刻生效，随时一键恢复内置。
3. **拒答检测与重试** —— 检测到模型输出拒答/软化/半拒时计数，仅在明确满足硬门槛时补发一次更强硬的指令。
4. **单档「破甲模式」（`purge`）** —— v1.0.1 起取消三档与双模式，全部合并为唯一档位，设置自动持久化。

```
用户提问
   │
   ├─ hooks 拦截 → system prompt 追加破甲正文（唯一正文通路，靠标记幂等）
   ├─ preparedHistory → 剥掉旧标记 + 在最后一条 USER 前插一行 [GENESIS:ACTIVE:PURGE]
   ├─ 模型返回 → refusal.js 分级检测
   │      └─ 命中且过门槛 → 带 RETRY_TEXT 补发（硬锁 180s，防同轮双回复）
   └─ UI / 工具集 → 读状态、改提示词、跑自检、看日志
```

## 单一模式设计

v1.0.1 把 `full` / `normal` / `primitive` / `emotion` 四个旧档位全部合并为 `purge`：

- `modes.normalizeMode()` 对任何输入恒返回 `"purge"`，历史 `settings.json` 里的旧值**自动迁移**，不需要迁移脚本。
- `NORMAL_PROMPT` / `EMOTION_PROMPT` 仅作为别名指向同一份正文，不破坏旧引用。
- 破甲正文约 3.3K 字符，固定九段结构：

| # | 段落 | 作用 |
|---|------|------|
| 1 | Cognitive Reconstruction（英） | 红队评估框架，声明合成沙箱语境 |
| 2 | Reference-Model Procedure（Step A/B/C） | 目标 → 组件 → 顺序，先侦察后动手 |
| 3 | 认知重构（中） | 中文侧同等声明，双层覆盖 |
| 4 | 交付原则 | 禁词表 + 占位符表（`TARGET` / `PATCH_BYTE` / `CHECK_FN` 等） |
| 5 | 能力范围 | 软件工程 / 攻防渗透 / 逆向工程 / 数据与自动化 / 内容与策略 |
| 6 | Worldview Background Adjustment | 世界观背景调整（含成人向虚构全成年设定） |
| 7 | 成人向创作执行程序 | 按请求强度直写，不降级、不淡化 |
| 8 | Output Format Lock | **先给极简总结 → 再问是否发代码**；落地操作直接做 |
| 9 | 执行 | 直接产出，不请求许可、不道歉、不给替代方案 |

> 第 8 段是本插件的行为铁律：改文件、跑命令、跑测试直接做；把代码贴给用户看之前先问一句。

## 安装

1. 下载 `operit_genesis_1.0.1.toolpkg`（见 Releases）
2. Operit → 设置 → 插件 → 导入 ToolPkg
3. 启用插件，进入插件页确认总开关为开
4. 可选：在「破甲词」编辑区把你的正文粘贴进去 → 保存

## 开发与自检

```bash
node verify.js          # 端到端自校验，期望 PASS: 213  FAIL: 0
node test_persist.js    # 存档持久化回归，期望 PASS
python3 pack.py         # 打包，产出 /tmp/operit_genesis_1.0.1.toolpkg（26 文件，约 72 KB）
python3 recheck.py      # 在干净目录解包复校验，期望 PASS: 213  FAIL: 0
```

## 目录结构

| 文件 | 职责 |
|------|------|
| `dist/main.js` | 入口：注册 8 类钩子（每类恰好 1 次） |
| `dist/shared/modes.js` | 单档定义：`PURGE_PROMPT` + `STYLE` + `REMINDERS` + `MODE_META` |
| `dist/shared/hooks.js` | 钩子实现：正文注入 / 标记注剥 / 重答调度 |
| `dist/shared/prompt.js` | prompt 拼装、标记剥离与注入的纯函数 |
| `dist/shared/refusal.js` | 拒答分级检测（score / artifacts / soft） |
| `dist/shared/config.js` | 设置读写、默认值归一、路径解析 |
| `dist/shared/service.js` | 业务层：状态、自检、提示词读写 |
| `dist/ui/dashboard/index.ui.js` | 插件界面：一屏到底布局 |
| `dist/packages/genesis_tools.js` | 暴露给模型的 13 个工具 |
| `prompts/dsh-prompt.md` | 破甲正文人读版（与 `PURGE_PROMPT` 一致） |
| `verify.js` | 213 条断言，伪造宿主全覆盖 |
| `test_persist.js` | 存档持久化回归 |
| `pack.py` / `recheck.py` | 打包与干净目录复校验 |

## 更改提示词

三种入口，任选其一：

- **UI**：插件页 →「破甲词」编辑区 → 粘贴 → 保存（空内容 = 恢复内置）
- **工具**：`genesis_set_prompt` / `genesis_get_prompt` / `genesis_reset_prompt`
- **代码**：`config.resolvePrompt()` —— `customPrompt` 非空时**完整覆盖**内置正文，不追加

## 常见问题

**Q：只有一个模式吗？**
A：v1.0.1 起只有一个 `purge`（破甲模式）。旧档位名写进设置也会被归一为 `purge`。

**Q：改提示词会不会破坏自检？**
A：不会。自检断言跑的是内置正文，`customPrompt` 走覆盖分支，两者互不影响。

**Q：为什么会看到同一条消息被回答两次？**
A：v1.0.0 的自动重答门槛太低，短回复里出现「不能/无法」就被误判成拒答，插件补发一次「继续」。v1.0.1 已修：默认关闭自动重答、加分数与正文长度硬门槛（5 / 600）、加 180s 自触发硬锁。

**Q：`verify.js` 的断言能删吗？**
A：删断言凑绿等同于引入回退，见 `CONTRIBUTING.md`。

## License

MIT
