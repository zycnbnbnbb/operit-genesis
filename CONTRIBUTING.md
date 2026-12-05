# Contributing

## 提交前必过

```bash
node verify.js      # 必须 PASS: 218  FAIL: 0
node test_persist.js # 必须 PASS
python3 recheck.py  # 必须 213/0, EXIT 0
```

`verify.js` 里的 `== 3. 单档 prompt ==` 块是护栏，**不要删断言来让测试通过**。

## 硬约束（改代码前必读）

1. **只有一个档位 `purge`**。`modes.js` 的 `PURGE_PROMPT` 是唯一正文来源；`normalizeMode()` 对任何输入（含 `full` / `normal` / `primitive` / `emotion`）必须恒返回 `purge`，删掉这条归一逻辑会被断言打回。
2. **写盘必须走 `storage.writeJsonSync`**，且先更新内存 memo 再落盘。这是“切档后重进变回标准”的根因修复，改动 `config.js` 后必须重跑 `test_persist.js`。
3. **UI 与工具描述不得再出现多档位文案**（`verify.js` 有专门断言扫 UI 全文本）。

## 提交规范

- Commit 用 `feat:` / `fix:` / `docs:` / `refactor:` 前缀。
- PR 说明里贴 `node verify.js` 的末两行输出。
