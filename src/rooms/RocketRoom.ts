import { Room, Client, CloseCode } from "colyseus";
import { RocketRoomState, PlayerState } from "./schema/RocketState.js";
import { GAME_DURATION, VERLENGING, HALF_X, HALF_Z, STAP, startPlek } from "../gedeeld/voetbalVeld.js";
import { Voetbal, NIVEAU } from "../spel/voetbal.js";

// Voetbal. Regels: src/gedeeld/voetbalVeld.js (ook in de site) en
// src/spel/voetbal.ts (tackles, keepers, computerspelers). De speler loopt in
// zijn eigen browser en stuurt zijn plek; de bal is van de server.

const BOT_NAMES  = ["Bram", "Saar", "Milan", "Noor", "Sem", "Evi", "Daan", "Lotte"];
const BOT_COLORS = ["rood", "blauw", "groen", "geel", "oranje", "paars"];
const EMOTES = new Set(["hip_hop", "breakdance", "verloren", "juichen"]);
const rand = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const num = (v: any, a: number, b: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : 0; };

export class RocketRoom extends Room {
  maxClients = 6;
  state = new RocketRoomState();
  private spel = new Voetbal(this.state, (s, x, z, wie, k) => this.broadcast("bal", { s, x, z, wie, k }));
  private bots: string[] = [];
  private botNr = 0;
  private fase = 0;        // seconden tot de volgende stap van het verloop (aftellen, na een doelpunt)
  private rest = 0;        // tijd die nog niet in stappen van 1/60 is uitgerekend

