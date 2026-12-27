// ═══════════════════════════════════════════════════════════════════════════
//  Ballonnengevecht: arena-vorm en botsingen. ÉÉN BRON voor server en site.
// ═══════════════════════════════════════════════════════════════════════════
// Dit bestand staat in kenniskist-server/src/gedeeld/ en wordt met
// `npm run gedeeld` gekopieerd naar kenniskist/src/games/online/gedeeld/.
// Pas het alleen hier aan; een test in beide projecten faalt als de kopie
// afwijkt. Geen imports: het moet in Node én in de browser draaien.
//
// Vier platforms in een 2×2-grid, verbonden door vier smalle bruggen; elk
// platform heeft een helling naar de grond. Onder de bruggen kun je door.

export const ARENA_HALF = 58   // speelveld: -58..58 in x en z
export const CAR_RADIUS = 1.5
export const PLAT_H = 4.2      // hoogte van de platforms en bruggen
export const PLAT_SIZE = 22
export const CORRIDOR = 20     // open ruimte tussen twee platforms
export const BRIDGE_W = 8      // breedte van het brugdek (smaller dan CORRIDOR)
export const OFF = PLAT_SIZE / 2 + CORRIDOR / 2   // 21: midden → platform
export const RAMP_LEN = 14
export const BOM_STRAAL = 5, BOM_LONT = 1.3
export const DUUR = 150, BALLONNEN = 3, TOL = 1.0, VEILIG = 2.4, WEG = 3      // seconden: potje, tollen, onkwetsbaar, uit
export const DINGEN = ['bal', 'raket', 'bom', 'schild', 'turbo']
export const AANTAL = { bal: 3, raket: 1, bom: 2, schild: 1, turbo: 2 }
// kart-kleuren waaruit een speler kiest (en bots krijgen er een van)
export const KART_KLEUREN = ['#e63946', '#1d6fd0', '#2a9d8f', '#e9c46a', '#9b5de5', '#f4a261', '#43aa8b', '#ff6b6b']

// rampDir: naar welke kant (x) de helling van het platform loopt
export const QUADRANTS = [
  { key: 'nw', x: -OFF, z: -OFF, rampDir: -1 },
  { key: 'ne', x: OFF, z: -OFF, rampDir: 1 },
  { key: 'sw', x: -OFF, z: OFF, rampDir: -1 },
  { key: 'se', x: OFF, z: OFF, rampDir: 1 },
]
// dekking (bumpers) in de diagonale hoeken van de grond-ring
export const DIAG = OFF + PLAT_SIZE / 2 + 5
export const OBSTACLES = [
  { x: -DIAG, z: -DIAG, w: 6, d: 6 },
  { x: DIAG, z: -DIAG, w: 6, d: 6 },
  { x: -DIAG, z: DIAG, w: 6, d: 6 },
  { x: DIAG, z: DIAG, w: 6, d: 6 },
]
// blokken met een verrassing: op elk platform, op de bruggen en rondom op de grond
export const BOX_SPOTS = [
  ...QUADRANTS.map(q => ({ x: q.x, z: q.z })), { x: 0, z: -OFF, brug: true }, { x: 0, z: OFF, brug: true },
  ...[[0, 6], [0, -6], [12, 0], [-12, 0], [0, 46], [0, -46], [50, 0], [-50, 0], [50, 50], [-50, 50], [50, -50], [-50, -50]].map(([x, z]) => ({ x, z })),
]
// turbovakken: rijd eroverheen (h = de kant die ze op wijzen)
export const PADS = [[0, 40, Math.PI / 2], [0, -40, -Math.PI / 2], [53, 24, 0], [-53, -24, Math.PI], [53, -24, 0], [-53, 24, Math.PI], [6.5, 0, 0], [-6.5, 0, Math.PI]].map(([x, z, h]) => ({ x, z, h }))

export function inRect(x, z, cx, cz, hw, hd) {
  return x >= cx - hw && x <= cx + hw && z >= cz - hd && z <= cz + hd
}

// Hoogte van de grond op (x, z): platforms en bruggen op PLAT_H, hellingen
// daartussen, de rest 0.
export function heightAt(x, z) {
  const hp = PLAT_SIZE / 2, hc = CORRIDOR / 2, hb = BRIDGE_W / 2
  for (const q of QUADRANTS) if (inRect(x, z, q.x, q.z, hp, hp)) return PLAT_H
  if (inRect(x, z, 0, -OFF, hc, hb)) return PLAT_H
  if (inRect(x, z, 0, OFF, hc, hb)) return PLAT_H
  if (inRect(x, z, -OFF, 0, hb, hc)) return PLAT_H
  if (inRect(x, z, OFF, 0, hb, hc)) return PLAT_H
  for (const q of QUADRANTS) {
    const rx0 = q.x + q.rampDir * hp
    const t = q.rampDir > 0 ? (x - rx0) / RAMP_LEN : (rx0 - x) / RAMP_LEN
    if (t >= 0 && t <= 1 && z >= q.z - hp && z <= q.z + hp) return PLAT_H * (1 - t)
  }
  return 0
}

