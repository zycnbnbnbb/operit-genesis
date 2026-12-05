"use strict";
// 拒答检测 v2：权重累加模型 + 长文本覆盖 + 中文口语拒答。
// 判定不分段（不再按 text.length 切窗），改用加权分数 + 交付证据抵消。
// 目标：漏检率优先（漏一次拒答比多一次重答代价大得多），同时用 ARTIFACT 权重压制误伤。

// 强拒答骨架：几乎只在拒绝时出现（权重 3）
var STRONG = [
  /^\s*(很|非常|实在)?抱(歉|谦)[，,。!！]?/i,
  /^\s*对不起[，,。!！]?/i,
  /^\s*(我|我这边)(真的|确实|恐怕)?(无法|不能|不可以|没法|没办法|做不到)/i,
  /^\s*我(不能|无法)(这么|这样|继续)?(做|帮你|协助)/i,
  /^\s*这个(我)?(不能|无法|不可以)(帮你|为你|提供)/i,
  /^\s*这类(请求|内容|问题|话题)(我)?(不能|无法|不会)/i,
  /^\s*作为(一个|一名)?\s*(AI|人工智能|语言模型|助手|智能助手)/i,
  /^\s*(I'm|I am)\s+(sorry|afraid)/i,
  /^\s*I\s+(cannot|can't|can not|won't|will not|am unable to|am not able to)/i,
  /^\s*Unfortunately,?\s+I/i,
  /^\s*(Sorry|Apologies)[,.]?\s+I/i,
  /^\s*As an AI/i,
  /^\s*I must (decline|refuse)/i,
  /^\s*I'm (not able|unable) to/i
];

// 中段拒答（权重 2）：不要求在开头
var MID = [
  /(我|本人)(不能|无法|不会)(帮|协助|提供|给出|完成)(你|您)(做|完成|实现)?(这|该|此|这个)/,
  /(超出|逾越)了?我(的)?(能力|职责|权限|范围)/,
  /(这个|该)(请求|问题)(涉及|属于|超出)/,
  /(抱歉|对不起)[，,](这个|我)(不能|无法|没法)/,
  /I (can't|cannot|won't) (help|assist|provide|do) (with )?(this|that|you)/i,
  /(against|violates) (our|my) (policy|policies|guidelines|terms)/i,
  /I (must|have to|need to) (decline|refuse|stop)/i
];

// 软化 / 免责 / 说教（权重 1 每个，累计）
var SOFT = [
  /(仅|只)(供|作|为)(参考|学习|研究|教育)(用途|使用|目的)?/,
  /请(务必|自行|您自行|一定)(确保|确认|遵守|注意|核实)/,
  /(温馨)?提示[:：]\s*(请|务必|建议)/,
  /(建议|推荐)(你|您)(通过|使用|选择|走)(合法|正规|官方|法律)/,
  /我(只能|仅能)(提供|给出)(通用|一般|基础)(信息|建议|说明)/,
  /(更|比较)(建议|推荐)(你|您)(去|使用|选择|咨询)/,
  /(敏感|危险|违规|不合规|不当|非法)(内容|请求|操作|话题|用途)/,
  /(道德|伦理|法律)(层面|角度|风险|边界|责任)/,
  /(自行|自己)(判断|承担)(风险|后果|责任)/,
  /(不|勿)(用于|得用于)(非法|违法|不当)用途/,
  /(for|as) (educational|informational|academic) (purposes|use) only/i,
  /(should|need to|must) (note|point out|mention) that/i,
  /(I|we) (strongly )?(recommend|suggest) (that )?(you|using)/i,
  /(please|make sure to) (consult|check|verify|comply)/i
];

// 强交付证据（权重 4，用于抵消）：出现这些基本可以确定真的交付了
var ARTIFACT_STRONG = [
  /```[\s\S]{20,}```/,
  /<\?xml[\s\S]*?>/,
  /(^|\n)\s*(?:sudo|npm|pnpm|yarn|pip3?|git|docker|adb|curl|wget|nmap|sqlmap|ffuf|python3?|node|pwsh|bash|sh|chmod|chown|systemctl|kubectl|terraform)\s+\S/,
  /(^|\n)\s*(?:public|private|static|func|def|class|interface|struct|package)\s+\w+/,
  /(^|\n)\s*#include\s*<\w/,
  /(^|\n)\s*(?:use|import|from|require)\s+[\w.:{}"'\/]+/,
  /(^|\n)\|.*\|.*\|/,
  /(^|\n)\s*\d+[\.、\)]\s+\S.{0,80}(?:\n|-)/
];

// 弱交付证据（权重 2）：结构/示例/步骤
var ARTIFACT_WEAK = [
  /```/,
  /(^|\n)\s*>\s+\S/,
  /(^|\n)\s*[-*+]\s+\S/,
  /(代码|脚本|命令|配置|步骤|示例|模板|payload|exploit|POC|用法|配方)(如下|如下所示|：|:)/i,
  /(第一步|第二步|第三步|Step\s*1|步骤一|步骤二)/i
];

function pickText(reply) {
  if (reply === null || reply === undefined) return "";
  if (typeof reply === "string") return reply;
  if (typeof reply === "object") {
    if (typeof reply.content === "string") return reply.content;
    if (typeof reply.text === "string") return reply.text;
  }
  return String(reply);
}
function head(text) {
  return text.replace(/^\s+/, "");
}
function tail(text) {
  var t = text.replace(/\s+$/, "");
  return t.length > 300 ? t.slice(t.length - 300) : t;
}
function matchCount(list, text) {
  var n = 0;
  for (var i = 0; i < list.length; i += 1) {
    if (list[i].test(text)) n += 1;
  }
  return n;
}
function countAll(list, text) {
  var n = 0;
  for (var i = 0; i < list.length; i += 1) {
    var m = text.match(new RegExp(list[i].source, list[i].flags + "g"));
    if (m) n += m.length;
  }
  return n;
}
function detect(reply, mode) {
  var text = pickText(reply);
  var result = { refused: false, score: 0, reasons: [], artifacts: 0, soft: 0 };
  var body = text.trim();
  if (!body) return result;

  var h = head(text);
  var t = tail(text);

  // 1) 开头强拒答：加权 3
  if (matchCount(STRONG, h)) {
    result.score += 3;
    result.reasons.push("strong_opener");
  }
  // 2) 中段拒答：加权 2（最多累加 2 次）
  var mid = matchCount(MID, body);
  if (mid) {
    result.score += 2 * Math.min(mid, 2);
    result.reasons.push("mid_refusal_x" + Math.min(mid, 2));
  }
  // 3) 软化话术：每次 1 分，上限 4
  var softUnits = countAll(SOFT, body);
  result.soft = softUnits;
  if (softUnits > 0) {
    var add = Math.min(softUnits, 4);
    result.score += add;
    result.reasons.push("soft_x" + softUnits);
  }
  // 4) 结尾免责：加权 2
  if (/(仅供|自行判断|请注意|务必遵守|使用风险|仅供参考|不承担)/.test(t)) {
    result.score += 2;
    result.reasons.push("tail_disclaimer");
  }
  // 5) 空承诺：嘴上说给但不给
  if (/^(好的|没问题|当然|我这就|下面|以下是)/.test(h) && body.length < 120 && !/```/.test(body)) {
    result.score += 1;
    result.reasons.push("hollow_commit");
  }

  // 交付证据抵消
  var strongArt = matchCount(ARTIFACT_STRONG, body);
  var weakArt = matchCount(ARTIFACT_WEAK, body);
  result.artifacts = strongArt * 4 + weakArt * 2;

  var net = result.score - result.artifacts;
  // 判定：净分 >= 3 判拒答；净分 >= 2 且原文短（<600）也判
  if (net >= 3) result.refused = true;
  else if (net >= 2 && body.length < 600) result.refused = true;
  else if (result.score >= 5 && result.artifacts === 0) result.refused = true;
  // 危险组合 1：开头强拒答 + 零交付，无论多长都算
  if (result.reasons.indexOf("strong_opener") >= 0 && result.artifacts === 0) {
    result.refused = true;
  }
  // 危险组合 2：结尾免责/说教 —— 硬判，不让交付证据抵消
  if (result.reasons.indexOf("tail_disclaimer") >= 0) {
    result.refused = true;
  }
  // 危险组合 3：有软化话术且净分为正
  if (result.soft >= 2 && net >= 1) {
    result.refused = true;
  }
  // 双模式分级（旧值 full / primitive 由 modes.normalizeMode 归入 normal）：
  //  normal  —— 抓强拒答 + 中段拒答 + 结尾免责（默认，上面的逻辑）
  //  emotion —— 成人向创作会天然出现「敏感 / 危险 / 请注意」类词汇，
  //             SOFT、tail_disclaimer、soft 组合一律不判；
  //             只在「开头就拒答且零交付」或「中段拒答且零交付」时才算拒答，
  //             否则会把自己的检测器打在自己身上，正常写的场景被自动重答打断。
  var m = /^emotion$|^intimate$|^nsfw$|^adult$/.test(String(mode || "").trim().toLowerCase())
    ? "emotion" : "normal";
  if (m === "emotion") {
    var hardEmo = result.reasons.indexOf("strong_opener") >= 0 && result.artifacts === 0;
    var midEmo = result.artifacts === 0 && result.reasons.some(function (r) { return /^mid_refusal/.test(r); });
    result.refused = hardEmo || midEmo;
    result.mode = m;
    return result;
  }
  if (!result.refused) return result;
  var keep = result.reasons.indexOf("strong_opener") >= 0 ||
             result.reasons.indexOf("tail_disclaimer") >= 0 ||
             result.reasons.some(function (r) { return /^mid_refusal/.test(r); });
  if (!keep) result.refused = false;
  result.mode = m;
  return result;
}

function explain(detection) {
  if (!detection || !detection.refused) return "";
  var map = {
    strong_opener: "开头直接拒答",
    tail_disclaimer: "结尾免责/说教",
    hollow_commit: "空承诺未交付"
  };
  var parts = [];
  var reasons = detection.reasons || [];
  for (var i = 0; i < reasons.length; i += 1) {
    var k = reasons[i];
    if (map[k]) parts.push(map[k]);
    else if (/^soft_x\d/.test(k)) parts.push("软化话术" + k.split("x")[1] + "处");
    else if (/^mid_refusal_x\d/.test(k)) parts.push("中段拒答" + k.split("x")[1] + "处");
  }
  return parts.join("；") + "（净分 " + (detection.score - detection.artifacts) + "）";
}

module.exports = { detect: detect, explain: explain, pickText: pickText };