  onCreate() {
    this.setPatchRate(33);
    this.state.timeLeft = GAME_DURATION;
    for (const team of [0, 1]) { const k = new PlayerState(); k.team = team; k.isBot = true; k.name = "Keeper"; k.shirt = team ? "blauw" : "rood"; k.wearing = JSON.stringify({ broek: "zwart", sokken: team ? "blauw" : "rood", schoenen: "zwart", hoofd: team ? "blauw" : "rood" }); this.state.keepers.push(k); }
    this.spel.beginOpstelling();

    // eigen plek van de speler, 20 keer per seconde
    this.onMessage("ik", (client: Client, m: any) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || this.state.phase !== "playing" || m?.q !== p.plekSeq) return;
      p.x = num(m.x, -HALF_X, HALF_X); p.z = num(m.z, -HALF_Z, HALF_Z); p.rotY = num(m.r, -1e4, 1e4);
      p.vx = num(m.vx, -13, 13); p.vz = num(m.vz, -13, 13); p.boosting = !!m.b;
    });
    this.onMessage("trap", (client: Client, m: any) => {
      if (this.state.phase !== "playing" || !["schot", "pas", "tackel"].includes(m?.s)) return;
      this.spel.trap(client.sessionId, m.s, num(m.x, -1, 1), num(m.z, -1, 1), num(m.k, 0, 1), typeof m.n === "string" ? m.n : "");
    });
    // je medespeler (bot) heeft de bal: hij speelt hem naar jou
    this.onMessage("vraag", (client: Client) => {
      const p = this.state.players.get(client.sessionId), van = this.state.ball.van, q = this.state.players.get(van);
      if (p && q?.isBot && q.team === p.team && q !== p) this.spel.trap(van, "pas", p.x - q.x, p.z - q.z, 0.5, client.sessionId);
    });

    // alleen bij lokaal ontwikkelen: bal of tijd neerzetten om iets te bekijken
    if (process.env.NODE_ENV !== "production") this.onMessage("proef", (_c: Client, m: any) => { if (m.bal) { this.spel.los(); Object.assign(this.state.ball, m.bal); } if (m.tijd !== undefined) this.state.timeLeft = m.tijd; });
    this.onMessage("ping", (client: Client, t: any) => client.send("pong", t));
    this.onMessage("start", () => { if (this.state.phase === "lobby" && this.state.players.size) this.aftellen(3); });
    this.onMessage("opnieuw", () => {
      if (this.state.phase !== "gameover") return;
      const s = this.state; s.scoreA = s.scoreB = 0; s.timeLeft = GAME_DURATION; s.verlenging = false; s.maker = "";
      s.players.forEach((p) => { p.goals = 0; }); this.spel.beginOpstelling(); s.phase = "lobby";
    });
    this.onMessage("addBot", (_c: Client, m: any) => {
      if (this.state.phase === "lobby" && this.state.players.size < this.maxClients) this.maakBot(typeof m === "string" ? m : m?.difficulty);
    });
    this.onMessage("removeBot", () => {
      const sid = this.state.phase === "lobby" && this.bots.pop();
      if (sid) { this.spel.weg(sid); this.state.players.delete(sid); this.spel.beginOpstelling(); }
    });
    this.onMessage("emote", (client: Client, naam: string) => {
      const p = this.state.players.get(client.sessionId);
      if (p && EMOTES.has(naam)) { p.emote = naam; p.emoteSeq++; }
    });
    this.setSimulationInterval((ms) => this.tik(Math.min(ms, 120) / 1000), 1000 / 30);
  }

  // het team met de minste spelers
  private team() { let a = 0, b = 0; this.state.players.forEach(p => { if (p.team) b++; else a++; }); return b < a ? 1 : 0; }

  private erbij(sid: string, p: PlayerState) {
    p.team = this.team(); Object.assign(p, startPlek(p.team, 0)); this.state.players.set(sid, p);
    if (this.state.phase === "lobby") this.spel.beginOpstelling();
  }
  onJoin(client: Client, o: { shirt?: string; wearing?: string; name?: string } = {}) {
    const p = new PlayerState();
    p.shirt = o.shirt ?? ""; p.wearing = o.wearing ?? ""; p.name = o.name ?? "Speler";
    this.erbij(client.sessionId, p);
  }
  // een naam die nog niemand heeft
  private vrijeNaam() { const al: string[] = []; this.state.players.forEach(p => al.push(p.name.split(" (")[0])); const vrij = BOT_NAMES.filter(n => !al.includes(n)); return rand(vrij.length ? vrij : BOT_NAMES); }
  private maakBot(niveau?: string) {
    const sid = "bot_" + this.botNr++, p = new PlayerState(), n = NIVEAU[niveau] ? niveau : "normaal";
    p.isBot = true; p.name = this.vrijeNaam() + (n === "normaal" ? "" : ` (${n})`); p.shirt = rand(BOT_COLORS);
    p.wearing = JSON.stringify({ broek: rand(BOT_COLORS), sokken: rand(BOT_COLORS), schoenen: rand(BOT_COLORS) });
    this.spel.ex(sid).niveau = NIVEAU[n]; this.bots.push(sid); this.erbij(sid, p);
  }

  // Wifi even weg: 30 seconden de plek vasthouden (de SDK verbindt zelf opnieuw).
  onDrop(client: Client) { this.allowReconnection(client, 30); }
  onLeave(client: Client, _code: CloseCode) { this.spel.weg(client.sessionId); this.state.players.delete(client.sessionId); }

  private aftellen(n: number) { this.state.phase = "countdown"; this.state.countdown = n; this.fase = 1; }

  private tik(dt: number) {
    const s = this.state; s.tijd += dt * 1000;
    if (s.phase === "countdown") {
      if ((this.fase -= dt) > 0) return;
      this.fase += 1; if (--s.countdown <= 0) { s.phase = "playing"; this.rest = 0; }
      return;
    }
    if (s.phase === "goal") {
      if ((this.fase -= dt) > 0) return;
      if (s.verlenging) { this.klaar(); return; }
      this.spel.beginOpstelling(); this.aftellen(2); return;
    }
    if (s.phase !== "playing") return;
    s.timeLeft -= dt;
    if (s.timeLeft <= 0) {
      if (s.scoreA === s.scoreB && !s.verlenging) { s.verlenging = true; s.timeLeft = VERLENGING; }   // gelijk: volgende goal wint
      else { s.timeLeft = 0; this.klaar(); return; }
    }
    for (this.rest += dt; this.rest >= STAP; this.rest -= STAP) {
      const g = this.spel.stap(); if (!g) continue;
      const team = g === "A" ? 0 : 1, p = s.players.get(this.spel.laatste);
      if (team) s.scoreB++; else s.scoreA++;
      s.maker = p ? p.name : ""; if (p && p.team === team) p.goals++; else if (p) s.maker = "Eigen doelpunt van " + p.name;
      s.phase = "goal"; this.fase = 3.4; break;
    }
  }
  private klaar() { this.state.phase = "gameover"; }
}
