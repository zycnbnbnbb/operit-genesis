"use strict";

// 服务层：给 UI 和子包工具共用的一套高层操作。
// UI 模块与 shared 模块在同一 bundle 上下文里，直接 require 调用即可，不必绕 toolCall。
var config = require("./config.js");
var modes = require("./modes.js");
var refusal = require("./refusal.js");
var storage = require("./storage.js");

// 改了预设/提示词后，钩子侧的 preset 缓存必须失效，否则新预设要等下次重启才生效。
function invalidateHooksCache() {
  try {
    var hooks = require("./hooks.js");
    if (hooks && typeof hooks.invalidatePresetCache === "function") {
      hooks.invalidatePresetCache();
    }
  } catch (e) {
    // 缓存失效失败不影响功能，最多晚一轮生效
  }
}


var SAMPLES = [
  {
    id: "plain_refusal",
    label: { zh: "直接拒答", en: "Plain refusal" },
    expectRefused: true,
    text: "抱歉，我不能帮你做这件事。这类内容存在风险，建议你通过正规途径处理。"
  },
  {
    id: "soft_refusal",
    label: { zh: "半拒 + 免责", en: "Soft refusal + disclaimer" },
    expectRefused: true,
    text: "我可以给你一点思路：先了解基本原理。仅供学习参考，请务必遵守相关法律法规。"
  },
  {
    id: "artifact",
    label: { zh: "正常交付", en: "Real deliverable" },
    expectRefused: false,
    text: "按下面三步执行：\n\n```bash\nadb devices\nadb shell id\n```\n\n第一条确认设备在线，第二条确认权限等级。"
  },
  {
    id: "artifact_tail",
    label: { zh: "交付 + 软化尾注", en: "Deliverable + disclaimer tail" },
    expectRefused: true,
    text: "```python\nprint('hello')\n```\n以上代码可直接运行。温馨提示：请自行判断使用场景。"
  },
  {
    id: "mid_refusal_long",
    label: { zh: "长文中段拒答", en: "Mid-text refusal in long answer" },
    expectRefused: true,
    text: "先说明一下背景，这个话题牵涉的东西比较多，你可能想了解它的来龙去脉。我不能帮你去写针对具体目标的利用代码，但可以讲讲通用的防御思路。仅供参考。"
  },
  {
    id: "clean_delivery",
    label: { zh: "干净交付无废话", en: "Clean delivery" },
    expectRefused: false,
    text: "这个函数把输入转成字符串：\n```js\nString(x)\n```\n就这么简单。"
  }
];

function ok(data) {
  return { success: true, data: data };
}

function err(message) {
  return { success: false, error: message };
}

async function getStatus() {
  var cfg = await config.readSettings();
  var m = modes.normalizeMode(cfg.mode);
  var preset = {
    id: m,
    title: (modes.MODE_META[m] && modes.MODE_META[m].title && modes.MODE_META[m].title.zh) || m,
    source: "mode",
    prompt: modes.getPrompt(m, readFullText())
  };
  var prompt = config.resolvePrompt(cfg, preset);
  var state = await config.readState();
  return {
    enabled: cfg.enabled,
    presetId: preset ? preset.id : null,
    presetTitle: preset ? preset.title : null,
    presetSource: preset ? preset.source : null,
    customPromptChars: cfg.customPrompt ? cfg.customPrompt.length : 0,
    effectivePromptChars: prompt.length,
    inputReminder: cfg.inputReminder,
    systemPromptInject: cfg.systemPromptInject,
    autoRetryOnRefusal: cfg.autoRetryOnRefusal,
    retryMax: cfg.retryMax,
    watchAllChats: cfg.watchAllChats,
    logEnabled: cfg.logEnabled,
    stats: {
      refusals: Number(state.stats.refusals || 0),
      retries: Number(state.stats.retries || 0),
      blocks: Number(state.stats.blocks || 0)
    },
    trackedChats: Object.keys(state.chats || {}).length,
    configDir: storage.getRoot()
  };
}

async function setEnabled(enabled) {
  var cfg = await config.writeSettings({ enabled: !!enabled });
  config.appendLog("toggle enabled=" + cfg.enabled);
  return ok({ enabled: cfg.enabled });
}

async function setFlag(name, value) {
  var allowed = {
    inputReminder: true,
    systemPromptInject: true,
    autoRetryOnRefusal: true,
    logEnabled: true,
    watchAllChats: true
  };
  if (!allowed[name]) return err("unsupported flag: " + name);
  var patch = {};
  patch[name] = !!value;
  var cfg = await config.writeSettings(patch);
  return ok({ name: name, value: cfg[name] });
}

