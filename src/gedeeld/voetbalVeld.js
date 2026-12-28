// ═══════════════════════════════════════════════════════════════════════════
//  Voetbal: veld, lopen, bal, dribbelen, schieten. ÉÉN BRON voor server en site.
// ═══════════════════════════════════════════════════════════════════════════
// Dit bestand staat in kenniskist-server/src/gedeeld/ en wordt met
// `npm run gedeeld` gekopieerd naar kenniskist/src/games/online/gedeeld/.
// Pas het alleen hier aan; een test in beide projecten faalt als de kopie
// afwijkt. Geen imports: het moet in Node én in de browser draaien.
//
// Rood (0) verdedigt +z en speelt naar -z, blauw (1) andersom.
// Je eigen speler loopt in je eigen browser (geen vertraging); de server is de
// baas over de bal, tackles, keepers en doelpunten. De site rekent de bal met
// dezelfde functies vast vooruit.

export const HALF_X = 16, HALF_Z = 25       // van het midden tot de boarding
export const CORNER_R = 5
export const GOAL_HALF_W = 3.3, GOAL_H = 2.7, GOAL_DEPTH = 1.9
export const BALL_RADIUS = 0.3, PLAYER_RADIUS = 0.5
export const LOOP = 6.3, SPRINT = 9, MET_BAL = 0.92
export const GAME_DURATION = 150, VERLENGING = 45   // seconden
export const GLIJ_DUUR = 0.45, GLIJ_NA = 0.3, VAL_DUUR = 0.75
export const LAAD_DUUR = 0.7                 // zo lang inhouden = hardste schot
export const STAP = 1 / 60
export const PAS_VRIJ = 0.28                 // zo lang kan een tegenstander vlakbij een pas niet oppikken

const kl = (v, a, b) => (v < a ? a : v > b ? b : v)
export const hoekVerschil = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d }
export const doelZ = (team) => (team === 0 ? -HALF_Z : HALF_Z)   // het doel waar dit team op schiet

// Zet (x, z) met straal `rad` terug binnen het veld (afgeronde rechthoek met
// open doelmonden). nx, nz = naar binnen wijzende kant van wat je raakte.
export function resolveBoundary(x, z, rad, inDoel = true) {
  let ax = Math.abs(x), az = Math.abs(z)
  const sx = x < 0 ? -1 : 1, sz = z < 0 ? -1 : 1
  let nx = 0, nz = 0
  if (inDoel && ax < GOAL_HALF_W && az > HALF_Z - rad) {
    const zij = GOAL_HALF_W - rad, achter = HALF_Z + GOAL_DEPTH - rad
    if (az > HALF_Z && ax > zij) { ax = zij; nx = -sx }
    if (az > achter) { az = achter; nz = -sz }
    // schampt de paal: iets naar binnen
    if (az <= HALF_Z && ax > zij) { ax = zij; nx = -sx }
    return { x: sx * ax, z: sz * az, nx, nz, net: az > HALF_Z }
  }
  const CX = HALF_X - CORNER_R, CZ = HALF_Z - CORNER_R
  if (ax > CX && az > CZ) {
    const dx = ax - CX, dz = az - CZ, d = Math.hypot(dx, dz) || 1, max = CORNER_R - rad
    if (d > max) { ax = CX + dx * max / d; az = CZ + dz * max / d; nx = -sx * dx / d; nz = -sz * dz / d }
    return { x: sx * ax, z: sz * az, nx, nz, net: false }
  }
  if (ax > HALF_X - rad) { ax = HALF_X - rad; nx = -sx }
  if (az > HALF_Z - rad) { az = HALF_Z - rad; nz = -sz }
  return { x: sx * ax, z: sz * az, nx, nz, net: false }
}

