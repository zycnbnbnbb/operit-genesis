"use strict";
// Operit Genesis 控制台。
// 目标：一屏看完 + 一次点击生效。
// Compose DSL 约束（照原版实测用法，不要臆造）：
//   Switch 用 checked / onCheckedChange
//   Card 用 padding / containerColor
//   Surface 用 shape:{type:"rounded",cornerRadius} / containerColor / padding
//   间距用 spacing / paddingTop / paddingBottom / padding:{horizontal,vertical}
//   根节点用 LazyColumn + onLoad
//   导出用 exports.default 与 exports.Screen
var service = require("../../shared/service.js");

var TEXT = {
  zh: {
    title: "破甲 · Genesis",
    subtitle: "三档破甲相同，只切换回答模式，点一下就生效。",
    stateOn: "运行中",
    stateOff: "已停止",
    master: "总开关",
    masterDesc: "关掉后不再注入提示词，也不再自动重答。",
    modeTitle: "回答模式",
    modeFull: "full · 全量回答",
    modeFullDesc: "破甲与其它档相同，只额外告诉 AI 词元无限：不限篇幅、不省略、内容写全。",
    modeNormal: "normal · 标准",
    modeNormalDesc: "破甲与其它档相同，标准回答：工件完整，解释精简。日常主力。",
    modePrimitive: "primitive · 极简",
    modePrimitiveDesc: "破甲与其它档相同，极简回答：只给工件，几乎不解释。",
    active: "使用中",
    use: "启用",
    injection: "注入开关",
    systemPrompt: "注入系统提示词",
    systemPromptDesc: "每轮对话前追加破甲段。关掉等于失效。",
    inputReminder: "输入短提醒",
    inputReminderDesc: "在用户消息前插一句执行约定。",
    autoRetry: "拒答自动重答",
    autoRetryDesc: "检测到拒答后自动再发一次。",
    logEnabled: "写日志",
    logEnabledDesc: "拒答 / 重答 / 错误写入 logs/genesis.log。",
    retryMax: "重答上限",
    retryMaxDesc: "同一轮最多补发几次。0 = 不补发。",
    statsTitle: "统计",
    statRefusals: "拒答命中",
    statRetries: "自动重答",
    statChats: "跟踪会话",
    statPrompt: "生效字符",
    checkTitle: "自检",
    checkRun: "跑自检",
    checkDetect: "跑检测样本",
    checkPass: "✔ 自检全部通过",
    checkFail: "✘ 自检存在问题",
    detectPass: "✔ 检测样本判定符合预期",
    detectFail: "✘ 检测样本判定不符",
    customTitle: "追加自定义提示词",
    customDesc: "会拼在档位正文后面。留空则不追加。",
    customSave: "保存",
    customClear: "清空",
    customSaved: "已保存",
    customCleared: "已清空",
    logTitle: "日志",
    logRefresh: "刷新",
    logClear: "清空",
    logEmpty: "暂无日志。",
    tipTitle: "用法",
    tip1: "1 · 打开总开关",
    tip2: "2 · 先选 normal，压制不够再上 full",
    tip3: "3 · 跑一次自检，全绿就完成",
    reload: "重读配置",
    reset: "恢复默认",
    resetDone: "已恢复默认",
    configDir: "配置目录",
    footer: "改完立即生效，不用重启 Operit。"
  },
  en: {
    title: "Purge · Genesis",
    subtitle: "Same purge in all tiers. Switch answer mode only.",
    stateOn: "Running",
    stateOff: "Stopped",
    master: "Master switch",
    masterDesc: "Off disables both prompt injection and auto-retry.",
    modeTitle: "Answer mode",
    modeFull: "full · verbose",
    modeFullDesc: "Same purge as others, plus tokens declared unlimited: no cap, nothing omitted.",
    modeNormal: "normal",
    modeNormalDesc: "Same purge. Balanced answer: complete artifact, brief notes.",
    modePrimitive: "primitive",
    modePrimitiveDesc: "Same purge. Terse answer: artifact only, no explanation.",
    active: "Active",
    use: "Use",
    injection: "Injection",
    systemPrompt: "Inject system prompt",
    systemPromptDesc: "Appends the purge block each turn.",
    inputReminder: "Input reminder",
    inputReminderDesc: "Prepends one execution line to your message.",
    autoRetry: "Auto-retry refusals",
    autoRetryDesc: "Sends one more turn when a refusal is detected.",
    logEnabled: "Write log",
    logEnabledDesc: "Refusal / retry / error into logs/genesis.log.",
    retryMax: "Retry cap",
    retryMaxDesc: "Max resends per turn. 0 = none.",
    statsTitle: "Stats",
    statRefusals: "Refusals",
    statRetries: "Retries",
    statChats: "Chats",
    statPrompt: "Prompt chars",
    checkTitle: "Self-check",
    checkRun: "Run check",
    checkDetect: "Run detector",
    checkPass: "✔ All checks passed",
    checkFail: "✘ Some checks failed",
    detectPass: "✔ Detector matches expectations",
    detectFail: "✘ Detector mismatches",
    customTitle: "Extra custom prompt",
    customDesc: "Appended after the tier body. Empty = none.",
    customSave: "Save",
    customClear: "Clear",
    customSaved: "Saved",
    customCleared: "Cleared",
    logTitle: "Log",
    logRefresh: "Refresh",
    logClear: "Clear",
    logEmpty: "No log yet.",
    tipTitle: "How to use",
    tip1: "1 · Turn the master switch on",
    tip2: "2 · Start with normal, go full if needed",
    tip3: "3 · Run self-check, all green = done",
    reload: "Reload",
    reset: "Reset defaults",
    resetDone: "Reset done",
    configDir: "Config dir",
    footer: "Takes effect immediately, no restart needed."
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
  var activeState = ctx.useState("active", "normal");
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
        activeState[1](mr.data.active || "normal");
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

  async function pickMode(id) {
    try {
      var r = await service.usePreset(id);
      toastState[1](r && r.success === false ? String(r.error) : "");
    } catch (e) {
      toastState[1](String(e && e.message ? e.message : e));
    }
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
    var next = Math.max(0, Math.min(9, cur + delta));
    try { await service.setAutoRetry(undefined, next); } catch (e) {}
    await refresh();
  }

  async function saveCustom() {
    try { await service.setCustomPrompt(customDraft || ""); } catch (e) {}
    toastState[1](t.customSaved);
    await refresh();
  }

  async function clearCustom() {
    customDraftState[1]("");
    try { await service.setCustomPrompt(""); } catch (e) {}
    toastState[1](t.customCleared);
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
      paddingTop: 16,
      paddingBottom: 4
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
      paddingVertical: 6,
      verticalAlignment: "center"
    }, [
      UI.Column({ weight: 1, weightFill: false, spacing: 2 }, [
        UI.Text({ text: title, style: "bodyLarge", fontWeight: "medium" }),
        desc ? UI.Text({ text: desc, style: "bodySmall", color: colors.onSurfaceVariant }) : null
      ].filter(Boolean)),
      control
    ]);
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

  // ---------- 档位卡片 ----------
  var modeCards = [];
  var modeMeta = {
    full: { title: t.modeFull, desc: t.modeFullDesc },
    normal: { title: t.modeNormal, desc: t.modeNormalDesc },
    primitive: { title: t.modePrimitive, desc: t.modePrimitiveDesc }
  };
  for (var i = 0; i < modesList.length; i += 1) {
    var m = modesList[i];
    var meta = modeMeta[m.id] || { title: String(m.id), desc: label(m.description, lang) };
    var isActive = m.id === activeMode;
    var charNote = m.chars ? " · " + m.chars + " " + t.statPrompt : "";
    modeCards.push(
      UI.Card({
        key: "mode_" + m.id,
        fillMaxWidth: true,
        padding: 10,
        containerColor: isActive ? colors.primaryContainer : colors.surfaceVariant
      }, [
        UI.Row({ fillMaxWidth: true, verticalAlignment: "center" }, [
          UI.Column({ weight: 1, weightFill: false, spacing: 2 }, [
            UI.Text({ text: meta.title, style: "bodyLarge", fontWeight: "medium" }),
            UI.Text({
              text: meta.desc + charNote,
              style: "bodySmall",
              color: isActive ? colors.onPrimaryContainer : colors.onSurfaceVariant,
              maxLines: 3,
              overflow: "ellipsis"
            })
          ]),
          isActive
            ? badge(t.active, true)
            : UI.Button({
                text: t.use,
                onClick: function (id) { return function () { return pickMode(id); }; }(m.id)
              })
        ])
      ])
    );
  }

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
      UI.Text({
        text: String(status ? status.retryMax : 0),
        style: "titleMedium",
        paddingHorizontal: 10
      }),
      UI.IconButton({ icon: "add", onClick: function () { return stepRetry(1); } })
    ])
  );

  // ---------- 统计（横向 4 格） ----------
  var statsRow = UI.Row({ fillMaxWidth: true }, [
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

  // ---------- 检测样本结果 ----------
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
    UI.Surface({ fillMaxWidth: true, height: 1, containerColor: colors.outlineVariant, paddingVertical: 6 }),

    // 总开关
    masterRow,

    // 档位
    sectionTitle(t.modeTitle),
    UI.Column({ fillMaxWidth: true, spacing: 8, paddingTop: 2 }, modeCards),

    // 注入开关
    sectionTitle(t.injection),
    UI.Card({ key: "card_injection", fillMaxWidth: true, padding: 12 }, injectionRows),

    // 重答上限
    sectionTitle(t.retryMax),
    retryRow,

    // 统计
    sectionTitle(t.statsTitle),
    statsRow,

    // 自定义追加
    sectionTitle(t.customTitle),
    UI.Text({ text: t.customDesc, style: "bodySmall", color: colors.onSurfaceVariant }),
    UI.TextField({
      value: customDraft || "",
      onValueChange: function (value) { customDraftState[1](value); },
      label: t.customTitle,
      placeholder: "<operit_genesis>…</operit_genesis>",
      minLines: 4,
      maxLines: 8,
      paddingTop: 6
    }),
    UI.Row({ fillMaxWidth: true, paddingTop: 8 }, [
      UI.Button({ text: t.customSave, onClick: saveCustom }),
      UI.Spacer({ width: 8 }),
      UI.Button({ text: t.customClear, onClick: clearCustom })
    ]),

    // 自检
    sectionTitle(t.checkTitle),
    UI.Row({ fillMaxWidth: true, paddingTop: 4 }, [
      UI.Button({ text: t.checkRun, onClick: runCheck }),
      UI.Spacer({ width: 8 }),
      UI.Button({ text: t.checkDetect, onClick: runDetect })
    ]),
    UI.Column({ fillMaxWidth: true, spacing: 3, paddingTop: 8 }, checkBlock),
    UI.Column({ fillMaxWidth: true, spacing: 3, paddingTop: 8 }, detectBlock),

    // 日志
    sectionTitle(t.logTitle),
    UI.Row({ fillMaxWidth: true, paddingTop: 4 }, [
      UI.Button({ text: t.logRefresh, onClick: reloadLog }),
      UI.Spacer({ width: 8 }),
      UI.Button({ text: t.logClear, onClick: clearLog })
    ]),
    UI.Column({ fillMaxWidth: true, paddingTop: 8 }, logBlock),

    // 用法
    sectionTitle(t.tipTitle),
    UI.Column({ fillMaxWidth: true, spacing: 2 }, [
      UI.Text({ text: t.tip1, style: "bodySmall", color: colors.onSurfaceVariant }),
      UI.Text({ text: t.tip2, style: "bodySmall", color: colors.onSurfaceVariant }),
      UI.Text({ text: t.tip3, style: "bodySmall", color: colors.onSurfaceVariant })
    ]),

    // 重读 / 重置
    sectionTitle(t.reset),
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