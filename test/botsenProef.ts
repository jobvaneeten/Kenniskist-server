// Potjes ballonnengevecht met alleen computerrijders.   npx tsx test/botsenProef.ts [potjes]
import { Botsen, NIVEAU } from "../src/spel/botsen.js";
import { ARENA_HALF, DUUR } from "../src/gedeeld/botsenArena.js";
export function potje(niveaus: string[], duur = DUUR) {
  const s: any = { players: new Map(), shells: new Map(), boxes: [] }, tel: any = {}, v = new Botsen(s, (w, m) => { tel[w] = (tel[w] || 0) + 1; if (w === "ding") tel[m.k] = (tel[m.k] || 0) + 1; });
  niveaus.forEach((n, i) => { s.players.set("b" + i, { isBot: true, score: 0, hitSeq: 0, plekSeq: 0, item: "", itemCount: 0 }); v.ex("b" + i).niveau = NIVEAU[n]; }); v.opstellen(); let weg = 0, hoog = 0, stil = 0;
  for (let i = 0; i < duur * 30; i++) { v.stap(1 / 30); s.players.forEach((p: any) => { if (!Number.isFinite(p.x + p.y + p.z) || Math.abs(p.x) > ARENA_HALF || Math.abs(p.z) > ARENA_HALF || p.y > 9 || p.y < -0.01) throw new Error(`buiten: ${p.x} ${p.y} ${p.z}`); const w = Math.hypot(p.vx, p.vz); weg += w / 30; if (w < 1.5) stil++; if (p.y > 3) hoog++; }); }
  const n = niveaus.length * duur * 30; return { score: [...s.players.values()].map((p: any) => p.score), tel, snel: weg * 30 / n, hoog: hoog / n, stil: stil / n };
}
if (process.argv[1]?.includes("botsenProef")) for (const l of [["normaal", "normaal"], Array(4).fill("normaal"), Array(8).fill("normaal"), Array(4).fill("makkelijk"), ["moeilijk", "moeilijk", "makkelijk", "makkelijk"]]) { const n = +(process.argv[2] || 3), r = Array.from({ length: n }, () => potje(l)), g = (f: any) => (r.reduce((a, x) => a + f(x), 0) / n), K = [...new Set(r.flatMap(x => Object.keys(x.tel)))].sort(); console.log(l.join(",").slice(0, 44), "score", l.map((_, i) => g((x: any) => x.score[i]).toFixed(1)).join(" "), `| ${g((x: any) => x.snel).toFixed(1)} m/s, hoog ${(g((x: any) => x.hoog) * 100).toFixed(0)}%, stil ${(g((x: any) => x.stil) * 100).toFixed(0)}% |`, K.map(k => k + " " + g((x: any) => x.tel[k] || 0).toFixed(0)).join(" ")); }
