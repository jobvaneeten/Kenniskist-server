// Spelregels van voetbal op de server: wie heeft de bal, tackles, keepers, bots
// en doelpunten. Werkt op de stand van de room (RocketState) of op gewone
// objecten (test/voetbalProef.ts speelt er potjes mee zonder netwerk).
import {
  HALF_X, HALF_Z, GOAL_HALF_W, BALL_RADIUS, GOAL_H, STAP, PAS_VRIJ, GLIJ_NA, VAL_DUUR, LOOP,
  bewegSpeler, bewegBal, dribbel, bijBal, schot, pas, doelpunt, doelZ, kanGlijden, startGlij, startPlek, hoekVerschil,
} from "../gedeeld/voetbalVeld.js";

export type Inp = { x: number; z: number; boost: boolean };
type Extra = { pakNa: number; druk: number; sinds: number; inp: Inp; niveau?: Niveau; denk: number; dx: number; dz: number; schietNa: number; dwaal: number };
type Niveau = { snel: number; denk: number; ruis: number; tackel: number; schot: number };
export const NIVEAU: Record<string, Niveau> = {
  makkelijk: { snel: 0.74, denk: 0.42, ruis: 2.6, tackel: 0.12, schot: 0.5 },
  normaal: { snel: 0.87, denk: 0.24, ruis: 1.2, tackel: 0.25, schot: 0.8 },
  moeilijk: { snel: 1, denk: 0.12, ruis: 0.35, tackel: 0.55, schot: 1 },
};
const kl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export type Meld = (wat: string, x: number, z: number, wie?: string, kracht?: number) => void;

export class Voetbal {
  extra = new Map<string, Extra>();
  t = 0;
  laatste = ""; laatsteTeam = 0;      // wie de bal het laatst raakte (doelpuntenmaker)
  pasNaar = "";                       // wie een pas krijgt die nog onderweg is
  private keeper = [{ houdt: 0, wacht: 0, doel: 0, duik: 0 }, { houdt: 0, wacht: 0, doel: 0, duik: 0 }];
  constructor(public s: any, private meld: Meld = () => {}) {}

  ex(sid: string): Extra {
    let e = this.extra.get(sid);
    if (!e) this.extra.set(sid, e = { pakNa: 0, druk: 0, sinds: 0, inp: { x: 0, z: 0, boost: false }, denk: 0, dx: 0, dz: 0, schietNa: 0, dwaal: Math.random() * 9 });
    return e;
  }
  weg(sid: string) { this.extra.delete(sid); if (this.s.ball.van === sid) this.los(); }
  los() { this.s.ball.van = ""; this.s.ball.nr++; }

  beginOpstelling() {
    const b = this.s.ball; Object.assign(b, { x: 0, y: BALL_RADIUS, z: 0, vx: 0, vy: 0, vz: 0, van: "" }); b.nr++;
    const n = [0, 0], tel = [0, 0]; this.s.players.forEach((p: any) => n[p.team]++);
    this.s.players.forEach((p: any, sid: string) => {
      Object.assign(p, startPlek(p.team, tel[p.team]++, n[p.team]), { vx: 0, vz: 0, glij: 0, val: 0, stamina: 1, op: false, boosting: false }); p.plekSeq++;
      const e = this.ex(sid); e.pakNa = e.druk = e.schietNa = 0;
    });
    this.pasNaar = "";
    this.s.keepers.forEach((k: any, i: number) => { Object.assign(k, { x: 0, z: -doelZ(i) * (1 - 1 / HALF_Z), rotY: i === 0 ? Math.PI : 0, vx: 0, vz: 0, glij: 0, val: 0 }); this.keeper[i] = { houdt: 0, wacht: 0, doel: 0, duik: 0 }; });
  }

  private maten(sid: string, team: number) { const l: any[] = []; this.s.players.forEach((p: any, id: string) => { if (id !== sid && p.team === team) l.push(p); }); return l; }
  private geef(sid: string, team: number) { const b = this.s.ball; b.van = sid; b.nr++; const e = this.ex(sid); e.sinds = this.t; e.druk = 0; this.laatste = sid; this.laatsteTeam = team; }

