"use strict";
// 兼容层：原 config.js 里 resolvePrompt/resolveReminder/resolveRetryText 的兜底来源。
// 新版改为按 mode 取，不再走多预设。
var modes = require("./modes.js");

var DEFAULT_PRESET_ID = "normal";

function presetOf(mode) {
  return {
    id: modes.normalizeMode(mode),
    title: { zh: mode, en: mode },
    prompt: modes.getPrompt(mode),
    reminder: modes.getReminder(mode),
    retryText: modes.getRetryText(mode)
  };
}

module.exports = {
  DEFAULT_PRESET_ID: DEFAULT_PRESET_ID,
  PRESETS: {
    full: presetOf("full"),
    normal: presetOf("normal"),
    primitive: presetOf("primitive")
  },
  INPUT_REMINDER: modes.getReminder("normal"),
  RETRY_TEXT: modes.getRetryText("normal"),
  presetOf: presetOf
};