// Hoogte van de vloer voor een kart die nu op hoogte y rijdt: onder een brug
// door rijden is de grond, eroverheen het dek.
export const vloer = (x, z, y) => { const h = heightAt(x, z); return h >= PLAT_H - 0.01 && y < PLAT_H - 1.6 && !opHelling(x, z) ? 0 : h }
function opHelling(x, z) { for (const q of QUADRANTS) { const t = (q.rampDir > 0 ? x - q.x : q.x - x) - PLAT_SIZE / 2; if (t >= -1.2 && t <= RAMP_LEN && Math.abs(z - q.z) <= PLAT_SIZE / 2) return true } return false }
export const DEK_Y = PLAT_H - 1.2   // daaronder is een platform een dicht blok

// Voet van de helling: waar je moet zijn om het platform op te rijden.
export function rampFoot(q) { return { x: q.x + q.rampDir * (PLAT_SIZE / 2 + RAMP_LEN + 1.5), z: q.z } }
// muurtjes langs de hellingen (anders rijd je er van opzij tegenop)
export const LEUNING = QUADRANTS.flatMap(q => [-1, 1].map(k => ({ x: q.x + q.rampDir * (PLAT_SIZE / 2 + RAMP_LEN / 2 - 1), z: q.z + k * (PLAT_SIZE / 2 + 0.4), hw: RAMP_LEN / 2 - 1, hd: 0.4 })))

// Botsingsblokken: rand, bumpers en muurtjes; op de grond ook de platforms.
const half = ARENA_HALF
const BASIS = [
  { x: 0, z: half + 1, hw: half + 1, hd: 1 }, { x: 0, z: -half - 1, hw: half + 1, hd: 1 }, { x: half + 1, z: 0, hw: 1, hd: half + 1 }, { x: -half - 1, z: 0, hw: 1, hd: half + 1 },
  ...OBSTACLES.map(o => ({ x: o.x, z: o.z, hw: o.w / 2, hd: o.d / 2 })), ...LEUNING,
]
export const BOXES_GROND = [...BASIS, ...QUADRANTS.map(q => ({ x: q.x, z: q.z, hw: PLAT_SIZE / 2, hd: PLAT_SIZE / 2 }))]
export const BOXES_BOVEN = BASIS
export const boxesVoorHoogte = (y) => (y > DEK_Y ? BOXES_BOVEN : BOXES_GROND)

// Cirkel tegen blokken: duwt pos uit elk blok, geeft de kant van de laatste muur ({ nx, nz }) of null.
export function collideBoxes(pos, r, boxes = BOXES_GROND) {
  let raak = null
  for (const b of boxes) {
    const x0 = b.x - b.hw, x1 = b.x + b.hw, z0 = b.z - b.hd, z1 = b.z + b.hd
    const cx = Math.max(x0, Math.min(pos.x, x1)), cz = Math.max(z0, Math.min(pos.z, z1)), dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz
    if (d2 >= r * r) continue
    if (d2 > 1e-9) { const d = Math.sqrt(d2); pos.x = cx + dx / d * r; pos.z = cz + dz / d * r; raak = { nx: dx / d, nz: dz / d }; continue }
    const l = pos.x - x0, q = x1 - pos.x, o = pos.z - z0, v = z1 - pos.z, m = Math.min(l, q, o, v)
    if (m === o) { pos.z = z0 - r; raak = { nx: 0, nz: -1 } } else if (m === v) { pos.z = z1 + r; raak = { nx: 0, nz: 1 } } else if (m === l) { pos.x = x0 - r; raak = { nx: -1, nz: 0 } } else { pos.x = x1 + r; raak = { nx: 1, nz: 0 } }
  }
  return raak
}
// Zit een punt op hoogte y in een blok? (camera, projectielen)
export function hitsBoxes(x, z, y = 0) {
  for (const b of boxesVoorHoogte(y)) if (x > b.x - b.hw && x < b.x + b.hw && z > b.z - b.hd && z < b.z + b.hd) return true
  return false
}