  // schot (kracht 0..1), pas of tackle van een speler. dx, dz = kijkrichting,
  // naar = de medespeler die de pas krijgt (anders kiest pas() op kijkrichting).
  trap(sid: string, soort: string, dx: number, dz: number, kracht = 0.5, naar = "") {
    const p = this.s.players.get(sid), b = this.s.ball; if (!p || p.val > 0) return false;
    if (soort === "tackel") { if (!kanGlijden(p) || b.van === sid) return false; if (dx || dz) p.rotY = Math.atan2(dx, dz); startGlij(p); this.meld("glij", p.x, p.z, sid); return true; }
    // de speler schoot misschien net voor de server hem de bal gaf: dichtbij telt ook
    if (b.van !== sid && (b.van || !bijBal(b, p, 1.5))) return false;
    if (!dx && !dz) { dx = Math.sin(p.rotY); dz = Math.cos(p.rotY); }
    const m = naar && naar !== sid ? this.s.players.get(naar) : null;
    const v = soort === "pas" ? pas(b, p, dx, dz, m?.team === p.team ? [m] : this.maten(sid, p.team)) : schot(b, p.team, dx, dz, kracht);
    b.van = ""; b.nr++; b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.y = Math.max(b.y, BALL_RADIUS); p.trapSeq++;
    this.pasNaar = ""; if (soort === "pas") this.s.players.forEach((q: any, id: string) => { 
      if (q === (v as any).naar) this.pasNaar = id;
      // wie vlak naast je staat kan de pas niet meteen oppikken, anders kom je er onder druk nooit uit
      else if (q.team !== p.team && Math.hypot(q.x - p.x, q.z - p.z) < 3) { const e = this.ex(id); e.pakNa = Math.max(e.pakNa, this.t + PAS_VRIJ); }
    });
    this.laatste = sid; this.laatsteTeam = p.team; const e = this.ex(sid); e.pakNa = this.t + 0.4;
    this.meld(soort === "pas" ? "pas" : "schot", b.x, b.z, sid, kracht); return true;
  }

  // één stap van 1/60 s. Geeft 'A' of 'B' bij een doelpunt.
  stap(): "A" | "B" | null {
    const s = this.s, b = s.ball, dt = STAP; this.t += dt;
    s.players.forEach((p: any, sid: string) => {
      const e = this.ex(sid);
      if (p.isBot) { this.denk(p, sid, e); bewegSpeler(p, e.inp, dt, { bal: b.van === sid, snel: e.niveau?.snel ?? 1 }); }
      else { if (p.glij > 0) p.glij = Math.max(0, p.glij - dt); if (p.val > 0) p.val = Math.max(0, p.val - dt); }
    });
    s.keepers.forEach((k: any, i: number) => this.keep(k, i));
    if (b.van && !b.van.startsWith("k")) {
      const p = s.players.get(b.van); if (!p || p.val > 0) this.los(); else { dribbel(b, p, dt, this.t); this.afpakken(p); }
    } else if (!b.van) { const r = bewegBal(b, dt); if (r && r !== "stuit") this.meld(r, b.x, b.z); }
    if (!b.van) this.pakken();
    if (b.van || Math.hypot(b.vx, b.vz) < 2) this.pasNaar = "";
    return doelpunt(b) as any;
  }

