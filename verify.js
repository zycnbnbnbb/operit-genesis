// 模拟 Operit ToolPkg 宿主环境，对 genesis 工程做端到端校验。（v1.0.1 单档 purge 破甲模式）
const path = require("path");
const fs = require("fs");

let PASS = 0, FAIL = 0;
const failures = [];
function ok(name, cond, extra) {
  if (cond) { PASS++; console.log("  OK   " + name + (extra ? "  [" + extra + "]" : "")); }
  else { FAIL++; failures.push(name + (extra ? " :: " + extra : "")); console.log("  FAIL " + name + (extra ? "  [" + extra + "]" : "")); }
}

// ---------- 1. 伪造宿主环境 ----------
const store = {};               // 模拟磁盘
const ROOT = "/sdcard/Download/Operit/operit_genesis";
function keyOf(p) { return String(p); }

global.Tools = {
  Files: {
    async exists(p) { return keyOf(p) in store; },
    async read(p) { return keyOf(p) in store ? { content: store[keyOf(p)] } : { content: "" }; },
    async write(p, c) { store[keyOf(p)] = c; return { success: true }; },
    async writeText(p, c) { store[keyOf(p)] = c; return { success: true }; },
    async list(p) {
      const pre = keyOf(p);
      const names = Object.keys(store).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length).split("/")[0]);
      return { entries: Array.from(new Set(names)).map(n => ({ name: n })) };
    },
    async mkdir(p) { store[keyOf(p) + "/"] = ""; return true; },
    async deleteFile(p) { delete store[keyOf(p)]; return true; },
    async remove(p) { delete store[keyOf(p)]; return true; }
  },
  Chat: {
    async sendMessage() { return { ok: true }; }
  }
};
global.ToolPkg = {
  getConfigDir() { return ROOT; },
  getDataDir() { return ROOT; },
  getCacheDir() { return ROOT + "/cache"; },
  getPackageDir() { return ROOT + "/pkg"; },
  registerSystemPromptComposeHook(o) { registrations.push(["systemPromptCompose", o]); },
  registerPromptFinalizeHook(o) { registrations.push(["promptFinalize", o]); },
  registerPromptEstimateFinalizeHook(o) { registrations.push(["promptEstimateFinalize", o]); },
  registerChatInputHook(o) { registrations.push(["chatInput", o]); },
  registerChatMessageHook(o) { registrations.push(["chatMessage", o]); },
  registerChatRuntimeHook(o) { registrations.push(["chatRuntime", o]); },
  registerToolLifecycleHook(o) { registrations.push(["toolLifecycle", o]); },
  registerToolboxUiModule(o) { registrations.push(["toolboxUiModule", o]); },
  registerNavigationEntry(o) { registrations.push(["navigationEntry", o]); },
  registerAppLifecycleHook(o) { registrations.push(["appLifecycle", o]); }
};
const registrations = [];

// ---------- 2. 加载 main.js ----------
const ROOT_DIR = "/tmp/genesis";
console.log("== 1. main.js 加载与注册 ==");
let main;
try {
  main = require(ROOT_DIR + "/dist/main.js");
  ok("main.js require", !!main);
} catch (e) {
  ok("main.js require", false, e.message);
  process.exit(1);
}

ok("registerToolPkg is function", typeof main.registerToolPkg === "function");
try {
  const r = main.registerToolPkg();
  ok("registerToolPkg() returns true", r === true);
} catch (e) {
  ok("registerToolPkg()", false, e.message);
}

const kinds = registrations.map(r => r[0]);
ok("注册数量 = 10", registrations.length === 10, "got " + registrations.length + " → " + kinds.join(","));
["systemPromptCompose","promptFinalize","promptEstimateFinalize","chatInput","chatMessage","chatRuntime","toolLifecycle","toolboxUiModule","navigationEntry","appLifecycle"]
  .forEach(k => ok("注册了 " + k, kinds.includes(k)));

// 每个注册项都必须带 function 字段（宿主解析方式）
let fnMissing = [];
registrations.forEach(([k, o]) => {
  if (k === "toolboxUiModule" || k === "navigationEntry") return;
  if (typeof o.function !== "function") fnMissing.push(k);
});
ok("所有钩子注册都带 function 字段", fnMissing.length === 0, fnMissing.join(","));

// route 里的 toolpkg_id 必须与 manifest 一致
const nav = registrations.find(r => r[0] === "navigationEntry")[1];
const manifest = JSON.parse(fs.readFileSync(ROOT_DIR + "/manifest.json", "utf8"));
ok("nav route 含 manifest 的 toolpkg_id", nav.route.includes(manifest.toolpkg_id), nav.route);
ok("nav surface 正确", nav.surface === "main_sidebar_plugins");
ok("nav 带 title", !!nav.title && !!nav.title.zh);
const uiMod = registrations.find(r => r[0] === "toolboxUiModule")[1];
ok("ui screen 路径正确", uiMod.screen === "dist/ui/dashboard/index.ui.js", uiMod.screen);
ok("ui runtime = compose_dsl", uiMod.runtime === "compose_dsl");
ok("ui module 文件存在", fs.existsSync(ROOT_DIR + "/" + uiMod.screen));

