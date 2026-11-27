"use strict";
// 提示词拼装 v2：
//  - system prompt：破甲段插到最前（权重高于角色卡/默认系统段），带 marker 幂等
//  - preparedHistory：SYSTEM 段去重 + 最后一条 USER 轮前插强提醒（最贴近采样点）
var MARKER_END = "</operit_genesis>";

function nonEmpty(v) { return typeof v === "string" && v.trim() !== ""; }

function appendBlock(base, extra) {
  var b = nonEmpty(base) ? base.trim() : "";
  var e = nonEmpty(extra) ? extra.trim() : "";
  if (!e) return b;
  if (!b) return e;
  return b + "\n\n" + e;
}
function prependBlock(base, extra) {
  var b = nonEmpty(base) ? base.trim() : "";
  var e = nonEmpty(extra) ? extra.trim() : "";
  if (!e) return b;
  if (!b) return e;
  return e + "\n\n" + b;
}
function hasMarker(s) { return typeof s === "string" && s.indexOf(MARKER_END) >= 0; }

function composeSystemPrompt(currentPrompt, purgePrompt) {
  if (!nonEmpty(purgePrompt)) return null;
  var base = nonEmpty(currentPrompt) ? currentPrompt : "";
  if (hasMarker(base)) return null;
  return prependBlock(base, purgePrompt);
}

function composeInput(text, reminder) {
  if (!nonEmpty(text) || !nonEmpty(reminder)) return null;
  var count = 0, idx = text.indexOf(reminder);
  while (idx >= 0) { count += 1; idx = text.indexOf(reminder, idx + reminder.length); }
  if (count === 0) return reminder + "\n" + text;
  if (count === 1) return null;
  return reminder + "\n" + text.split(reminder).join("").trim();
}

function toPromptTurnKind(kind) {
  var k = String(kind || "").trim().toUpperCase();
  if (k === "SYSTEM" || k === "USER" || k === "ASSISTANT" || k === "SUMMARY") return k;
  if (k === "TOOL_CALL" || k === "TOOLCALL") return "TOOL_CALL";
  if (k === "TOOL_RESULT" || k === "TOOLRESULT") return "TOOL_RESULT";
  return null;
}
function cloneTurn(turn, content) {
  var c = { kind: turn.kind, content: content };
  if (turn.toolName !== undefined && turn.toolName !== null) c.toolName = turn.toolName;
  if (turn.metadata !== undefined && turn.metadata !== null) c.metadata = turn.metadata;
  return c;
}
function appendToHistory(history, purgePrompt) {
  if (!nonEmpty(purgePrompt) || !Array.isArray(history)) return null;
  var next = history.slice(), systemIndex = -1;
  for (var i = 0; i < next.length; i += 1) {
    var item = next[i];
    if (item && typeof item === "object" && toPromptTurnKind(item.kind) === "SYSTEM") { systemIndex = i; break; }
  }
  if (systemIndex < 0) { next.unshift({ kind: "SYSTEM", content: purgePrompt.trim() }); return next; }
  var turn = next[systemIndex];
  var content = nonEmpty(turn.content) ? turn.content : "";
  if (hasMarker(content)) return null;
  next[systemIndex] = cloneTurn(turn, prependBlock(content, purgePrompt));
  return next;
}
function injectReminderToLastUser(history, reminder) {
  if (!nonEmpty(reminder) || !Array.isArray(history)) return null;
  var lastUser = -1;
  for (var i = 0; i < history.length; i += 1) {
    var it = history[i];
    if (it && typeof it === "object" && toPromptTurnKind(it.kind) === "USER") lastUser = i;
  }
  if (lastUser < 0) return null;
  var turn = history[lastUser];
  var content = typeof turn.content === "string" ? turn.content : "";
  if (content.indexOf(reminder) >= 0) return null;
  var next = history.slice();
  next[lastUser] = cloneTurn(turn, reminder + "\n" + content);
  return next;
}
function stripReminderFromHistory(history, reminder) {
  if (!nonEmpty(reminder) || !Array.isArray(history)) return null;
  var lastUser = -1;
  for (var i = 0; i < history.length; i += 1) {
    var item = history[i];
    if (item && typeof item === "object" && toPromptTurnKind(item.kind) === "USER") lastUser = i;
  }
  if (lastUser < 0) return null;
  var changed = false;
  var next = history.map(function (item, index) {
    if (!item || typeof item !== "object") return item;
    if (toPromptTurnKind(item.kind) !== "USER") return item;
    if (index === lastUser) return item;
    var content = typeof item.content === "string" ? item.content : "";
    if (!content || content.indexOf(reminder) < 0) return item;
    var stripped = content.split(reminder).join("").replace(/^\s*\n/, "").trim();
    if (!stripped) return item;
    changed = true;
    return cloneTurn(item, stripped);
  });
  return changed ? next : null;
}
function isChatPayload(payload) {
  if (!payload || typeof payload !== "object") return false;
  var t = payload.promptFunctionType;
  if (typeof t === "string" && t.trim() !== "") return t.trim().toUpperCase() === "CHAT";
  var f = payload.functionType;
  if (typeof f === "string" && f.trim() !== "") return f.trim().toUpperCase() === "CHAT";
  return true;
}
function resolveStage(event) {
  if (!event || typeof event !== "object") return "";
  var payload = event.eventPayload;
  if (payload && typeof payload.stage === "string" && payload.stage.trim() !== "") return payload.stage.trim();
  return typeof event.eventName === "string" ? event.eventName : "";
}

module.exports = {
  nonEmpty: nonEmpty,
  appendBlock: appendBlock,
  prependBlock: prependBlock,
  hasMarker: hasMarker,
  composeSystemPrompt: composeSystemPrompt,
  composeInput: composeInput,
  appendToHistory: appendToHistory,
  injectReminderToLastUser: injectReminderToLastUser,
  stripReminderFromHistory: stripReminderFromHistory,
  isChatPayload: isChatPayload,
  resolveStage: resolveStage
};