// ── Lopen ──────────────────────────────────────────────────────────────────
// p: x z vx vz rotY stamina op(gebruikt) glij val; inp: { x, z, boost }.
// Vaart opbouwen en afremmen in plaats van meteen vol of stil.
export function bewegSpeler(p, inp, dt, { bal = false, snel = 1, straal = PLAYER_RADIUS } = {}) {
  let wx = inp.x, wz = inp.z; const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l }
  const wil = l > 0.08
  if (p.stamina <= 0.001) p.op = true; else if (p.stamina > 0.22) p.op = false
  const boost = !!inp.boost && wil && !p.op && !(p.val > 0) && !(p.glij > 0)
  p.stamina = kl(p.stamina + dt * (boost ? -0.3 : 0.2), 0, 1); p.boosting = boost
  if (p.val > 0) { p.val = Math.max(0, p.val - dt); const r = Math.exp(-dt * 5); p.vx *= r; p.vz *= r }
  else if (p.glij > 0) {   // glijden: eerst hard vooruit, dan overeind komen
    p.glij = Math.max(0, p.glij - dt); const f = p.glij > GLIJ_NA ? 11.5 : 11.5 * Math.pow(p.glij / GLIJ_NA, 1.6)
    p.vx = Math.sin(p.rotY) * f; p.vz = Math.cos(p.rotY) * f
  } else {
    const v = (boost ? SPRINT : LOOP) * snel * (bal ? MET_BAL : 1), dx = wx * v - p.vx, dz = wz * v - p.vz, d = Math.hypot(dx, dz), max = (wil ? 44 : 34) * dt, f = d > max ? max / d : 1
    p.vx += dx * f; p.vz += dz * f
    if (wil) p.rotY += hoekVerschil(Math.atan2(wx, wz), p.rotY) * (1 - Math.exp(-dt * 15))
  }
  const r = resolveBoundary(p.x + p.vx * dt, p.z + p.vz * dt, straal, false); p.x = r.x; p.z = r.z
}
export const kanGlijden = (p) => !(p.val > 0) && !(p.glij > 0)
export function startGlij(p) { p.glij = GLIJ_DUUR + GLIJ_NA }

// ── Bal ────────────────────────────────────────────────────────────────────
// Rolt, stuitert en kaatst. Geeft terug wat hij raakte: '' | 'wand' | 'paal' | 'net' | 'stuit'.
export function bewegBal(b, dt) {
  let raak = ''; const los = b.y > BALL_RADIUS + 0.01 || b.vy > 0
  if (los) b.vy -= 19 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt
  if (b.y <= BALL_RADIUS) { b.y = BALL_RADIUS; if (b.vy < -1.6) { b.vy *= -0.56; b.vx *= 0.9; b.vz *= 0.9; raak = 'stuit' } else b.vy = 0 }
  const v = Math.hypot(b.vx, b.vz)
  if (v > 0) { const n = Math.max(0, v - (los ? 0.3 : 1.7 + v * 0.42) * dt); b.vx *= n / v; b.vz *= n / v }
  // lat en alles boven het doel is dicht
  const bij = Math.abs(b.z) > HALF_Z - BALL_RADIUS && Math.abs(b.x) < GOAL_HALF_W, dieper = Math.abs(b.z) > HALF_Z + 0.05
  const open = bij && (dieper || b.y < GOAL_H - BALL_RADIUS * 0.6), r = resolveBoundary(b.x, b.z, BALL_RADIUS, open)
  if (dieper && open && b.y > GOAL_H - BALL_RADIUS) { b.y = GOAL_H - BALL_RADIUS; if (b.vy > 0) b.vy = 0 }
  if (r.nx || r.nz) {
    const dot = b.vx * r.nx + b.vz * r.nz
    if (dot < 0) { const k = r.net ? 1.12 : 1.72; b.vx -= k * dot * r.nx; b.vz -= k * dot * r.nz; if (r.net) { b.vx *= 0.5; b.vz *= 0.5 } if (dot < -2.5) raak = r.net ? 'net' : bij || (Math.abs(b.z) > HALF_Z - 0.6 && Math.abs(Math.abs(b.x) - GOAL_HALF_W) < 0.45 && b.y < GOAL_H + 0.3) ? 'paal' : 'wand' }
  }
  b.x = r.x; b.z = r.z
  return raak
}
// De bal blijft bij de voeten: hij rolt mee met kleine tikjes, verder vooruit als je sprint.
export function dribbel(b, p, dt, t) {
  const v = Math.hypot(p.vx, p.vz), f = v / SPRINT, ver = 0.72 + f * (0.34 + 0.2 * Math.sin(t * 10.5))
  const k = 1 - Math.exp(-dt * 17), tx = p.x + Math.sin(p.rotY) * ver, tz = p.z + Math.cos(p.rotY) * ver, ox = b.x, oz = b.z
  b.x += (tx - b.x) * k + p.vx * dt * (1 - k); b.z += (tz - b.z) * k + p.vz * dt * (1 - k)
  const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 0.001) { b.x = p.x + dx / d * 0.6; b.z = p.z + dz / d * 0.6 }
  b.y += (BALL_RADIUS - b.y) * (1 - Math.exp(-dt * 14))
  const r = resolveBoundary(b.x, b.z, BALL_RADIUS); b.x = r.x; b.z = r.z; b.vy = 0
  if (dt > 0) { b.vx = (b.x - ox) / dt; b.vz = (b.z - oz) / dt }
}
export const bijBal = (b, p, r = 1.05) => b.y < 1.25 && !(p.val > 0) && Math.hypot(b.x - p.x, b.z - p.z) < r

