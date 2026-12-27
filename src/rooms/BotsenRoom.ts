import { Room, Client, CloseCode } from "colyseus";
import { BotsenRoomState, BotsenPlayer, BotsenShell, BotsenBox } from "./schema/BotsenState.js";
import { ARENA_HALF, DUUR, KART_KLEUREN } from "../gedeeld/botsenArena.js";
import { Botsen, NIVEAU } from "../spel/botsen.js";

// Ballonnengevecht. Arena en rijden: src/gedeeld/botsenArena.js (ook in de
// site), dingen, punten en computerrijders: src/spel/botsen.ts.

const NAMEN = ["Bram", "Saar", "Milan", "Noor", "Sem", "Evi", "Daan", "Lotte"];
const KLEUREN = ["rood", "blauw", "groen", "geel", "oranje", "paars"];
const rand = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const num = (v: any, a: number, b: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : 0; };

export class BotsenRoom extends Room {
  maxClients = 8;
  state = new BotsenRoomState();
  private spel = new Botsen(this.state, (wat, m) => this.broadcast(wat, m), () => new BotsenShell(), () => new BotsenBox());
  private bots: string[] = [];
  private botNr = 0;
  private fase = 0;

  onCreate() {
    this.setPatchRate(33); this.state.timeLeft = DUUR; this.spel.opstellen();
    this.onMessage("ik", (c: Client, m: any) => {
      const p = this.state.players.get(c.sessionId); if (!p?.alive || this.state.phase !== "playing" || m?.q !== p.plekSeq) return;
      p.x = num(m.x, -ARENA_HALF, ARENA_HALF); p.y = num(m.y, 0, 12); p.z = num(m.z, -ARENA_HALF, ARENA_HALF); p.h = num(m.h, -1e5, 1e5); p.vx = num(m.vx, -36, 36); p.vz = num(m.vz, -36, 36);
      p.drift = num(m.d, -1, 1); p.laad = num(m.l, 0, 2); p.turbo = !!m.t; p.stuur = num(m.s, -1, 1);
    });
    this.onMessage("useItem", (c: Client, m: any) => { if (this.state.phase === "playing") this.spel.gebruik(c.sessionId, m ? { h: num(m.h, -1e5, 1e5) } : null); });
    this.onMessage("ping", (c: Client, t: any) => c.send("pong", t));
    if (process.env.NODE_ENV !== "production") this.onMessage("proef", (c: Client, m: any) => { if (m.tijd !== undefined) this.state.timeLeft = m.tijd; if (m.item) { const p = this.state.players.get(c.sessionId); p.item = m.item; p.itemCount = 3; } });

    this.onMessage("start", () => { if (this.state.phase === "lobby" && this.state.players.size) { this.spel.opstellen(); this.state.phase = "countdown"; this.state.countdown = 3; this.fase = 1; } });
    this.onMessage("opnieuw", () => {
      if (this.state.phase !== "gameover") return;
      this.state.players.forEach(p => { p.score = 0; }); this.spel.opstellen(); this.state.timeLeft = DUUR; this.state.phase = "lobby";
    });
    this.onMessage("addBot", (_c: Client, m: any) => { if (this.state.phase === "lobby" && this.state.players.size < this.maxClients) this.maakBot(typeof m === "string" ? m : m?.difficulty); });
    this.onMessage("removeBot", () => { const sid = this.state.phase === "lobby" && this.bots.pop(); if (sid) { this.spel.weg(sid); this.state.players.delete(sid); this.spel.opstellen(); } });
    this.setSimulationInterval((ms) => this.tik(Math.min(ms, 100) / 1000), 1000 / 30);
  }

  // de gekozen kleur, of een die nog niemand heeft
  private kleur(wil?: string) { if (wil && KART_KLEUREN.includes(wil)) return wil; const al: string[] = []; this.state.players.forEach(p => al.push(p.color)); const vrij = KART_KLEUREN.filter(k => !al.includes(k)); return rand(vrij.length ? vrij : KART_KLEUREN); }
  private erbij(sid: string, p: BotsenPlayer) {
    this.state.players.set(sid, p); if (this.state.phase === "lobby") this.spel.opstellen(); else { const a = Math.random() * 6.28; this.spel.neer(sid, p, Math.cos(a) * 45, Math.sin(a) * 45, true); }
  }
  onJoin(client: Client, o: { shirt?: string; wearing?: string; name?: string; color?: string } = {}) {
    const p = new BotsenPlayer(); p.shirt = o.shirt ?? ""; p.wearing = o.wearing ?? ""; p.name = o.name ?? "Speler"; p.color = this.kleur(o.color); this.erbij(client.sessionId, p);
  }
  private maakBot(niveau?: string) {
    const al: string[] = []; this.state.players.forEach(p => al.push(p.name.split(" (")[0])); const vrij = NAMEN.filter(n => !al.includes(n));
    const sid = "bot_" + this.botNr++, p = new BotsenPlayer(), n = NIVEAU[niveau] ? niveau : "normaal"; p.isBot = true; p.name = rand(vrij.length ? vrij : NAMEN) + (n === "normaal" ? "" : ` (${n})`); p.color = this.kleur();
    p.shirt = rand(KLEUREN); p.wearing = JSON.stringify({ broek: rand(KLEUREN), sokken: rand(KLEUREN), schoenen: rand(KLEUREN) }); this.spel.ex(sid).niveau = NIVEAU[n]; this.bots.push(sid); this.erbij(sid, p);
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
