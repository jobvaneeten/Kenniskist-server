import assert from "assert";
import { testServer, wacht, tot, luisterStil } from "./hulp.js";
import { rij, VMAX, VTURBO, PLAT_H } from "../src/gedeeld/botsenArena.js";
import { potje } from "./botsenProef.js";

const STIL = ["pak", "ding", "bom", "boem", "kaats", "plof", "blok", "ram", "knap", "pong"];
const kart = (o: any = {}): any => ({ x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, drift: 0, laad: 0, turbo: 0, tol: 0, lucht: 0, ...o });
const rijd = (p: any, inp: any, sec: number) => { let boost = 0, muur = 0; for (let i = 0; i < sec * 60; i++) { const e: any = rij(p, inp, 1 / 60); boost = Math.max(boost, e.boost || 0); muur = Math.max(muur, e.muur || 0); } return { boost, muur }; };
describe("Ballonnengevecht: rijden", () => {
  it("optrekken tot topsnelheid, remmen, achteruit", () => {
    const p = kart({ x: 49, z: -40 }); rijd(p, { gas: true, stuur: 0 }, 2.5); const v = Math.hypot(p.vx, p.vz); assert.ok(v > VMAX * 0.9 && v < VMAX * 1.1, `v=${v}`); rijd(p, { rem: true, stuur: 0 }, 2); assert.ok(p.vz < -4, "rijdt achteruit");
  });
  it("drift: loslaten geeft turbo, lang volhouden geeft meer", () => {
    for (const [sec, wil] of [[0.3, 0], [0.8, 1], [1.6, 2]]) { const p = kart({ x: 0, z: 46, h: Math.PI / 2, vx: 18 }); rijd(p, { gas: true, stuur: 0.6, drift: true }, sec); const { boost } = rijd(p, { gas: true, stuur: 0 }, 0.2); assert.strictEqual(boost, wil, `${sec} s drift`); if (wil) assert.ok(Math.hypot(p.vx, p.vz) < VTURBO + 1); }
  });
  it("de helling op, bovenop rijden, eraf springen; van de grond niet door een plateau", () => {
    const p = kart({ x: 50, z: 21, h: -Math.PI / 2 }); rijd(p, { gas: true, stuur: 0 }, 1.9); assert.ok(Math.abs(p.y - PLAT_H) < 0.05, `boven: y=${p.y} x=${p.x}`);
    p.h = 0; p.vx = p.vz = 0; rijd(p, { gas: true, stuur: 0 }, 2.2); assert.ok(p.y < 0.01 && p.z > 34, `eraf: y=${p.y} z=${p.z}`);
    const q = kart({ x: 21, z: 44, h: Math.PI }); const { muur } = rijd(q, { gas: true, stuur: 0 }, 2); assert.ok(muur > 4 && q.z > 32 && q.y === 0, "botst tegen de rots");
  });
  it("computerrijders halen punten en blijven in de arena", () => {
    const p = potje(["normaal", "normaal", "normaal", "normaal"], 90); assert.ok(p.score.reduce((a, b) => a + b, 0) >= 5, `${p.score}`); assert.ok(p.snel > 7 && p.stil < 0.25, `snel ${p.snel} stil ${p.stil}`);
  }).timeout(20000);
});

describe("BotsenRoom (ballonnengevecht)", () => {
  let colyseus: Awaited<ReturnType<typeof testServer>>;
  before(async () => { colyseus = await testServer(); });
  beforeEach(async () => { await colyseus.cleanup(); });

  it("doos pakken, schieten, ballon knapt, punt; na drie ballonnen kom je terug", async () => {
    const room = await colyseus.createRoom<any>("botsen", { joinCode: "5555" });
    const a = await colyseus.connectTo(room, { name: "Sanne", color: "#e63946" }), b = await colyseus.connectTo(room, { name: "Bram", color: "geen-kleur" });
    luisterStil(a, ...STIL); luisterStil(b, ...STIL); await room.waitForNextPatch();
    const pa = room.state.players.get(a.sessionId), pb = room.state.players.get(b.sessionId), spel = (room as any).spel;
    assert.strictEqual(pa.color, "#e63946"); assert.ok(pb.color.startsWith("#") && pb.color !== pa.color, "onbekende kleur wordt een vrije kleur");
    a.send("start"); await tot(() => room.state.phase === "playing", 5000, "spelen");
    const box = room.state.boxes[6]; a.send("ik", { x: box.x, y: 0, z: box.z, h: 0, q: pa.plekSeq });
    await tot(() => !!pa.item, 2000, "ding gepakt"); assert.ok(pa.itemCount >= 1); assert.strictEqual(box.active, false);
    for (let i = 1; i <= 3; i++) {
      spel.ex(b.sessionId).veilig = 0; spel.ex(a.sessionId).cd = 0; pa.item = "bal"; pa.itemCount = 3;
      a.send("ik", { x: 49, y: 0, z: 0, h: 0, q: pa.plekSeq }); b.send("ik", { x: 49, y: 0, z: 9, h: 0, q: pb.plekSeq }); await tot(() => pa.x === 49 && pb.z === 9, 2000, "posities");
      a.send("useItem", { h: 0 }); await tot(() => pb.balloons === 3 - i, 3000, `ballon ${i}`);
    }
    assert.strictEqual(pa.score, 3); assert.strictEqual(pb.alive, false);
    await tot(() => pb.alive, 5000, "weer terug"); assert.strictEqual(pb.balloons, 3); assert.strictEqual(pb.veilig, true);
  }).timeout(25000);

  it("schild houdt een treffer tegen; met turbo rammen knapt een ballon", async () => {
    const room = await colyseus.createRoom<any>("botsen", { joinCode: "6666" });
    const a = await colyseus.connectTo(room, { name: "Sanne" }), b = await colyseus.connectTo(room, { name: "Bram" }); luisterStil(a, ...STIL); luisterStil(b, ...STIL);
    const pa = room.state.players.get(a.sessionId), pb = room.state.players.get(b.sessionId), spel = (room as any).spel;
    a.send("start"); await tot(() => room.state.phase === "playing", 5000, "spelen");
    pb.item = "schild"; pb.itemCount = 1; b.send("useItem"); await tot(() => pb.bubbel, 1000, "bubbel");
    const ram = async () => { spel.ex(b.sessionId).veilig = 0; spel.ex(a.sessionId).ram = 0; b.send("ik", { x: 49, y: 0, z: 3, h: 0, q: pb.plekSeq }); await wacht(60); a.send("ik", { x: 49, y: 0, z: 0, h: 0, t: true, q: pa.plekSeq }); await wacht(150); a.send("ik", { x: 49, y: 0, z: -20, h: 0, q: pa.plekSeq }); await wacht(60); };
    await ram(); assert.strictEqual(pb.balloons, 3); assert.strictEqual(pb.bubbel, false); await ram(); assert.strictEqual(pb.balloons, 2); assert.strictEqual(pa.score, 1);
  }).timeout(20000);
});