// ── Rijden ─────────────────────────────────────────────────────────────────
// p: x y z vy h(neus) vx vz drift(-1, 0, 1) laad turbo tol; inp: { gas, rem, stuur, drift }.
// De kart rijdt waar hij heen glijdt (vx, vz), niet waar de neus wijst: bij een
// drift draait de neus alvast de bocht in. Geeft wat er gebeurde: { muur, land, boost, los }.
export const VMAX = 20, VTURBO = 30, DRIFT1 = 0.55, DRIFT2 = 1.25
export function rij(p, inp, dt) {
  const uit = {}, tolt = p.tol > 0; p.tol = Math.max(0, (p.tol || 0) - dt); p.turbo = Math.max(0, (p.turbo || 0) - dt)
  const fx = Math.sin(p.h), fz = Math.cos(p.h); let v = p.vx * fx + p.vz * fz, zij = p.vx * fz - p.vz * fx
  const st = tolt ? 0 : Math.max(-1, Math.min(1, inp.stuur || 0)), lucht = p.lucht > 0.08, V = Math.abs(v)
  if (p.drift && (!inp.drift || V < 6 || tolt)) { if (!tolt && p.laad > DRIFT1) { p.turbo = p.laad > DRIFT2 ? 1.15 : 0.6; uit.boost = p.laad > DRIFT2 ? 2 : 1 } p.drift = 0; p.laad = 0 }
  if (!p.drift && inp.drift && Math.abs(st) > 0.2 && v > 8 && !tolt) { p.drift = Math.sign(st); p.laad = 0 }
  const max = p.turbo > 0 ? VTURBO : VMAX
  if (tolt) v -= v * 2.6 * dt
  else if (p.turbo > 0) v += (VTURBO - v) * Math.min(1, dt * 6)
  else if (inp.gas) v += v < 0 ? 40 * dt : v < max ? 26 * (1.12 - v / max) * dt : (max - v) * Math.min(1, dt * 2.2)
  else if (inp.rem) v -= (v > 0 ? 38 : v > -9 ? 18 : 0) * dt
  else v -= Math.sign(v) * Math.min(V, 11 * dt)
  if (!lucht) {
    if (p.drift) { p.laad += dt * (0.75 + 0.5 * Math.max(0, st * p.drift)); p.h += p.drift * (1.75 + 1.25 * st * p.drift) * dt }
    else p.h += st * 2.55 * Math.min(1, V / 5) * (1 - 0.22 * Math.min(1, V / VMAX)) * Math.sign(v || 1) * dt
  }
  // grip: hoe snel het zijwaarts glijden ophoudt
  zij *= Math.exp(-dt * (lucht ? 0.4 : tolt ? 1.5 : p.drift ? 2.3 : 9.5)); const gx = Math.sin(p.h), gz = Math.cos(p.h), k = Math.exp(-dt * (p.drift ? 3.2 : 12))
  // de vaart draait de nieuwe richting in; bij een drift met vertraging
  const ox = fx * v + fz * zij, oz = fz * v - fx * zij, nx = gx * v + gz * zij, nz = gz * v - gx * zij; p.vx = nx + (ox - nx) * k; p.vz = nz + (oz - nz) * k
  p.x += p.vx * dt; p.z += p.vz * dt
  const r = collideBoxes(p, CAR_RADIUS, boxesVoorHoogte(p.y)); if (r) { const d = p.vx * r.nx + p.vz * r.nz; if (d < 0) { p.vx -= 1.35 * d * r.nx; p.vz -= 1.35 * d * r.nz; if (d < -4) uit.muur = -d }
    // tegen een muur gas geven: de neus draait vanzelf langs de muur, zodat je nooit vast blijft staan
    const a = Math.sin(p.h) * r.nx + Math.cos(p.h) * r.nz; if (inp.gas && !tolt && a < -0.12) { const k = Math.sin(p.h) * r.nz - Math.cos(p.h) * r.nx; p.h += (Math.abs(k) > 0.08 ? -Math.sign(k) : Math.sign(st) || 1) * -a * 3 * dt } }
  const g = vloer(p.x, p.z, p.y); p.vy = (p.vy || 0) - 30 * dt; const y = p.y + p.vy * dt
  if (y <= g + 0.02 || (p.lucht < 0.08 && p.y - g < 0.55)) { if (p.lucht > 0.25) uit.land = -p.vy; p.vy = g > p.y ? Math.min(9, (g - p.y) / Math.max(dt, 0.004)) : 0; p.y = g; p.lucht = 0 } else { p.y = y; p.lucht = (p.lucht || 0) + dt }
  return uit
}
// Projectiel: volgt de vloer, valt van randen, kaatst tegen muren. Geeft true bij een kaats.
export function rolBal(b, dt) {
  b.x += b.vx * dt; b.z += b.vz * dt; const r = collideBoxes(b, 0.5, boxesVoorHoogte(b.y)), g = vloer(b.x, b.z, b.y); b.vy = (b.vy || 0) - 30 * dt; b.y = Math.max(g, b.y + b.vy * dt); if (b.y <= g) b.vy = 0
  if (!r) return false; const d = b.vx * r.nx + b.vz * r.nz; if (d < 0) { b.vx -= 2 * d * r.nx; b.vz -= 2 * d * r.nz } return true
}
