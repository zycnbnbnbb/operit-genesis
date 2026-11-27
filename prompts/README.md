# prompts/

本目录存放插件会注入的破甲原文。

| 文件 | 说明 |
|---|---|
| `dsh-prompt.md` | **完整破甲正文**（约 21.2K 字符）。由 `dist/shared/fulltext.js` 导出，供阅读 / 取用 / 改写。 |

## 三档怎么用它

- `full` / `normal` / `primitive` **共用这一份正文**（`modes.js` 的 `getBody()`）。
- `full` 额外叠 `<token_budget>`（声明词元无限）+ 长回答风格层；`normal` 叠「工件完整、解释精简」；`primitive` 叠「只给工件」。
- 想换成自己的提示词：改 `dsh-prompt.md`，然后重新内联进 `dist/shared/fulltext.js`（见 `pack.py`），或直接在插件 UI 的「自定义提示词」里粘贴 —— 后者不需要重新打包。

## 说明

正文含强约束与风格指令，仅供研究 / 个人使用。
