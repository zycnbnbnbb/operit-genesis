"use strict";

// 状态与配置：一个 settings.json + 每会话一个状态条目。
// 结构刻意扁平，方便用户直接看 JSON 改值。
//
// 【性能修复要点】
// 原版每个钩子都会 readSettings()，settings 里 logEnabled 又要再读一次 settings，
// 单条消息能触发 10 次以上串行文件读。这里加进程内 memo：
//   settingsMemo —— 首次读出后一直复用，写入时同步更新，保证多次读零 IO；
//   stateMemo    —— 同上，state 变化频率低，写入时就地更新。
// 缓存失效由 invalidateCaches() 统一负责（UI/工具改盘后调用）。

var storage = require("./storage.js");
var modes = require("./modes.js");

var SETTINGS_FILE = "settings.json";
var STATE_FILE = "state.json";
var LOG_FILE = "logs/genesis.log";

var DEFAULT_SETTINGS = {
  enabled: true,
  // 双模式：normal（正常） / emotion（感情）。旧 full / primitive 由 normalizeMode 归入 normal
  // 单模式：purge（破甲模式）。旧 full / normal / primitive / emotion 由 normalizeMode 归入 purge
  mode: "purge",
  presetId: "default",
  inputReminder: false,
  systemPromptInject: true,
  toolPromptKeep: true,
  autoRetryOnRefusal: false,
  retryMax: 2,
  retryText: "",
  watchAllChats: true,
  logEnabled: true,
  // 用户自定义覆盖；为空时使用预设自带 prompt
  customPrompt: "",
  customReminder: ""
};

// 进程内配置缓存。null 表示尚未从盘上读出来。
var settingsMemo = null;
var stateMemo = null;

function normalizeSettings(raw) {
  var src = raw && typeof raw === "object" ? raw : {};
  var out = {};
  for (var key in DEFAULT_SETTINGS) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)) continue;
    var fallback = DEFAULT_SETTINGS[key];
    var value = src[key];
    if (typeof fallback === "boolean") {
      out[key] = typeof value === "boolean" ? value : fallback;
    } else if (typeof fallback === "number") {
      out[key] = typeof value === "number" && isFinite(value) ? value : fallback;
    } else {
      out[key] = typeof value === "string" ? value : fallback;
    }
  }
  if (out.retryMax < 0) out.retryMax = 0;
  if (out.retryMax > 5) out.retryMax = 5;
  out.mode = modes.normalizeMode(out.mode);
  return out;
}

function emptyState() {
  return { chats: {}, stats: { refusals: 0, retries: 0, blocks: 0 } };
}

// 清空内存缓存，强制下次重新读盘（外部直接改文件 / UI 重置后用）。
function invalidateCaches() {
  settingsMemo = null;
  stateMemo = null;
  storage.invalidate();
}

async function readSettings() {
  if (settingsMemo) return settingsMemo;
  var raw = await storage.readJson(storage.pathOf(SETTINGS_FILE), null);
  // 双检：避免并发读时重复覆盖
  if (!settingsMemo) settingsMemo = normalizeSettings(raw);
  return settingsMemo;
}

async function writeSettings(patch) {
  var current = await readSettings();
  var merged = {};
  for (var key in current) {
    if (Object.prototype.hasOwnProperty.call(current, key)) merged[key] = current[key];
  }
  if (patch && typeof patch === "object") {
    for (var k in patch) {
      if (!Object.prototype.hasOwnProperty.call(patch, k)) continue;
      if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, k)) continue;
      merged[k] = patch[k];
    }
  }
  var next = normalizeSettings(merged);
  // 内存先生效（readSettings 立刻可见），并强制落盘：
  // 排队写会在进程被回收时丢档，导致 mode 每次重置回 normal。
  settingsMemo = next;
  await storage.writeJsonSync(storage.pathOf(SETTINGS_FILE), next);
  return next;
}

async function resetSettings() {
  var next = normalizeSettings({});
  settingsMemo = next;
  storage.invalidate(storage.pathOf(SETTINGS_FILE));
  await storage.writeJsonSync(storage.pathOf(SETTINGS_FILE), next);
  return next;
}

async function readState() {
  if (stateMemo) return stateMemo;
  var raw = await storage.readJson(storage.pathOf(STATE_FILE), null);
  var state = raw && typeof raw === "object" ? raw : emptyState();
  if (!state.chats || typeof state.chats !== "object") state.chats = {};
  if (!state.stats || typeof state.stats !== "object") state.stats = { refusals: 0, retries: 0, blocks: 0 };
  if (!stateMemo) stateMemo = state;
  return stateMemo;
}

