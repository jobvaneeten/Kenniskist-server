import { Room, Client, CloseCode } from "colyseus";
import { PaintballState, PBPlayer } from "./schema/PaintballState.js";
import { KAARTEN, DUUR } from "../gedeeld/paintball.js";
import { Paintball, NIVEAU } from "../spel/paintball.js";

// Paintball. Kaarten en lopen: src/gedeeld/paintball.js (ook in de site),
// levens, punten en computerspelers: src/spel/paintball.ts.

const NAMEN = ["Bram", "Saar", "Milan", "Noor", "Sem", "Evi", "Daan", "Lotte"];
const KLEUREN = ["rood", "blauw", "groen", "geel", "oranje", "paars"];
const rand = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const num = (v: any, a: number, b: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : 0; };

export class PaintballRoom extends Room {
  maxClients = 8;
  state = new PaintballState();
  private spel: Paintball;
  private bots: string[] = [];
  private botNr = 0;
  private fase = 0;

  onCreate(options: any) {
    this.setPatchRate(33);
    this.state.map = (KAARTEN as any)[options?.map] ? options.map : "dorp"; this.state.timeLeft = DUUR;
    this.spel = new Paintball(this.state, this.state.map, (wat, m, behalve) => this.broadcast(wat, m, behalve ? { except: this.clients.getById(behalve) } : undefined));
    const K = (KAARTEN as any)[this.state.map], ik = (c: Client) => this.state.players.get(c.sessionId), bezig = () => this.state.phase === "playing";

    this.onMessage("ik", (c: Client, m: any) => {
      const p = ik(c); if (!p?.alive || !bezig() || m?.q !== p.plekSeq) return;
      p.x = num(m.x, -K.hx, K.hx); p.y = num(m.y, 0, 14); p.z = num(m.z, -K.hz, K.hz); p.rotY = num(m.r, -1e4, 1e4); p.pitch = num(m.p, -1.5, 1.5);
      p.vx = num(m.vx, -9, 9); p.vz = num(m.vz, -9, 9); p.hurk = !!m.h; p.laadt = !!m.l;
    });
    const punt = (m: any) => { for (const k of ["x", "y", "z", "dx", "dy", "dz"]) m[k] = num(m[k], -200, 200); return m; };
    this.onMessage("schot", (c: Client, m: any) => { if (bezig() && m) this.spel.schiet(c.sessionId, { ...punt(m), i: num(m.i, 0, 1e9) }); });
    this.onMessage("raak", (c: Client, m: any) => { if (bezig() && m) this.spel.raak(c.sessionId, { i: num(m.i, 0, 1e9), w: String(m.w) }); });
    this.onMessage("bom", (c: Client, m: any) => { if (bezig() && m) this.spel.gooi(c.sessionId, punt(m)); });
    this.onMessage("ping", (c: Client, t: any) => c.send("pong", t));
    if (process.env.NODE_ENV !== "production") this.onMessage("proef", (_c: Client, m: any) => { if (m.tijd !== undefined) this.state.timeLeft = m.tijd; });

    this.onMessage("start", () => { if (this.state.phase === "lobby" && this.state.players.size) { this.spel.opstellen(); this.state.phase = "countdown"; this.state.countdown = 3; this.fase = 1; } });
    this.onMessage("opnieuw", () => {
      if (this.state.phase !== "gameover") return; const s = this.state; s.scoreA = s.scoreB = 0; s.timeLeft = DUUR;
      s.players.forEach((p) => { p.score = p.uit = 0; }); this.spel.opstellen(); s.phase = "lobby";
    });
    this.onMessage("addBot", (_c: Client, m: any) => { if (this.state.phase === "lobby" && this.state.players.size < this.maxClients) this.maakBot(typeof m === "string" ? m : m?.difficulty); });
    this.onMessage("removeBot", () => { const sid = this.state.phase === "lobby" && this.bots.pop(); if (sid) { this.spel.weg(sid); this.state.players.delete(sid); this.spel.opstellen(); } });
    this.setSimulationInterval((ms) => this.tik(Math.min(ms, 100) / 1000), 1000 / 30);
  }

  private erbij(sid: string, p: PBPlayer) {   // in het team met de minste spelers
    let a = 0, b = 0; this.state.players.forEach(q => { if (q.team) b++; else a++; }); p.team = b < a ? 1 : 0;
    this.state.players.set(sid, p); this.spel.opstellenEen(sid, p);
  }
  onJoin(client: Client, o: { shirt?: string; wearing?: string; name?: string } = {}) {
    const p = new PBPlayer(); p.shirt = o.shirt ?? ""; p.wearing = o.wearing ?? ""; p.name = o.name ?? "Speler"; this.erbij(client.sessionId, p);
  }
  // een naam die nog niemand heeft
  private vrijeNaam() { const al: string[] = []; this.state.players.forEach(p => al.push(p.name.split(" (")[0])); const vrij = NAMEN.filter(n => !al.includes(n)); return rand(vrij.length ? vrij : NAMEN); }
  private maakBot(niveau?: string) {
    const sid = "bot_" + this.botNr++, p = new PBPlayer(), n = NIVEAU[niveau] ? niveau : "normaal";
    p.isBot = true; p.name = this.vrijeNaam() + (n === "normaal" ? "" : ` (${n})`); p.shirt = rand(KLEUREN);
    p.wearing = JSON.stringify({ broek: rand(KLEUREN), sokken: rand(KLEUREN), schoenen: rand(KLEUREN) });
    this.spel.ex(sid).niveau = NIVEAU[n]; this.bots.push(sid); this.erbij(sid, p);
  }

  // Wifi even weg: 30 seconden de plek vasthouden (de SDK verbindt zelf opnieuw).
  onDrop(client: Client) { this.allowReconnection(client, 30); }
  onLeave(client: Client, _code: CloseCode) { this.spel.weg(client.sessionId); this.state.players.delete(client.sessionId); }

  private tik(dt: number) {
    const s = this.state; s.tijd += dt * 1000;
    if (s.phase === "countdown") { if ((this.fase -= dt) <= 0) { this.fase += 1; if (--s.countdown <= 0) s.phase = "playing"; } return; }
    if (s.phase !== "playing") return;
    s.timeLeft -= dt; if (s.timeLeft <= 0) { s.timeLeft = 0; s.phase = "gameover"; return; }
    this.spel.stap(dt);
  }
}
