import assert from "assert";
import { potje } from "./voetbalProef.js";
import { testServer, wacht, tot, luisterStil } from "./hulp.js";

describe("RocketRoom (voetbal)", () => {
  let colyseus: Awaited<ReturnType<typeof testServer>>;
  before(async () => { colyseus = await testServer(); });
  beforeEach(async () => { await colyseus.cleanup(); });

  it("teams om en om, aftellen, plek van de speler, dribbelen en schieten", async () => {
    const room = await colyseus.createRoom<any>("rocket", { joinCode: "11111" });
    const a = await colyseus.connectTo(room, { name: "Sanne" });
    const b = await colyseus.connectTo(room, { name: "Bram" });
    luisterStil(a, "bal", "pong"); luisterStil(b, "bal", "pong");
    await room.waitForNextPatch();
    const pa = room.state.players.get(a.sessionId), pb = room.state.players.get(b.sessionId), bal = room.state.ball;
    assert.strictEqual(pa.team, 0); assert.strictEqual(pb.team, 1); assert.strictEqual(pa.name, "Sanne");
    assert.strictEqual(room.state.keepers.length, 2);

    a.send("start");
    await tot(() => room.state.phase === "playing", 5000, "spelen");
    assert.strictEqual(Math.round(room.state.timeLeft), 150);

    // A loopt tegen de bal aan en heeft hem dan aan de voet
    a.send("ik", { x: 0, z: 0.7, r: Math.PI, vx: 0, vz: 0, q: pa.plekSeq });
    await tot(() => bal.van === a.sessionId, 2000, "bal aan de voet");
    // een bericht van voor de aftrap (oud plekSeq) telt niet
    a.send("ik", { x: 9, z: 9, r: 0, vx: 0, vz: 0, q: pa.plekSeq - 1 });
    await wacht(100);
    assert.ok(Math.abs(pa.x) < 1, "oude plek genegeerd");
    // hard schot naar voren (-z): de bal vliegt van A weg
    a.send("trap", { s: "schot", x: 0, z: -1, k: 1 });
    await tot(() => !bal.van && bal.vz < -10, 1000, "schot");
    assert.strictEqual(pa.trapSeq, 1);

    // buiten het veld bestaat niet
    b.send("ik", { x: 999, z: -999, r: 0, vx: 0, vz: 0, q: pb.plekSeq });
    await tot(() => Math.abs(pb.x) === 16 && Math.abs(pb.z) === 25, 2000, "begrensd");
  }).timeout(20000);

  it("doelpunt: stand, maker, nieuwe aftrap; gelijk na de tijd is verlenging met gouden goal", async () => {
    const room = await colyseus.createRoom<any>("rocket", { joinCode: "11112" });
    const a = await colyseus.connectTo(room, { name: "Sanne" });
    luisterStil(a, "bal", "pong");
    a.send("start");
    await tot(() => room.state.phase === "playing", 5000, "spelen");
    const s = room.state, scoor = () => { (room as any).spel.laatste = a.sessionId; Object.assign(s.ball, { van: "", x: 2.6, y: 0.4, z: -25.2, vx: 0, vy: 0, vz: -9 }); };
    const plek = s.players.get(a.sessionId).plekSeq;
    scoor();
    await tot(() => s.phase === "goal", 2000, "doelpunt");
    assert.strictEqual(s.scoreA, 1); assert.strictEqual(s.maker, "Sanne"); assert.strictEqual(s.players.get(a.sessionId).goals, 1);
    await tot(() => s.phase === "playing", 8000, "weer spelen");
    assert.strictEqual(s.players.get(a.sessionId).plekSeq, plek + 1, "iedereen weer op zijn plek");
    assert.ok(Math.hypot(s.ball.x, s.ball.z) < 1, "bal op de stip");
    s.scoreB = 1; s.timeLeft = 0.05;
    await tot(() => s.verlenging, 2000, "verlenging");
    assert.strictEqual(s.phase, "playing");
    scoor();
    await tot(() => s.phase === "gameover", 8000, "gouden goal beslist");
    assert.strictEqual(s.scoreA, 2);
  }).timeout(25000);

  it("computerspelers maken er een echte wedstrijd van, en goed wint van makkelijk", () => {
    const l = Array.from({ length: 6 }, () => potje(2, ["normaal", "normaal"])), n = l.reduce((q, x) => q + x.stand[0] + x.stand[1], 0) / 6;
    assert.ok(n > 1 && n < 14, `gemiddeld ${n} doelpunten`);
    const m = Array.from({ length: 4 }, () => potje(2, ["moeilijk", "makkelijk"])).reduce((q, x) => q + x.stand[0] - x.stand[1], 0);
    assert.ok(m > 4, "moeilijk wint ruim van makkelijk");
  }).timeout(20000);

  it("bots erbij en eraf alleen in de wachtkamer", async () => {
    const room = await colyseus.createRoom<any>("rocket", { joinCode: "22222" });
    const a = await colyseus.connectTo(room, { name: "Sanne" });
    a.send("addBot", "makkelijk"); a.send("addBot", "moeilijk");
    await tot(() => room.state.players.size === 3, 2000, "twee bots");
    a.send("removeBot");
    await tot(() => room.state.players.size === 2, 2000, "bot eraf");
    const bot = [...room.state.players.values()].find((p: any) => p.isBot) as any;
    assert.ok(bot.name.includes("makkelijk"));
  });
});
