// Alle testbestanden naast elkaar, elk met een eigen poort. Samen is dat ruim
// een minuut in plaats van drie.   npm test   of   npm test -- Rocket Botsen
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const wil = process.argv.slice(2), l = fs.readdirSync('test').filter(f => f.endsWith('.test.ts') && (!wil.length || wil.some(w => f.toLowerCase().startsWith(w.toLowerCase())))), ruis = /injected env|loaded\.|Colyseus|sponsor|github\.com|^\s*[_\\/|()\s.·-]+$|Multiplayer Framework|\\___|v0\.17|\/ \/|\|_/
let mis = 0
await Promise.all(l.map((f, i) => new Promise(klaar => {
  const p = spawn(process.execPath, ['node_modules/mocha/bin/mocha.js', '-r', 'tsx', 'test/' + f, '--exit', '--timeout', '15000'], { env: { ...process.env, TESTPOORT: String(2600 + i) } }); let uit = ''
  p.stdout.on('data', d => { uit += d }); p.stderr.on('data', d => { uit += d }); p.on('close', c => { if (c) mis++; console.log(`── ${f}\n` + uit.split('\n').filter(r => r.trim() && !ruis.test(r)).join('\n')); klaar() })
})))
console.log(mis ? `\n${mis} bestand(en) met fouten` : '\nAlles goed'); process.exit(mis ? 1 : 0)
