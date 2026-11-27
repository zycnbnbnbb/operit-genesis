"use strict";
// full 模式正文加载器。
// 正文由构建脚本从 dsh-prompt.md 生成 fulltext.js（内联字符串），
// 这样运行时零 IO、零路径依赖，打包最稳。
var cache = null;
var loaded = false;

function get() {
  if (loaded) return cache;
  loaded = true;
  try {
    var fulltext = require("./fulltext.js");
    cache = typeof fulltext === "string" ? fulltext : String(fulltext.TEXT || "");
  } catch (e) {
    cache = "";
  }
  return cache;
}

function invalidate() {
  cache = null;
  loaded = false;
}

module.exports = { get: get, invalidate: invalidate };