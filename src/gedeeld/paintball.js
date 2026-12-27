// ═══════════════════════════════════════════════════════════════════════════
//  Paintball: kaarten, lopen en springen, en stralen (schieten, zien, camera).
//  ÉÉN BRON voor server en site.
// ═══════════════════════════════════════════════════════════════════════════
// Dit bestand staat in kenniskist-server/src/gedeeld/ en wordt met
// `npm run gedeeld` gekopieerd naar kenniskist/src/games/online/gedeeld/.
// Pas het alleen hier aan; een test in beide projecten faalt als de kopie
// afwijkt. Geen imports: het moet in Node én in de browser draaien.
//
// Een kaart is een lijst blokken [soort, x, z, halve breedte, halve diepte,
// hoogte]. Alles staat op de grond en je kunt er bovenop staan. Elke kaart is
// puntsymmetrisch: wat voor rood klopt, klopt voor blauw. Rood start op +z.

export const STRAAL = 0.42, LENGTE = 1.8, OOG = 1.5, LOOP = 6, HURK = 2.8, SPRONG = 8.3, G = 21, STAPJE = 0.62
export const LEVENS = 3, MAGAZIJN = 12, HERLAAD = 1.1, SCHOT_PAUZE = 0.17, KOGEL = 46, KOGEL_G = 4, TERUG = 3, BESCHERMD = 1.6
export const BOM_WACHT = 9, BOM_STRAAL = 3.6, BOM_V = 15, BOM_OP = 5.5, BOM_LONT = 1.5
export const DUUR = 150

const trap = (x, z, dx, dz, b, n = 3) => Array.from({ length: n }, (_, i) => ['trap', x + dx * i * 0.62, z + dz * i * 0.62, dx ? 0.32 : b, dz ? 0.32 : b, 0.55 * (i + 1)])
const HELFT = {
  dorp: { hx: 21, hz: 27, midden: [['fontein', 0, 0, 2.3, 2.3, 1.25]], helft: [
    ['huis', -14.5, 9.5, 4, 3.4, 6.2], ['huis', 14, 18.5, 3.8, 3.8, 6.8], ['dek', 12.4, 5, 3, 2.6, 2.2], ...trap(8.2, 5, 1, 0, 1.5), ['krat', 13.8, 6.6, 0.6, 0.6, 3.4],
    ['kraam', -5.4, 7.4, 1.6, 0.9, 1.15], ['kraam', 3.2, 12.6, 1.6, 0.9, 1.15], ['laag', 0, 18, 3.4, 0.4, 1.2], ['laag', -9, 17.4, 0.4, 3, 1.2], ['laag', 5.4, 7.6, 0.4, 1.8, 1.2],
    ['krat', -8.6, 2.4, 0.65, 0.65, 1.25], ['krat', -8.6, 3.75, 0.65, 0.65, 1.25], ['krat', -9.95, 3.1, 0.65, 0.65, 2.4], ['hooi', -16.6, 19.4, 1.5, 1.1, 1.5], ['put', 17.6, 11.6, 1.2, 1, 1.05],
    ['ton', 8.8, 12.4, 0.45, 0.45, 1.15], ['ton', 9.6, 13.1, 0.45, 0.45, 1.15], ['ton', -4.6, 13.6, 0.45, 0.45, 1.15], ['hooi', -17.8, 2.4, 1.1, 1.5, 1.5], ['muur', -2.6, 23.2, 0.4, 1.6, 2.6] ] },
  bos: { hx: 25, hz: 28, midden: [['stronk', 0, 0, 2.4, 2.4, 1.5]], helft: [
    ['paddo', -15, 13, 2.3, 2.3, 4.6], ['paddo', 17.5, 6.5, 2.3, 2.3, 4.6], ['dek', 6.8, 11.4, 2.6, 2.2, 2.2], ...trap(6.8, 15.5, 0, -1, 1.3), ['stam', -5.5, 5.6, 3, 0.55, 1.15], ['stam', 13.4, 17.6, 0.55, 2.8, 1.15],
    ['rots', -10.5, 3.2, 1.3, 1.1, 1.7], ['rots', 9.6, 3.4, 1.5, 1.2, 1.5], ['rots', -3.4, 13.2, 1.6, 1.2, 1.4], ['rots', -20.5, 4.4, 1.4, 1.4, 2.4], ['rots', 21.4, 16, 1.4, 1.4, 1.8], ['rots', 1.2, 20.2, 1.5, 1, 1.3],
    ['boom', -8.4, 9.4, 0.5, 0.5, 5], ['boom', 2.6, 6.6, 0.5, 0.5, 5], ['boom', 12.6, 7.6, 0.5, 0.5, 5], ['boom', -11, 19.4, 0.5, 0.5, 5], ['boom', -5.6, 18, 0.5, 0.5, 5], ['boom', 8.4, 20.6, 0.5, 0.5, 5], ['boom', 17.6, 21.4, 0.5, 0.5, 5], ['boom', -19.6, 19.6, 0.5, 0.5, 5], ['boom', -15.4, 1.6, 0.5, 0.5, 5], ['boom', 20.8, 0.8, 0.5, 0.5, 5],
    ['krat', -16.2, 8, 0.65, 0.65, 1.25], ['ton', -12, 14.4, 0.45, 0.45, 1.15] ] },
  stad: { hx: 22, hz: 29, midden: [['dek', 0, 0, 4, 4, 2.2], ['krat', 0, 0, 0.7, 0.7, 3.4]], helft: [
    ...trap(0, 5.6, 0, -1, 2), ['toren', -19.6, 12, 2.2, 2.2, 9], ['toren', 9.4, 11.4, 1.9, 1.9, 8], ['muur', -13.6, 12, 3.8, 0.55, 3.2], ['muur', -4.6, 12, 1.6, 0.55, 3.2], ['muur', 15.6, 11.4, 4.3, 0.55, 3.2], ['muur', 9.4, 5.4, 0.55, 2.4, 3.2],
    ['laag', -8, 5.2, 0.45, 2.2, 1.2], ['laag', 14.6, 4, 2.2, 0.45, 1.2], ['laag', 3.2, 17.4, 2.8, 0.45, 1.2], ['laag', -10.4, 19, 2.6, 0.45, 1.2], ['dek', 17.4, 19, 3, 3.6, 2.2], ...trap(12.6, 19.6, 1, 0, 1.4),
    ['krat', -14.6, 3.4, 0.65, 0.65, 1.25], ['krat', -14.6, 4.75, 0.65, 0.65, 2.4], ['krat', 19, 21.4, 0.6, 0.6, 3.4], ['ton', -3.6, 9.4, 0.45, 0.45, 1.15], ['ton', -2.7, 9.9, 0.45, 0.45, 1.15], ['ton', 5.8, 12.2, 0.45, 0.45, 1.15], ['ton', -18.4, 20.4, 0.45, 0.45, 1.15],
    ['put', -4.4, 22.4, 1.2, 1, 1.05], ['hooi', -17.6, 17.6, 1.5, 1.1, 1.5], ['hooi', 19.6, 7.4, 1.1, 1.5, 1.5], ['muur', 7.6, 23.6, 0.5, 1.7, 2.6] ] },
}
export const KAARTEN = {}
for (const naam in HELFT) {
  const { hx, hz, midden, helft } = HELFT[naam], blok = ([t, x, z, hw, hd, h], om) => ({ t, x: om ? -x : x, z: om ? -z : z, hw, hd, h, om: !!om })
  KAARTEN[naam] = { naam, hx, hz, blokken: [...midden.map(b => blok(b)), ...helft.map(b => blok(b)), ...helft.map(b => blok(b, 1))] }
}
const kl = (v, a, b) => (v < a ? a : v > b ? b : v)

