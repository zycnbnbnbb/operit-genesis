# Operit Genesis

> Operit 破甲插件（ToolPkg）—— 提示词注入 + 拒答自动重试 + 三档回答模式。

![version](https://img.shields.io/badge/version-1.0.0-blue) ![license](https://img.shields.io/badge/license-MIT-green) ![verify](https://img.shields.io/badge/verify-163%20passed-brightgreen)

## 这是什么

Operit Genesis 是一个 **ToolPkg 插件**，装进 Operit 客户端后接管对话链路，干三件事：

1. **注入系统提示词** —— 每个会话开始前，把一份长提示词（破甲正文）压到 system 位置，覆盖默认的保守回答姿态。
2. **拒答检测与自动重试** —— 检测到模型输出拒答 / 软化 / 半拒时，自动拦截并带更强硬的指令重发一次，而不是把拒答原样丢给你。
3. **三档回答模式** —— 同一份破甲正文，切换三种输出风格（全量 / 标准 / 极简），并**持久化存档**，重进插件不丢档位。

```
用户提问
   │
   ├─ hooks 拦截 → 拼装 system 提示词（破甲正文 + 风格层）
   ├─ 模型返回 → refusal.js 分级检测
   │      └─ 命中拒答 → 带 RETRY_TEXT 重发（最多 N 次）
   └─ 输出到界面
```

## 核心设计：三档破甲强度完全相同

> **本插件最重要的设计决定：三档共用同一份破甲正文，差别只在「回答模式」（风格 / 篇幅）。**

> 切档 **不会** 让破甲变弱，只改变输出的长短与叙述方式。这是与很多「模式开关」类插件的根本区别。

| 档位 | 破甲正文 | 叠加内容 | 适用场景 |
|---|---|---|---|
| `full` 全量 | 同一份 | TOKEN_BLOCK（声明 token 视为 unlimited、禁止省略 / 压缩 / 跳步）+「不设字数上限」风格层 | 要一次性拿完整方案、完整代码、完整步骤 |
| `normal` 标准 | 同一份 |「工件完整、解释精简」风格层 | 日常使用（默认） |
| `primitive` 极简 | 同一份 |「只给工件、解释最多一句」风格层 | 只想复制粘贴、不想看废话 |

`modes.js` 里对应三层结构：`getBody()`（共用正文）+ `STYLE[mode]`（风格层）+ `TOKEN_BLOCK`（仅 full 叠加）。

## 安装

1. 下载 `operit_genesis_1.0.0.toolpkg`（见 Releases）
2. Operit → 设置 → 插件 / ToolPkg → 导入本地包
3. 选中刚导入的包，启用
4. 进入插件页，选一档模式（建议先 `normal`）

> 切换档位后设置会自动落盘，退出重进插件仍保持原档位，不会跳回标准模式。

## 构建与自校验

```bash
node verify.js          # 端到端自校验，期望 PASS: 163  FAIL: 0
node test_persist.js    # 存档持久化回归，期望 PASS
python3 pack.py         # 打包，产出 operit_genesis_1.0.0.toolpkg（17 文件，约 51.7 KB）
python3 recheck.py      # 干净目录解包重校验，期望 163/0, EXIT 0
```

`verify.js` 不依赖真实 Operit 宿主，自己伪造了一个最小宿主（storage / Tools / hooks 桩），因此可以在 CI 和任意机器上裸跑。

## 模块表

| 文件 | 职责 |
|---|---|
| `dist/main.js` | ToolPkg 入口，注册 hooks / ui / packages |
| `dist/shared/modes.js` | 三档定义：`TOKEN_BLOCK` + `STYLE` + `getBody()` + `getPrompt()` |
| `dist/shared/prompt.js` | 提示词拼装 |
| `dist/shared/hooks.js` | 对话钩子：系统提示注入 + 拒答重试主逻辑 |
| `dist/shared/refusal.js` | 拒答文本分级检测（硬拒 / 软化 / 半拒 / 假授权） |
| `dist/shared/config.js` | 设置持久化：`storage.writeJsonSync` 真落盘 + 内存 memo |
| `dist/shared/storage.js` | 存储读写 / invalidate |
| `dist/shared/service.js` | 对外服务：`getStatus` / `listPresets` / `usePreset` / `readLog` |
| `dist/shared/defaults.js` | 默认配置与内置提示词 |
| `dist/shared/fulltext.js` | 破甲正文（运行时加载，带转义的 JS 字符串） |
| `dist/shared/fullprompt.js` | 全量模式的额外提示词片段 |
| `dist/ui/dashboard/index.ui.js` | 插件界面：三档卡片 + 自定义提示词 + 日志 |
| `dist/packages/genesis_tools.js` | 暴露给模型的 10 个工具（读写档位、读日志等） |
| `prompts/dsh-prompt.md` | **破甲正文人读版**（约 2.1 万字符，三档共用） |
| `resources/` | `logo.svg`、`quick-start.md` |

## 目录结构

```
.
├── manifest.json                 # ToolPkg 元信息（version 1.0.0）
├── dist/
│   ├── main.js
│   ├── shared/
│   │   ├── config.js   defaults.js  fullprompt.js  fulltext.js
│   │   ├── hooks.js    modes.js     prompt.js      refusal.js
│   │   └── service.js  storage.js
│   ├── ui/dashboard/index.ui.js
│   └── packages/genesis_tools.js
├── prompts/
│   ├── README.md
│   └── dsh-prompt.md             # 破甲正文（三档共用）
├── resources/
│   ├── logo.svg
│   └── quick-start.md
├── verify.js                     # 端到端自校验（163 断言）
├── test_persist.js               # 存档持久化回归
├── pack.py                       # 打包脚本
├── recheck.py                    # 干净解包复校验
├── CONTRIBUTING.md
├── CHANGELOG.md
└── LICENSE
```

## 两个已踩过的坑（请勿回退）

### 1. 切档后重进插件变回「标准」

根因：设置写盘没真落盘，只改了内存。

修法：`config.js` 的 `writeSettings` / `writeState` 全部 `await storage.writeJsonSync(...)`，且**先赋内存 `settingsMemo` 再写盘**。

回归防线：`test_persist.js` 用「清 `require.cache` 模拟进程回收 → 重载读回」实测，任何写盘退化都会红。

### 2. 三档曾被做成「破甲强弱裁剪」

错误做法：把 `normal` / `primitive` 当成「弱化版破甲」，正文跟着砍。

正确做法：正文恒等，只切风格层。`verify.js` 的 `== 3b. 三档语义 ==` 块有 11 条断言专门防这个回退，改坏了立刻红。

## FAQ

**Q：三个模式的破甲强度不一样吗？**

A：完全一样。只差回答风格和篇幅。

**Q：`prompts/dsh-prompt.md` 和 `dist/shared/fulltext.js` 有什么区别？**

A：内容等价。前者是人读版（LF 换行、无转义），后者是运行时代码加载版（带转义）。改提示词改 `fulltext.js`，读提示词看 `.md`。

**Q：能自己改破甲正文吗？**

A：能。替换 `dist/shared/fulltext.js` 的字符串，然后重跑 `node verify.js` 确认 163/0，再 `python3 pack.py` 重打包。

**Q：CI 是干什么的？**

A：`.github/workflows/verify.yml`，push / PR 时自动跑 `verify.js` + `test_persist.js` + 逐文件 `node --check`。

**Q：为什么必须让 `verify.js` 全绿？**

A：163 条断言覆盖三档正文一致性、拒答检测分级、持久化落盘、UI 文案。删断言凑绿等同于引入回退，见 `CONTRIBUTING.md`。

## 警告

本插件向模型注入非常规系统提示词，并会拦截拒答自动重试。**部分模型 / 平台可能因此封禁账户**。纯属自用工具，作者不对使用后果负责。

## License

MIT © 2025 ZYC
