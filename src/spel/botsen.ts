// Spelregels van Ballonnengevecht op de server: blokken, dingen, treffers,
// punten en computerrijders. Spelers rijden in hun eigen browser.
import {
  ARENA_HALF, CAR_RADIUS, PLAT_SIZE, PLAT_H, BOM_STRAAL, BOM_LONT, BALLONNEN, TOL, VEILIG, WEG, DINGEN, AANTAL, QUADRANTS, BOX_SPOTS, PADS, DEK_Y, BOXES_GROND,
  inRect, vloer, rampFoot, collideBoxes, rij, rolBal,
} from "../gedeeld/botsenArena.js";

export type Niveau = { snel: number; fout: number; na: number; drift: boolean };
export const NIVEAU: Record<string, Niveau> = { makkelijk: { snel: 0.72, fout: 0.3, na: 2.2, drift: false }, normaal: { snel: 0.88, fout: 0.16, na: 1.2, drift: false }, moeilijk: { snel: 1, fout: 0.07, na: 0.5, drift: true } };
export type Meld = (wat: string, m: any) => void;
const wijst = (a: any, b: any) => Math.atan2(b.x - a.x, b.z - a.z), hoek = (d: number) => { d %= Math.PI * 2; return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
const CEL = 4, N = Math.ceil(ARENA_HALF * 2 / CEL);

export class Botsen {
  t = 0; extra = new Map<string, any>(); ballen = new Map<string, any>(); bommen: any[] = []; private nr = 1; private terug: number[] = []; private rooster = new Uint8Array(N * N);
  constructor(public s: any, private meld: Meld = () => {}, private maakBal: () => any = () => ({}), private maakBox: () => any = () => ({})) {
    for (let i = 0; i < N * N; i++) { const [x, z] = this.midden(i); const p = { x, z }; collideBoxes(p, CAR_RADIUS + 0.6, BOXES_GROND); if (Math.hypot(p.x - x, p.z - z) > 0.3 || vloer(x, z, 0) > 0.4) this.rooster[i] = 1; }
  }
  private midden(c: number) { return [((c % N) + 0.5) * CEL - ARENA_HALF, (Math.floor(c / N) + 0.5) * CEL - ARENA_HALF]; }
  private cel(p: any) { const kl = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v + ARENA_HALF) / CEL))), a = kl(p.x), b = kl(p.z); let c = b * N + a, bd = this.rooster[c] ? 1e9 : -1; if (bd > 0) for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) { const i = a + di, j = b + dj, d = di * di + dj * dj; if (i >= 0 && j >= 0 && i < N && j < N && !this.rooster[j * N + i] && d < bd) { bd = d; c = j * N + i; } } return c; }
  private volgende(van: any, naar: any) {   // het punt een paar stappen verder op de kortste weg over de grond
    const a = this.cel(van), b = this.cel(naar), T = new Int32Array(N * N).fill(-1), rij_ = [b]; T[b] = b;
    for (let k = 0; k < rij_.length && T[a] < 0; k++) { const c = rij_[k]; for (const d of [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) { const n = c + d, dx = Math.abs(n % N - c % N); if (n < 0 || n >= N * N || dx > 1 || T[n] >= 0 || this.rooster[n]) continue; const ex = n % N - c % N, ez = Math.floor(n / N) - Math.floor(c / N); if (ex && ez && (this.rooster[c + ex] || this.rooster[c + ez * N])) continue; T[n] = c; rij_.push(n); } }
    if (T[a] < 0 || a === b) return naar; let c = a; for (let i = 0; i < 3 && c !== b; i++) c = T[c]; if (c === b) return naar; const [x, z] = this.midden(c); return { x, z };
  }
  ex(sid: string) { let e = this.extra.get(sid); if (!e) this.extra.set(sid, e = { cd: 0, veilig: 0, bubbel: 0, doel: null, na: 0, vast: 0, achter: 0, ram: 0 }); return e; }
  weg(sid: string) { this.extra.delete(sid); }

  opstellen() {
    this.ballen.clear(); this.bommen = []; this.s.shells.clear(); this.s.boxes.length = 0; this.terug = [];
    BOX_SPOTS.forEach((q: any) => { const b = this.maakBox(); Object.assign(b, { x: q.x, z: q.z, brug: !!q.brug, active: true }); this.s.boxes.push(b); this.terug.push(0); });
    let i = 0; const n = Math.max(4, this.s.players.size); this.s.players.forEach((p: any, sid: string) => { const a = i++ / n * Math.PI * 2 + 0.4; this.neer(sid, p, Math.cos(a) * 44, Math.sin(a) * 44, true); });
  }
  neer(sid: string, p: any, x: number, z: number, leeg = false) {
    const q = { x, z }; collideBoxes(q, CAR_RADIUS + 0.5); Object.assign(p, { x: q.x, y: 0, z: q.z, h: Math.atan2(-q.x, -q.z), vx: 0, vz: 0, vy: 0, lucht: 0, drift: 0, laad: 0, laadT: 0, turbo: false, turboT: 0, tol: 0, balloons: BALLONNEN, alive: true, terugIn: 0, bubbel: false }); p.plekSeq++;
    if (leeg) { p.item = ""; p.itemCount = 0; } const e = this.ex(sid); e.doel = null; e.denk = 0; e.bubbel = 0; e.veilig = this.t + VEILIG; p.veilig = true;
  }

  gebruik(sid: string, m: any = null) {
    const p = this.s.players.get(sid), e = this.ex(sid); if (!p?.alive || !p.item || this.t < e.cd) return; e.cd = this.t + 0.35; const k = p.item; if (!--p.itemCount) p.item = "";
    let h = m && Number.isFinite(m.h) ? m.h : p.h;
    if (k === "schild") { e.bubbel = this.t + 9; p.bubbel = true; } else if (k === "turbo") { if (p.isBot) p.turboT = 1.1; }
    else if (k === "bom") { const i = this.nr++, b = { i, s: sid, x: p.x + Math.sin(h) * 2, y: p.y + 1, z: p.z + Math.cos(h) * 2, vx: Math.sin(h) * 14 + p.vx * 0.6, vz: Math.cos(h) * 14 + p.vz * 0.6, t: 0 }; this.bommen.push(b); this.meld("bom", { ...b }); }
    else {   // schieten helpt mee: staat er iemand bijna recht voor je, dan gaat het die kant op
      let wie = "", best = 0.3; this.s.players.forEach((q: any, id: string) => { if (id === sid || !q.alive) return; const d = Math.hypot(q.x - p.x, q.z - p.z), a = Math.abs(hoek(wijst(p, q) - h)); if (d < 42 && a < (k === "raket" ? 0.9 : best)) { best = k === "raket" ? best : a; wie = id; if (k === "bal") h = h; } });
      if (wie && k === "bal") { const q = this.s.players.get(wie), T = Math.hypot(q.x - p.x, q.z - p.z) / 36; h = wijst(p, { x: q.x + q.vx * T, z: q.z + q.vz * T }); }
      const i = String(this.nr++), v = k === "raket" ? 27 : 36, st = this.maakBal(); Object.assign(st, { x: p.x + Math.sin(h) * 2.3, y: p.y, z: p.z + Math.cos(h) * 2.3, h, kind: k, van: sid }); this.s.shells.set(i, st); this.ballen.set(i, { x: st.x, y: st.y, z: st.z, vx: Math.sin(h) * v, vz: Math.cos(h) * v, vy: 0, t: 0, s: sid, k, wie });
    }
    this.meld("ding", { s: sid, k, x: p.x, y: p.y, z: p.z });
  }
  private tref(sid: string, p: any, door: string) {
    const e = this.ex(sid); if (!p.alive || this.t < e.veilig) return false;
    if (p.bubbel) { p.bubbel = false; e.bubbel = 0; e.veilig = this.t + 0.8; this.meld("blok", { w: sid, x: p.x, y: p.y, z: p.z }); return true; }
    p.balloons--; p.hitSeq++; p.tol = TOL; e.veilig = this.t + VEILIG; p.veilig = true; const q = this.s.players.get(door); if (q && door !== sid) q.score++;
    if (p.balloons <= 0) { p.balloons = 0; p.alive = false; p.terugIn = WEG; p.item = ""; p.itemCount = 0; } this.meld("knap", { w: sid, d: door === sid ? "" : door, x: p.x, y: p.y, z: p.z, op: !p.alive }); return true;
  }

  stap(dt: number) {
    this.t += dt; const s = this.s;
    s.players.forEach((p: any, sid: string) => {
      const e = this.ex(sid); if (p.veilig && this.t > e.veilig) p.veilig = false; if (p.bubbel && this.t > e.bubbel) p.bubbel = false;
      if (!p.alive) { p.terugIn = Math.max(0, p.terugIn - dt); if (!p.terugIn) { let b: any = null, bd = -1; for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, x = Math.cos(a) * 45, z = Math.sin(a) * 45; let d = 99; s.players.forEach((q: any) => { if (q !== p && q.alive) d = Math.min(d, Math.hypot(q.x - x, q.z - z)); }); if (d > bd) { bd = d; b = [x, z]; } } this.neer(sid, p, b[0], b[1]); } return; }
      if (p.isBot) this.rijd(p, sid, e, dt); else { p.x += p.vx * dt; p.z += p.vz * dt; }
      s.boxes.forEach((b: any, i: number) => { if (!b.active || p.item || Math.hypot(p.x - b.x, p.z - b.z) > 2.7 || Math.abs(vloer(b.x, b.z, b.brug ? PLAT_H : inPlat(b) ? PLAT_H : 0) - p.y) > 2) return; b.active = false; this.terug[i] = this.t + 4.5; p.item = DINGEN[Math.floor(Math.random() * DINGEN.length)]; p.itemCount = AANTAL[p.item as keyof typeof AANTAL]; e.kreeg = this.t; this.meld("pak", { s: sid, x: b.x, y: p.y, z: b.z, k: p.item }); });
      // met turbo tegen iemand aan rijden knapt een ballon
      if (p.turbo && this.t > e.ram) s.players.forEach((q: any, id: string) => { if (id === sid || !q.alive || Math.hypot(q.x - p.x, q.z - p.z) > 3.7 || Math.abs(q.y - p.y) > 1.6 || Math.abs(hoek(wijst(p, q) - p.h)) > 1) return; if (this.tref(id, q, sid)) { e.ram = this.t + 0.8; this.meld("ram", { s: sid, w: id, x: q.x, y: q.y, z: q.z, h: p.h }); } });
    });
    s.boxes.forEach((b: any, i: number) => { if (!b.active && this.t > this.terug[i]) b.active = true; });
    this.ballen.forEach((b, id) => {
      b.t += dt; const st = s.shells.get(id); if (!st) { this.ballen.delete(id); return; } const q = b.k === "raket" && s.players.get(b.wie);
      if (q?.alive) { const h = Math.atan2(b.vx, b.vz), d = hoek(wijst(b, q) - h), n = h + Math.max(-2.9 * dt, Math.min(2.9 * dt, d)); b.vx = Math.sin(n) * 27; b.vz = Math.cos(n) * 27; }
      let weg = b.t > (b.k === "raket" ? 3.2 : 4); for (let i = 0; i < 2; i++) if (rolBal(b, dt / 2)) { if (b.k === "raket") weg = true; else this.meld("kaats", { x: b.x, y: b.y, z: b.z }); }
      s.players.forEach((p: any, sid: string) => { if (weg || (sid === b.s && b.t < 0.5) || !p.alive || Math.hypot(p.x - b.x, p.z - b.z) > 2.1 || Math.abs(p.y - b.y) > 2) return; if (this.t < this.ex(sid).veilig && !p.bubbel) return; this.tref(sid, p, b.s); weg = true; });
      if (weg) { s.shells.delete(id); this.ballen.delete(id); this.meld("plof", { x: b.x, y: b.y, z: b.z, k: b.k }); } else { st.x = b.x; st.y = b.y; st.z = b.z; st.h = Math.atan2(b.vx, b.vz); }
    });
    for (let i = this.bommen.length - 1; i >= 0; i--) { const b = this.bommen[i]; b.t += dt; rolBal(b, dt); const f = Math.exp(-dt * 1.6); b.vx *= f; b.vz *= f; let raak = b.t > BOM_LONT; s.players.forEach((p: any, id: string) => { if (id !== b.s && p.alive && b.t > 0.15 && Math.hypot(p.x - b.x, p.z - b.z) < 1.9 && Math.abs(p.y - b.y) < 2) raak = true; }); if (!raak) continue; this.bommen.splice(i, 1); this.meld("boem", { i: b.i, x: b.x, y: b.y, z: b.z }); s.players.forEach((p: any, id: string) => { if (Math.hypot(p.x - b.x, p.z - b.z) < BOM_STRAAL && Math.abs(p.y - b.y) < 3) this.tref(id, p, b.s); }); }
  }

  // ── computerrijders ──
  private rijd(p: any, sid: string, e: any, dt: number) {
    const Nv: Niveau = e.niveau ?? NIVEAU.normaal, s = this.s; e.denk = (e.denk || 0) - dt;
    let vijand: any = null, vd = 99; s.players.forEach((q: any, id: string) => { if (id === sid || !q.alive || q.veilig) return; const d = Math.hypot(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y) * 4; if (d < vd) { vd = d; vijand = q; } });
    if (e.denk <= 0) {
      e.denk = 0.25 + Math.random() * 0.15; let doel: any = null, hoog = false;
      if (p.item && vijand && p.item !== "schild") { doel = vijand; hoog = vijand.y > DEK_Y; } else { let bd = 1e9; s.boxes.forEach((b: any, i: number) => { if (!b.active) return; const op = inPlat(b) || b.brug, d = Math.hypot(b.x - p.x, b.z - p.z) + (op && p.y < 1 ? 34 : 0) + ((i * 7 + e.ram * 3 + (e.zaad ??= Math.random() * 20)) % 9); if (d < bd) { bd = d; doel = b; hoog = op; } }); }
      doel ??= { x: 0, z: 0 };
      if (hoog && p.y < DEK_Y) { const q = [...QUADRANTS].sort((a, b) => Math.hypot(a.x - doel.x, a.z - doel.z) - Math.hypot(b.x - doel.x, b.z - doel.z))[0], v = rampFoot(q), opweg = Math.abs(p.z - q.z) < PLAT_SIZE / 2 - 2 && (p.x - q.x) * q.rampDir > 0 && Math.abs(p.x - q.x) < PLAT_SIZE / 2 + 16; e.doel = opweg && (p.y > 0.3 || Math.hypot(v.x - p.x, v.z - p.z) < 6) ? { x: q.x, z: q.z } : this.volgende(p, v); }
      else e.doel = p.y > 1 ? doel : this.volgende(p, doel);
    }
    const d = e.doel, a = hoek(wijst(p, d) - p.h), v = Math.hypot(p.vx, p.vz); if (v < 2 && !e.achter && !p.tol) { e.vast += dt; if (e.vast > 0.7) { e.achter = 0.8; e.vast = 0; } } else e.vast = 0; if (e.achter > 0) e.achter = Math.max(0, e.achter - dt);
    const scherp = Math.abs(a) > 1.1, inp = e.achter > 0 ? { gas: false, rem: true, stuur: -Math.sign(a), drift: false } : { gas: v < 20 * Nv.snel * (scherp ? 0.55 : 1), rem: scherp && v > 13, stuur: Math.max(-1, Math.min(1, a * 2.4)), drift: Nv.drift && Math.abs(a) > 0.7 && Math.abs(a) < 2 && v > 11 };
    const w = { x: p.x, y: p.y, z: p.z, vy: p.vy, h: p.h, vx: p.vx, vz: p.vz, drift: p.drift, laad: p.laadT || 0, turbo: p.turboT || 0, tol: p.tol || 0, lucht: p.lucht || 0 }; rij(w, inp, dt); s.players.forEach((q: any, id: string) => { if (id === sid || !q.alive) return; const dx = w.x - q.x, dz = w.z - q.z, l = Math.hypot(dx, dz); if (l > 0.01 && l < 3 && Math.abs(q.y - w.y) < 1.5) { w.x += dx / l * (3 - l) * 0.5; w.z += dz / l * (3 - l) * 0.5; w.vx += dx / l * 2; w.vz += dz / l * 2; } });
    PADS.forEach(q => { if (Math.hypot(q.x - w.x, q.z - w.z) < 2.2 && w.y < 1) w.turbo = Math.max(w.turbo, 0.8); });
    Object.assign(p, { x: w.x, y: w.y, z: w.z, vy: w.vy, h: w.h, vx: w.vx, vz: w.vz, drift: w.drift, laadT: w.laad, laad: w.laad > 1.25 ? 2 : w.laad > 0.55 ? 1 : 0, turboT: w.turbo, turbo: w.turbo > 0, tol: w.tol, lucht: w.lucht, stuur: inp.stuur });
    if (!p.item || !vijand || this.t < (e.kreeg || 0) + Nv.na || this.t < e.cd + Nv.na * 0.5) return; const m = Math.abs(hoek(wijst(p, vijand) - p.h)), gelijk = Math.abs(vijand.y - p.y) < 2.5;
    if (p.item === "schild" || (p.item === "turbo" && m < 0.5 && vd < 26) || (p.item === "raket" && m < 0.9 && vd < 40) || (p.item === "bal" && m < 0.3 && vd < 32 && gelijk) || (p.item === "bom" && m < 0.4 && vd < 17 && vd > 6 && gelijk)) this.gebruik(sid, { h: p.h + (Math.random() - 0.5) * Nv.fout * 2 });
  }
}
export const inPlat = (b: any) => QUADRANTS.some(q => inRect(b.x, b.z, q.x, q.z, PLAT_SIZE / 2, PLAT_SIZE / 2));