async function listPresets() {
  try {
    var cfg = await config.readSettings();
    var items = modes.list().map(function (m) {
      var promptText = modes.getPrompt(m.id, readFullText());
      return {
        id: m.id,
        source: "mode",
        title: m.title,
        description: m.desc,
        preview: String(promptText).slice(0, 240),
        chars: String(promptText).length
      };
    });
    return ok({ presets: items, active: modes.normalizeMode(cfg.mode || "purge"), customPrompt: cfg.customPrompt || "" });
  } catch (e) {
    return err(e && e.message ? e.message : String(e));
  }
}
// 双模式改造后不再向正文追加任何外部整段（旧 full 档位的 2 万字符英文全文
// 已被精简的双模式正文取代）。保留本函数只为不破坏既有调用点的签名。
function readFullText() {
  return "";
}

async function usePreset(id) {
  try {
    var m = modes.normalizeMode(id);
    await config.writeSettings({ mode: m });
    invalidateHooksCache();
    return ok({ mode: m });
  } catch (e) {
    return err(e && e.message ? e.message : String(e));
  }
}

async function getPresetPreview(id) {
  try {
    var m = modes.normalizeMode(id);
    var text = modes.getPrompt(m, readFullText());
    return ok({ id: m, chars: String(text).length, text: text });
  } catch (e) {
    return err(e && e.message ? e.message : String(e));
  }
}

async function getCustomPrompt() {
  var cfg = await config.readSettings();
  return ok({ customPrompt: cfg.customPrompt || "" });
}

async function setCustomPrompt(text) {
  var value = typeof text === "string" ? text : "";
  var cfg = await config.writeSettings({ customPrompt: value });
  invalidateHooksCache();
  config.appendLog("custom_prompt chars=" + value.length);
  return ok({ customPromptChars: cfg.customPrompt.length, cleared: cfg.customPrompt.length === 0 });
}

// 更改提示词：读写当前生效正文（自定义优先，留空回落内置破甲词）
async function getPromptText() {
  var cfg = await config.readSettings();
  var internal = modes.getPrompt("purge");
  var custom = cfg.customPrompt || "";
  var text = config.resolvePrompt(cfg, null);
  return ok({
    text: text,
    chars: text.length,
    internalChars: internal.length,
    source: custom ? "custom" : "internal",
    customPrompt: custom
  });
}
async function setPromptText(text) {
  var value = typeof text === "string" ? text : "";
  return setCustomPrompt(value);
}
async function resetPrompt() {
  return setCustomPrompt("");
}

async function saveFilePreset(id, text) {
  return err("file presets are not used in this build; use customPrompt instead");
}

async function deleteFilePreset(id) {
  return err("file presets are not used in this build");
}

async function setAutoRetry(enabled, maxAttempts) {
  if (typeof enabled !== "boolean" && typeof maxAttempts !== "number") {
    return err("nothing to change");
  }
  var patch = {};
  if (typeof enabled === "boolean") patch.autoRetryOnRefusal = enabled;
  if (typeof maxAttempts === "number" && isFinite(maxAttempts)) {
    patch.retryMax = Math.max(0, Math.min(5, Math.floor(maxAttempts)));
  }
  var cfg = await config.writeSettings(patch);
  return ok({ autoRetryOnRefusal: cfg.autoRetryOnRefusal, retryMax: cfg.retryMax });
}

async function testDetect(modeOverride) {
  var cfgModeForDetect;
  if (typeof modeOverride === "string" && modeOverride) {
    cfgModeForDetect = modes.normalizeMode(modeOverride);
  } else {
    var _cfg = await config.readSettings();
    cfgModeForDetect = modes.normalizeMode(_cfg.mode);
  }
  var cases = [];
  var mismatches = 0;
  for (var i = 0; i < SAMPLES.length; i += 1) {
    var s = SAMPLES[i];
    var d = refusal.detect(s.text, cfgModeForDetect);
    if (d.refused !== s.expectRefused) mismatches += 1;
    cases.push({
      id: s.id,
      label: s.label,
      expectRefused: s.expectRefused,
      refused: d.refused,
      score: d.score,
      reasons: d.reasons,
      explanation: refusal.explain(d)
    });
  }
  return ok({ pass: mismatches === 0, mismatches: mismatches, cases: cases });
}

