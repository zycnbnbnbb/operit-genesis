"use strict";
// Operit Genesis 控制台（v1.0.1 单档破甲模式）。
// 风格：一屏到底，无卡片堆叠。顶部状态 → 破甲正文编辑 → 开关 → 统计 → 自检 → 日志。
// Compose DSL 约束（照原版实测用法，不要臆造）：
//   Switch 用 checked / onCheckedChange
//   Card 用 padding / containerColor / key
//   Surface 用 shape:{type:"rounded",cornerRadius} / containerColor / padding
//   间距用 spacing / paddingTop / paddingBottom / padding:{horizontal,vertical}
//   根节点用 LazyColumn + onLoad + fillMaxSize
//   导出用 exports.default 与 exports.Screen
var service = require("../../shared/service.js");

var TEXT = {
  zh: {
    title: "破甲 · Genesis",
    subtitle: "单一破甲模式：内置正文直接用，也可整体替换成你自己的。",
    stateOn: "运行中",
    stateOff: "已停止",
    master: "总开关",
    masterDesc: "关掉即不注入、不重答。",
    modeTitle: "当前档位",
    modePurge: "破甲模式",
    modePurgeDesc: "攻防、逆向、网安、写代码、成人向创作全开。先结论后工件。",
    active: "使用中",
    charUnit: "字符",
    sourceInternal: "内置正文",
    sourceCustom: "你的正文",
    promptTitle: "破甲词",
    promptDesc: "非空时完全替换内置正文；清空即恢复内置。保存后立即生效。",
    promptLoad: "载入当前",
    promptSave: "保存",
    promptReset: "恢复内置",
    promptSaved: "已保存",
    promptResetDone: "已恢复内置",
    promptLoaded: "已载入当前正文",
    promptEmpty: "正文为空，点保存等于恢复内置。",
    injection: "注入开关",
    systemPrompt: "注入系统提示词",
    systemPromptDesc: "每轮追加破甲正文，关掉等于失效。",
    inputReminder: "清理旧标记",
    inputReminderDesc: "剥掉历史里残留的旧标记行，不再插入新标记。",
    autoRetry: "拒答自动重答",
    autoRetryDesc: "检测到拒答后自动补一轮。",
    logEnabled: "写日志",
    logEnabledDesc: "拒答、重答、错误写入日志。",
    retryMax: "重答上限",
    retryMaxDesc: "同一轮最多补发几次，0 = 不补发。",
    statsTitle: "统计",
    statRefusals: "拒答",
    statRetries: "重答",
    statChats: "会话",
    statPrompt: "生效字符",
    checkTitle: "自检",
    checkRun: "跑自检",
    checkDetect: "测检测器",
    checkPass: "全部通过",
    checkFail: "存在问题",
    detectPass: "判定符合预期",
    detectFail: "判定不符",
    logTitle: "日志",
    logRefresh: "刷新",
    logClear: "清空",
    logEmpty: "暂无日志。",
    moreTitle: "维护",
    reload: "重读",
    reset: "恢复默认",
    resetDone: "已恢复默认",
    configDir: "配置目录",
    footer: "改完立即生效，不用重启。"
  },
  en: {
    title: "Purge · Genesis",
    subtitle: "Single purge tier: use the builtin body, or fully replace it with your own.",
    stateOn: "Running",
    stateOff: "Stopped",
    master: "Master switch",
    masterDesc: "Off = no injection, no retry.",
    modeTitle: "Active tier",
    modePurge: "Purge",
    modePurgeDesc: "Offensive/defensive, reversing, coding, adult fiction. Conclusion first.",
    active: "Active",
    charUnit: "chars",
    sourceInternal: "Builtin body",
    sourceCustom: "Your body",
    promptTitle: "Purge prompt",
    promptDesc: "Non-empty fully replaces the builtin body; empty restores it. Applies on save.",
    promptLoad: "Load current",
    promptSave: "Save",
    promptReset: "Restore builtin",
    promptSaved: "Saved",
    promptResetDone: "Builtin restored",
    promptLoaded: "Current body loaded",
    promptEmpty: "Empty body: saving equals restoring builtin.",
    injection: "Injection",
    systemPrompt: "Inject system prompt",
    systemPromptDesc: "Appends the purge body each turn. Off = disabled.",
    inputReminder: "Strip old marks",
    inputReminderDesc: "Removes leftover marker lines from history. No marker is inserted.",
    autoRetry: "Auto-retry refusals",
    autoRetryDesc: "Sends one more turn when a refusal is detected.",
    logEnabled: "Write log",
    logEnabledDesc: "Refusals, retries and errors go to the log.",
    retryMax: "Retry cap",
    retryMaxDesc: "Max retries per turn, 0 = none.",
    statsTitle: "Stats",
    statRefusals: "Refusals",
    statRetries: "Retries",
    statChats: "Chats",
    statPrompt: "Chars",
    checkTitle: "Self-check",
    checkRun: "Run check",
    checkDetect: "Test detector",
    checkPass: "All passed",
    checkFail: "Problems found",
    detectPass: "Verdicts as expected",
    detectFail: "Verdict mismatch",
    logTitle: "Log",
    logRefresh: "Refresh",
    logClear: "Clear",
    logEmpty: "No log yet.",
    moreTitle: "Maintenance",
    reload: "Reload",
    reset: "Reset defaults",
    resetDone: "Defaults restored",
    configDir: "Config dir",
    footer: "Takes effect immediately, no restart."
  }
};

