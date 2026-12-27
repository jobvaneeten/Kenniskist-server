// Speelt potjes met alleen computerspelers, zonder netwerk: komen er doelpunten,
// wisselt de bal van eigenaar, blijft alles binnen het veld?   npx tsx test/voetbalProef.ts [potjes]
import { Voetbal, NIVEAU } from "../src/spel/voetbal.js";
import { HALF_X, HALF_Z, GOAL_DEPTH, GAME_DURATION } from "../src/gedeeld/voetbalVeld.js";
export function potje(n: number, niveaus: string[], duur = GAME_DURATION) {
  const maak = (team: number) => ({ x: 0, z: 0, vx: 0, vz: 0, rotY: 0, team, isBot: true, glij: 0, val: 0, stamina: 1, op: false, trapSeq: 0, plekSeq: 0 });
  const s: any = { players: new Map(), keepers: [maak(0), maak(1)], ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, van: "", nr: 0 } }, tel: Record<string, number> = {};
  const v = new Voetbal(s, w => { tel[w] = (tel[w] || 0) + 1; });
  for (let i = 0; i < n * 2; i++) { s.players.set("b" + i, maak(i % 2)); v.ex("b" + i).niveau = NIVEAU[niveaus[i % 2]]; }
  v.beginOpstelling(); const stand = [0, 0]; let bezit = 0, max = 0;
  for (let i = 0; i < duur * 60; i++) {
    const g = v.stap(); if (g) { stand[g === "A" ? 0 : 1]++; v.beginOpstelling(); } if (s.ball.van) bezit++;
    for (const q of [s.ball, ...s.players.values()]) { if (!Number.isFinite(q.x + q.z) || Math.abs(q.x) > HALF_X + 0.01 || Math.abs(q.z) > HALF_Z + GOAL_DEPTH + 0.01) throw new Error("buiten het veld: " + q.x + "," + q.z); }
    max = Math.max(max, s.ball.y);
  }
  return { stand, tel, bezit: bezit / (duur * 60), max };
}
if (process.argv[1]?.includes("voetbalProef")) {
  const N = +(process.argv[2] || 12);
  for (const [n, a, b] of [[1, "normaal", "normaal"], [2, "normaal", "normaal"], [3, "normaal", "normaal"], [3, "moeilijk", "moeilijk"], [3, "makkelijk", "makkelijk"], [3, "moeilijk", "makkelijk"]] as any) {
    const l = Array.from({ length: N }, () => potje(n, [a, b])), g = (f: any) => (l.reduce((q, x) => q + f(x), 0) / N).toFixed(1), k = [...new Set(l.flatMap(x => Object.keys(x.tel)))].sort();
    console.log(`${n}-${n} ${a}/${b}: ${g((x: any) => x.stand[0])} - ${g((x: any) => x.stand[1])}  bezit ${g((x: any) => x.bezit * 100)}%  ` + k.map(q => q + " " + g((x: any) => x.tel[q] || 0)).join(", "));
  }
}