  private pakken() {
    const b = this.s.ball; let wie = "", wp: any = null, wd = 9;
    this.s.players.forEach((p: any, sid: string) => { if (this.t < this.ex(sid).pakNa || !bijBal(b, p, p.glij > 0 ? 1.3 : 1.05)) return; const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < wd) { wd = d; wie = sid; wp = p; } });
    if (!wp) return;
    const hard = Math.hypot(b.vx, b.vz);
    if (hard > 17 && wp.team !== this.laatsteTeam) {   // hard schot van de ander: blok, de bal ketst af
      const nx = (b.x - wp.x) / (wd || 1), nz = (b.z - wp.z) / (wd || 1), dot = b.vx * nx + b.vz * nz; if (dot < 0) { b.vx -= 1.6 * dot * nx; b.vz -= 1.6 * dot * nz; }
      b.vx *= 0.35; b.vz *= 0.35; b.vy = 3; b.nr++; this.ex(wie).pakNa = this.t + 0.25; this.meld("blok", b.x, b.z, wie); return;
    }
    this.geef(wie, wp.team); this.meld("pak", b.x, b.z, wie);
  }

  private afpakken(p: any) {
    const b = this.s.ball, van = b.van, me = this.ex(van);
    this.s.players.forEach((q: any, id: string) => {
      if (b.van !== van || q.team === p.team || q.val > 0) return; const e = this.ex(id), d = Math.hypot(b.x - q.x, b.z - q.z);
      if (q.glij > GLIJ_NA * 0.6 && d < 1.35) {   // tackle: de bal schiet los, de ander valt
        b.van = ""; b.nr++; b.vx = Math.sin(q.rotY) * 8.5; b.vz = Math.cos(q.rotY) * 8.5; b.vy = 1.5; p.val = VAL_DUUR; p.glij = 0; me.pakNa = this.t + VAL_DUUR + 0.2; this.laatste = id; this.laatsteTeam = q.team; this.meld("tackel", b.x, b.z, id); return;
      }
      if (d < 0.95 && this.t - me.sinds > 0.5 && this.t > e.pakNa) { e.druk += STAP; if (e.druk > 0.26) { me.pakNa = this.t + 0.7; this.geef(id, q.team); this.meld("afgepakt", b.x, b.z, id); } }
      else e.druk = Math.max(0, e.druk - STAP * 2);
    });
  }

  // Keeper: schuift mee met de bal, duikt bij een schot en gooit de bal uit.
  private keep(k: any, team: number) {
    const b = this.s.ball, K = this.keeper[team], id = "k" + team, eigen = -doelZ(team), kant = Math.sign(eigen), dt = STAP;
    if (b.van === id) {
      k.glij = Math.max(0, k.glij - dt); if (!k.glij) k.val = 0;
      K.houdt -= dt; k.vx = k.vz = 0; b.x = k.x + Math.sin(k.rotY) * 0.5; b.z = k.z + Math.cos(k.rotY) * 0.5; b.y = 1.1; b.vx = b.vy = b.vz = 0;
      const m = this.maten("", team).sort((p, q) => this.vrij(q, 1 - team) - this.vrij(p, 1 - team))[0];
      if (m) k.rotY += hoekVerschil(Math.atan2(m.x - k.x, m.z - k.z), k.rotY) * dt * 6;
      if (K.houdt <= 0) { const v = pas(b, k, m ? m.x - k.x : 0, m ? m.z - k.z : -kant, m ? [m] : []); b.van = ""; b.nr++; b.vx = v.vx; b.vz = v.vz; b.vy = 3.4; K.wacht = 0.8; k.trapSeq++; this.meld("uitgooi", b.x, b.z, id); }
      return;
    }
    K.wacht = Math.max(0, K.wacht - dt); if (K.duik > 0) K.duik -= dt;
    if (k.glij > 0) { k.glij = Math.max(0, k.glij - dt); if (!k.glij) k.val = 0; }
    const naar = (b.vz * kant) > 7 && !b.van, tref = naar ? (eigen - kant * 0.9 - b.z) / b.vz : 9, schotX = b.x + b.vx * tref;
    // op een schot reageert hij pas na een tel; anders staat hij op de lijn bal-doel
    if (naar && tref > 0 && tref < 1.4) K.doel += (kl(schotX, -GOAL_HALF_W, GOAL_HALF_W) - K.doel) * (1 - Math.exp(-dt * 9)); else K.doel += (kl(b.x * 0.3, -2, 2) - K.doel) * (1 - Math.exp(-dt * 5));
    const dichtbij = b.van && Math.hypot(b.x - k.x, b.z - k.z) < 3.4 && Math.abs(b.x) < 5 ? 1.5 : 0, wz = eigen - kant * (0.9 + dichtbij), v = naar ? 6.2 : 4;
    k.vx = kl((K.doel - k.x) * 9, -v, v); k.vz = kl((wz - k.z) * 6, -3, 3); k.x += k.vx * dt; k.z += k.vz * dt;
    k.rotY += hoekVerschil(Math.atan2(b.x - k.x, b.z - k.z), k.rotY) * (1 - Math.exp(-dt * 10));
    if (K.wacht > 0 || b.y > GOAL_H - 0.1) return;
    const dx = Math.abs(b.x - k.x), dz = Math.abs(b.z - k.z), hard = Math.hypot(b.vx, b.vz);
    if (naar && dz < 2.6 && dx > 0.6 && dx < 2.4 && K.duik <= 0 && tref < 0.3) { K.duik = 0.7; k.glij = 0.7; k.val = Math.sign(b.x - k.x) * kant < 0 ? 1 : 2; k.trapSeq++; }   // val 1 / 2 = duik links / rechts
    if (dz < 0.55 && dx < (k.glij > 0 ? 1.35 : 0.85)) {
      if (b.van) { const p = this.s.players.get(b.van); if (p) this.ex(b.van).pakNa = this.t + 0.8; }
      if (hard < 21 || b.van) { b.van = id; b.nr++; K.houdt = 0.9; this.meld("gepakt", b.x, b.z, id); }
      else { b.vz = -b.vz * 0.35; b.vx = (Math.sign(b.x - k.x) || 1) * (5 + Math.random() * 4); b.vy = 4; b.nr++; K.wacht = 0.5; this.meld("redding", b.x, b.z, id); }
    }
  }
  private vrij(p: any, tegen: number) { let m = 99; this.s.players.forEach((q: any) => { if (q.team === tegen) m = Math.min(m, Math.hypot(q.x - p.x, q.z - p.z)); }); return m; }

  // ── computerspelers ──
  private denk(p: any, sid: string, e: Extra) {
    const s = this.s, b = s.ball, N = e.niveau!, inp = e.inp; e.denk -= STAP; if (e.denk > 0) return; e.denk = N.denk * (0.7 + Math.random() * 0.6);
    const gz = doelZ(p.team), voor = Math.sign(gz), maten = this.maten(sid, p.team), ruis = () => (Math.random() - 0.5) * N.ruis;
    let tx = 0, tz = 0, boost = false;
    if (b.van === sid) {
      const ver = Math.abs(gz - p.z), dicht = this.voorMij(p, 1 - p.team), lang = this.t - e.sinds;
      if (ver < 13 * (0.7 + N.schot * 0.4) && Math.abs(p.x) < 11 && lang > 0.35) {
        const keeper = s.keepers[1 - p.team], hoek = (keeper.x > 0 ? -1 : 1) * (GOAL_HALF_W - 0.8) * N.schot + ruis(), gx = kl(hoek, -4, 4);
        this.trap(sid, "schot", gx - b.x, gz - b.z, 0.35 + Math.random() * 0.55 * N.schot); return;
      }
      if (dicht < 2.6 && lang > 0.5) { const vrije = maten.filter(m => this.vrij(m, 1 - p.team) > 3 && (m.z - p.z) * voor > -9).sort((a, c) => (c.z - a.z) * voor)[0]; if (vrije && Math.random() < 0.35 + 0.5 * N.schot) { this.trap(sid, "pas", vrije.x - p.x, vrije.z - p.z); return; } }
      e.dwaal += e.denk; tx = p.x * 0.85 + Math.sin(e.dwaal * 1.7 + p.x) * 4; tz = p.z + voor * 6; if (Math.abs(p.z - gz) < 9) tx = p.x * 0.4; if (dicht < 3) tx += (p.x > 0 ? -1 : 1) * 4; boost = dicht < 5 && Math.random() < N.schot;
    } else {
      const bezit = b.van && !b.van.startsWith("k") ? s.players.get(b.van) : null, onze = bezit ? bezit.team === p.team : b.van === "k" + p.team;
      const mijn = Math.hypot(b.x - p.x, b.z - p.z), krijgt = this.pasNaar && s.players.get(this.pasNaar), jager = krijgt && krijgt.team === p.team ? krijgt === p : !maten.some(m => Math.hypot(b.x - m.x, b.z - m.z) < mijn - 0.3), rij = maten.filter(m => m.x < p.x).length;
      if (!onze && (jager || mijn < 3)) {
        const T = kl(mijn / 11, 0, 0.7); tx = b.x + b.vx * T + ruis(); tz = b.z + b.vz * T + ruis(); if (bezit) tz += -voor * 0.5; boost = mijn > 4 && N.schot > 0.6;
        if (bezit && mijn < 2.3 && mijn > 1 && this.t > e.schietNa && Math.random() < N.tackel * 0.5) { e.schietNa = this.t + 2.5; this.trap(sid, "tackel", b.x + bezit.vx * 0.15 - p.x, b.z + bezit.vz * 0.15 - p.z); return; }
      } else if (onze) { const zij = maten.length ? (rij % 2 ? 1 : -1) : 1, x0 = bezit ? bezit.x : 0; tx = kl(x0 + zij * 8, -HALF_X + 3, HALF_X - 3); tz = kl((bezit ? bezit.z : p.z) + voor * (4 + rij * 4), -HALF_Z + 6, HALF_Z - 6); }
      else { tx = b.x * 0.5 + (rij - 0.5) * 6; tz = b.z - voor * 9; tz = kl(tz, -HALF_Z + 4, HALF_Z - 4); }
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), r = kl(d / 1.2, 0, 1); inp.x = d ? dx / d * r : 0; inp.z = d ? dz / d * r : 0; inp.boost = boost;
  }
  private voorMij(p: any, tegen: number) { let m = 99; const fx = Math.sin(p.rotY), fz = Math.cos(p.rotY); this.s.players.forEach((q: any) => { if (q.team !== tegen || q.val > 0) return; const x = q.x - p.x, z = q.z - p.z, d = Math.hypot(x, z); if (d < 1.4 || x * fx + z * fz > d * 0.2) m = Math.min(m, d); }); return m; }
}
export { LOOP };
