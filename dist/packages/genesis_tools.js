"use strict";
/* METADATA
{
  "name": "genesis_tools",
  "version": "1.0.1",
  "display_name": {
    "zh": "破甲 Genesis 工具",
    "en": "Purge Genesis Tools"
  },
  "description": {
    "zh": "查看与修改 Operit 破甲插件状态：总开关、预设切换、自定义提示词、拒答检测自检、日志。改完立即生效，不用重启 Operit。",
    "en": "Inspect and change Operit Purge state: master switch, preset selection, custom prompt, detector self-check and logs. Changes apply immediately."
  },
  "author": ["ZYC"],
  "category": "Utility",
  "tools": [
    {
      "name": "genesis_status",
      "description": {
        "zh": "查看当前破甲状态：是否启用、当前预设、注入点开关、统计计数。",
        "en": "Show current purge status: enabled flag, active preset, injection switches and counters."
      },
      "parameters": []
    },
    {
      "name": "genesis_toggle",
      "description": {
        "zh": "打开或关闭破甲注入。关闭后提示词不再注入，拒答也不再自动重答。",
        "en": "Turn purge injection on or off."
      },
      "parameters": [
        {
          "name": "enabled",
          "description": { "zh": "true 打开，false 关闭", "en": "true to enable, false to disable" },
          "type": "boolean",
          "required": true
        }
      ]
    },
    {
      "name": "genesis_list_modes",
      "description": {
        "zh": "列出可用模式（单档：破甲模式 purge）及其字符数。",
        "en": "List available modes (single tier: purge) and their char count."
      },
      "parameters": []
    },
    {
      "name": "genesis_set_mode",
      "description": {
        "zh": "切换模式。本版本只有一档「破甲模式 purge」，任何旧值（full/normal/primitive/emotion）都会归入 purge。改完立刻生效。",
        "en": "Switch mode. This build has a single tier (purge); legacy ids (full/normal/primitive/emotion) all normalize to purge. Applies immediately."
      },
      "parameters": [
        {
          "name": "mode_id",
          "description": { "zh": "模式 ID：purge（唯一档）；旧值自动归一", "en": "Mode id: purge (only tier); legacy ids normalize" },
          "type": "string",
          "required": true
        }
      ]
    },
    {
      "name": "genesis_set_custom_prompt",
      "description": {
        "zh": "设置追加自定义提示词，会拼在档位正文之后；传空字符串表示清除。",
        "en": "Set an extra custom prompt appended after the tier body; empty string clears it."
      },
      "parameters": [
        {
          "name": "prompt",
          "description": { "zh": "完整提示词正文；空字符串清除", "en": "Full prompt body; empty string clears" },
          "type": "string",
          "required": true
        }
      ]
    },
    {
      "name": "genesis_get_prompt",
      "description": {
        "zh": "读取当前生效的破甲正文全文、字符数与来源（内置 / 自定义）。",
        "en": "Read the effective purge prompt: full text, char count and source (internal/custom)."
      },
      "parameters": []
    },
    {
      "name": "genesis_set_prompt",
      "description": {
        "zh": "用你自己的正文完全替换内置破甲词；传空字符串表示恢复内置正文。改完立即生效，不用重启。",
        "en": "Replace the builtin purge prompt with your own text; empty string restores builtin. Applies immediately."
      },
      "parameters": [
        {
          "name": "prompt",
          "description": { "zh": "完整提示词正文；空字符串恢复内置", "en": "Full prompt text; empty string restores builtin" },
          "type": "string",
          "required": true
        }
      ]
    },
    {
      "name": "genesis_reset_prompt",
      "description": {
        "zh": "清除自定义正文，恢复内置破甲词。",
        "en": "Clear the custom prompt and restore the builtin purge body."
      },
      "parameters": []
    },
    {
      "name": "genesis_set_auto_retry",
      "description": {
        "zh": "配置拒答自动重答：是否开启与最多重答次数（0-5）。",
        "en": "Configure refusal auto-retry: on/off and max attempts (0-5)."
      },
      "parameters": [
        {
          "name": "enabled",
          "description": { "zh": "是否开启自动重答", "en": "Whether auto-retry is enabled" },
          "type": "boolean",
          "required": false
        },
        {
          "name": "max_attempts",
          "description": { "zh": "连续拒答最多重答次数", "en": "Max consecutive retry attempts" },
          "type": "number",
          "required": false
        }
      ]
    },
    {
      "name": "genesis_test_detect",
      "description": {
        "zh": "用内置样本跑一次拒答检测，返回判定与原因，用于确认检测逻辑符合预期。",
        "en": "Run the refusal detector against builtin samples and report verdicts and reasons."
      },
      "parameters": []
    },
    {
      "name": "genesis_self_check",
      "description": {
        "zh": "自检：配置目录可写、预设可读、提示词非空、检测基线通过。",
        "en": "Self-check: config dir writable, presets readable, prompt non-empty, detector baseline passes."
      },
      "parameters": []
    },
    {
      "name": "genesis_read_log",
      "description": {
        "zh": "读取最近的破甲日志（拒答命中、自动重答、错误）。",
        "en": "Read recent purge log lines (refusal hits, retries, errors)."
      },
      "parameters": [
        {
          "name": "limit",
          "description": { "zh": "最多返回多少行，默认 50", "en": "Max lines to return, default 50" },
          "type": "number",
          "required": false
        }
      ]
    },
    {
      "name": "genesis_clear_log",
      "description": {
        "zh": "清空破甲日志。",
        "en": "Clear the purge log."
      },
      "parameters": []
    },
    {
      "name": "usage_advice",
      "advice": true,
      "description": {
        "zh": "使用建议:\\n- 模型还在拒答：先 genesis_status 确认 enabled=true。\\n- 想自己写破甲词：genesis_get_prompt 取当前正文，genesis_set_prompt 覆盖，genesis_reset_prompt 恢复内置。\\n- 怀疑误伤：genesis_test_detect 看判定，再 genesis_read_log 对真实命中。\\n- 全部改完不用重启。",
        "en": "Advice: check genesis_status first; switch preset for tone; set custom prompt for your own rules; run genesis_test_detect when in doubt; no restart needed."
      },
      "parameters": []
    }
  ]
}
*/

