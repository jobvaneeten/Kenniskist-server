import assert from "assert";
import { testServer, wacht, tot, luisterStil } from "./hulp.js";
import { KAARTEN, beweeg, straal, ziet, grond } from "../src/gedeeld/paintball.js";
import { potje } from "./paintballProef.js";

const STIL = ["schot", "bom", "boem", "raak", "blok", "uit", "pong"];
describe("Paintball: kaarten en lopen", () => {
  it("elke kaart is eerlijk (puntsymmetrisch) en alles staat binnen de schutting", () => {
    for (const K of Object.values(KAARTEN) as any[]) for (const b of K.blokken) {
      assert.ok(Math.abs(b.x) + b.hw <= K.hx + 0.01 && Math.abs(b.z) + b.hd <= K.hz + 0.01, `${K.naam} ${b.t} steekt uit`);
      assert.ok(K.blokken.some((c: any) => c.t === b.t && Math.abs(c.x + b.x) < 1e-9 && Math.abs(c.z + b.z) < 1e-9 && c.h === b.h), `${K.naam} ${b.t} heeft geen spiegelbeeld`);
    }
  });
  it("via de trap kom je op het platform, van opzij niet, en je springt over een laag muurtje", () => {
    const K = (KAARTEN as any).dorp, loop = (x: number, z: number, wx: number, wz: number, sec: number, spring = false) => { const p: any = { x, y: 0, z, vx: 0, vy: 0, vz: 0, los: 0, wil: 0 }; for (let i = 0; i < sec * 60; i++) beweeg(K, p, { x: wx, z: wz, spring: spring && i % 20 === 0, hurk: false }, 1 / 60); return p; };
    assert.ok(Math.abs(loop(6.6, 5, 1, 0, 1.1).y - 2.2) < 0.01, "bovenop na de trap");
    assert.strictEqual(loop(12, 9.5, 0, -1, 1).y, 0, "zijkant is dicht");
    const muur = K.blokken.find((b: any) => b.t === "laag" && !b.om);
    assert.ok(loop(muur.x, muur.z + 2, 0, -1, 1).z > muur.z, "lopend kom je er niet over");
    assert.ok(loop(muur.x, muur.z + 2, 0, -1, 1.2, true).z < muur.z, "springend wel");
  });
  it("een muur houdt kogels en zicht tegen", () => {
    const K = (KAARTEN as any).dorp, h = K.blokken.find((b: any) => b.t === "huis"), a = { x: h.x, y: 0, z: h.z + h.hd + 3 }, b = { x: h.x, y: 0, z: h.z - h.hd - 3 }, r: any = straal(K, a.x, 1.5, a.z, 0, 0, -1, 30);
    assert.ok(Math.abs(r.d - 3) < 1e-6 && r.nz === 1); assert.strictEqual(ziet(K, a, b), false); assert.strictEqual(grond(K, h.x, h.z, h.h), h.h);
  });
  it("computerspelers spelen op elke kaart en lopen nooit door muren", () => {
    for (const k of ["dorp", "bos", "stad"]) { const p = potje(k, 2, ["normaal", "normaal"], 90); assert.ok(p.stand[0] + p.stand[1] >= 4, `${k}: ${p.stand}`); assert.ok(p.loop > 2 && p.max < 0.6); }
  }).timeout(20000);
});

describe("PaintballRoom", () => {
  let colyseus: Awaited<ReturnType<typeof testServer>>;
  before(async () => { colyseus = await testServer(); });
  beforeEach(async () => { await colyseus.cleanup(); });

  it("drie keer raak is uit, punt voor de schutter, na drie tellen terug met bescherming", async () => {
    const room = await colyseus.createRoom<any>("paintball", { joinCode: "3333", map: "stad" });
    const a = await colyseus.connectTo(room, { name: "Sanne" }), b = await colyseus.connectTo(room, { name: "Bram" });
    luisterStil(a, ...STIL); luisterStil(b, ...STIL);
    await room.waitForNextPatch();
    assert.strictEqual(room.state.map, "stad");
    const pa = room.state.players.get(a.sessionId), pb = room.state.players.get(b.sessionId);
    assert.notStrictEqual(pa.team, pb.team);
    a.send("start"); await tot(() => room.state.phase === "playing", 5000, "spelen");

    a.send("ik", { x: 999, y: 0, z: -999, r: 1, q: pa.plekSeq });
    await tot(() => pa.x === 22 && pa.z === -29, 2000, "begrensd");
    a.send("ik", { x: -12, y: 0, z: 25, r: 0, q: pa.plekSeq }); b.send("ik", { x: -5, y: 0, z: 25, r: 0, q: pb.plekSeq });
    await tot(() => pa.x === -12 && pb.x === -5, 2000, "posities");

    const schiet = (i: number, dx: number) => a.send("schot", { i, x: -11.4, y: 1.4, z: 25, dx, dy: 0, dz: 0 }), raak = (i: number) => a.send("raak", { i, w: b.sessionId });
    raak(99); await wacht(80); assert.strictEqual(pb.hp, 3, "raak zonder schot telt niet");
    schiet(1, -1); raak(1); await wacht(120); assert.strictEqual(pb.hp, 3, "de andere kant op geschoten telt niet");
    for (let i = 2; i < 5; i++) { schiet(i, 1); raak(i); raak(i); await tot(() => pb.hp === 4 - i, 2000, "treffer " + (i - 1)); await wacht(200); }
    assert.strictEqual(pb.alive, false); assert.strictEqual(pa.score, 1); assert.strictEqual(room.state.scoreA + room.state.scoreB, 1);
    const plek = pb.plekSeq; await tot(() => pb.alive, 5000, "terug");
    assert.strictEqual(pb.hp, 3); assert.strictEqual(pb.plekSeq, plek + 1); assert.strictEqual(pb.schild, true);
  }).timeout(20000);

  it("verfbom: twee levens dichtbij, en je kunt er niet meteen nog een gooien", async () => {
    const room = await colyseus.createRoom<any>("paintball", { joinCode: "4444" });
    const a = await colyseus.connectTo(room, { name: "Sanne" }), b = await colyseus.connectTo(room, { name: "Bram" });
    luisterStil(b, ...STIL); luisterStil(a, "schot", "raak", "uit", "blok", "pong"); let bommen = 0, boem: any = null; a.onMessage("bom", () => { bommen++; }); a.onMessage("boem", (m: any) => { boem = m; });
    const pa = room.state.players.get(a.sessionId), pb = room.state.players.get(b.sessionId);
    a.send("start"); await tot(() => room.state.phase === "playing", 5000, "spelen");
    a.send("ik", { x: 6, y: 0, z: 24, r: 0, q: pa.plekSeq }); await wacht(60);
    a.send("bom", { x: 6, y: 1.4, z: 24, dx: -1, dy: 0, dz: 0 }); a.send("bom", { x: 6, y: 1.4, z: 24, dx: -1, dy: 0, dz: 0 });
    await tot(() => !!boem, 3000, "plof"); assert.strictEqual(bommen, 1);
    (room as any).spel.bommen.push({ i: 77, s: a.sessionId, team: pa.team, x: pb.x, y: 0.2, z: pb.z, vx: 0, vy: 0, vz: 0, t: 1.4 });
    await tot(() => pb.hp === 1, 2000, "twee levens kwijt");
  }).timeout(20000);
});
