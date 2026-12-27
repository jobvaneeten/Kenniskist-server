// Spelregels van paintball op de server: levens, punten, verfbommen en de
// computerspelers. Spelers lopen en schieten in hun eigen browser; wie op zijn
// scherm raak schiet meldt dat, en hier wordt gekeken of dat kan kloppen.
import {
  KAARTEN, LEVENS, KOGEL, KOGEL_G, TERUG, BESCHERMD, OOG, BOM_WACHT, BOM_STRAAL, BOM_LONT, SCHOT_PAUZE, MAGAZIJN, HERLAAD, STAPJE,
  beweeg, straal, ziet, raaktLijf, maakBom, bomStap, startPlek,
} from "../gedeeld/paintball.js";

type Niveau = { reactie: number; fout: number; pauze: number; salvo: number; snel: number; bom: number };
export const NIVEAU: Record<string, Niveau> = {
  makkelijk: { reactie: 1.2, fout: 0.15, pauze: 1.7, salvo: 2, snel: 0.7, bom: 0 },
  normaal: { reactie: 0.75, fout: 0.1, pauze: 1.15, salvo: 3, snel: 0.88, bom: 0.15 },
  moeilijk: { reactie: 0.35, fout: 0.05, pauze: 0.6, salvo: 5, snel: 1, bom: 0.4 },
};
type Extra = { schoten: Map<number, any>; laatst: number; bomNa: number; geraakt: number; bescherm: number; weer: number; niveau?: Niveau; b?: any };
export type Meld = (wat: string, m: any, behalve?: string) => void;
const CEL = 0.9;

