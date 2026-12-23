// Extract and transcode the curated KartSim SFX & classic BGM bank from the
// local KartSim checkout. Loop-critical samples keep sample-exact PCM/FLAC;
// one-shot SFX and BGM use AAC-LC in MP4 (.m4a) for universal Safari/iOS and
// Chromium playback without a Vorbis worker.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { archives, json, readProjectFile, referenceImports, toolModule } from './kartsim.mjs'

const ARCHIVES = [
  'sound_fx_kart.rho',
  'sound_fx_etc.rho',
  'sound_fx_road.rho',
  'sound_fx_interface.rho',
  'sound_bgm_main.rho',
  'sound_bgm_village.rho',
  'sound_bgm_forest.rho',
  'sound_bgm_desert.rho',
  'sound_bgm_ice.rho',
  'sound_bgm_china.rho',
]

if (process.argv.includes('--list')) {
  console.log(ARCHIVES.map(name => 'mirror/p3553/' + name).join(','))
  process.exit(0)
}

const outDir = 'assets/audio'
const tmpDir = '.cache/audio-src'
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
mkdirSync(tmpDir, { recursive: true })

const ref = await toolModule('audio-extract', referenceImports + `
  export { decodeBinaryXml, attribute } from "./KartSim/client/src/codecs/binary-xml"
  export { parseRoadSoundConfig } from "./KartSim/client/src/vehicle/kart-audio-runtime"
`)
const idx = archives()
const rhoMap = new Map(idx.rho.map(entry => [entry.name, entry]))

async function readRho(rhoName, path) {
  const entry = rhoMap.get(rhoName)
  if (!entry) throw new Error('Missing archive ' + rhoName)
  return new Uint8Array(await readProjectFile(ref, { name: entry.name, entry, path }))
}

function hasRhoFile(rhoName, path) {
  return !!rhoMap.get(rhoName)?.files?.some(f => f.path === path)
}

// Discover only road sounds actually referenced by the bundled tracks.
const usedRoadSounds = new Set()
for (const { id } of json('assets/tracks.json')) {
  const raw = inflateRawSync(readFileSync('assets/tracks/' + id + '.deflate'))
  const head = JSON.parse(raw.subarray(4, raw.readUInt32LE(0)).toString())
  for (const attrs of head.attributes) {
    for (const a of attrs) if (a.name === 'sound' && a.value) usedRoadSounds.add(a.value)
  }
}

const byHash = new Map()
const files = {} // key -> filename inside assets/audio/
let totalBytes = 0

async function emit(key, rhoName, path, mode) {
  const bytes = await readRho(rhoName, path)
  const digest = createHash('sha256').update(bytes).update('\0' + mode).digest('hex')
  if (byHash.has(digest)) return byHash.get(digest)

  const src = join(tmpDir, key + (path.endsWith('.flac') ? '.flac' : '.ogg'))
  writeFileSync(src, bytes)

  let ext, args
  if (mode === 'wav') {
    ext = '.wav'
    const exactSamples = Number(execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=duration_ts', '-of', 'csv=p=0', src,
    ], { encoding: 'utf8' }).trim())
    const trim = Number.isInteger(exactSamples) && exactSamples > 0 ? ['-af', `atrim=end_sample=${exactSamples}`] : []
    args = ['-i', src, ...trim, '-c:a', 'pcm_s16le', '-ac', '1', '-map_metadata', '-1']
  } else if (mode === 'flac') {
    ext = '.flac'
    args = ['-i', src, '-c:a', 'flac', '-sample_fmt', 's16', '-compression_level', '8', '-map_metadata', '-1']
  } else if (mode === 'sfx') {
    ext = '.m4a'
    args = ['-i', src, '-c:a', 'aac', '-b:a', '48k', '-ac', '1', '-movflags', '+faststart', '-map_metadata', '-1']
  } else if (mode === 'bgm') {
    ext = '.m4a'
    args = ['-i', src, '-c:a', 'aac', '-b:a', '48k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', '-map_metadata', '-1']
  } else {
    throw new Error('Unknown mode ' + mode)
  }

  const filename = key + ext
  const dst = join(outDir, filename)
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...args, dst])
  const size = statSync(dst).size
  totalBytes += size
  files[key] = filename
  byHash.set(digest, key)
  return key
}

async function emitEngineSound(engine, name, mode = 'sfx') {
  const specific = `engine_${engine}/${name}.ogg`
  const common = `engine_common/${name}.ogg`
  if (hasRhoFile('sound_fx_kart.rho', specific)) {
    return emit(`eng_${engine.toLowerCase()}_${name}`, 'sound_fx_kart.rho', specific, mode)
  }
  if (hasRhoFile('sound_fx_kart.rho', common)) {
    return emit(`eng_common_${name}`, 'sound_fx_kart.rho', common, mode)
  }
  return undefined
}