// hoogste plek waar je op (x, z) op kunt staan als je voeten op y zijn
export function grond(K, x, z, y, r = STRAAL * 0.7) {
  let h = 0; for (const b of K.blokken) if (b.h > h && b.h <= y + STAPJE && Math.abs(x - b.x) < b.hw + r && Math.abs(z - b.z) < b.hd + r) h = b.h
  return h
}
// uit de muren duwen (cirkel tegen blokken die hoger zijn dan een opstapje)
export function duwUit(K, p, r = STRAAL) {
  for (let ronde = 0; ronde < 2; ronde++) for (const b of K.blokken) {
    if (b.h <= p.y + STAPJE) continue
    const cx = kl(p.x, b.x - b.hw, b.x + b.hw), cz = kl(p.z, b.z - b.hd, b.z + b.hd), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz
    if (d2 >= r * r) continue
    if (d2 > 1e-9) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r } else {
      const l = p.x - (b.x - b.hw), q = b.x + b.hw - p.x, o = p.z - (b.z - b.hd), v = b.z + b.hd - p.z, m = Math.min(l, q, o, v)
      if (m === l) p.x = b.x - b.hw - r; else if (m === q) p.x = b.x + b.hw + r; else if (m === o) p.z = b.z - b.hd - r; else p.z = b.z + b.hd + r
    }
  }
  p.x = kl(p.x, -K.hx + r, K.hx - r); p.z = kl(p.z, -K.hz + r, K.hz - r)
}
// Eén stap lopen. p: x y z vx vy vz los(seconden in de lucht) hurk; inp: { x, z, spring, hurk }.
// spring mag een fractie te vroeg (springt bij het neerkomen) of te laat (net van de rand) zijn.
export function beweeg(K, p, inp, dt) {
  let wx = inp.x, wz = inp.z; const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l }
  p.hurk = !!inp.hurk && p.los < 0.1; const v = p.hurk ? HURK : LOOP, max = (p.los > 0.12 ? 20 : l > 0.05 ? 58 : 46) * dt, dx = wx * v - p.vx, dz = wz * v - p.vz, d = Math.hypot(dx, dz), f = d > max ? max / d : 1
  p.vx += dx * f; p.vz += dz * f
  p.wil = inp.spring ? 0.13 : Math.max(0, (p.wil || 0) - dt)
  let sprong = false; if (p.wil > 0 && p.los < 0.1) { p.vy = SPRONG; p.los = 0.2; p.wil = 0; sprong = true }
  const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; duwUit(K, p)
  if (dt > 0) { const ex = (p.x - ox) / dt, ez = (p.z - oz) / dt; if (Math.hypot(ex - p.vx, ez - p.vz) > 0.6) { p.vx = ex; p.vz = ez } }
  const g = grond(K, p.x, p.z, p.y); p.vy -= G * dt; p.y += p.vy * dt
  if (p.y <= g || (p.vy <= 0 && p.los < 0.1 && p.y - g < STAPJE)) { const val = p.vy; p.y = g; p.vy = 0; const was = p.los; p.los = 0; return was > 0.25 ? { land: -val } : sprong ? { sprong } : null }
  p.los += dt; return sprong ? { sprong } : null
}
// Straal vanaf (ox, oy, oz) in de richting d (lengte 1): { d, nx, ny, nz } van wat hij eerst raakt, of null.
export function straal(K, ox, oy, oz, dx, dy, dz, max) {
  let best = max, nx = 0, ny = 0, nz = 0, raak = false
  if (dy < -1e-6) { const t = -oy / dy; if (t < best) { best = t; nx = 0; ny = 1; nz = 0; raak = true } }
  for (const b of K.blokken) {
    let t0 = 0, t1 = best, a = 0, s = 0, mis = false
    for (let k = 0; k < 3 && !mis; k++) {
      const o = k === 0 ? ox : k === 1 ? oy : oz, d = k === 0 ? dx : k === 1 ? dy : dz, lo = k === 0 ? b.x - b.hw : k === 1 ? 0 : b.z - b.hd, hi = k === 0 ? b.x + b.hw : k === 1 ? b.h : b.z + b.hd
      if (Math.abs(d) < 1e-7) { if (o < lo || o > hi) mis = true; continue }
      let ta = (lo - o) / d, tb = (hi - o) / d, sg = -1; if (ta > tb) { const q = ta; ta = tb; tb = q; sg = 1 }
      if (ta > t0) { t0 = ta; a = k; s = sg } if (tb < t1) t1 = tb; if (t0 > t1) mis = true
    }
    if (!mis && s && t0 < best) { best = t0; nx = a === 0 ? s : 0; ny = a === 1 ? s : 0; nz = a === 2 ? s : 0; raak = true }
  }
  return raak ? { d: best, nx, ny, nz } : null
}
export function ziet(K, a, b, ha = OOG, hb = 1.1) { const dx = b.x - a.x, dy = b.y + hb - a.y - ha, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1, r = straal(K, a.x, a.y + ha, a.z, dx / d, dy / d, dz / d, d); return !r || r.d >= d - 0.05 }
// Raakt een stukje kogelbaan (a naar b) dit lijf? Geeft de plek (0 tot 1) of -1.
export function raaktLijf(a, b, p, r = 0.62) {
  const h = p.hurk ? 1.25 : LENGTE + 0.1, dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? kl(((p.x - a.x) * dx + (p.z - a.z) * dz) / l, 0, 1) : 0
  if (Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) > r) return -1
  const y = a.y + (b.y - a.y) * t; return y > p.y - 0.05 && y < p.y + h ? t : -1
}
export function startPlek(K, team, i) { const s = team === 0 ? 1 : -1, x = [0, -4, 4, -8][i % 4]; return { x: x * s, z: (K.hz - 1.6) * s, rotY: team === 0 ? Math.PI : 0 } }
// Verfbom: vliegt in een boog, stuitert en ploft als de lont op is.
export function maakBom(x, y, z, dx, dz, vx = 0, vz = 0) { const l = Math.hypot(dx, dz) || 1; return { x, y, z, vx: dx / l * BOM_V + vx * 0.4, vy: BOM_OP, vz: dz / l * BOM_V + vz * 0.4, t: 0 } }
export function bomStap(K, b, dt) {
  b.t += dt; b.vy -= 17 * dt; let stuit = false
  const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt, in_ = (x, z) => K.blokken.some(q => q.h > b.y + 0.1 && Math.abs(x - q.x) < q.hw + 0.2 && Math.abs(z - q.z) < q.hd + 0.2) || Math.abs(x) > K.hx - 0.2 || Math.abs(z) > K.hz - 0.2
  if (in_(nx, b.z)) { b.vx *= -0.5; stuit = true } else b.x = nx
  if (in_(b.x, nz)) { b.vz *= -0.5; stuit = true } else b.z = nz
  b.y += b.vy * dt; const g = grond(K, b.x, b.z, b.y - STAPJE + 0.35, 0.1) + 0.2
  if (b.y < g) { b.y = g; if (b.vy < -2) { b.vy *= -0.42; stuit = true } else b.vy = 0; const f = Math.exp(-dt * 26); b.vx *= stuit ? 0.6 : f; b.vz *= stuit ? 0.6 : f }
  return stuit
}