// ── Schieten en passen ─────────────────────────────────────────────────────
// Schot in de richting dx, dz met kracht 0..1. Wijs je ongeveer naar het doel,
// dan gaat de bal ook binnen de palen (jij kiest de hoek met je richting).
export function schot(b, team, dx, dz, kracht) {
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const k = kl(kracht, 0, 1), v = 14 + 15 * k, gz = doelZ(team), ver = (gz - b.z) / (dz || 1e-6)
  let vy = 1.2 + 4.8 * k
  if (dz * (gz - b.z) > 0 && Math.abs(gz - b.z) < 32) {
    const x = b.x + dx * ver, over = Math.abs(x) - (GOAL_HALF_W - 0.55), marge = 1.5 + Math.abs(gz - b.z) * 0.16
    if (over < marge) { const doel = kl(x, -(GOAL_HALF_W - 0.55), GOAL_HALF_W - 0.55), ex = doel - b.x, ez = gz - b.z, e = Math.hypot(ex, ez) || 1; dx = ex / e; dz = ez / e; const t = e / v, hoog = b.y + vy * t - 9.5 * t * t; if (hoog > 2.1) vy = (2.05 - b.y + 9.5 * t * t) / t }
  }
  return { vx: dx * v, vy, vz: dz * v }
}
// Pas naar de medespeler naar wie je het meest kijkt (kleinste hoek), ook als hij
// naast of achter je staat. Staan er twee in dezelfde lijn, dan de dichtstbijzijnde.
// De bal gaat naar waar hij straks loopt. Zonder medespelers: gewoon vooruit.
export function pas(b, ik, dx, dz, maten) {
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const kijk = Math.atan2(dx, dz); let m = null, bs = Infinity
  for (const q of maten) { const ex = q.x - ik.x, ez = q.z - ik.z, s = Math.abs(hoekVerschil(Math.atan2(ex, ez), kijk)) + Math.hypot(ex, ez) * 0.004; if (s < bs) { bs = s; m = q } }
  if (!m) return { vx: dx * 12, vy: 0.6, vz: dz * 12, naar: null }
  let ex = 0, ez = 0, d = 0, v = 12
  for (let i = 0, T = 0.45; i < 3; i++) {   // hoe verder weg, hoe langer de bal onderweg is
    ex = kl(m.x + (m.vx || 0) * T, 1 - HALF_X, HALF_X - 1) - b.x; ez = kl(m.z + (m.vz || 0) * T, 1 - HALF_Z, HALF_Z - 1) - b.z
    d = Math.hypot(ex, ez) || 0.01; v = kl(8.5 + d * 0.66, 10, 27); T = Math.min(1, d / v * 1.1)
  }
  return { vx: ex / d * v, vy: d > 15 ? 3.2 : 0.8, vz: ez / d * v, naar: m }
}
// Ligt de bal helemaal in een doel? 'A' (rood scoort, doel op -z), 'B' of null.
export function doelpunt(b) {
  if (Math.abs(b.x) > GOAL_HALF_W || b.y > GOAL_H) return null
  return b.z < -HALF_Z - BALL_RADIUS ? 'A' : b.z > HALF_Z + BALL_RADIUS ? 'B' : null
}
export function startPlek(team, i, n = 3) {
  const s = team === 0 ? 1 : -1, r = [[0, 4.2], [-6, 9], [6, 9]][i % 3], x = n === 1 ? 0 : r[0]
  return { x: x * s, z: r[1] * s, rotY: team === 0 ? Math.PI : 0 }
}