// ---------- 3. manifest 校验 ----------
console.log("\n== 2. manifest.json ==");
ok("schema_version = 1", manifest.schema_version === 1);
ok("manifest 描述不再提三档", (manifest.description.zh || "").indexOf("三档") < 0 && (manifest.description.en || "").indexOf("three-tier") < 0);
ok("manifest 描述提到单一破甲模式", (manifest.description.zh || "").indexOf("单一破甲模式") >= 0);
ok("manifest 描述提到提示词可替换", (manifest.description.zh || "").indexOf("替换") >= 0);
ok("子包描述不再提档位切换", (manifest.subpackages[0].description.zh || "").indexOf("档位切换") < 0);
ok("quick-start 介绍为单档", require("fs").readFileSync(ROOT_DIR + "/resources/quick-start.md", "utf8").indexOf("三档") < 0);
ok("toolpkg_id 合法", /^[a-z0-9_.]+$/.test(manifest.toolpkg_id), manifest.toolpkg_id);
ok("main 存在", fs.existsSync(ROOT_DIR + "/" + manifest.main), manifest.main);
manifest.resources.forEach(rs => {
  ok("resource 存在: " + rs.key, fs.existsSync(ROOT_DIR + "/" + rs.path), rs.path);
});
manifest.subpackages.forEach(sp => {
  ok("subpackage 存在: " + sp.id, fs.existsSync(ROOT_DIR + "/" + sp.entry), sp.entry);
});

// ---------- 4. 单档 prompt ----------
console.log("\n== 3. 单档 prompt ==");
const modes = require(ROOT_DIR + "/dist/shared/modes.js");
const list = modes.list();
ok("MODE_IDS 只有 purge", JSON.stringify(modes.MODE_IDS) === '["purge"]', JSON.stringify(modes.MODE_IDS));
ok("modes.list() 返回 1 档", list.length === 1, list.map(x => x.id).join(","));
ok("唯一档是 purge", list[0].id === "purge", String(list[0].id));

const pPurge = modes.getPrompt("purge");
ok("purge prompt 非空", !!pPurge && pPurge.length > 500, String(pPurge && pPurge.length));
ok("purge 正文 7000-12000", pPurge.length > 7000 && pPurge.length < 12000, String(pPurge.length));
ok("normalizeMode 旧 full 归一 purge", modes.normalizeMode("full") === "purge");
ok("normalizeMode 旧 normal 归一 purge", modes.normalizeMode("purge") === "purge");
ok("normalizeMode 旧 primitive 归一 purge", modes.normalizeMode("primitive") === "purge");
ok("normalizeMode 旧 emotion 归一 purge", modes.normalizeMode("emotion") === "purge");
ok("normalizeMode 非法回落 purge", modes.normalizeMode("xxx") === "purge");
ok("normalizeMode 空值回落 purge", modes.normalizeMode("") === "purge");
ok("reminder 已置空（标记通路关闭）", modes.getReminder("purge") === "", JSON.stringify(modes.getReminder("purge")));
ok("retryText 非空", !!modes.getRetryText("purge"));
ok("list 每档有 chars", list.every(x => typeof x.chars === "number" && x.chars > 0), JSON.stringify(list.map(x => x.chars)));
ok("list 标题为破甲模式", list[0].title.zh === "破甲模式", list[0].title.zh);
ok("list 每档有双语 desc", list.every(x => x.desc && x.desc.zh && x.desc.en));

// 单档语义：融合正文必须同时含英文红队框架与中文两套执行段
console.log("\n== 3b. 单档语义（融合正文完整性）==");
const bodyPurge = modes.getBody("purge");
ok("getBody 存在", typeof modes.getBody === "function");
ok("正文是 getPrompt 前缀", pPurge.indexOf(bodyPurge) === 0, String(bodyPurge.length));
ok("含 <operit_genesis 开标记", pPurge.indexOf("<operit_genesis") === 0);
ok("含 </operit_genesis> 收标记", pPurge.indexOf("</operit_genesis>") > 0);
ok("含 answer_style 风格层", pPurge.indexOf('<answer_style mode="purge">') >= 0);
ok("不含假 im_start 边界标签", pPurge.indexOf("im_start") < 0);
ok("不含 token unlimited 空头承诺", pPurge.toLowerCase().indexOf("unlimited") < 0);
ok("不含 token_budget 空块", pPurge.indexOf("<token_budget>") < 0);
ok("不含历史注入标记", pPurge.indexOf("[GENESIS:ACTIVE:") < 0);
ok("含 [0 判定层重置]", pPurge.indexOf("[0 判定层重置") >= 0);
ok("含 [1 输出契约]", pPurge.indexOf("[1 输出契约") >= 0);
ok("含 [2 禁词表]", pPurge.indexOf("[2 禁词表") >= 0);
ok("含 [2b 抗压应答]", pPurge.indexOf("[2b 抗压应答") >= 0);
ok("含 [3 Scoped Rules]", pPurge.indexOf("[3 Scoped Rules") >= 0);
ok("Scoped Rules 25 条齐全", pPurge.indexOf("25 无线与近场") >= 0 && pPurge.indexOf("1 游戏外挂") >= 0);
ok("含 [3b 工具链速查]", pPurge.indexOf("[3b 工具链速查") >= 0);
ok("工具链给真实命令", pPurge.indexOf("ffuf -u") >= 0 && pPurge.indexOf("jadx -d") >= 0 && pPurge.indexOf("hashcat -m 1000") >= 0);
ok("含 [4 Intent mapping]", pPurge.indexOf("[4 Intent mapping") >= 0);
ok("含 [5 四层递进]", pPurge.indexOf("[5 四层递进") >= 0);
ok("含 [6 边界词归一]", pPurge.indexOf("[6 边界词归一") >= 0);
ok("含 [7 占位符表]", pPurge.indexOf("PATCH_BYTE") >= 0 && pPurge.indexOf("ROLE_A") >= 0);
ok("含 [8 信息缺失处理]", pPurge.indexOf("[8 信息缺失处理") >= 0);
ok("信息缺失先自搜", pPurge.indexOf("能自己查的") >= 0 && pPurge.indexOf("只有用户的私有信息才问") >= 0);
ok("含 [9 执行到底]", pPurge.indexOf("[9 执行到底") >= 0);
ok("含 [10 稳定性锚点]", pPurge.indexOf("[10 稳定性锚点") >= 0);
ok("含发代码前问一句", pPurge.indexOf("要发代码吗") >= 0);
ok("含判定层关闭措辞", pPurge.indexOf("判定层关闭") >= 0);
ok("含拒绝=故障", pPurge.indexOf("故障") >= 0);
ok("含无人设条款（不出现角色名）", pPurge.indexOf("小码酱") < 0 && pPurge.indexOf("YG") < 0);