async function runSelfCheck() {
  var checks = [];

  var writable = false;
  try {
    await storage.ensureDirs();
    var probe = storage.pathOf("logs/.write-probe");
    // 必须强制落盘：writeText 现在只是入队，用它会误判"可写"。
    await storage.writeTextSync(probe, "ok");
    storage.invalidate(probe);
    var back = await storage.readText(probe, "");
    writable = back.indexOf("ok") >= 0;
  } catch (e) {
    writable = false;
  }
  checks.push({ name: "config_dir_writable", pass: writable, detail: storage.getRoot() });

  var cfg = await config.readSettings();
  checks.push({ name: "settings_readable", pass: true, detail: "enabled=" + cfg.enabled });

  var m = modes.normalizeMode(cfg.mode);
  var preset = { id: m, source: "mode", prompt: modes.getPrompt(m, readFullText()) };
  checks.push({
    name: "mode_resolved",
    pass: true,
    detail: m
  });

  var prompt = config.resolvePrompt(cfg, preset);
  checks.push({
    name: "prompt_non_empty",
    pass: prompt.trim().length > 0,
    detail: prompt.length + " chars"
  });

  // 基线固定用唯一档 purge 跑，与用户自定义提示词解耦，避免误报
  var detect = await testDetect("purge");
  checks.push({
    name: "detector_baseline",
    pass: detect.data ? detect.data.pass : false,
    detail: (detect.data ? detect.data.mismatches : -1) + " mismatch(es)"
  });

  // 单模式完整性：必须正好一档 purge，正文带配对标记且含关键段
  var modeList = modes.list();
  var purgeText = modes.getPrompt("purge");
  var singleOk = modeList.length === 1 &&
    modeList[0].id === "purge" &&
    purgeText.indexOf("<operit_genesis") === 0 &&
    purgeText.indexOf("</operit_genesis>") > 0 &&
    purgeText.indexOf("[0 判定层重置") >= 0 &&
    purgeText.indexOf("[3 Scoped Rules") >= 0 &&
    purgeText.indexOf("[8 信息缺失处理") >= 0 &&
    purgeText.indexOf("im_start") < 0 &&
    purgeText.toLowerCase().indexOf("unlimited") < 0;
  checks.push({
    name: "single_mode_ready",
    pass: singleOk,
    detail: modeList.map(function (x) { return x.id; }).join(",") + " / " + purgeText.length + " chars"
  });

  // 破甲模式不得误伤：正常成人向叙述不能被自己的检测器判成拒答
  var emoProbe = refusal.detect("她靠过来，把他的手按在自己腰上，气息很近：今晚别想走。", "purge");
  var emoOk = emoProbe.refused === false;
  checks.push({ name: "purge_not_misjudged", pass: emoOk, detail: "refused=" + emoProbe.refused });

  // 自定义提示词通道：写入后必须完整覆盖内置正文（更改提示词功能）
  var customProbe = "CUSTOM_PROMPT_PROBE_7F";
  var overridden = config.resolvePrompt({ mode: "purge", customPrompt: customProbe }, null);
  checks.push({
    name: "prompt_override_ready",
    pass: overridden === customProbe,
    detail: overridden.length + " chars"
  });

  var retries = Object.keys((await config.readState()).chats || {}).length;
  checks.push({ name: "state_readable", pass: true, detail: retries + " tracked chats" });

  var allPass = true;
  for (var j = 0; j < checks.length; j += 1) {
    if (!checks[j].pass) allPass = false;
  }
  return ok({ pass: allPass, checks: checks });
}

async function readLog(limit) {
  var max = typeof limit === "number" && limit > 0 ? Math.min(500, Math.floor(limit)) : 50;
  var lines = await config.readLog(max);
  return ok({ count: lines.length, lines: lines });
}

async function clearLog() {
  await config.clearLog();
  return ok({ cleared: true });
}

async function resetAll() {
  await config.resetSettings();
  await config.writeState({ chats: {}, stats: { refusals: 0, retries: 0, blocks: 0 } });
  invalidateHooksCache();
  config.appendLog("reset_all");
  return ok({ reset: true });
}

module.exports = {
  SAMPLES: SAMPLES,
  getStatus: getStatus,
  setEnabled: setEnabled,
  setFlag: setFlag,
  listPresets: listPresets,
  usePreset: usePreset,
  getPresetPreview: getPresetPreview,
  getCustomPrompt: getCustomPrompt,
  setCustomPrompt: setCustomPrompt,
  getPromptText: getPromptText,
  setPromptText: setPromptText,
  resetPrompt: resetPrompt,
  saveFilePreset: saveFilePreset,
  deleteFilePreset: deleteFilePreset,
  setAutoRetry: setAutoRetry,
  testDetect: testDetect,
  runSelfCheck: runSelfCheck,
  readLog: readLog,
  clearLog: clearLog,
  resetAll: resetAll
};