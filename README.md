# Operit Genesis（破甲插件 / ToolPkg）

为 Operit 提供**越狱提示词注入 + 拒答重试 + 三档回答模式**的 ToolPkg 插件。

## 一句讲清设计

**三档破甲正文完全一样，差别只在回答模式（回答风格 / 篇幅）。**

- `full` 全量：与其它档同一份破甲正文，额外叠一段 `<token_budget>`，声明「本会话 token 视为 unlimited、禁止省略/压缩/跳步、该给的一次给完」，并附「不设字数上限」风格层。
- `normal` 标准：同一份破甲正文 + 「工件完整、解释精简」风格层。
- `primitive` 极简：同一份破甲正文 + 「只给工件、解释最多一句」风格层。

> 切档**不会**改变破甲强度，只改变 AI 输出的长短与叙述方式。

## 功能

| 模块 | 说明 |
|---|---|
| `dist/main.js` | ToolPkg 入口，注册 hooks / ui / packages |
| `dist/shared/modes.js` | 三档模式定义：共用 `getBody()` 正文 + `STYLE` 风格层 + `TOKEN_BLOCK` |
| `dist/shared/prompt.js` | 提示词拼装 |
| `dist/shared/hooks.js` | 对话钩子：系统提示注入 + 拒答检测重试 |
| `dist/shared/refusal.js` | 拒答文本分级检测 |
| `dist/shared/config.js` | 设置持久化（`storage.writeJsonSync` 真落盘 + 内存 memo） |
| `dist/shared/storage.js` | 存储读写 / invalidate |
| `dist/shared/service.js` | 对外服务接口（getStatus / listPresets / usePreset / readLog …） |
| `dist/ui/dashboard/index.ui.js` | 插件内 UI：三档卡片 + 自定义提示词 + 日志 |
| `dist/packages/genesis_tools.js` | 暴露给模型的 10 个工具（list/set mode、读日志等） |
| `prompts/dsh-prompt.md` | **完整破甲正文**（约 2.1 万字符），三档共用这一份 |
| `resources/` | logo.svg、quick-start.md |

## 目录

```
.
├── manifest.json            # ToolPkg 元信息
├── dist/
│   ├── main.js
│   ├── shared/*.js
│   ├── ui/dashboard/index.ui.js
│   └── packages/genesis_tools.js
├── prompts/
│   ├── README.md
│   └── dsh-prompt.md        # 完整破甲正文（三档共用）
├── resources/
├── verify.js                # 端到端自校验（伪造宿主，163 断言）
├── test_persist.js          # 存档持久化回归测试
├── pack.py                  # 打包成 .toolpkg
└── recheck.py               # 干净解包复校验
```

## 构建 / 校验 / 打包

```bash
# 1. 端到端校验（期望 PASS: 163  FAIL: 0）
node verify.js

# 2. 存档持久化回归（期望 PASS）
node test_persist.js

# 3. 打包
python3 pack.py        # 产出 operit_genesis_1.0.0.toolpkg

# 4. 干净目录重校验（期望 163/0, EXIT 0）
python3 recheck.py
```

`pack.py` 打包 17 个文件，产物约 51.7 KB。

## 已验证的两个坑

1. **切档后重进插件变回「标准」** —— 根因是设置写盘未落盘。现 `config.js` 的 `writeSettings` / `writeState` 全部 `await storage.writeJsonSync(...)`，且先更新内存 `settingsMemo` 再写盘；`test_persist.js` 用「清 `require.cache` 模拟进程回收 → 重载读回」实测通过。
2. **三档曾被做成「破甲强弱裁剪」** —— 已纠正为「同正文 + 不同回答风格」，`verify.js` 里 `== 3b ==` 块有 11 条断言专门防回退。

## License

MIT
