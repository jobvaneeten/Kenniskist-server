// Proef op een draaiende server, zoals een klas hem gebruikt:
//   node test/liveProef.mjs [url] [potjes per spel] [kinderen in de vloerquiz]
// Speelt voetbal, paintball, ballonnengevecht en de vloerquiz tegelijk en meet of
// de stand vlot binnenkomt (20 keer per tel) en of de klok van de server gelijk loopt.
import { Client } from "@colyseus/sdk";
const URL = process.argv[2] || "wss://kenniskist-server.onrender.com";
const POTJES = Number(process.argv[3] || 1), KLAS = Number(process.argv[4] || 6);
const wacht = ms => new Promise(r => setTimeout(r, ms));
const tot = async (f, ms, wat) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("te laat: " + wat); await wacht(25); } };
const code = () => String(900000 + Math.floor(Math.random() * 99999));
const fouten = [], regels = [], pct = (l, p) => { const s = [...l].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? -1); };

async function meet(room, sec, stuur) {
  const gat = [], ping = []; let laatst = 0;
  const bij = () => { const n = performance.now(); if (laatst) gat.push(n - laatst); laatst = n; };
  room.onStateChange(bij);
  room.onMessage("pong", t => ping.push(performance.now() - t));
  const t0 = performance.now(), k0 = room.state.tijd;
  while (performance.now() - t0 < sec * 1000) { stuur?.((performance.now() - t0) / 1000); if (Math.random() < 0.15) room.send("ping", performance.now()); await wacht(50); }
  return { stand: `${(gat.length / sec).toFixed(1)}/s`, gat95: pct(gat, 0.95), gatMax: pct(gat, 1), ping50: pct(ping, 0.5), ping95: pct(ping, 0.95), klok: +((room.state.tijd - k0) / (performance.now() - t0)).toFixed(3) };
}

async function potje(soort, bots, opties = {}) {
  const joinCode = code(), c = new Client(URL);
  const a = await c.create(soort, { joinCode, name: "Proef", ...opties });
  const b = await new Client(URL).join(soort, { joinCode, name: "Maatje" });
  [a, b].forEach(r => r.onMessage("*", () => {}));
  await tot(() => a.state?.players?.size === 2 && b.state?.players?.size === 2, 8000, soort + ": samen in de wachtkamer");
  if (a.state.tijd === undefined) throw new Error(soort + ": oude versie van de server");
  for (let i = 0; i < bots; i++) a.send("addBot", { difficulty: "normaal" });
  await tot(() => a.state.players.size === 2 + bots, 5000, soort + ": computerspelers erbij");
  a.send("start");
  await tot(() => a.state.phase === "playing", 9000, soort + ": aftellen");
  const bot = () => [...a.state.players.values()].find(p => p.isBot), van = { x: bot().x, z: bot().z };
  const m = await meet(a, 20, () => { const p = a.state.players.get(a.sessionId); if (p) a.send("ik", { x: p.x, y: p.y, z: p.z, r: p.rotY ?? 0, h: p.h ?? 0, vx: 0, vz: 0, q: p.plekSeq }); });
  if (Math.hypot(bot().x - van.x, bot().z - van.z) < 0.5) fouten.push(soort + ": computerspeler staat stil");
  // wegvallen en terugkomen
  const token = b.reconnectionToken; b.reconnection.enabled = false; b.connection.close(4010); await wacht(1200);
  try { const t = await new Client(URL).reconnect(token); t.onMessage("*", () => {}); await tot(() => t.state?.players?.has(t.sessionId), 5000, soort + ": terug na wegvallen"); t.leave(); await wacht(200); }
  catch (e) { fouten.push(`${soort}: terugkomen lukt niet (${e.message})`); }
  regels.push({ spel: soort, ...m }); a.leave(); await wacht(300);
}

async function vloer(n) {
  const joinCode = code();
  const vragen = [1, 2].map(i => ({ vraag: `Wat is ${i} x 7?`, goed: String(i * 7), fout: ["3", "5", "9"] }));
  const juf = await new Client(URL).create("vloer", { joinCode, host: true, vragen, tijd: 10 });
  juf.onMessage("*", () => {});
  const kids = await Promise.all([...Array(n)].map(async (_, i) => { await wacht(i * 60); const r = await new Client(URL).join("vloer", { joinCode, name: "Kind " + (i + 1) }); r.onMessage("*", () => {}); return r; }));
  await tot(() => juf.state?.players?.size === n, 10000, "vloerquiz: iedereen binnen");
  const gat = []; let l = 0; juf.onStateChange(() => { const t = performance.now(); if (l) gat.push(t - l); l = t; });
  juf.send("start"); const fases = new Set(), t0 = Date.now();
  while (juf.state.phase !== "einde" && juf.state.phase !== "podium" && juf.state.phase !== "gameover" && Date.now() - t0 < 50000) { fases.add(juf.state.phase); await wacht(100); }
  fases.add(juf.state.phase);
  regels.push({ spel: `vloer (${n})`, gat95: pct(gat, 0.95), gatMax: pct(gat, 1), klok: [...fases].join(">") });
  // niet wachten op het afsluiten: Render slikt dat bericht in (zie weggaan.js in de site)
  [juf, ...kids].forEach(r => r.leave()); await wacht(300);
}

const taken = [];
for (let i = 0; i < POTJES; i++) taken.push(["voetbal", () => potje("rocket", 2)], ["paintball", () => potje("paintball", 4, { map: ["dorp", "bos", "stad"][i % 3] })], ["ballonnen", () => potje("botsen", 4)]);
taken.push(["vloer", () => vloer(KLAS)]);
await Promise.all(taken.map(([naam, f]) => f().catch(e => fouten.push(`${naam}: ${e?.message ?? e}`))));
console.table(regels);
console.log(fouten.length ? "FOUT\n" + fouten.join("\n") : "Alles goed"); process.exit(fouten.length ? 1 : 0);