async function writeState(state) {
  var next = state && typeof state === "object" ? state : emptyState();
  if (!next.chats || typeof next.chats !== "object") next.chats = {};
  if (!next.stats || typeof next.stats !== "object") next.stats = { refusals: 0, retries: 0, blocks: 0 };
  stateMemo = next;
  await storage.writeJsonSync(storage.pathOf(STATE_FILE), next);
  return next;
}

// 单个会话的有效开关：settings.enabled 为全局闸门，chat 级可单独关。
function chatEntry(state, chatId) {
  return state.chats && state.chats[chatId] ? state.chats[chatId] : null;
}

async function isChatEnabled(config, chatId) {
  if (!config || config.enabled !== true) return false;
  // 看全部会话时不必读 state，这是绝大多数用户的配置，直接短路省一次 IO
  if (config.watchAllChats === true) return true;
  if (!chatId) return false;
  var state = await readState();
  var entry = chatEntry(state, chatId);
  return !!(entry && entry.enabled === true);
}

async function setChatEnabled(chatId, enabled) {
  if (!chatId) throw new Error("chatId is required");
  var state = await readState();
  var prev = state.chats[chatId] || {};
  state.chats[chatId] = {
    enabled: !!enabled,
    updatedAt: storage.nowMs(),
    presetId: prev.presetId || null,
    note: prev.note || ""
  };
  await writeState(state);
  return state.chats[chatId];
}

async function bumpStat(key, delta) {
  var state = await readState();
  var value = Number(state.stats[key] || 0) + (delta === undefined ? 1 : delta);
  state.stats[key] = value < 0 ? 0 : value;
  await writeState(state);
  return state.stats;
}

// 日志：用内存里的 logEnabled 判断，绝不再读 settings（原版这里会递归打 IO）。
// 整条是 fire-and-forget，任何异常都吞掉，绝不向外抛、绝不回调进钩子。
function appendLog(line) {
  try {
    if (!settingsMemo || settingsMemo.logEnabled !== true) {
      // 未读过配置时视为默认开启，但仍不能在日志里递归读配置 → 直接跳过
      if (!settingsMemo) return;
      return;
    }
    var path = storage.pathOf(LOG_FILE);
    var stamp = new Date().toISOString();
    var text = "[" + stamp + "] " + String(line) + "\n";
    // 不 await：日志落盘不参与聊天主链路
    storage.ensureDirs().then(function () {
      return Tools.Files.write(path, text, true);
    }).catch(function () {
      // 忽略
    });
  } catch (e) {
    // 日志失败不影响主流程
  }
}

async function readLog(limit) {
  var max = typeof limit === "number" && limit > 0 ? limit : 200;
  var raw = await storage.readText(storage.pathOf(LOG_FILE), "");
  if (!raw) return [];
  var lines = raw.split("\n").filter(function (l) {
    return l.trim() !== "";
  });
  return lines.slice(-max);
}

async function clearLog() {
  // 清日志需要确凿落盘，用强制写
  await storage.writeTextSync(storage.pathOf(LOG_FILE), "");
  return true;
}

// 有效提示词：用户自定义（完全覆盖） > 内置破甲正文（单档 purge）
// 说明：旧 full 档的 2 万字符英文全文（fulltext/fullprompt）已彻底停用，
// 它是历史重复注入与长上下文 OOM 的主因。这里只走 modes.getPrompt 单一来源。
function resolvePrompt(config, preset) {
  var custom = config && typeof config.customPrompt === "string" ? config.customPrompt.trim() : "";
  if (custom) return custom;
  var mode = config && config.mode ? config.mode : "purge";
  return modes.getPrompt(mode);
}
function resolveReminder(config, preset) {
  var custom = config && typeof config.customReminder === "string" ? config.customReminder.trim() : "";
  if (custom) return custom;
  var mode = config && config.mode ? config.mode : "purge";
  return modes.getReminder(mode);
}
function resolveRetryText(config, preset) {
  var custom = config && typeof config.retryText === "string" ? config.retryText.trim() : "";
  if (custom) return custom;
  var mode = config && config.mode ? config.mode : "purge";
  return modes.getRetryText(mode);
}

module.exports = {
  DEFAULT_SETTINGS: DEFAULT_SETTINGS,
  normalizeSettings: normalizeSettings,
  readSettings: readSettings,
  writeSettings: writeSettings,
  resetSettings: resetSettings,
  readState: readState,
  writeState: writeState,
  isChatEnabled: isChatEnabled,
  setChatEnabled: setChatEnabled,
  bumpStat: bumpStat,
  appendLog: appendLog,
  readLog: readLog,
  clearLog: clearLog,
  resolvePrompt: resolvePrompt,
  resolveReminder: resolveReminder,
  resolveRetryText: resolveRetryText,
  invalidateCaches: invalidateCaches
};
