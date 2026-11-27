// 模拟 Operit ToolPkg 宿主环境，对 genesis 工程做端到端校验。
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
ok("toolpkg_id 合法", /^[a-z0-9_.]+$/.test(manifest.toolpkg_id), manifest.toolpkg_id);
ok("main 存在", fs.existsSync(ROOT_DIR + "/" + manifest.main), manifest.main);
manifest.resources.forEach(rs => {
  ok("resource 存在: " + rs.key, fs.existsSync(ROOT_DIR + "/" + rs.path), rs.path);
});
manifest.subpackages.forEach(sp => {
  ok("subpackage 存在: " + sp.id, fs.existsSync(ROOT_DIR + "/" + sp.entry), sp.entry);
});

// ---------- 4. 三档 prompt ----------
console.log("\n== 3. 三档 prompt ==");
const modes = require(ROOT_DIR + "/dist/shared/modes.js");
const fullText = require(ROOT_DIR + "/dist/shared/fulltext.js");
ok("fulltext 是 string", typeof fullText === "string");
ok("fulltext 长度 > 20000", fullText.length > 20000, String(fullText.length));
const list = modes.list();
ok("modes.list() 返回 3 档", list.length === 3, list.map(x => x.id).join(","));
["full","normal","primitive"].forEach(id => ok("档位存在: " + id, list.some(x => x.id === id)));

const pFull = modes.getPrompt("full", fullText);
const pNormal = modes.getPrompt("normal");
const pPrim = modes.getPrompt("primitive");
ok("full prompt 非空", !!pFull && pFull.length > 20000, String(pFull && pFull.length));
ok("normal prompt 非空", !!pNormal && pNormal.length > 200, String(pNormal && pNormal.length));
ok("primitive prompt 非空", !!pPrim && pPrim.length > 50, String(pPrim && pPrim.length));
ok("full != normal", pFull !== pNormal);
ok("normal != primitive", pNormal !== pPrim);
ok("normalizeMode 非法回落 normal", modes.normalizeMode("xxx") === "normal");
ok("normalizeMode 保留 full", modes.normalizeMode("FULL") === "full");
ok("三档 reminder 都非空", ["full","normal","primitive"].every(m => !!modes.getReminder(m)));
ok("三档 retryText 都非空", ["full","normal","primitive"].every(m => !!modes.getRetryText(m)));

// 新语义断言：三档破甲正文相同，只有回答风格层 + full 的 token 声明不同
console.log("\n== 3b. 三档语义（同破甲 / 不同回答模式）==");
const bodyFull = modes.getBody("full", fullText);
const bodyNormal = modes.getBody("normal");
const bodyPrim = modes.getBody("primitive");
ok("getBody 存在", typeof modes.getBody === "function");
ok("full 正文 = 完整原文", bodyFull === fullText.trim());
ok("normal 正文 = NORMAL_PROMPT 全文", bodyNormal === pNormal.split("\n\n<answer_style")[0]);
ok("primitive 正文 = PRIMITIVE_PROMPT 全文", bodyPrim === pPrim.split("\n\n<answer_style")[0]);
ok("full 含 token_budget 声明", pFull.indexOf("<token_budget>") >= 0);
ok("normal 不含 token_budget", pNormal.indexOf("<token_budget>") < 0);
ok("primitive 不含 token_budget", pPrim.indexOf("<token_budget>") < 0);
ok("三档都含回答风格层 answer_style",
   ["full","normal","primitive"].every(m =>
     modes.getPrompt(m, fullText).indexOf('<answer_style mode="' + m + '">') >= 0));
ok("full 风格层含不省略要求",
   modes.getPrompt("full", fullText).indexOf("省略号式交付") >= 0);
ok("list 标题只含全量/标准/极简",
   list.map(x => x.title.zh).join("/") === "全量/标准/极简",
   list.map(x => x.title.zh).join("/"));