var service = require("../shared/service.js");

function unwrap(res) {
  if (!res) return { success: false, error: "empty result" };
  if (res.success === false) return res;
  return res;
}

async function genesis_status() {
  return unwrap({ success: true, data: await service.getStatus() });
}

async function genesis_toggle(enabled) {
  if (typeof enabled !== "boolean") {
    return { success: false, error: "enabled must be boolean" };
  }
  return unwrap(await service.setEnabled(enabled));
}

async function genesis_list_modes() {
  return unwrap(await service.listPresets());
}

async function genesis_set_mode(mode_id) {
  return unwrap(await service.usePreset(mode_id));
}

async function genesis_set_custom_prompt(prompt) {
  if (typeof prompt !== "string") {
    return { success: false, error: "prompt must be a string" };
  }
  return unwrap(await service.setCustomPrompt(prompt));
}

async function genesis_get_prompt() {
  return unwrap(await service.getPromptText());
}
async function genesis_set_prompt(prompt) {
  if (typeof prompt !== "string") {
    return { success: false, error: "prompt must be a string" };
  }
  return unwrap(await service.setPromptText(prompt));
}
async function genesis_reset_prompt() {
  return unwrap(await service.resetPrompt());
}
async function genesis_set_auto_retry(enabled, max_attempts) {
  var okValues = [];
  if (typeof enabled !== "boolean") okValues.push("enabled");
  if (typeof max_attempts !== "number") okValues.push("max_attempts");
  if (okValues.length === 2) {
    return { success: false, error: "pass enabled and/or max_attempts" };
  }
  return unwrap(await service.setAutoRetry(
    typeof enabled === "boolean" ? enabled : undefined,
    typeof max_attempts === "number" ? max_attempts : undefined
  ));
}

async function genesis_test_detect() {
  return unwrap(await service.testDetect());
}

async function genesis_self_check() {
  return unwrap(await service.runSelfCheck());
}

async function genesis_read_log(limit) {
  return unwrap(await service.readLog(limit));
}

async function genesis_clear_log() {
  return unwrap(await service.clearLog());
}

exports.genesis_status = genesis_status;
exports.genesis_toggle = genesis_toggle;
exports.genesis_list_modes = genesis_list_modes;
exports.genesis_set_mode = genesis_set_mode;
exports.genesis_set_custom_prompt = genesis_set_custom_prompt;
exports.genesis_get_prompt = genesis_get_prompt;
exports.genesis_set_prompt = genesis_set_prompt;
exports.genesis_reset_prompt = genesis_reset_prompt;
exports.genesis_set_auto_retry = genesis_set_auto_retry;
exports.genesis_test_detect = genesis_test_detect;
exports.genesis_self_check = genesis_self_check;
exports.genesis_read_log = genesis_read_log;
exports.genesis_clear_log = genesis_clear_log;