export class Paintball {
  K: any; t = 0; extra = new Map<string, Extra>(); kogels: any[] = []; bommen: any[] = [];
  private nr = 1; private rooster: Uint8Array; private nx: number; private nz: number;
  constructor(public s: any, kaart: string, private meld: Meld = () => {}) {
    this.K = (KAARTEN as any)[kaart]; const K = this.K; this.nx = Math.ceil(K.hx * 2 / CEL); this.nz = Math.ceil(K.hz * 2 / CEL); this.rooster = new Uint8Array(this.nx * this.nz);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const [x, z] = this.midden(j * this.nx + i); if (K.blokken.some((b: any) => b.h > STAPJE && Math.abs(x - b.x) < b.hw + 0.5 && Math.abs(z - b.z) < b.hd + 0.5) || Math.abs(x) > K.hx - 0.5 || Math.abs(z) > K.hz - 0.5) this.rooster[j * this.nx + i] = 1; }
  }
  private midden(c: number) { return [((c % this.nx) + 0.5) * CEL - this.K.hx, (Math.floor(c / this.nx) + 0.5) * CEL - this.K.hz]; }
  private cel(x: number, z: number) { const i = Math.max(0, Math.min(this.nx - 1, Math.floor((x + this.K.hx) / CEL))), j = Math.max(0, Math.min(this.nz - 1, Math.floor((z + this.K.hz) / CEL))); let c = j * this.nx + i; if (this.rooster[c]) { let b = 1e9; for (let dj = -8; dj <= 8; dj++) for (let di = -8; di <= 8; di++) { const a = i + di, e = j + dj; if (a < 0 || e < 0 || a >= this.nx || e >= this.nz || this.rooster[e * this.nx + a]) continue; const d = di * di + dj * dj; if (d < b) { b = d; c = e * this.nx + a; } } } return c; }
  // kortste weg over de grond, als lijst van plekken
  pad(van: any, naar: any): number[][] {
    const a = this.cel(van.x, van.z), b = this.cel(naar.x, naar.z), N = this.nx, terug = new Int32Array(this.rooster.length).fill(-1), rij = [b]; terug[b] = b;
    for (let k = 0; k < rij.length && terug[a] < 0; k++) { const c = rij[k], i = c % N; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const n = c + dx + dz * N; if (i + dx < 0 || i + dx >= N || n < 0 || n >= terug.length || terug[n] >= 0 || this.rooster[n] || (dx && dz && (this.rooster[c + dx] || this.rooster[c + dz * N]))) continue; terug[n] = c; rij.push(n); } }
    if (terug[a] < 0) return []; const uit = []; for (let c = a; c !== b; ) { c = terug[c]; uit.push(this.midden(c)); } return uit;
  }
  ex(sid: string): Extra { let e = this.extra.get(sid); if (!e) this.extra.set(sid, e = { schoten: new Map(), laatst: 0, bomNa: 0, geraakt: -99, bescherm: 0, weer: 0 }); return e; }
  weg(sid: string) { this.extra.delete(sid); }

  opstellen() {
    const n = [0, 0]; this.kogels = []; this.bommen = [];
    this.s.players.forEach((p: any, sid: string) => { this.neer(p, startPlek(this.K, p.team, n[p.team]++)); this.ex(sid).b = null; });
  }
  opstellenEen(sid: string, p: any) { let i = 0; this.s.players.forEach((q: any, id: string) => { if (id !== sid && q.team === p.team) i++; }); this.neer(p, startPlek(this.K, p.team, i)); }
  private neer(p: any, q: any) { Object.assign(p, { x: q.x, y: 0, z: q.z, rotY: q.rotY, pitch: 0, vx: 0, vz: 0, vy: 0, los: 0, wil: 0, hurk: false, hp: LEVENS, alive: true, respawnIn: 0, laadt: false }); p.plekSeq++; }
  private terug(p: any, sid: string) {   // terug op de eigen helft, zo ver mogelijk van de tegenstanders
    const K = this.K, s = p.team === 0 ? 1 : -1; let best: any = null, bs = -1;
    for (let i = 0; i < 24; i++) { const c = this.cel((Math.random() * 2 - 1) * (K.hx - 2), s * (K.hz * (0.45 + Math.random() * 0.5))), [x, z] = this.midden(c); let d = 99; this.s.players.forEach((q: any) => { if (q.alive && q.team !== p.team) d = Math.min(d, Math.hypot(q.x - x, q.z - z) + (ziet(K, { x: q.x, y: q.y, z: q.z }, { x, y: 0, z }) ? 0 : 9)); }); if (d > bs) { bs = d; best = { x, z }; } }
    this.neer(p, { ...best, rotY: Math.atan2(-best.x, -best.z) }); const e = this.ex(sid); e.bescherm = this.t + BESCHERMD; p.schild = true; e.b = null;
  }

  // ── berichten van spelers ──
  schiet(sid: string, m: any) {
    const p = this.s.players.get(sid), e = this.ex(sid); if (!p?.alive || this.t - e.laatst < SCHOT_PAUZE * 0.6) return; e.laatst = this.t; if (p.schild) { e.bescherm = 0; p.schild = false; }
    const l = Math.hypot(m.dx, m.dy, m.dz) || 1, k = { i: m.i, s: sid, t: p.team, x: m.x, y: m.y, z: m.z, dx: m.dx / l, dy: m.dy / l, dz: m.dz / l }; if (Math.hypot(k.x - p.x, k.z - p.z) > 4) return;
    e.schoten.set(m.i, { ...k, op: this.t }); if (e.schoten.size > 24) e.schoten.delete(e.schoten.keys().next().value); p.schotSeq++; this.meld("schot", k, sid);
  }
  raak(sid: string, m: any) {
    const p = this.s.players.get(sid), q = this.s.players.get(m.w), e = this.ex(sid), k = e.schoten.get(m.i); if (!p || !q || !k || !q.alive || q.team === p.team) return;
    const ox = q.x - k.x, oy = q.y + 1 - k.y, oz = q.z - k.z, langs = ox * k.dx + oy * k.dy + oz * k.dz, naast = Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz - langs * langs));
    if (naast > 4 || langs < -2 || langs > (this.t - k.op + 0.5) * KOGEL + 6) return; e.schoten.delete(m.i); this.schade(m.w, q, sid, 1);
  }
  gooi(sid: string, m: any) {
    const p = this.s.players.get(sid), e = this.ex(sid); if (!p?.alive || this.t < e.bomNa - 0.4 || Math.hypot(m.x - p.x, m.z - p.z) > 4) return; e.bomNa = this.t + BOM_WACHT; if (p.schild) { e.bescherm = 0; p.schild = false; }
    const b = maakBom(m.x, m.y, m.z, m.dx, m.dz, p.vx, p.vz) as any; b.i = this.nr++; b.s = sid; b.team = p.team; this.bommen.push(b); p.schotSeq++; this.meld("bom", { i: b.i, s: sid, t: p.team, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz });
  }
  private schade(wie: string, q: any, door: string, n: number) {
    const e = this.ex(wie), p = this.s.players.get(door); if (!q.alive || this.t < e.bescherm) { this.meld("blok", { w: wie, d: door }); return; }
    q.hp = Math.max(0, q.hp - n); e.geraakt = this.t; this.meld("raak", { w: wie, d: door, hp: q.hp, n });
    if (q.hp > 0) return; q.alive = false; q.respawnIn = TERUG; q.uit++; q.laadt = false; if (p) { p.score++; if (p.team === 0) this.s.scoreA++; else this.s.scoreB++; } this.meld("uit", { w: wie, d: door });
  }

  stap(dt: number) {
    this.t += dt; const s = this.s, K = this.K;
    s.players.forEach((p: any, sid: string) => {
      const e = this.ex(sid); if (!p.alive) { p.respawnIn = Math.max(0, p.respawnIn - dt); if (!p.respawnIn) this.terug(p, sid); return; }
      if (p.schild && this.t > e.bescherm) p.schild = false;
      if (p.hp < LEVENS && this.t - e.geraakt > 4.5 && this.t > e.weer) { p.hp++; e.weer = this.t + 1.4; }
      if (p.isBot) this.denk(p, sid, e, dt); else { p.x += p.vx * dt; p.z += p.vz * dt; const h = Math.exp(-dt * 4); p.vx *= h; p.vz *= h; }
    });
    for (let i = this.kogels.length - 1; i >= 0; i--) {   // alleen de kogels van computerspelers: die van spelers rekent hun eigen browser uit
      const k = this.kogels[i], a = { x: k.x, y: k.y, z: k.z }; k.vy -= KOGEL_G * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.over -= KOGEL * dt; let weg = k.over <= 0;
      if (!weg) s.players.forEach((q: any, id: string) => { if (weg || !q.alive || q.team === k.team || raaktLijf(a, k, q, 0.5) < 0) return; weg = true; this.schade(id, q, k.s, 1); });
      if (weg) this.kogels.splice(i, 1);
    }
    for (let i = this.bommen.length - 1; i >= 0; i--) {
      const b = this.bommen[i]; bomStap(K, b, dt); if (b.t < BOM_LONT) continue; this.bommen.splice(i, 1); this.meld("boem", { i: b.i, x: b.x, y: b.y, z: b.z, t: b.team });
      s.players.forEach((q: any, id: string) => { if (!q.alive || q.team === b.team) return; const d = Math.hypot(q.x - b.x, q.y + 0.6 - b.y, q.z - b.z); if (d < BOM_STRAAL && (d < 1.6 || ziet(K, { x: b.x, y: b.y + 0.3, z: b.z }, q, 0, 1))) this.schade(id, q, b.s, d < BOM_STRAAL * 0.55 ? 2 : 1); });
    }
  }

  // ── computerspelers ──
  private denk(p: any, sid: string, e: Extra, dt: number) {
    const N = e.niveau!, K = this.K, B = e.b ??= { pad: [], na: 0, doel: null, zietNa: 0, salvo: 0, schietNa: 0, zij: 1, zijNa: 0, mag: MAGAZIJN, spring: 0 };
    let vijand: any = null, vd = 1e9; this.s.players.forEach((q: any) => { if (!q.alive || q.team === p.team) return; const d = Math.hypot(q.x - p.x, q.z - p.z) + (q === B.doel ? -3 : 0); if (d < vd) { vd = d; vijand = q; } });
    B.doel = vijand; const zicht = vijand && vd < 36 && ziet(K, p, vijand); B.zietNa = zicht ? B.zietNa + dt : 0; let wx = 0, wz = 0, kijk = p.rotY;
    if (zicht) kijk = Math.atan2(vijand.x - p.x, vijand.z - p.z); else if (B.pad.length) kijk = Math.atan2(B.pad[0][0] - p.x, B.pad[0][1] - p.z);
    let dr = (kijk - p.rotY) % (Math.PI * 2); if (dr > Math.PI) dr -= Math.PI * 2; else if (dr < -Math.PI) dr += Math.PI * 2; p.rotY += dr * (1 - Math.exp(-dt * 9));
    const bang = p.hp <= 1 && N.salvo > 2;
    if (this.t > B.na) {
      B.na = this.t + 0.5 + Math.random() * 0.4;
      if (bang || !vijand) { const s = p.team === 0 ? 1 : -1; if (!B.pad.length) B.pad = this.pad(p, { x: (Math.random() * 2 - 1) * K.hx * 0.8, z: s * K.hz * (0.3 + Math.random() * 0.6) }); }
      else if (!zicht || vd > 17) { const om = (Math.random() - 0.5) * 9; B.pad = this.pad(p, { x: vijand.x + om, z: vijand.z + om * 0.6 }).slice(0, 14); } else B.pad = [];
    }
    if (B.pad.length) { const [x, z] = B.pad[0]; let dx = x - p.x, dz = z - p.z; const d = Math.hypot(dx, dz); if (d < 0.6) B.pad.shift(); wx = dx / (d || 1); wz = dz / (d || 1); }
    else if (zicht) { if (this.t > B.zijNa) { B.zijNa = this.t + 0.7 + Math.random() * 1.3; B.zij = Math.random() < 0.15 ? 0 : -Math.sign(B.zij || 1); } const f = vd < 6 ? -0.8 : vd > 13 ? 0.4 : 0, c = Math.cos(p.rotY), sn = Math.sin(p.rotY); wx = c * B.zij * 0.8 + sn * f; wz = -sn * B.zij * 0.8 + c * f; }
    const ox = p.x, oz = p.z; beweeg(K, p, { x: wx * N.snel, z: wz * N.snel, spring: false, hurk: false }, dt); if ((wx || wz) && Math.hypot(p.x - ox, p.z - oz) < 0.012) { B.vast = (B.vast || 0) + dt; if (B.vast > 0.35) { B.vast = 0; B.pad = []; B.na = 0; B.zij = -B.zij; } } else B.vast = 0;
    p.laadt = B.laden > this.t; if (!zicht || B.zietNa < N.reactie || this.t < B.schietNa || p.laadt || Math.abs(dr) > 0.4) return;
    if (N.bom && vd > 6 && vd < 15 && this.t > e.bomNa && Math.random() < N.bom * 0.1) { this.gooi(sid, { x: p.x, y: p.y + OOG, z: p.z, dx: vijand.x - p.x, dz: vijand.z - p.z }); return; }
    const y = p.y + OOG - 0.1, T = vd / KOGEL, r = () => (Math.random() + Math.random() - 1) * N.fout * vd, tx = vijand.x + vijand.vx * T * 0.8 + r(), ty = vijand.y + (vijand.hurk ? 0.7 : 1.05) + KOGEL_G * T * T / 2 + r() * 0.6, tz = vijand.z + vijand.vz * T * 0.8 + r(), l = Math.hypot(tx - p.x, ty - y, tz - p.z) || 1, dx = (tx - p.x) / l, dy = (ty - y) / l, dz = (tz - p.z) / l;
    const x = p.x + dx * 0.7, z = p.z + dz * 0.7, m = straal(K, x, y + dy * 0.7, z, dx, dy, dz, 60); p.pitch = Math.asin(dy); p.schotSeq++;
    this.kogels.push({ s: sid, team: p.team, x, y: y + dy * 0.7, z, vx: dx * KOGEL, vy: dy * KOGEL, vz: dz * KOGEL, over: m ? m.d : 60 }); this.meld("schot", { i: 0, s: sid, t: p.team, x, y: y + dy * 0.7, z, dx, dy, dz });
    if (p.schild) { e.bescherm = 0; p.schild = false; } if (--B.mag <= 0) { B.mag = MAGAZIJN; B.laden = this.t + HERLAAD; }
    if (++B.salvo >= N.salvo) { B.salvo = 0; B.schietNa = this.t + N.pauze * (0.6 + Math.random() * 0.8); } else B.schietNa = this.t + SCHOT_PAUZE * 1.25;
  }
}