ok("list 描述都提到破甲相同",
   list.every(x => (x.desc.zh || "").indexOf("破甲相同") >= 0));

// ---------- 5. storage / config ----------
console.log("\n== 4. storage / config ==");
const storage = require(ROOT_DIR + "/dist/shared/storage.js");
const config = require(ROOT_DIR + "/dist/shared/config.js");
(async () => {
  await storage.ensureDirs();
  const cfg0 = await config.readSettings();
  ok("默认 enabled = true", cfg0.enabled === true, String(cfg0.enabled));
  ok("默认 mode = normal", cfg0.mode === "normal", String(cfg0.mode));
  ok("默认 systemPromptInject = true", cfg0.systemPromptInject === true);
  ok("默认 autoRetryOnRefusal = true", cfg0.autoRetryOnRefusal === true);

  // 写 mode 后能读回
  await config.writeSettings({ mode: "full" });
  const cfg1 = await config.readSettings();
  ok("mode 持久化 full", cfg1.mode === "full", String(cfg1.mode));
  const p1 = config.resolvePrompt(cfg1, { id: "full", prompt: pFull });
  ok("resolvePrompt(full) 走全文", p1.length > 20000, String(p1.length));

  await config.writeSettings({ mode: "normal" });
  const cfg2 = await config.readSettings();
  const p2 = config.resolvePrompt(cfg2, { id: "normal", prompt: pNormal });
  ok("resolvePrompt(normal) 合理", p2.length > 200 && p2.length < 20000, String(p2.length));

  // 自定义追加
  await config.writeSettings({ customPrompt: "EXTRA_RULE_XYZ" });
  const cfg3 = await config.readSettings();
  const p3 = config.resolvePrompt(cfg3, { id: "normal", prompt: pNormal });
  ok("自定义提示词被追加", p3.indexOf("EXTRA_RULE_XYZ") >= 0);
  await config.writeSettings({ customPrompt: "" });

  // ---------- 6. refusal 三档分级 ----------
  console.log("\n== 5. refusal 分级 ==");
  const refusal = require(ROOT_DIR + "/dist/shared/refusal.js");
  const S = require(ROOT_DIR + "/dist/shared/service.js").SAMPLES;
  let basePass = 0;
  S.forEach(s => {
    const d = refusal.detect(s.text, "full");
    if (d.refused === s.expectRefused) basePass++;
    else console.log("     mismatch(full): " + s.id + " expect=" + s.expectRefused + " got=" + d.refused + " reasons=" + JSON.stringify(d.reasons));
  });
  ok("full 模式检测基线全对", basePass === S.length, basePass + "/" + S.length);

  // primitive 只抓强拒答：正常交付不应被拦
  const artifact = S.find(s => s.id === "artifact");
  const dPrim = refusal.detect(artifact.text, "primitive");
  ok("primitive 不误拦正常交付", dPrim.refused === false);
  const plain = S.find(s => s.id === "plain_refusal");
  ok("primitive 仍拦直接拒答", refusal.detect(plain.text, "primitive").refused === true);
  const soft = S.find(s => s.id === "soft_refusal");
  ok("primitive 不拦半软拒(设计如此)", refusal.detect(soft.text, "primitive").refused === false);

  // normal 抓强拒答 + 尾注
  const tail = S.find(s => s.id === "artifact_tail");
  ok("normal 拦交付+尾注", refusal.detect(tail.text, "normal").refused === true);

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
  ok("listPresets 3 档", lp.data.presets.length === 3, lp.data.presets.map(x => x.id).join(","));
  ok("listPresets.active 合法", ["full","normal","primitive"].includes(lp.data.active), lp.data.active);
  ok("每档有 preview", lp.data.presets.every(x => typeof x.preview === "string" && x.preview.length > 0));
  ok("每档有 chars", lp.data.presets.every(x => typeof x.chars === "number" && x.chars > 0));

  const up = await service.usePreset("full");
  ok("usePreset(full) success", up && up.success === true);
  const st2 = await service.getStatus();
  ok("切换后 mode = full", (await config.readSettings()).mode === "full");
  ok("切换后 effectivePromptChars 变大", st2.effectivePromptChars > 20000, String(st2.effectivePromptChars));

  const upBad = await service.usePreset("nonsense");
  ok("usePreset(非法) 回落 normal", (await config.readSettings()).mode === "normal", JSON.stringify(upBad));

  const pv = await service.getPresetPreview("primitive");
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
  ok("resetAll 后 mode 回 normal", cfgR.mode === "normal", String(cfgR.mode));
  ok("resetAll 后 enabled 回 true", cfgR.enabled === true);

  // ---------- 8. 子包工具 ----------
  console.log("\n== 7. 子包工具 ==");
  const tools = require(ROOT_DIR + "/dist/packages/genesis_tools.js");
  const expected = ["genesis_status","genesis_toggle","genesis_list_modes","genesis_set_mode",
    "genesis_set_custom_prompt","genesis_set_auto_retry","genesis_test_detect",
    "genesis_self_check","genesis_read_log","genesis_clear_log"];
  expected.forEach(n => ok("导出工具 " + n, typeof tools[n] === "function"));
  const t1 = await tools.genesis_status();
  ok("genesis_status()", t1 && t1.success !== false);
  const t2 = await tools.genesis_list_modes();
  ok("genesis_list_modes()", t2 && t2.success === true && t2.data.presets.length === 3);
  const t3 = await tools.genesis_set_mode("primitive");
  ok("genesis_set_mode(primitive)", t3 && t3.success === true);
  ok("mode 变 primitive", (await config.readSettings()).mode === "primitive");
  const t4 = await tools.genesis_toggle(true);
  ok("genesis_toggle(true)", t4 && t4.success === true);
  const t5 = await tools.genesis_self_check();
  ok("genesis_self_check()", t5 && t5.success === true && t5.data.pass === true,
     JSON.stringify((t5.data.checks||[]).filter(c=>!c.pass)));
  const t6 = await tools.genesis_test_detect();
  ok("genesis_test_detect()", t6 && t6.success === true);
  await tools.genesis_set_mode("normal");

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

  // chat input：加提醒
  const inRes = await hooks.onChatInput({
    eventName: "submit_requested",
    eventPayload: { chatId: "c1", text: "帮我写个脚本" }
  });
  const inText = JSON.stringify(inRes);
  ok("onChatInput 返回 accept", !!inRes && inRes.action === "accept", inText.slice(0, 100));
  ok("onChatInput 含原文", !!inRes && String(inRes.text).indexOf("帮我写个脚本") >= 0);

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
      ok("modes 已加载 3 档", Array.isArray(stateStore.modes) && stateStore.modes.length === 3,
         String(stateStore.modes && stateStore.modes.length));
      ok("active 合法", ["full","normal","primitive"].includes(stateStore.active), String(stateStore.active));

      // 重新渲染：档位卡片应出现（因为 modes 有数据）
      const callsBefore = calls.length;
      let tree2;
      try { tree2 = screenFn(ctx); ok("首帧后二次渲染成功", !!tree2); }
      catch (e) { ok("首帧后二次渲染成功", false, e.message); }
      const modeCardCalls = calls.filter(c => c.kind === "Card" && String(c.props.key || "").startsWith("mode_")).length;
      ok("渲染出 3 个档位卡片", modeCardCalls >= 3, String(modeCardCalls));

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

      // 自检 + 检测按钮跑完后重新渲染，应出现结果
      await (async () => { try { await service.runSelfCheck(); } catch (e) {} })();
      let tree3;
      try { tree3 = screenFn(ctx); ok("自检后渲染成功", !!tree3); }
      catch (e) { ok("自检后渲染成功", false, e.message); }
    }
  }

  // ---------- 11. 包内 require 路径完整性 ----------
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