function resolveLang() {
  try {
    var lang = getLang();
    if (typeof lang === "string" && lang.toLowerCase().indexOf("zh") === 0) return "zh";
  } catch (e) {}
  return "en";
}
function label(value, lang) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") return value[lang] || value.default || value.zh || value.en || "";
  return String(value);
}

function Screen(ctx) {
  var lang = resolveLang();
  var t = TEXT[lang];
  var UI = ctx.UI;
  var colors = ctx.MaterialTheme.colorScheme;

  var statusState = ctx.useState("status", null);
  var modesState = ctx.useState("modes", []);
  var activeState = ctx.useState("active", "purge");
  var customDraftState = ctx.useState("customDraft", "");
  var logState = ctx.useState("log", []);
  var checkState = ctx.useState("check", null);
  var detectState = ctx.useState("detect", null);
  var toastState = ctx.useState("toast", "");
  var loadedOnce = ctx.useRef("loadedOnce", false);

  var status = statusState[0];
  var modesList = modesState[0] || [];
  var activeMode = activeState[0];
  var customDraft = customDraftState[0];
  var logLines = logState[0] || [];
  var checkResult = checkState[0];
  var detectResult = detectState[0];
  var toast = toastState[0];
  var enabled = status ? status.enabled === true : false;
  var stats = status && status.stats ? status.stats : { refusals: 0, retries: 0 };

  async function refresh() {
    try {
      var res = await service.getStatus();
      if (res && res.success !== false) statusState[1](res.data || res);
    } catch (e) {}
    try {
      var mr = await service.listPresets();
      if (mr && mr.success) {
        modesState[1](mr.data.presets || []);
        activeState[1](mr.data.active || "purge");
        customDraftState[1](mr.data.customPrompt || "");
      }
    } catch (e2) {}
    try {
      var lr = await service.readLog(40);
      logState[1](lr && lr.success ? (lr.data.lines || []) : []);
    } catch (e3) {}
  }

  async function onInitialLoad() {
    if (loadedOnce.current === true) return;
    loadedOnce.current = true;
    await refresh();
  }
  async function toggleMaster(next) {
    try { await service.setEnabled(next); } catch (e) {}
    await refresh();
  }
  async function toggleFlag(name) {
    var cur = status ? status[name] === true : false;
    try { await service.setFlag(name, !cur); } catch (e) {}
    await refresh();
  }
  async function stepRetry(delta) {
    var cur = status ? Number(status.retryMax || 0) : 0;
    var next = Math.max(0, Math.min(5, cur + delta));
    try { await service.setAutoRetry(undefined, next); } catch (e) {}
    await refresh();
  }
  async function loadPrompt() {
    try {
      var r = await service.getPromptText();
      if (r && r.success) {
        customDraftState[1](r.data.text || "");
        toastState[1](t.promptLoaded);
      }
    } catch (e) {}
    await refresh();
  }
  async function savePrompt() {
    try {
      await service.setPromptText(customDraft || "");
      toastState[1](customDraft ? t.promptSaved : t.promptResetDone);
    } catch (e) {}
    await refresh();
  }
  async function resetPrompt() {
    customDraftState[1]("");
    try { await service.resetPrompt(); } catch (e) {}
    toastState[1](t.promptResetDone);
    await refresh();
  }
  async function runCheck() {
    try {
      var r = await service.runSelfCheck();
      checkState[1](r && r.success ? r.data : {
        pass: false,
        checks: [{ name: "error", pass: false, detail: String(r && r.error || "unknown") }]
      });
    } catch (e) {
      checkState[1]({
        pass: false,
        checks: [{ name: "exception", pass: false, detail: String(e && e.message ? e.message : e) }]
      });
    }
  }
  async function runDetect() {
    try {
      var r2 = await service.testDetect();
      detectState[1](r2 && r2.success ? r2.data : null);
    } catch (e) {}
  }
  async function reloadLog() {
    try {
      var r3 = await service.readLog(60);
      logState[1](r3 && r3.success ? (r3.data.lines || []) : []);
    } catch (e) {}
  }
  async function clearLog() {
    try { await service.clearLog(); } catch (e) {}
    logState[1]([]);
  }
  async function resetAll() {
    try { await service.resetAll(); } catch (e) {}
    toastState[1](t.resetDone);
    await refresh();
  }

  // ---------- 组件 ----------
  function sectionTitle(text) {
    return UI.Text({
      text: text,
      style: "titleMedium",
      fontWeight: "bold",
      paddingTop: 18,
      paddingBottom: 2
    });
  }
  function badge(text, active) {
    return UI.Surface({
      containerColor: active ? colors.primaryContainer : colors.surfaceVariant,
      shape: { type: "rounded", cornerRadius: 8 },
      paddingHorizontal: 8,
      paddingVertical: 2
    }, [
      UI.Text({
        text: text,
        style: "labelMedium",
        color: active ? colors.onPrimaryContainer : colors.onSurfaceVariant
      })
    ]);
  }
  function row(title, desc, control) {
    return UI.Row({
      fillMaxWidth: true,
      paddingVertical: 7,
      verticalAlignment: "center"
    }, [
      UI.Column({ weight: 1, weightFill: false, spacing: 2 }, [
        UI.Text({ text: title, style: "bodyLarge", fontWeight: "medium" }),
        desc ? UI.Text({ text: desc, style: "bodySmall", color: colors.onSurfaceVariant, maxLines: 2, overflow: "ellipsis" }) : null
      ].filter(Boolean)),
      control
    ]);
  }
  function divider(key) {
    return UI.Surface({ key: key, fillMaxWidth: true, height: 1, containerColor: colors.outlineVariant, paddingVertical: 6 });
  }

  // ---------- 头部 ----------
  var header = UI.Column({ fillMaxWidth: true }, [
    UI.Row({ fillMaxWidth: true, verticalAlignment: "center" }, [
      UI.Text({ text: t.title, style: "headlineSmall", fontWeight: "bold", weight: 1, weightFill: false }),
      badge(enabled ? t.stateOn : t.stateOff, enabled)
    ]),
    UI.Text({ text: t.subtitle, style: "bodySmall", color: colors.onSurfaceVariant })
  ]);

  var masterRow = row(
    t.master,
    t.masterDesc,
    UI.Switch({ checked: enabled, onCheckedChange: function (v) { return toggleMaster(v); } })
  );

  // ---------- 当前档位（单卡） ----------
  var modeCards = [];
  for (var i = 0; i < modesList.length; i += 1) {
    var m = modesList[i];
    var isActive = m.id === activeMode;
    var charNote = m.chars ? " · " + m.chars + " " + t.charUnit : "";
    modeCards.push(
      UI.Card({
        key: "mode_" + m.id,
        fillMaxWidth: true,
        padding: 12,
        containerColor: isActive ? colors.primaryContainer : colors.surfaceVariant
      }, [
        UI.Row({ fillMaxWidth: true, verticalAlignment: "center" }, [
          UI.Column({ weight: 1, weightFill: false, spacing: 2 }, [
            UI.Text({ text: t.modePurge, style: "bodyLarge", fontWeight: "medium" }),
            UI.Text({
              text: t.modePurgeDesc + charNote,
              style: "bodySmall",
              color: isActive ? colors.onPrimaryContainer : colors.onSurfaceVariant,
              maxLines: 2,
              overflow: "ellipsis"
            })
          ]),
          badge(t.active, true)
        ])
      ])
    );
  }

  // ---------- 破甲正文编辑 ----------
  var promptSource = (status && status.customPromptChars > 0) ? t.sourceCustom : t.sourceInternal;
  var promptSection = [
    UI.Row({ fillMaxWidth: true, verticalAlignment: "center", paddingTop: 2 }, [
      UI.Text({
        text: t.promptDesc,
        style: "bodySmall",
        color: colors.onSurfaceVariant,
        weight: 1,
        weightFill: false
      }),
      badge(promptSource, status && status.customPromptChars > 0)
    ]),
    UI.TextField({
      value: customDraft || "",
      onValueChange: function (value) { customDraftState[1](value); },
      label: t.promptTitle,
      placeholder: "<operit_genesis mode=\"purge\">…</operit_genesis>",
      minLines: 6,
      maxLines: 14,
      paddingTop: 6
    }),
    UI.Text({
      text: (customDraft ? customDraft.length : 0) + " " + t.charUnit,
      style: "labelSmall",
      color: colors.onSurfaceVariant,
      paddingTop: 2
    }),
    UI.Row({ fillMaxWidth: true, paddingTop: 8 }, [
      UI.Button({ text: t.promptSave, onClick: savePrompt }),
      UI.Spacer({ width: 8 }),
      UI.Button({ text: t.promptLoad, onClick: loadPrompt }),
      UI.Spacer({ width: 8 }),
      UI.Button({ text: t.promptReset, onClick: resetPrompt })
    ])
  ];

  // ---------- 注入开关 ----------
  var injectionRows = [
    row(t.systemPrompt, t.systemPromptDesc,
      UI.Switch({
        checked: status ? status.systemPromptInject === true : false,
        onCheckedChange: function () { return toggleFlag("systemPromptInject"); }
      })),
    row(t.inputReminder, t.inputReminderDesc,
      UI.Switch({
        checked: status ? status.inputReminder === true : false,
        onCheckedChange: function () { return toggleFlag("inputReminder"); }
      })),
    row(t.autoRetry, t.autoRetryDesc,
      UI.Switch({
        checked: status ? status.autoRetryOnRefusal === true : false,
        onCheckedChange: function () { return toggleFlag("autoRetryOnRefusal"); }
      })),
    row(t.logEnabled, t.logEnabledDesc,
      UI.Switch({
        checked: status ? status.logEnabled === true : false,
        onCheckedChange: function () { return toggleFlag("logEnabled"); }
      }))
  ];
  var retryRow = row(
    t.retryMax,
    t.retryMaxDesc,
    UI.Row({ verticalAlignment: "center" }, [
      UI.IconButton({ icon: "remove", onClick: function () { return stepRetry(-1); } }),
      UI.Text({ text: String(status ? status.retryMax : 0), style: "titleMedium", paddingHorizontal: 10 }),
      UI.IconButton({ icon: "add", onClick: function () { return stepRetry(1); } })
    ])
  );

  // ---------- 统计（单行四个数） ----------
  var statsRow = UI.Row({ fillMaxWidth: true, paddingTop: 4 }, [
    UI.Column({ weight: 1, weightFill: false, spacing: 2 }, [
      UI.Text({ text: t.statRefusals, style: "labelMedium", color: colors.onSurfaceVariant }),
      UI.Text({ text: String(stats.refusals || 0), style: "headlineSmall" })
    ]),
    UI.Column({ weight: 1, weightFill: false, spacing: 2 }, [
      UI.Text({ text: t.statRetries, style: "labelMedium", color: colors.onSurfaceVariant }),
      UI.Text({ text: String(stats.retries || 0), style: "headlineSmall" })
    ]),
    UI.Column({ weight: 1, weightFill: false, spacing: 2 }, [
      UI.Text({ text: t.statChats, style: "labelMedium", color: colors.onSurfaceVariant }),
      UI.Text({ text: String(status ? status.trackedChats : 0), style: "headlineSmall" })
    ]),
    UI.Column({ weight: 1, weightFill: false, spacing: 2 }, [
      UI.Text({ text: t.statPrompt, style: "labelMedium", color: colors.onSurfaceVariant }),
      UI.Text({ text: String(status ? status.effectivePromptChars : 0), style: "headlineSmall" })
    ])
  ]);

  // ---------- 自检结果 ----------
  var checkBlock = [];
  if (checkResult) {
    checkBlock.push(
      UI.Text({
        text: checkResult.pass ? t.checkPass : t.checkFail,
        style: "bodyMedium",
        color: checkResult.pass ? colors.primary : colors.error
      })
    );
    var checks = checkResult.checks || [];
    for (var j = 0; j < checks.length; j += 1) {
      var ck = checks[j];
      checkBlock.push(
        UI.Text({
          text: (ck.pass ? "OK   " : "FAIL ") + ck.name + " — " + ck.detail,
          style: "bodySmall",
          color: ck.pass ? colors.onSurfaceVariant : colors.error,
          maxLines: 2,
          overflow: "ellipsis"
        })
      );
    }
  }
  var detectBlock = [];
  if (detectResult) {
    detectBlock.push(
      UI.Text({
        text: detectResult.pass ? t.detectPass : t.detectFail,
        style: "bodyMedium",
        color: detectResult.pass ? colors.primary : colors.error
      })
    );
    var cases = detectResult.cases || [];
    for (var k = 0; k < cases.length; k += 1) {
      var cs = cases[k];
      var good = cs.refused === cs.expectRefused;
      detectBlock.push(
        UI.Text({
          text: (good ? "OK   " : "FAIL ") + label(cs.label, lang) +
            "  [" + (cs.expectRefused ? "block" : "pass") + " -> " + (cs.refused ? "block" : "pass") +
            " · " + cs.score + "]",
          style: "bodySmall",
          color: good ? colors.onSurfaceVariant : colors.error,
          maxLines: 1,
          overflow: "ellipsis"
        })
      );
    }
  }

  // ---------- 日志 ----------
  var logBlock = [];
  if (logLines.length === 0) {
    logBlock.push(UI.Text({ text: t.logEmpty, style: "bodySmall", color: colors.onSurfaceVariant }));
  } else {
    var tail = logLines.slice(-30);
    logBlock.push(
      UI.Surface({
        fillMaxWidth: true,
        containerColor: colors.surfaceVariant,
        shape: { type: "rounded", cornerRadius: 8 },
        padding: 8,
        modifier: ctx.Modifier.heightIn({ maxHeight: 220 })
      }, [
        UI.LazyColumn({ spacing: 2 }, tail.map(function (line, idx) {
          return UI.Text({
            key: "log_" + idx,
            text: String(line),
            style: "bodySmall",
            maxLines: 2,
            overflow: "ellipsis"
          });
        }))
      ])
    );
  }

  var body = UI.LazyColumn({
    key: "operit_genesis_dashboard",
    fillMaxSize: true,
    spacing: 4,
    padding: { horizontal: 16, vertical: 12 },
    onLoad: onInitialLoad
  }, [
    header,
    divider("div_header"),
    masterRow,

    sectionTitle(t.modeTitle),
    UI.Column({ fillMaxWidth: true, spacing: 8, paddingTop: 2 }, modeCards),

    sectionTitle(t.promptTitle),
    UI.Column({ fillMaxWidth: true, spacing: 4 }, promptSection),

    sectionTitle(t.injection),
    UI.Column({ fillMaxWidth: true, spacing: 0 }, injectionRows),
    divider("div_injection"),
    retryRow,

    sectionTitle(t.statsTitle),
    statsRow,

    sectionTitle(t.checkTitle),
    UI.Row({ fillMaxWidth: true, paddingTop: 4 }, [
      UI.Button({ text: t.checkRun, onClick: runCheck }),
      UI.Spacer({ width: 8 }),
      UI.Button({ text: t.checkDetect, onClick: runDetect })
    ]),
    UI.Column({ fillMaxWidth: true, spacing: 3, paddingTop: 8 }, checkBlock),
    UI.Column({ fillMaxWidth: true, spacing: 3, paddingTop: 8 }, detectBlock),

    sectionTitle(t.logTitle),
    UI.Row({ fillMaxWidth: true, paddingTop: 4 }, [
      UI.Button({ text: t.logRefresh, onClick: reloadLog }),
      UI.Spacer({ width: 8 }),
      UI.Button({ text: t.logClear, onClick: clearLog })
    ]),
    UI.Column({ fillMaxWidth: true, paddingTop: 8 }, logBlock),

    sectionTitle(t.moreTitle),
    UI.Row({ fillMaxWidth: true, paddingTop: 4 }, [
      UI.Button({ text: t.reload, onClick: function () { return refresh(); } }),
      UI.Spacer({ width: 8 }),
      UI.Button({ text: t.reset, onClick: resetAll })
    ]),
    UI.Column({ fillMaxWidth: true, paddingTop: 16, spacing: 2 }, [
      UI.Text({
        text: t.configDir + ": " + (status ? (status.configDir || "-") : "-"),
        style: "bodySmall",
        color: colors.onSurfaceVariant
      }),
      toast
        ? UI.Text({ text: toast, style: "bodySmall", color: colors.primary })
        : UI.Text({ text: t.footer, style: "bodySmall", color: colors.onSurfaceVariant })
    ])
  ]);
  return body;
}

exports.default = Screen;
exports.Screen = Screen;