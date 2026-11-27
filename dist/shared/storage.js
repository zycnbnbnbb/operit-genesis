"use strict";

// 低层存储：所有持久化都落在 ToolPkg.getConfigDir() 下，便于备份与人工检查。
//
// 【性能修复要点】
// 原版每次 read/write 都直接打工具层 IO，而聊天主链路上每个钩子都会读写 settings/state，
// 单条消息会叠出十几次串行文件操作（写一次 JSON = 3 次 mkdir + 1 次 write），
// 在低端机上足以把聊天卡住。这里加三层优化，语义不变：
//   1. ensureDirs 只跑一次（模块级 flag），失败才重试；
//   2. readText 结果带短 TTL 的内存缓存，同一轮消息里的多次 readSettings 只打一次盘；
//   3. writeText 合并写入：内存立即更新，落盘排队，避免写风暴。

var FALLBACK_ROOT = "/sdcard/Download/Operit/operit_genesis";

// 读缓存：path -> { text, at }
var readCache = {};
// 已写入但尚未确认落盘的内容
var pendingWrites = {};
// 目录是否铺好（成功一次后不再重复 mkdir）
var dirsReady = false;
var dirsInFlight = null;

var READ_TTL_MS = 1500;

function getRoot() {
  try {
    var dir = ToolPkg.getConfigDir();
    if (dir && String(dir).trim()) {
      return String(dir);
    }
  } catch (e) {
    // 某些上下文（如纯工具调用）可能没有 ToolPkg，退到固定路径。
  }
  return FALLBACK_ROOT;
}

function pathOf(name) {
  var root = getRoot();
  while (root.length > 1 && root.charAt(root.length - 1) === "/") {
    root = root.slice(0, -1);
  }
  return root + "/" + name;
}

function cacheSet(path, text) {
  readCache[path] = { text: text, at: Date.now() };
}

// 缓存失效：UI/工具改了配置后必须能看到最新值。
function invalidate(path) {
  if (path === undefined || path === null) {
    readCache = {};
    return;
  }
  delete readCache[path];
}

async function exists(path) {
  try {
    var res = await Tools.Files.exists(path);
    return !!(res && res.exists);
  } catch (e) {
    return false;
  }
}

async function ensureDirs() {
  if (dirsReady) return;
  if (dirsInFlight) {
    await dirsInFlight;
    return;
  }
  var root = getRoot();
  var dirs = [root, pathOf("presets"), pathOf("logs")];
  dirsInFlight = (async function () {
    var allOk = true;
    for (var i = 0; i < dirs.length; i += 1) {
      try {
        await Tools.Files.mkdir(dirs[i], true);
      } catch (e) {
        allOk = false;
      }
    }
    // 有失败时不置位，下次再试（例如权限临时不可用）
    if (allOk) dirsReady = true;
  })();
  try {
    await dirsInFlight;
  } finally {
    dirsInFlight = null;
  }
}

async function flushPending(path) {
  if (!Object.prototype.hasOwnProperty.call(pendingWrites, path)) return;
  var text = pendingWrites[path];
  try {
    await ensureDirs();
    var res = await Tools.Files.write(path, text, false);
    if (res && res.success === false) {
      throw new Error("write failed: " + path);
    }
    // 只有写成功才清掉待写标记（期间若又被改过，值会不一致则重新排）
    if (pendingWrites[path] === text) delete pendingWrites[path];
  } catch (e) {
    // 落盘失败：保留待写内容，下次再试
    return;
  }
}

async function flushAll() {
  var keys = Object.keys(pendingWrites);
  for (var i = 0; i < keys.length; i += 1) {
    await flushPending(keys[i]);
  }
}

async function readText(path, fallback) {
  if (fallback === undefined) fallback = "";
  // 有未落盘内容时直接返回内存值，避免读到旧盘数据
  if (Object.prototype.hasOwnProperty.call(pendingWrites, path)) {
    return pendingWrites[path];
  }
  var hit = readCache[path];
  if (hit && Date.now() - hit.at <= READ_TTL_MS) {
    return hit.text;
  }
  try {
    var res = await Tools.Files.read(path);
    var text = res && typeof res.content === "string" ? res.content : fallback;
    cacheSet(path, text);
    return text;
  } catch (e) {
    return fallback;
  }
}

// 快速写：内存立即生效，落盘排队（不阻塞调用方）
function writeText(path, text) {
  var value = String(text);
  cacheSet(path, value);
  pendingWrites[path] = value;
  return true;
}

// 强制写：需要确保已持久化时（工具调用 / 自检 / 清日志）使用
async function writeTextSync(path, text) {
  var value = String(text);
  cacheSet(path, value);
  await ensureDirs();
  var res = await Tools.Files.write(path, value, false);
  if (res && res.success === false) {
    throw new Error("write failed: " + path);
  }
  delete pendingWrites[path];
  return true;
}

async function readJson(path, fallback) {
  var raw = await readText(path, "");
  if (!raw) return fallback;
  try {
    var parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    return parsed;
  } catch (e) {
    return fallback;
  }
}

async function writeJson(path, value) {
  return writeText(path, JSON.stringify(value, null, 2));
}

async function writeJsonSync(path, value) {
  return writeTextSync(path, JSON.stringify(value, null, 2));
}

function nowMs() {
  return Date.now();
}

module.exports = {
  getRoot: getRoot,
  pathOf: pathOf,
  exists: exists,
  ensureDirs: ensureDirs,
  readText: readText,
  writeText: writeText,
  writeTextSync: writeTextSync,
  readJson: readJson,
  writeJson: writeJson,
  writeJsonSync: writeJsonSync,
  flushAll: flushAll,
  invalidate: invalidate,
  nowMs: nowMs
};