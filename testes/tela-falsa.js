// Tela simulada: carrega os scripts do painel fora do Premiere, na ordem do index.html, e anota botões ligados e erros.
const fs = require("fs"), path = require("path"), vm = require("vm");
const PAINEL = path.join(__dirname, "..", "MeuPainel");
function abrir(scripts) {
  const html = fs.readFileSync(path.join(PAINEL, "index.html"), "utf8"), ouvintes = {}, erros = [], faltam = new Set(), els = {};
  class El {
    constructor(id, tag) {
      Object.assign(this, { id, tagName: (tag || "div").toUpperCase(), children: [], style: { setProperty() {}, removeProperty() {} }, dataset: {}, value: "", checked: false, textContent: "", type: "", scrollHeight: 0, options: [], selectedOptions: [], contentWindow: { postMessage() {} } });
      const c = new Set(); this.classList = { add: (...x) => x.forEach((y) => c.add(y)), remove: (...x) => x.forEach((y) => c.delete(y)), contains: (x) => c.has(x), toggle: (x, on) => ((on === undefined ? !c.has(x) : on) ? c.add(x) : c.delete(x)) };
      let h = ""; Object.defineProperty(this, "innerHTML", { get: () => h, set: (v) => { h = v; this.children = []; } });
    }
    get firstChild() { return this.children[0] || null; } get lastChild() { return this.children[this.children.length - 1] || null; } get parentNode() { return new El(); } get parentElement() { return new El(); }
    addEventListener(ev) { const k = (this.id || "(novo)") + ":" + ev; ouvintes[k] = (ouvintes[k] || 0) + 1; }
    removeEventListener() {} appendChild(x) { this.children.push(x); if (this.tagName === "SELECT" && !this.value) this.value = x.value; return x; } append(...x) { this.children.push(...x); } prepend(...x) { this.children.unshift(...x); } insertBefore(x) { this.children.push(x); return x; } after() {} before() {} remove() {} replaceWith() {}
    setAttribute(k, v) { this[k] = v; } getAttribute(k) { return this[k] == null ? null : this[k]; } removeAttribute() {} removeChild(x) { this.children = this.children.filter((y) => y !== x); return x; } scrollIntoView() {} querySelector() { return new El(); } querySelectorAll() { return []; } closest() { return null; } focus() {} click() {} pause() {} play() {} load() {} getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
  }
  for (const m of html.matchAll(/<(\w+)([^>]*)\sid="([^"]+)"([^>]*)>/g)) { const e = els[m[3]] = new El(m[3], m[1]), at = m[2] + m[4]; e.value = (at.match(/value="([^"]*)"/) || [])[1] || ""; e.type = (at.match(/type="([^"]*)"/) || [])[1] || ""; e.checked = /\schecked/.test(at); }
  const doc = new El("document"); Object.assign(doc, { body: new El("body"), documentElement: new El("html"), getElementById: (id) => { if (!els[id]) { faltam.add(id); return null; } return els[id]; }, createElement: (t) => new El("", t), createTextNode: (t) => ({ textContent: t }), execCommand() {} });
  const guarda = {}, rel = [], bus = {}, enviados = [];
  const ctx = { document: doc, console, URL, Buffer, process, Promise, Image: El, Audio: El, navigator: {}, getComputedStyle: () => ({}), requestAnimationFrame() {},
    localStorage: { getItem: (k) => (k in guarda ? guarda[k] : null), setItem: (k, v) => { guarda[k] = String(v); }, removeItem: (k) => delete guarda[k] },
    setTimeout: (f, ms) => { rel.push("t" + ms); return 0; }, setInterval: (f, ms) => { rel.push("i" + ms); return 0; }, clearTimeout() {}, clearInterval() {},
    require, addEventListener: (ev) => { const k = "window:" + ev; ouvintes[k] = (ouvintes[k] || 0) + 1; }, __adobe_cep__: { getSystemPath: () => "file:///" + encodeURI(PAINEL.replace(/\\/g, "/")), addEventListener: (t, f) => (bus[t] = bus[t] || []).push(f), dispatchEvent: (e) => { enviados.push(e); for (const f of bus[e.type] || []) f(e); }, evalScript: (c, cb) => cb && cb('{"ok":false,"erro":"tela falsa"}') } };
  ctx.window = ctx; vm.createContext(ctx);
  const lista = scripts || [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => path.join(PAINEL, m[1]));
  for (const arq of lista) { try { vm.runInContext(fs.readFileSync(arq, "utf8"), ctx, { filename: arq }); } catch (e) { erros.push(path.basename(arq) + ": " + e.message); } }
  return { ctx, enviados, ouvintes, erros, faltam: [...faltam], relogios: rel.sort(), log: els.log.children.map((x) => x.textContent), roda: (c) => vm.runInContext(c, ctx) };
}
module.exports = { abrir, PAINEL };
