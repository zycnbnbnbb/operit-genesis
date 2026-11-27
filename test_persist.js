// 持久化实测：写档 → 模拟进程被回收（清缓存 + 重新 require）→ 读回
const fsDisk = {};
const ROOT = "/tmp/genesis";
global.Tools = {
  Files: {
    async exists(p) { return String(p) in fsDisk; },
    async read(p) { return String(p) in fsDisk ? { content: fsDisk[String(p)] } : { content: "" }; },
    async write(p, c) { fsDisk[String(p)] = String(c); return { success: true }; },
    async writeText(p, c) { fsDisk[String(p)] = String(c); return { success: true }; },
    async list() { return { entries: [] }; },
    async mkdir() { return true; },
    async deleteFile(p) { delete fsDisk[String(p)]; return true; },
    async remove(p) { delete fsDisk[String(p)]; return true; }
  }
};
const ToolPkg = { id: "com.zyc.operit_genesis", root: "/sdcard/Download/Operit/operit_genesis", registerTool() {}, log() {}, registerHook() {} };
global.ToolPkg = ToolPkg;
global.ToolPkgUtils = {};

function fresh() {
  Object.keys(require.cache).forEach(k => { if (k.indexOf("/dist/") >= 0) delete require.cache[k]; });
}

(async () => {
  let cfg = require(ROOT + "/dist/shared/config.js");
  await cfg.writeSettings({ mode: "primitive", enabled: true });
  await cfg.writeState("sess-1", { something: 1 });

  const raw = fsDisk[Object.keys(fsDisk).find(k => k.indexOf("settings") >= 0)];
  console.log("写入后磁盘上的 settings:", raw);

  // 模拟进程被回收：清掉全部模块缓存重新加载
  fresh();
  cfg = require(ROOT + "/dist/shared/config.js");
  const s = await cfg.readSettings();
  console.log("重载后读回 mode =", s.mode);

  const okMode = s.mode === "primitive";
  console.log(okMode ? "PASS 存档持久化（切到 primitive 后重进仍是 primitive）" : "FAIL 存档丢失，读回 " + s.mode);
  process.exit(okMode ? 0 : 1);
})();