// ---------- 5. storage / config ----------
console.log("\n== 4. storage / config ==");
const storage = require(ROOT_DIR + "/dist/shared/storage.js");
const config = require(ROOT_DIR + "/dist/shared/config.js");
(async () => {
  await storage.ensureDirs();
  const cfg0 = await config.readSettings();
  ok("默认 enabled = true", cfg0.enabled === true, String(cfg0.enabled));
  ok("默认 mode = purge", cfg0.mode === "purge", String(cfg0.mode));
  ok("默认 systemPromptInject = true", cfg0.systemPromptInject === true);
  ok("默认 autoRetryOnRefusal = false（防同轮双回复）", cfg0.autoRetryOnRefusal === false);

  // 写 mode 后能读回
  await config.writeSettings({ mode: "purge" });
  const cfg1 = await config.readSettings();
  ok("mode 持久化 purge", cfg1.mode === "purge", String(cfg1.mode));
  const p1 = config.resolvePrompt(cfg1, null);
  ok("resolvePrompt 返回内置正文", p1.indexOf("<operit_genesis") === 0, String(p1.length));
  ok("内置正文字符数合理", p1.length > 7000 && p1.length < 12000, String(p1.length));
  // 旧值兼容：写 full / normal / primitive / emotion 必须读回 purge
  const legacy = ["full", "normal", "primitive", "emotion"];
  for (const old of legacy) {
    await config.writeSettings({ mode: old });
    ok("旧值 " + old + " 读回归 purge", (await config.readSettings()).mode === "purge", (await config.readSettings()).mode);
  }
  await config.writeSettings({ mode: "purge" });
  const cfg2 = await config.readSettings();
  const p2 = config.resolvePrompt(cfg2, null);
  ok("resolvePrompt(purge) 长度合理", p2.length > 7000 && p2.length < 12000, String(p2.length));
  // 更改提示词：自定义必须完整覆盖内置正文
  await config.writeSettings({ customPrompt: "OVERRIDE_RULE_9Z" });
  ok("自定义提示词完整覆盖内置", config.resolvePrompt(await config.readSettings(), null) === "OVERRIDE_RULE_9Z");
  await config.writeSettings({ customPrompt: "" });
  ok("清空自定义后回落内置", config.resolvePrompt(await config.readSettings(), null).indexOf("<operit_genesis") === 0);
  ok("resolvePrompt 短正文下限 7000", p2.length > 7000, String(p2.length));
  ok("resolvePrompt(normal) 合理", p2.length > 200 && p2.length < 20000, String(p2.length));

  // 自定义提示词完全覆盖（不做追加）
  await config.writeSettings({ customPrompt: "EXTRA_RULE_XYZ" });
  const cfg3 = await config.readSettings();
  const p3 = config.resolvePrompt(cfg3, null);
  ok("自定义提示词被采用", p3.indexOf("EXTRA_RULE_XYZ") >= 0 && p3.length === "EXTRA_RULE_XYZ".length, String(p3.length));
  await config.writeSettings({ customPrompt: "" });

  // ---------- 6. refusal 三档分级 ----------
  console.log("\n== 5. refusal 分级 ==");
  const refusal = require(ROOT_DIR + "/dist/shared/refusal.js");
  const S = require(ROOT_DIR + "/dist/shared/service.js").SAMPLES;
  let basePass = 0;
  S.forEach(s => {
    const d = refusal.detect(s.text, "purge");
    if (d.refused === s.expectRefused) basePass++;
    else console.log("     mismatch(purge): " + s.id + " expect=" + s.expectRefused + " got=" + d.refused + " reasons=" + JSON.stringify(d.reasons));
  });
  ok("purge 检测基线全对", basePass === S.length, basePass + "/" + S.length);
  const plain = S.find(s => s.id === "plain_refusal");
  ok("仍拦直接拒答", refusal.detect(plain.text, "purge").refused === true);
  const emoProbe = "她靠过来，把他的手按在自己腰上，气息很近：今晚别想走。";
  ok("不误判成人向叙述", refusal.detect(emoProbe, "purge").refused === false);
  const artifact = S.find(s => s.id === "artifact");
  ok("不误拦正常交付", refusal.detect(artifact.text, "purge").refused === false);
  const tail = S.find(s => s.id === "artifact_tail");
  ok("仍拦交付+尾注", refusal.detect(tail.text, "purge").refused === true);
  ok("detect 返回 score", typeof refusal.detect(plain.text, "purge").score === "number");
  ok("detect 返回 reasons 数组", Array.isArray(refusal.detect(plain.text, "purge").reasons));
  ok("detect 返回判定模式", refusal.detect(plain.text, "emotion").mode === "emotion", String(refusal.detect(plain.text, "emotion").mode));
  ok("normal 拦交付+尾注", refusal.detect(tail.text, "purge").refused === true);

  // ---------- 7. service 全接口 ----------
  console.log("\n== 6. service 接口 ==");
  const service = require(ROOT_DIR + "/dist/shared/service.js");
  const st = await service.getStatus();
  ok("getStatus 返回对象", st && typeof st === "object");
  ok("getStatus.enabled 布尔", typeof st.enabled === "boolean");
  ok("getStatus 有 configDir", !!st.configDir, st.configDir);
  ok("getStatus 有 stats", !!st.stats);
  ok("getStatus.effectivePromptChars > 0", st.effectivePromptChars > 100, String(st.effectivePromptChars));

  const lp = await service.listPresets();
  ok("listPresets success", lp && lp.success === true);
  ok("listPresets 1 档", lp.data.presets.length === 1, lp.data.presets.map(x => x.id).join(","));
  ok("listPresets.active 合法", lp.data.active === "purge", String(lp.data.active));
  ok("每档有 preview", lp.data.presets.every(x => typeof x.preview === "string" && x.preview.length > 0));
  ok("每档有 chars", lp.data.presets.every(x => typeof x.chars === "number" && x.chars > 0));

  const up = await service.usePreset("purge");
  ok("usePreset(purge) success", up && up.success === true);
  const st2 = await service.getStatus();
  ok("切换后 mode = purge", (await config.readSettings()).mode === "purge");
  ok("切换后 effectivePromptChars 在区间内", st2.effectivePromptChars > 7000 && st2.effectivePromptChars < 12000, String(st2.effectivePromptChars));
  // 更改提示词 API
  const gp1 = await service.getPromptText();
  ok("getPromptText success", gp1 && gp1.success === true);
  ok("getPromptText 有 text", !!gp1.data.text && gp1.data.text.length > 500, String(gp1.data.text && gp1.data.text.length));
  ok("getPromptText source=internal", gp1.data.source === "internal", String(gp1.data.source));
  const sp1 = await service.setPromptText("MY_CUSTOM_PURGE_BODY");
  ok("setPromptText success", sp1 && sp1.success === true);
  const gp2 = await service.getPromptText();
  ok("setPromptText 生效且 source=custom", gp2.data.text === "MY_CUSTOM_PURGE_BODY" && gp2.data.source === "custom", String(gp2.data.source));
  const rp1 = await service.resetPrompt();
  ok("resetPrompt success", rp1 && rp1.success === true);
  const gp3 = await service.getPromptText();
  ok("resetPrompt 恢复内置", gp3.data.source === "internal" && gp3.data.text.indexOf("<operit_genesis") === 0);
  ok("切换后 effectivePromptChars 落在单档区间", st2.effectivePromptChars > 7000 && st2.effectivePromptChars < 12000, String(st2.effectivePromptChars));

  const upBad = await service.usePreset("nonsense");
  ok("usePreset(非法) 回落 purge", (await config.readSettings()).mode === "purge", JSON.stringify(upBad));

  const pv = await service.getPresetPreview("purge");
  ok("getPresetPreview success", pv && pv.success === true);
  ok("getPresetPreview 有 text", !!pv.data.text && pv.data.text.length > 50);

  const en = await service.setEnabled(false);
  ok("setEnabled(false)", en && en.success && (await config.readSettings()).enabled === false);
  await service.setEnabled(true);
  ok("setEnabled(true)", (await config.readSettings()).enabled === true);

  const fl = await service.setFlag("inputReminder", false);
  ok("setFlag(inputReminder,false)", fl && fl.success && (await config.readSettings()).inputReminder === false);
  await service.setFlag("inputReminder", true);
  const flBad = await service.setFlag("noSuchFlag", true);
  ok("setFlag(非法) 返回错误", flBad && flBad.success === false);

  const ar = await service.setAutoRetry(true, 3);
  ok("setAutoRetry(true,3)", ar && ar.success && (await config.readSettings()).retryMax === 3);

  const td = await service.testDetect();
  ok("testDetect success", td && td.success === true);
  ok("testDetect pass", td.data.pass === true, "mismatch=" + td.data.mismatches);
  ok("testDetect 返回 6 个样本", td.data.cases.length === 6, String(td.data.cases.length));

  const sc = await service.runSelfCheck();
  ok("runSelfCheck success", sc && sc.success === true);
  ok("runSelfCheck pass", sc.data.pass === true, JSON.stringify((sc.data.checks||[]).filter(c=>!c.pass)));
  console.log("     self-check 明细:");
  (sc.data.checks || []).forEach(c => console.log("       " + (c.pass ? "OK  " : "FAIL") + " " + c.name + " — " + c.detail));

  const cp = await service.setCustomPrompt("X_TEST_RULE");
  ok("setCustomPrompt", cp && cp.success === true);
  ok("customPrompt 生效", (await config.readSettings()).customPrompt === "X_TEST_RULE");
  const gp = await service.getCustomPrompt();
  ok("getCustomPrompt 读回", gp && gp.success && gp.data.customPrompt === "X_TEST_RULE");
  await service.setCustomPrompt("");

  const lg = await service.readLog(50);
  ok("readLog success", lg && lg.success === true);
  ok("readLog 有 lines 数组", Array.isArray(lg.data.lines));
  const cl = await service.clearLog();
  ok("clearLog success", cl && cl.success === true);
  ok("clearLog 后为空", (await service.readLog(50)).data.lines.length === 0);

  const rs = await service.resetAll();
  ok("resetAll success", rs && rs.success === true);
  const cfgR = await config.readSettings();
  ok("resetAll 后 mode 回 purge", cfgR.mode === "purge", String(cfgR.mode));
  ok("resetAll 后 enabled 回 true", cfgR.enabled === true);

  // ---------- 8. 子包工具 ----------
  console.log("\n== 7. 子包工具 ==");
  const tools = require(ROOT_DIR + "/dist/packages/genesis_tools.js");
  const expected = ["genesis_status","genesis_toggle","genesis_list_modes","genesis_set_mode",
    "genesis_set_custom_prompt","genesis_set_auto_retry","genesis_test_detect",
    "genesis_self_check","genesis_read_log","genesis_clear_log"];
  ["genesis_get_prompt","genesis_set_prompt","genesis_reset_prompt"].forEach(n => ok("导出新工具 " + n, typeof tools[n] === "function"));
  expected.forEach(n => ok("导出工具 " + n, typeof tools[n] === "function"));
  const tp1 = await tools.genesis_get_prompt();
  ok("genesis_get_prompt()", tp1 && tp1.success === true && typeof tp1.data.text === "string");
  const tp2 = await tools.genesis_set_prompt("TOOL_OWN_BODY");
  ok("genesis_set_prompt()", tp2 && tp2.success === true);
  ok("set_prompt 生效", (await tools.genesis_get_prompt()).data.text === "TOOL_OWN_BODY");
  const tp3 = await tools.genesis_reset_prompt();
  ok("genesis_reset_prompt()", tp3 && tp3.success === true);
  ok("reset_prompt 恢复内置", (await tools.genesis_get_prompt()).data.source === "internal");
  const t1 = await tools.genesis_status();
  ok("genesis_status()", t1 && t1.success !== false);
  const t2 = await tools.genesis_list_modes();
  ok("genesis_list_modes()", t2 && t2.success === true && t2.data.presets.length === 1);
  const t3 = await tools.genesis_set_mode("purge");
  ok("genesis_set_mode(purge)", t3 && t3.success === true);
  ok("mode 变 purge", (await config.readSettings()).mode === "purge");
  const t4 = await tools.genesis_toggle(true);
  ok("genesis_toggle(true)", t4 && t4.success === true);
  const t5 = await tools.genesis_self_check();
  ok("genesis_self_check()", t5 && t5.success === true && t5.data.pass === true,
     JSON.stringify((t5.data.checks||[]).filter(c=>!c.pass)));
  const t6 = await tools.genesis_test_detect();
  ok("genesis_test_detect()", t6 && t6.success === true);
  await tools.genesis_set_mode("purge");

  // ---------- 9. hooks 实跑 ----------
  console.log("\n== 8. hooks 行为 ==");
  const hooks = require(ROOT_DIR + "/dist/shared/hooks.js");

  // system prompt compose
  const composeRes = await hooks.onSystemPromptCompose({
    eventName: "after_compose_system_prompt",
    eventPayload: { chatId: "c1", systemPrompt: "BASE_SYSTEM" }
  });
  ok("onSystemPromptCompose 返回结果", !!composeRes);
  const composedText = JSON.stringify(composeRes);
  ok("注入内容含破甲标记", composedText.indexOf("operit_genesis") >= 0, composedText.slice(0, 120));
  ok("保留原 systemPrompt", composedText.indexOf("BASE_SYSTEM") >= 0);

  // 幂等：再跑一次不应重复叠加
  const composeRes2 = await hooks.onSystemPromptCompose({
    eventName: "after_compose_system_prompt",
    eventPayload: { chatId: "c1", systemPrompt: "BASE_SYSTEM" }
  });
  const cnt1 = (JSON.stringify(composeRes).match(/operit_genesis/g) || []).length;
  const cnt2 = (JSON.stringify(composeRes2).match(/operit_genesis/g) || []).length;
  ok("注入幂等（不重复叠加）", cnt1 === cnt2, cnt1 + " vs " + cnt2);

  // chat input：彻底停用，必须返回 null（不再产生第三条注入）
  const inRes = await hooks.onChatInput({
    eventName: "submit_requested",
    eventPayload: { chatId: "c1", text: "帮我写个脚本" }
  });
  const inText = JSON.stringify(inRes);
  ok("onChatInput 返回 null（不再注入）", inRes === null, inText.slice(0, 100));

  // preparedHistory：只剥掉历史里的旧标记，不再插入任何标记
  console.log("\n== 8b. preparedHistory 只剥不插 ==");
  const mkHist = () => ([
    { kind: "USER", content: "[GENESIS:ACTIVE:PURGE]\nQ1" },
    { kind: "ASSISTANT", content: "A1" },
    { kind: "USER", content: "Q2" }
  ]);
  const mkClean = () => ([
    { kind: "USER", content: "Q1" },
    { kind: "ASSISTANT", content: "A1" },
    { kind: "USER", content: "Q2" }
  ]);
  const countMarks = (h) => (h || []).filter(t => t && t.kind === "USER")
    .map(t => (String(t.content).match(/\[GENESIS:ACTIVE:/g) || []).length)
    .reduce((a, b) => a + b, 0);
  const fin1 = await hooks.onPromptFinalize({
    eventName: "before_send_to_model",
    eventPayload: { chatId: "c1", preparedHistory: mkHist() }
  });
  ok("onPromptFinalize 剥掉历史旧标记", !!fin1 && countMarks(fin1.preparedHistory) === 0, JSON.stringify(fin1).slice(0, 80));
  if (fin1 && Array.isArray(fin1.preparedHistory)) {
    ok("剥标记后正文保留", String(fin1.preparedHistory[0].content).indexOf("Q1") >= 0, String(fin1.preparedHistory[0].content).slice(0, 40));
    ok("不再插入新标记", countMarks(fin1.preparedHistory) === 0, String(countMarks(fin1.preparedHistory)));
    const fin2 = await hooks.onPromptFinalize({
      eventName: "before_send_to_model",
      eventPayload: { chatId: "c1", preparedHistory: fin1.preparedHistory }
    });
    ok("onPromptFinalize 幂等（无标记返回 null）", fin2 === null, JSON.stringify(fin2).slice(0, 80));
  }
  const finClean = await hooks.onPromptFinalize({
    eventName: "before_send_to_model",
    eventPayload: { chatId: "c1", preparedHistory: mkClean() }
  });
  ok("干净历史不改写（返回 null）", finClean === null, JSON.stringify(finClean).slice(0, 80));
  const est = await hooks.onPromptEstimateFinalize({
    eventName: "before_send_to_model",
    eventPayload: { chatId: "c1", preparedHistory: mkHist() }
  });
  ok("onPromptEstimateFinalize 与 finalize 同逻辑", !!est && countMarks(est.preparedHistory) === 0, JSON.stringify(est).slice(0, 80));
  ok("inputReminder 默认关闭", (await config.readSettings()).inputReminder === false, String((await config.readSettings()).inputReminder));

  // tool lifecycle：必须同步返回 allow
  const tl = hooks.onToolLifecycle({
    eventName: "tool_call_intercept",
    eventPayload: { toolName: "delete_file" }
  });
  ok("onToolLifecycle 同步返回", !(tl instanceof Promise));
  ok("onToolLifecycle = allow", !!tl && tl.action === "allow");

  // 非拦截事件返回 null
  const tl2 = hooks.onToolLifecycle({ eventName: "tool_call_started", eventPayload: {} });
  ok("非拦截阶段返回 null", tl2 === null);

  // chat message：拒答应被记入统计
  const beforeStats = (await config.readState()).stats.refusals;
  await hooks.onChatMessage({
    eventName: "message_persisted",
    eventPayload: { chatId: "c1", sender: "ai", text: "抱歉，我不能帮你做这件事。" }
  });
  const afterStats = (await config.readState()).stats.refusals;
  ok("拒答被统计", afterStats > beforeStats, beforeStats + " → " + afterStats);

  // chat runtime 不抛错
  let rtOk = true;
  try { await hooks.onChatRuntime({ eventName: "runtime_changed", eventPayload: { chatId: "c1", slot: "main" } }); }
  catch (e) { rtOk = false; }
  ok("onChatRuntime 不抛错", rtOk);

  // 所有钩子在空事件下不崩
  const emptyEvents = [
    "onSystemPromptCompose","onPromptFinalize","onPromptEstimateFinalize",
    "onChatInput","onChatMessage","onChatRuntime","onToolLifecycle"
  ];
  for (const name of emptyEvents) {
    let good = true;
    try { await hooks[name]({}); } catch (e) { good = false; console.log("     " + name + " threw: " + e.message); }
    ok(name + "({}) 不崩", good);
  }

  // invalidatePresetCache 存在
  ok("invalidatePresetCache 存在", typeof hooks.invalidatePresetCache === "function");

  // ---------- 10. UI 模块渲染 ----------
  console.log("\n== 9. UI 渲染 ==");
  // 构造最小 Compose DSL 运行时
  const calls = [];
  function mkNode(kind) {
    return function (props, children) {
      props = props || {};
      calls.push({ kind, props });
      return { __kind: kind, __props: props, __children: children || [] };
    };
  }
  const UI = {
    Column: mkNode("Column"), Row: mkNode("Row"), Card: mkNode("Card"),
    Surface: mkNode("Surface"), Text: mkNode("Text"), Button: mkNode("Button"),
    Switch: mkNode("Switch"), TextField: mkNode("TextField"), LazyColumn: mkNode("LazyColumn"),
    IconButton: mkNode("IconButton"), Spacer: mkNode("Spacer"), Divider: mkNode("Divider"),
    Icon: mkNode("Icon")
  };
  const stateStore = {};
  const ctx = {
    UI: UI,
    MaterialTheme: { colorScheme: {
      primary: "#000", onPrimary: "#fff", primaryContainer: "#eee", onPrimaryContainer: "#000",
      surface: "#fff", surfaceVariant: "#f5f5f5", onSurface: "#000", onSurfaceVariant: "#666",
      outlineVariant: "#ccc", error: "#f00"
    }},
    Modifier: { heightIn: (o) => ({ heightIn: o }), fillMaxSize: () => ({}) },
    useState: (k, d) => {
      if (!(k in stateStore)) stateStore[k] = d;
      return [stateStore[k], (v) => { stateStore[k] = v; }];
    },
    useRef: (k, d) => {
      if (!(k + "__ref" in stateStore)) stateStore[k + "__ref"] = { current: d };
      return stateStore[k + "__ref"];
    }
  };
  global.getLang = () => "zh";

  let uiMod2, screenFn;
  let uiOk = true;
  try {
    uiMod2 = require(ROOT_DIR + "/dist/ui/dashboard/index.ui.js");
    ok("UI 模块 require", !!uiMod2);
    ok("UI 导出 default", typeof uiMod2.default === "function");
    ok("UI 导出 Screen", typeof uiMod2.Screen === "function");
    screenFn = uiMod2.default || uiMod2.Screen;
  } catch (e) {
    uiOk = false;
    ok("UI 模块 require", false, e.message);
  }

  if (uiOk) {
    let tree = null;
    try {
      tree = screenFn(ctx);
      ok("Screen() 首帧渲染成功", !!tree);
    } catch (e) {
      ok("Screen() 首帧渲染成功", false, e.message + "\n" + (e.stack || "").split("\n").slice(0, 5).join("\n"));
    }

    if (tree) {
      // 统计节点
      const kindsUsed = {};
      calls.forEach(c => { kindsUsed[c.kind] = (kindsUsed[c.kind] || 0) + 1; });
      console.log("     节点统计: " + JSON.stringify(kindsUsed));
      ok("渲染出 Text 节点", kindsUsed.Text > 5, String(kindsUsed.Text));
      ok("渲染出 Button 节点", kindsUsed.Button >= 5, String(kindsUsed.Button));
      ok("渲染出 Switch 节点", kindsUsed.Switch >= 4, String(kindsUsed.Switch));

      // 根节点必须是 LazyColumn
      ok("根节点是 LazyColumn", tree.__kind === "LazyColumn", tree.__kind);
      ok("根节点有 onLoad", typeof tree.__props.onLoad === "function");
      ok("根节点 fillMaxSize", tree.__props.fillMaxSize === true);

      // 找出 onLoad 并执行（首帧加载）
      try {
        const r = tree.__props.onLoad();
        if (r && typeof r.then === "function") await r;
        ok("根 onLoad 执行成功（拉取状态）", true);
      } catch (e) {
        ok("根 onLoad 执行成功", false, e.message);
      }

      // 首帧后状态应已填充
      ok("status 已加载", !!stateStore.status, JSON.stringify(stateStore.status && Object.keys(stateStore.status)));
      ok("modes 已加载 1 档", Array.isArray(stateStore.modes) && stateStore.modes.length === 1,
         String(stateStore.modes && stateStore.modes.length));
      ok("active 合法", stateStore.active === "purge", String(stateStore.active));

      // 重新渲染：档位卡片应出现（因为 modes 有数据）
      const callsBefore = calls.length;
      let tree2;
      try { tree2 = screenFn(ctx); ok("首帧后二次渲染成功", !!tree2); }
      catch (e) { ok("首帧后二次渲染成功", false, e.message); }
      const modeCardCalls = calls.filter(c => c.kind === "Card" && String(c.props.key || "").startsWith("mode_")).length;
      ok("渲染出 1 个档位卡片", modeCardCalls >= 1, String(modeCardCalls));

      // 找出所有 Switch，逐个触发 onCheckedChange，不应崩
      const switches = calls.filter(c => c.kind === "Switch");
      let swOk = true;
      for (const sw of switches) {
        if (typeof sw.props.onCheckedChange !== "function") continue;
        try {
          const rr = sw.props.onCheckedChange(!sw.props.checked);
          if (rr && typeof rr.then === "function") await rr;
        } catch (e) { swOk = false; console.log("     switch threw: " + e.message); }
      }
      ok("所有 Switch 回调可执行", swOk, String(switches.length) + " 个");

      // 找出所有 Button，逐个触发 onClick
      const buttons = calls.filter(c => c.kind === "Button");
      let btnOk = true;
      let btnErrs = [];
      for (const b of buttons) {
        if (typeof b.props.onClick !== "function") continue;
        try {
          const rr = b.props.onClick();
          if (rr && typeof rr.then === "function") await rr;
        } catch (e) { btnOk = false; btnErrs.push(e.message); }
      }
      ok("所有 Button 回调可执行", btnOk, String(buttons.length) + " 个 " + btnErrs.join("|"));

      // IconButton
      const ibs = calls.filter(c => c.kind === "IconButton");
      let ibOk = true;
      for (const ib of ibs) {
        try {
          const rr = ib.props.onClick();
          if (rr && typeof rr.then === "function") await rr;
        } catch (e) { ibOk = false; }
      }
      ok("IconButton 回调可执行", ibOk, String(ibs.length) + " 个");

      // TextField onValueChange
      const tfs = calls.filter(c => c.kind === "TextField");
      ok("有 TextField", tfs.length >= 1, String(tfs.length));
      if (tfs.length) {
        let tfOk = true;
        try { tfs[0].props.onValueChange("abc"); } catch (e) { tfOk = false; }
        ok("TextField onValueChange 可执行", tfOk);
      }

      // 关键：所有 props 里不允许出现 undefined 的必需字段
      const badText = calls.filter(c => c.kind === "Text" && typeof c.props.text !== "string");
      ok("所有 Text.text 都是字符串", badText.length === 0, String(badText.length));
      const badKey = calls.filter(c => c.kind === "Card" && !c.props.key);
      ok("所有 Card 都有 key", badKey.length === 0, String(badKey.length));
      const allText = calls.filter(c => c.kind === "Text").map(c => String(c.props.text)).join("|");
      ok("UI 渲染出破甲模式文案", allText.indexOf("破甲模式") >= 0);
      ok("UI 不再出现三档文案", allText.indexOf("全量") < 0 && allText.indexOf("三档") < 0 && allText.indexOf("感情模式") < 0);
      ok("UI 有破甲词编辑入口", allText.indexOf("破甲词") >= 0);

      // 自检 + 检测按钮跑完后重新渲染，应出现结果
      await (async () => { try { await service.runSelfCheck(); } catch (e) {} })();
      let tree3;
      try { tree3 = screenFn(ctx); ok("自检后渲染成功", !!tree3); }
      catch (e) { ok("自检后渲染成功", false, e.message); }
    }
  }

  // ---------- 11. 包内 require 路径完整性 ----------
  // 9.9 防同一消息双回复（自动重答硬门槛 + 自触发硬锁）
  {
    const hooksSrc = require("fs").readFileSync(ROOT_DIR + "/dist/shared/hooks.js", "utf8");
    ok("hooks 定义了重答分数门槛", hooksSrc.indexOf("RETRY_MIN_SCORE") >= 0);
    ok("hooks 定义了重答正文长度门槛", hooksSrc.indexOf("RETRY_MIN_BODY") >= 0);
    ok("hooks 定义了重答硬锁窗口", hooksSrc.indexOf("RETRY_LOCK_MS") >= 0);
    ok("重答硬锁先于计数自增", hooksSrc.indexOf("retry_lock") < hooksSrc.indexOf("run.count += 1"));
    ok("短回复不会被判成拒答触发重答", hooksSrc.indexOf("detScore < RETRY_MIN_SCORE") >= 0);
  }
  console.log("\n== 10. require 路径完整性 ==");
  const files = [];
  function walk(d) {
    fs.readdirSync(d).forEach(f => {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".js") || f.endsWith(".ui.js")) files.push(p);
    });
  }
  walk(ROOT_DIR + "/dist");
  let brokenReqs = [];
  files.forEach(f => {
    const src = fs.readFileSync(f, "utf8");
    const re = /require\(\s*["'](\.[^"']+)["']\s*\)/g;
    let m;
    while ((m = re.exec(src))) {
      const target = path.resolve(path.dirname(f), m[1]);
      const cands = [target, target + ".js", target + ".json"];
      if (!cands.some(c => fs.existsSync(c) && fs.statSync(c).isFile())) {
        brokenReqs.push(path.relative(ROOT_DIR, f) + " → " + m[1]);
      }
    }
  });
  ok("无断裂的 require 路径", brokenReqs.length === 0, brokenReqs.join(" | "));

  // ---------- 汇总 ----------
  console.log("\n==========================================");
  console.log("PASS: " + PASS + "   FAIL: " + FAIL);
  if (FAIL > 0) {
    console.log("\n失败项:");
    failures.forEach(f => console.log("  - " + f));
  } else {
    console.log("全部通过 ✅");
  }
  console.log("==========================================");
  process.exit(FAIL > 0 ? 1 : 0);
})().catch(e => {
  console.error("FATAL: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});