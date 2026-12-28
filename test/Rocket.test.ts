import assert from "assert";
import { potje } from "./voetbalProef.js";
import { Voetbal } from "../src/spel/voetbal.js";
import { HALF_X, HALF_Z, STAP, pas, bewegSpeler } from "../src/gedeeld/voetbalVeld.js";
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

  it("pas gaat naar de medespeler naar wie je het meest kijkt, ook opzij en achter je", () => {
    const ik = { x: 0, z: 0 }, b = { x: 0, z: -0.8 }, links = { x: -8, z: -3 }, voor = { x: 3, z: -20 }, achter = { x: 1, z: 6 }, m = [links, voor, achter];
    assert.strictEqual(pas(b, ik, 0, -1, m).naar, voor);     // verder weg, maar daar kijk je heen
    assert.strictEqual(pas(b, ik, -1, 0, m).naar, links);
    assert.strictEqual(pas(b, ik, 0, 1, m).naar, achter);
    assert.strictEqual(pas(b, ik, 0, -1, [achter]).naar, achter);   // er is altijd iemand
    assert.strictEqual(pas(b, ik, 0, -1, []).naar, null);
  });

  it("een pas komt aan, stilstaand en lopend, en alleen bij je eigen team", () => {
    const maak = (team: number, x: number, z: number) => ({ x, z, vx: 0, vz: 0, rotY: Math.PI, team, isBot: false, glij: 0, val: 0, stamina: 1, op: false, trapSeq: 0, plekSeq: 0 });
    let stil = 0, loop = 0, n = 0;
    for (const loopt of [false, true]) for (let h = 0; h < 12; h++) for (const d of [3, 6, 10, 14]) {
      const x = Math.sin(h * Math.PI / 6) * d, z = Math.cos(h * Math.PI / 6) * d; if (Math.abs(x) > HALF_X - 1 || Math.abs(z) > HALF_Z - 1) continue;
      const maat = maak(0, x, z), s: any = { players: new Map([["ik", maak(0, 0, 0)], ["maat", maat], ["ander", maak(1, 15, 22)]]), keepers: [], ball: { x: 0, y: 0.3, z: -0.8, vx: 0, vy: 0, vz: 0, van: "ik", nr: 0 } }, v = new Voetbal(s), inp = { x: loopt ? 1 : 0, z: 0, boost: false };
      if (loopt) for (let i = 0; i < 20; i++) { bewegSpeler(maat, inp, STAP); } maat.x = x; maat.z = z;
      assert.ok(v.trap("ik", "pas", 0, -1, 0.5, "ander")); assert.strictEqual(s.ball.van, "");   // een tegenstander kiezen kan niet
      let aan = false; for (let i = 0; i < 150 && !aan; i++) { if (loopt) bewegSpeler(maat, inp, STAP); v.stap(); aan = s.ball.van === "maat"; }
      if (loopt) { if (aan) loop++; } else { n++; if (aan) stil++; }
      if (!aan) console.log("mis", loopt, h, d);
    }
    assert.strictEqual(stil, n, "stilstaand komt altijd aan"); assert.ok(loop > n * 0.85, `lopend ${loop} van ${n}`);
  });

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
