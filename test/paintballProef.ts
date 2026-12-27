// Potjes paintball met alleen computerspelers, zonder netwerk.   npx tsx test/paintballProef.ts [potjes]
import { Paintball, NIVEAU } from "../src/spel/paintball.js";
import { KAARTEN, DUUR, duwUit } from "../src/gedeeld/paintball.js";
export function potje(kaart: string, n: number, niveaus: string[], duur = DUUR) {
  const s: any = { players: new Map(), scoreA: 0, scoreB: 0 }, tel: any = {}, v = new Paintball(s, kaart, w => { tel[w] = (tel[w] || 0) + 1; }), K = (KAARTEN as any)[kaart];
  for (let i = 0; i < n * 2; i++) { s.players.set("b" + i, { team: i % 2, isBot: true, score: 0, uit: 0, schotSeq: 0, plekSeq: 0 }); v.ex("b" + i).niveau = NIVEAU[niveaus[i % 2]]; }
  v.opstellen(); let loop = 0, max = 0;
  for (let i = 0; i < duur * 30; i++) {
    const oud = [...s.players.values()].map((p: any) => [p.x, p.z, p.plekSeq]); v.stap(1 / 30);
    [...s.players.values()].forEach((p: any, j) => { if (oud[j][2] === p.plekSeq) { const d = Math.hypot(p.x - oud[j][0], p.z - oud[j][1]); loop += d; max = Math.max(max, d); } const q = { x: p.x, y: p.y, z: p.z }; duwUit(K, q); if (Math.hypot(q.x - p.x, q.z - p.z) > 0.35) throw new Error(`in de muur ${p.x} ${p.y} ${p.z}`); });
  }
  return { stand: [s.scoreA, s.scoreB], tel, loop: loop / (n * 2) / duur, max };
}
if (process.argv[1]?.includes("paintballProef")) {
  const N = +(process.argv[2] || 6);
  for (const [k, n, a, b] of [["dorp", 1, "normaal", "normaal"], ["dorp", 3, "normaal", "normaal"], ["bos", 3, "normaal", "normaal"], ["stad", 3, "normaal", "normaal"], ["dorp", 2, "makkelijk", "makkelijk"], ["bos", 2, "moeilijk", "moeilijk"], ["stad", 2, "moeilijk", "makkelijk"]] as any) {
    const t0 = Date.now(), l = Array.from({ length: N }, () => potje(k, n, [a, b])), g = (f: any) => (l.reduce((q, x) => q + f(x), 0) / N).toFixed(1);
    console.log(`${k} ${n}-${n} ${a}/${b}: ${g((x: any) => x.stand[0])} - ${g((x: any) => x.stand[1])}  loopt ${g((x: any) => x.loop)} m/s  schot ${g((x: any) => x.tel.schot || 0)} raak ${g((x: any) => x.tel.raak || 0)} bom ${g((x: any) => x.tel.bom || 0)}  ${Math.round((Date.now() - t0) / N)} ms per potje`);
  }
}
