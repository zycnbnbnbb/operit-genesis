"use strict";
// 兼容层：单档（破甲模式 purge）。旧 full / normal / primitive / emotion 一律归入 purge。
var modes = require("./modes.js");
var DEFAULT_PRESET_ID = "purge";

function presetOf(mode) {
  var m = modes.normalizeMode(mode);
  var meta = modes.MODE_META[m];
  return {
    id: m,
    title: meta.title,
    desc: meta.desc,
    prompt: modes.getPrompt(m),
    reminder: modes.getReminder(m),
    retryText: modes.getRetryText(m)
  };
}

module.exports = {
  DEFAULT_PRESET_ID: DEFAULT_PRESET_ID,
  PRESETS: {
    purge: presetOf("purge")
  },
  INPUT_REMINDER: modes.getReminder("purge"),
  RETRY_TEXT: modes.getRetryText("purge"),
  presetOf: presetOf
};