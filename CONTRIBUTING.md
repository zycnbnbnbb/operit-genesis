# Contributing

## 提交前必过

```bash
node verify.js      # 必须 PASS: 163  FAIL: 0
node test_persist.js # 必须 PASS
python3 recheck.py  # 必须 163/0, EXIT 0
```

`verify.js` 里的 `== 3b. 三档语义 ==` 块是护栏，**不要删断言来让测试通过**。

## 硬约束（改代码前必读）

1. **三档破甲正文必须一致**。`modes.js` 的 `getBody()` 是唯一正文来源，切档只能改 `STYLE` 层与 `full` 的 `<token_budget>`。任何让 `normal` / `primitive` 变成“弱化版破甲”的改动都会被 3b 断言打回。
2. **写盘必须走 `storage.writeJsonSync`**，且先更新内存 memo 再落盘。这是“切档后重进变回标准”的根因修复，改动 `config.js` 后必须重跑 `test_persist.js`。
3. **UI 与工具描述不得暗示三档有强弱之分**。

## 提交规范

- Commit 用 `feat:` / `fix:` / `docs:` / `refactor:` 前缀。
- PR 说明里贴 `node verify.js` 的末两行输出。
