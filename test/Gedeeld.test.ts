import assert from "assert";
import fs from "fs";
import path from "path";
import { heightAt, vloer, collideBoxes, BOXES_GROND, BOXES_BOVEN, BOX_SPOTS, PLAT_H, QUADRANTS, rampFoot } from "../src/gedeeld/botsenArena.js";
import { resolveBoundary, GOAL_HALF_W, GOAL_DEPTH, HALF_X, HALF_Z, schot, bewegBal, doelpunt } from "../src/gedeeld/voetbalVeld.js";

const KOP = "// KOPIE uit kenniskist-server/src/gedeeld/ (npm run gedeeld). Pas het daar aan, niet hier.\n";
const bron = path.join(process.cwd(), "src", "gedeeld");
const site = path.join(process.cwd(), "..", "kenniskist", "src", "games", "online", "gedeeld");

describe("Gedeelde arena-data (server en site)", () => {
  it("de kopie in de site is gelijk aan de bron (anders: npm run gedeeld)", function () {
    if (!fs.existsSync(site)) return this.skip();   // site staat niet naast de server (bv. op Render)
    for (const f of fs.readdirSync(bron).filter(f => f.endsWith(".js"))) {
      const verwacht = KOP + fs.readFileSync(path.join(bron, f), "utf8").replace(/\r\n/g, "\n");
      const echt = fs.existsSync(path.join(site, f)) ? fs.readFileSync(path.join(site, f), "utf8").replace(/\r\n/g, "\n") : "(ontbreekt)";
      assert.strictEqual(echt, verwacht, `${f} in de site wijkt af: draai npm run gedeeld`);
    }
  });

  it("ballonnengevecht: plateau hoog, grond laag, helling ertussen, onder een brug door rijden kan", () => {
    const q = QUADRANTS[0];
    assert.strictEqual(heightAt(q.x, q.z), PLAT_H); assert.strictEqual(heightAt(0, 0), 0);
    const voet = rampFoot(q), halverwege = heightAt(q.x + q.rampDir * 18, q.z);
    assert.ok(halverwege > 0 && halverwege < PLAT_H, "helling"); assert.strictEqual(heightAt(voet.x, voet.z), 0);
    assert.strictEqual(vloer(0, -21, 0), 0, "onder de brug"); assert.strictEqual(vloer(0, -21, PLAT_H), PLAT_H, "op de brug");
    const p = { x: q.x, z: q.z }; collideBoxes(p, 1.5, BOXES_GROND); assert.ok(Math.abs(p.x - q.x) > 10 || Math.abs(p.z - q.z) > 10, "uit het blok geduwd");
    const b = { x: q.x, z: q.z }; assert.strictEqual(collideBoxes(b, 1.5, BOXES_BOVEN), null, "bovenop vrij");
    for (const s of BOX_SPOTS) { const c = { x: s.x, z: s.z }; collideBoxes(c, 1.5, heightAt(s.x, s.z) > 1 ? BOXES_BOVEN : BOXES_GROND); assert.ok(Math.hypot(c.x - s.x, c.z - s.z) < 0.01, `doos op ${s.x},${s.z} is bereikbaar`); }
  });

  it("voetbal: rand houdt je binnen, doelmond is open tot het achternet, schot met hulp gaat tussen de palen", () => {
    const zij = resolveBoundary(50, 0, 0.6);
    assert.strictEqual(zij.x, HALF_X - 0.6); assert.strictEqual(zij.nx, -1);
    assert.ok(Math.abs(resolveBoundary(0, 40, 0.3).z - (HALF_Z + GOAL_DEPTH - 0.3)) < 1e-9, "tot het achternet");
    assert.ok(resolveBoundary(GOAL_HALF_W + 2, 40, 0.3).z <= HALF_Z - 0.3 + 1e-9, "naast het doel is de lijn dicht");
    assert.ok(resolveBoundary(0, 40, 0.5, false).z <= HALF_Z - 0.5 + 1e-9, "spelers kunnen het doel niet in");
    // een schot dat een beetje naast gericht is
    const b: any = { x: 2, y: 0.3, z: -12, vx: 0, vy: 0, vz: 0 }; Object.assign(b, schot(b, 0, 0.28, -1, 0.8));
    let goal: any = null; for (let i = 0; i < 120 && !goal; i++) { bewegBal(b, 1 / 60); goal = doelpunt(b); }
    assert.strictEqual(goal, "A");
  });
});