// 1. Dual-car engine SFX (VORTEX 12 -> engine_12, ROSSA GT -> engine_V1)
const engines = {}
for (const engine of ['12', 'V1']) {
  const bank = {
    motor: await emitEngineSound(engine, 'motor', 'wav'),
    boosterStart: await emitEngineSound(engine, 'boosterStart'),
    boosterDrift: await emitEngineSound(engine, 'boosterDrift'),
    booster: await emitEngineSound(engine, 'booster'),
    boosterZone: await emitEngineSound(engine, 'boosterZone'),
    boosterJumpZone: await emitEngineSound(engine, 'boosterJumpZone'),
    boosterDelivery: await emitEngineSound(engine, 'boosterDelivery'),
    boosterPlay: await emitEngineSound(engine, 'boosterPlay'),
    dualBoosterReady: await emitEngineSound(engine, 'dualBoosterReady'),
    dualBooster: await emitEngineSound(engine, 'dualBooster'),
    charger: await emitEngineSound(engine, 'charger'),
    exceed: await emitEngineSound(engine, 'exceed'),
    transforming: (await emitEngineSound(engine, 'transforming'))
      ?? (await emit('kart_transforming', 'sound_fx_kart.rho', 'transforming.ogg', 'sfx')),
  }
  engines[engine] = Object.fromEntries(Object.entries(bank).filter(([, v]) => v))
}

// 2. Common kart, countdown, lap, reset, and interface SFX
const fx = {
  crash: await emit('fx_crash', 'sound_fx_kart.rho', 'crash.ogg', 'sfx'),
  shock: await emit('fx_shock', 'sound_fx_kart.rho', 'shock.ogg', 'sfx'),
  drift: await emit('fx_drift', 'sound_fx_kart.rho', 'drift.ogg', 'flac'),
  reset: await emit('fx_reset', 'sound_fx_etc.rho', 'reset.flac', 'sfx'),
  countN: await emit('fx_count_n', 'sound_fx_etc.rho', 'count_n.flac', 'sfx'),
  countGo: await emit('fx_count_go', 'sound_fx_etc.rho', 'count_go.flac', 'sfx'),
  lap: await emit('fx_lap', 'sound_fx_etc.rho', 'lab_count.flac', 'sfx'),
  finalLap: await emit('fx_final_lap', 'sound_fx_etc.rho', 'final_lab.flac', 'sfx'),
  slotChanger: await emit('fx_slot', 'sound_fx_etc.rho', 'slot_changer.flac', 'sfx'),
  click: await emit('ui_click', 'sound_fx_interface.rho', 'click.flac', 'sfx'),
  startButton: await emit('ui_start', 'sound_fx_interface.rho', 'startButton.flac', 'sfx'),
}

// 3. Road surface SFX from road.bml (filtered to the 16 bundled tracks)
const roadBml = await readRho('sound_fx_road.rho', 'road.bml')
const roadConfigs = ref.parseRoadSoundConfig(roadBml, ref.decodeBinaryXml, ref.attribute)
const road = []
let roadIndex = 0
for (const cfg of roadConfigs) {
  if (!usedRoadSounds.has(cfg.name)) continue
  const path = `${cfg.filename}.flac`
  if (!hasRhoFile('sound_fx_road.rho', path)) continue
  const key = await emit(`road_${roadIndex++}`, 'sound_fx_road.rho', path, cfg.spacing ? 'sfx' : 'flac')
  road.push({
    name: cfg.name,
    key,
    spacing: cfg.spacing,
    spacingLen: cfg.spacingLen,
    volume0: cfg.volume0,
    volume100: cfg.volume100,
  })
}

// 4. Classic BGM bank: menu/garage/result + all 5 classic track themes
const bgmThemes = {
  village: ['village_01.ogg', 'village_02.ogg', 'village_03.ogg', 'village_04.ogg'],
  forest: ['forest_01.ogg', 'forest_02.ogg', 'forest_03.ogg'],
  desert: ['desert_01.ogg', 'desert_02.ogg', 'desert_03.ogg', 'desert_04.ogg'],
  ice: ['ice_01.ogg', 'ice_02.ogg', 'ice_03.ogg'],
  china: ['china_01.ogg', 'china_02.ogg', 'china_03.ogg'],
}
const bgm = {
  home: await emit('bgm_single', 'sound_bgm_main.rho', 'single.ogg', 'bgm'),
  garage: await emit('bgm_shop', 'sound_bgm_main.rho', 'shop.ogg', 'bgm'),
  win: await emit('bgm_win', 'sound_bgm_main.rho', 'game_win.ogg', 'bgm'),
  lose: await emit('bgm_lose', 'sound_bgm_main.rho', 'game_lose.ogg', 'bgm'),
  themes: {},
}
for (const [theme, list] of Object.entries(bgmThemes)) {
  bgm.themes[theme] = []
  for (const file of list) {
    const stem = file.replace(/\.ogg$/i, '')
    bgm.themes[theme].push(await emit('bgm_' + stem, `sound_bgm_${theme}.rho`, file, 'bgm'))
  }
}

const manifest = { engines, fx, road, bgm }
writeFileSync('assets/audio.json', JSON.stringify(manifest, null, 2) + '\n')

// Generate static ES import map so esbuild bundles (dataurl) or emits (file) per target.
const keys = Object.keys(files).sort()
const lines = [
  '// Generated by tools/audio.mjs. Do not edit by hand.',
  ...keys.map(k => `import ${k} from '../../assets/audio/${files[k]}'`),
  '',
  'export const audioUrls: Record<string, string> = {',
  ...keys.map(k => `  ${k},`),
  '}',
  '',
]
writeFileSync('src/ui/kart-audio-assets.ts', lines.join('\n'))

rmSync(tmpDir, { recursive: true, force: true })
console.log(`Extracted ${keys.length} audio assets (${(totalBytes / 1048576).toFixed(2)} MiB) -> ${outDir}`)
