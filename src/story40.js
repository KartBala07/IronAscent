// Iron Man: Ultron Protocol — cinematic boss campaign layer.
// Grounded, close-quarters action against Ultron's evolving legion. Uses the
// existing flight/motion/destruction engine, but drives its own combat state:
// multi-phase Ultron boss, sentry drones, telegraphed slams, parries with
// slow-motion counters, QTEs, repulsor hit tests and a Unibeam finisher.
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'

const V = T.Vector3, PI = Math.PI, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0)
const clamp = T.MathUtils.clamp, lerp = T.MathUtils.lerp, rand = Math.random
const COMBO = ['punch', 'cross', 'kick', 'uppercut']
const MELEE = {punch: 13, cross: 16, kick: 19, uppercut: 27}
const MELEE_RANGE = {punch: 3.7, cross: 3.9, kick: 4.4, uppercut: 4.2}
const ARENA = {x: 0, z: 312, r: 26}
const BOSS_MAX = 1200
const VOICE = typeof STORY_VOICE !== 'undefined' ? STORY_VOICE : {}

function fallbackBoss() {
  const g = new T.Group()
  const mat = new T.MeshStandardMaterial({color: 0x15171a, metalness: .9, roughness: .32})
  const red = new T.MeshBasicMaterial({color: 0xff3a1f})
  const body = new T.Mesh(new T.SphereGeometry(1, 16, 12), mat); body.scale.set(.85, 1.15, .55); body.position.y = 1.8; g.add(body)
  const head = new T.Mesh(new T.SphereGeometry(.34, 14, 10), mat); head.position.y = 3.2; g.add(head)
  for (const s of [-1, 1]) {
    const eye = new T.Mesh(new T.SphereGeometry(.075, 8, 6), red); eye.position.set(s * .13, 3.24, .29); g.add(eye)
    const arm = new T.Mesh(new T.CylinderGeometry(.17, .23, 1.5, 8), mat); arm.position.set(s * 1.05, 1.9, 0); arm.rotation.z = s * .22; g.add(arm)
    const leg = new T.Mesh(new T.CylinderGeometry(.2, .17, 1.25, 8), mat); leg.position.set(s * .38, .68, 0); g.add(leg)
  }
  const core = new T.Mesh(new T.SphereGeometry(.17, 10, 8), red); core.position.set(0, 2.15, .46); g.add(core)
  return g
}

async function decodeUltron() {
  if (typeof ULTRON_GLB !== 'string' || !ULTRON_GLB) return null
  let u8
  if (typeof Uint8Array.fromBase64 === 'function') u8 = Uint8Array.fromBase64(ULTRON_GLB)
  else {
    const bin = atob(ULTRON_GLB); u8 = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  }
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

function ringMesh(r, color = 0xff3a1c) {
  const mesh = new T.Mesh(
    new T.RingGeometry(.9, 1, 56),
    new T.MeshBasicMaterial({color, transparent: true, opacity: .62, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending})
  )
  mesh.rotation.x = -PI / 2
  mesh.renderOrder = 4
  return mesh
}

function droneMesh() {
  const g = new T.Group()
  const metal = new T.MeshStandardMaterial({color: 0x1c2026, metalness: .88, roughness: .3})
  const dark = new T.MeshStandardMaterial({color: 0x0c0e12, metalness: .6, roughness: .45})
  const glow = new T.MeshBasicMaterial({color: 0xff3a1a})
  const core = new T.Mesh(new T.OctahedronGeometry(.56, 0), metal); core.scale.y = 1.28; g.add(core)
  const head = new T.Mesh(new T.SphereGeometry(.27, 12, 8), dark); head.position.set(0, .12, .38); g.add(head)
  const eye = new T.Mesh(new T.SphereGeometry(.115, 10, 8), glow); eye.position.set(0, .16, .61); g.add(eye)
  const ring = new T.Mesh(new T.TorusGeometry(.82, .055, 8, 28), dark); ring.rotation.x = PI / 2; g.add(ring)
  for (const s of [-1, 1]) {
    const fin = new T.Mesh(new T.BoxGeometry(.1, .52, .62), metal); fin.position.set(s * .78, .02, 0); fin.rotation.z = s * .28; g.add(fin)
    const jet = new T.Mesh(new T.SphereGeometry(.12, 8, 6), glow); jet.position.set(s * .78, -.3, 0); g.add(jet)
  }
  g.userData.mats = [metal, dark]
  return g
}

export function createStory(ctx) {
  const {scene, camera, hero, pos, vel, heading, lateral, land, blocks, fx, debris, sound, actions, view,
    setLighting, setWeather, setLock, placePlayer, addShake} = ctx
  const $ = id => document.getElementById(id)
  const dom = {
    root: $('storyHud'), objective: $('storyObjective'), chapter: $('storyChapter'), goal: $('storyGoal'),
    boss: $('storyBoss'), bossPhase: $('storyBossPhase'), bossHpText: $('storyBossHp'), bossFill: $('storyBossFill'),
    dialog: $('storyDialog'), speaker: $('storySpeaker'), line: $('storyLine'),
    qte: $('storyQte'), qteKey: $('storyQteKey'), qteText: $('storyQteText'), qteFill: $('storyQteFill'),
    prompt: $('storyPrompt'), promptText: $('storyPromptText'), banner: $('storyBanner'),
    bannerSmall: $('storyBannerSmall'), bannerBig: $('storyBannerBig'), parry: $('storyParry'),
    end: $('storyEnd'), endSmall: $('storyEndSmall'), endTitle: $('storyEndTitle'), endText: $('storyEndText'), again: $('storyAgain')
  }
  const pedGroup = scene.getObjectByName('Pedestrians')
  let active = false, stage = 'idle', locked = false, cinematic = false, slowmo = 0, camSnap = true
  let clock = 0, dialog = null, barkMsg = null, qte = null, bannerTime = 0, parryTime = 0
  let finisherReady = false, finisherDone = false, finisher = null, deadShown = false
  let meleeDelivered = false, spaceQueued = false, finisherQueued = false
  const stats = {parried: 0, meleeHits: 0, hpShots: 0, qteWins: 0, qteFails: 0, damageDealt: 0, damageTaken: 0, voicePlayed: 0}
  let objectiveText = '', chapterText = ''

  // ---------------- Ultron rig ----------------
  const bossRoot = new T.Group(); bossRoot.name = 'Ultron'; bossRoot.visible = false; scene.add(bossRoot)
  const placeholder = fallbackBoss(); bossRoot.add(placeholder)
  const glowLight = new T.PointLight(0xff3818, 26, 18, 1.7); glowLight.position.set(0, 2.4, .5); bossRoot.add(glowLight)
  const eyeLight = new T.PointLight(0xff5a2a, 10, 8, 2); eyeLight.position.set(0, 3.2, .6); bossRoot.add(eyeLight)
  let modelReady = false
  const loadPromise = (async () => {
    try {
      const data = await decodeUltron(); if (!data) return
      const loader = new GLTFLoader()
      await new Promise((resolve, reject) => loader.parse(data, '', gltf => {
        const model = gltf.scene
        model.traverse(o => {
          if (o.isMesh || o.isSkinnedMesh) {
            o.frustumCulled = false; o.castShadow = true
            if (o.material) {
              const m = o.material
              const glow = m.name === 'UltronGlow'
              m.metalness = glow ? .12 : .42
              m.roughness = glow ? .34 : .56
              m.envMapIntensity = .2
              if (!glow) m.color.setRGB(.58, .62, .7)
              m.emissiveIntensity = glow ? 4.0 : 1.6
              m.needsUpdate = true
            }
          }
        })
        model.scale.setScalar(1.64)
        bossRoot.remove(placeholder)
        bossRoot.add(model)
        modelReady = true
        resolve()
      }, reject))
    } catch (err) {
      console.warn('Ultron model fallback:', err?.message || err)
    }
  })()

  // ---------------- enemies & effects ----------------
  const boss = {x: 0, z: 303, phase: 1, state: 'hidden', stateT: 0, cd: 2, stagger: 0, staggerMeter: 0,
    entrance: 0, hp: BOSS_MAX, atk: null, flash: 0, face: 0}
  const drones = [], orbs = [], telegraphs = [], shockwaves = [], rings = []
  let orbPool = []
  for (let i = 0; i < 22; i++) {
    const core = new T.Mesh(new T.SphereGeometry(.27, 10, 8), new T.MeshBasicMaterial({color: 0xff7a36}))
    const halo = new T.Mesh(new T.SphereGeometry(.46, 10, 8), new T.MeshBasicMaterial({color: 0xff3a16, transparent: true, opacity: .28, depthWrite: false, blending: T.AdditiveBlending}))
    core.add(halo); core.visible = false; scene.add(core)
    orbPool.push({mesh: core, pos: new V(), vel: new V(), alive: false, life: 0, dmg: 8, big: false})
  }
  function spawnOrb(from, dir, speed, dmg, big = false) {
    const o = orbPool.find(q => !q.alive) || orbPool[0]
    o.alive = true; o.pos.copy(from); o.vel.copy(dir).normalize().multiplyScalar(speed); o.life = 4.5; o.dmg = dmg; o.big = big
    o.mesh.visible = true; o.mesh.position.copy(from); o.mesh.scale.setScalar(big ? 1.55 : 1)
  }
  function fireAtPlayer(from, speed, dmg, spread = 0, big = false) {
    const target = pos.clone().add(new V(0, 1.15, 0))
    const dir = target.sub(from).normalize()
    if (spread) dir.x += (rand() - .5) * spread, dir.y += (rand() - .5) * spread * .45, dir.z += (rand() - .5) * spread
    dir.normalize()
    spawnOrb(from, dir, speed, dmg, big)
  }
  function ring(x, z, radius, color, life, opacity = .55) {
    const m = ringMesh(radius, color); m.material.opacity = opacity
    m.position.set(x, land.ground(x, z) + .055, z); scene.add(m)
    rings.push({m, r: radius, age: 0, life}); return m
  }
  function telegraph(x, z, radius, duration, color = 0xff3a1c) {
    const m = ringMesh(radius, color); m.position.set(x, land.ground(x, z) + .06, z); m.scale.setScalar(.15); scene.add(m)
    const t = {m, radius, age: 0, dur: duration}; telegraphs.push(t); return t
  }
  function shockwave(x, z, maxR, speed, dmg, delay = 0, color = 0xff5a24) {
    const m = ringMesh(maxR, color); m.position.set(x, land.ground(x, z) + .08, z); m.scale.setScalar(.4); m.visible = delay <= 0; scene.add(m)
    shockwaves.push({m, x, z, r: .4, maxR, speed, dmg, hit: false, delay, age: 0}); }
  function spawnDrone(x, z, hp = 56) {
    const g = droneMesh(); scene.add(g)
    const d = {group: g, hp, maxHp: hp, alive: true, pos: new V(x, 3.4, z), angle: rand() * PI * 2,
      radius: 5.5 + rand() * 4.5, height: 2.6 + rand() * 2.2, speed: .75 + rand() * .5, dir: rand() < .5 ? 1 : -1,
      shootCD: 1.4 + rand() * 2, flash: 0, phase: rand() * 6}
    drones.push(d); return d
  }
  function clearDrones() { for (const d of drones) scene.remove(d.group); drones.length = 0 }
  function clearOrbs() { for (const o of orbs) {} for (const o of orbPool) { o.alive = false; o.mesh.visible = false } }
  function clearFxLists() {
    for (const t of telegraphs) scene.remove(t.m); telegraphs.length = 0
    for (const s of shockwaves) scene.remove(s.m); shockwaves.length = 0
    for (const r of rings) scene.remove(r.m); rings.length = 0
  }
  function removeMesh(list, i) { scene.remove(list[i].m); list.splice(i, 1) }

  // ---------------- UI ----------------
  function setText(el, text) { if (el && el.textContent !== text) el.textContent = text }
  function objective(chapter, goal) {
    if (chapter !== chapterText) { chapterText = chapter; setText(dom.chapter, chapter) }
    if (goal !== objectiveText) { objectiveText = goal; setText(dom.goal, goal) }
  }
  function banner(small, big, dur = 2.3) {
    setText(dom.bannerSmall, small); setText(dom.bannerBig, big)
    dom.banner.hidden = true; void dom.banner.offsetWidth; dom.banner.hidden = false
    dom.banner.style.animation = 'none'; void dom.banner.offsetWidth; dom.banner.style.animation = ''
    bannerTime = dur
  }
  function showParry() {
    dom.parry.classList.remove('show'); void dom.parry.offsetWidth; dom.parry.classList.add('show'); parryTime = .85
  }
  function showEnd(small, title, text, button) {
    setText(dom.endSmall, small); setText(dom.endTitle, title); setText(dom.endText, text); setText(dom.again, button)
    dom.end.hidden = false
  }
  function hideEnd() { dom.end.hidden = true }

  // ---------------- voice over ----------------
  let voiceAudio = null
  function stopVoice() {
    if (voiceAudio) { try { voiceAudio.pause(); voiceAudio.currentTime = 0 } catch {} voiceAudio = null }
    try { window.speechSynthesis?.cancel() } catch {}
  }
  function playVoice(id, speaker, text) {
    stopVoice()
    if (!id) return
    const v = VOICE[id]
    if (v?.data) {
      stats.voicePlayed++
      const a = new Audio('data:audio/mpeg;base64,' + v.data)
      a.volume = .96; voiceAudio = a
      a.play().catch(() => {})
    } else if (window.speechSynthesis && text) {
      stats.voicePlayed++
      const u = new SpeechSynthesisUtterance(text)
      u.pitch = speaker === 'ULTRON' ? .35 : speaker === 'JARVIS' ? 1.15 : .8
      u.rate = speaker === 'ULTRON' ? .86 : 1.02
      window.speechSynthesis.speak(u)
    }
  }

  // ---------------- dialog ----------------
  function speak(lines, opts = {}) {
    dialog = {lines, index: 0, timer: 0, dur: 0, opts}
    dom.dialog.hidden = false
    showLine()
    if (opts.lock !== false) {
      locked = true; cinematic = true; camSnap = true; setLock(true); document.body.classList.add('story-cinematic')
    }
  }
  function showLine() {
    const l = dialog.lines[dialog.index]
    setText(dom.speaker, l[0]); setText(dom.line, l[1]); dialog.timer = 0
    dialog.dur = l[3] ?? (typeof l[2] === 'string' && VOICE[l[2]] ? VOICE[l[2]].dur : 4.4)
    playVoice(typeof l[2] === 'string' ? l[2] : null, l[0], l[1])
  }
  function advanceDialog() {
    if (!dialog) return
    dialog.index++
    if (dialog.index < dialog.lines.length) { showLine(); return }
    const opts = dialog.opts; dialog = null; dom.dialog.hidden = true; stopVoice()
    if (opts.lock !== false) unlock()
    opts.onDone?.()
  }
  function bark(speaker, line, id) {
    if (dialog) return
    barkMsg = {speaker, line, timer: VOICE[id]?.dur ?? 3.1}
    dom.dialog.hidden = false; setText(dom.speaker, speaker); setText(dom.line, line)
    playVoice(id || null, speaker, line)
  }
  function unlock() {
    locked = false; cinematic = false; setLock(false); document.body.classList.remove('story-cinematic')
  }

  // ---------------- damage to player ----------------
  function hurtPlayer(amount, dir) {
    if (stage !== 'boss' && stage !== 'sentries' && stage !== 'qte') return 0
    const before = actions.state.action
    const loss = actions.hurt(amount, dir)
    if (actions.state.action === 'parry' && before !== 'parry') { parrySuccess(); return 0 }
    if (loss > 0) {
      stats.damageTaken += loss; addShake?.(.11); flashScreen()
      if (actions.dead) enterDeath()
    }
    return loss
  }
  function flashScreen() { const f = $('flash'); if (f) { f.style.opacity = .65; f.style.background = '#ff3a1c' } }
  function parrySuccess() {
    stats.parried++
    slowmo = Math.max(slowmo, .85); showParry()
    boss.stagger = Math.max(boss.stagger, 1.7); boss.state = 'stagger'; boss.atk = null
    boss.hp = Math.max(1, boss.hp - 24); stats.damageDealt += 24
    const chest = bossPos().add(new V(0, 2.1, 0))
    fx.flash(chest, 0xffd27a, 2.2, .16); fx.hit(chest, new V(0, 0, 1), 1.2); fx.wave(pos.clone().addScaledVector(UP, 1), 3.6)
    sound.combat('parry'); addShake?.(.08)
    checkPhaseThresholds()
  }

  // ---------------- damage to enemies ----------------
  function bossPos() { return new V(bossRoot.position.x, land.ground(bossRoot.position.x, bossRoot.position.z), bossRoot.position.z) }
  function bossAlive() { return stage === 'boss' || stage === 'qte' || stage === 'finisher' || stage === 'cutscene' }
  function damageDrone(d, amount, point, dir) {
    if (!d.alive) return
    d.hp -= amount; d.flash = 1
    fx.hit(point, dir.clone().negate(), .55)
    if (d.hp <= 0) {
      d.alive = false; scene.remove(d.group)
      fx.flash(point, 0xffa346, 1.8, .12); fx.hit(point, new V(0, 1, 0), 1.1)
      debris.hit(point, UP.clone(), 1.05, true); sound.impact(true); addShake?.(.05)
      bark('JARVIS', 'Sentry down.', 'j7')
      if (stage === 'sentries' && drones.every(q => !q.alive)) onSentriesCleared()
    } else sound.combat('hit')
  }
  function damageBoss(amount, source = 'melee') {
    if (stage !== 'boss' || boss.entrance > 0) return
    const mult = boss.state === 'stagger' ? 1.38 : 1
    const dmg = amount * mult
    boss.hp = Math.max(1, boss.hp - dmg); stats.damageDealt += dmg; boss.flash = 1
    if (source === 'melee') {
      boss.staggerMeter += dmg * 1.15
      if (boss.staggerMeter >= 100 && boss.stagger <= 0) {
        boss.staggerMeter = 0; boss.stagger = 1.35; boss.state = 'stagger'; boss.atk = null
        const p = bossPos().add(new V(0, 1.9, 0))
        fx.flash(p, 0xffc66a, 1.7, .13); fx.wave(bossPos(), 5); sound.impact(true); bark('JARVIS', 'He is staggered — hit him now.', 'j5')
      }
    }
    checkPhaseThresholds()
  }
  function checkPhaseThresholds() {
    if (stage !== 'boss') return
    const frac = boss.hp / BOSS_MAX
    if (boss.phase === 1 && frac <= .66) { beginQte(2); return }
    if (boss.phase === 2 && frac <= .33) { beginQte(3); return }
    if (frac <= .25 && !finisherReady) {
      finisherReady = true; dom.prompt.hidden = false
      setText(dom.promptText, 'UNIBEAM FINISHER')
      objective('FINAL BLOW', 'Press F to fire the Unibeam')
      bark('JARVIS', 'His core is exposed. Fire the Unibeam!', 'j6')
    }
  }

  // ---------------- melee & repulsors ----------------
  function updateMelee() {
    const s = actions.state, act = s.action, ph = s.phase
    if (!COMBO.includes(act)) { if (['idle', 'block', 'parry', 'dodge', 'backroll', 'hurt'].includes(act)) meleeDelivered = false; return }
    if (ph < .34) meleeDelivered = false
    if (meleeDelivered || ph < .44) return
    meleeDelivered = true
    const range = MELEE_RANGE[act], dmg = MELEE[act] || 14
    const fwd = heading.clone().setY(0).normalize()
    const origin = pos.clone().addScaledVector(UP, 1)
    let best = null, bestD = 1e9
    const consider = (center, radius, target, kind) => {
      const to = center.clone().sub(origin); const flat = new V(to.x, 0, to.z); const dist = flat.length()
      if (dist > range + radius || Math.abs(to.y) > 3.2) return
      const dir = dist > .01 ? flat.clone().normalize() : fwd.clone()
      if (dir.dot(fwd) < .08) return
      if (dist < bestD) { bestD = dist; best = {target, kind, point: center.clone().addScaledVector(fwd, -radius * .55), dir: fwd.clone()} }
    }
    if (stage === 'boss' && boss.entrance <= 0) consider(bossPos().add(new V(0, 1.95, 0)), 1.5, boss, 'boss')
    for (const d of drones) if (d.alive) consider(d.pos, .75, d, 'drone')
    if (!best) return
    stats.meleeHits++
    fx.hit(best.point, best.dir.clone().negate(), .85); fx.flash(best.point, 0xffc36a, 1.05, .07)
    sound.combat('hit'); addShake?.(.045)
    if (best.kind === 'boss') damageBoss(dmg, 'melee'); else damageDrone(best.target, dmg * 1.15, best.point, best.dir)
  }
  function shotTest(origin, dir, maxDist) {
    let best = null
    const test = (center, radius, enemy, kind) => {
      const oc = center.clone().sub(origin); const t = oc.dot(dir)
      if (t < 0 || t > maxDist) return
      const d2 = oc.lengthSq() - t * t; if (d2 > radius * radius) return
      const hitT = Math.max(0, t - Math.sqrt(radius * radius - d2))
      if (!best || hitT < best.distance) best = {distance: hitT, point: origin.clone().addScaledVector(dir, hitT), normal: dir.clone().negate(), enemy, kind}
    }
    if (stage === 'boss' && boss.entrance <= 0) test(bossPos().add(new V(0, 2.05, 0)), 1.72, boss, 'boss')
    for (const d of drones) if (d.alive) test(d.pos, .82, d, 'drone')
    return best
  }
  function shotApply(hit, amount, laser) {
    if (!hit) return
    stats.hpShots++
    fx.hit(hit.point, hit.normal, laser ? .72 : .95, laser); fx.flash(hit.point, laser ? 0xfff0c4 : 0xffb24a, 1.15, .075)
    sound.combat('hit'); addShake?.(laser ? .018 : .036)
    if (hit.kind === 'boss') damageBoss(amount * (laser ? .55 : 1), laser ? 'beam' : 'repulsor')
    else damageDrone(hit.enemy, amount * (laser ? 1.5 : 1.15), hit.point, hit.normal.clone().negate())
  }

  // ---------------- stages ----------------
  function setStage(name) { stage = name }
  function startStory() {
    stopVoice(); active = true; stage = 'intro'; clock = 0; slowmo = 0; deadShown = false; camSnap = true
    finisherReady = false; finisherDone = false; finisher = null; qte = null; dialog = null; barkMsg = null
    boss.phase = 1; boss.hp = BOSS_MAX; boss.stagger = 0; boss.staggerMeter = 0; boss.entrance = 0; boss.atk = null; boss.state = 'hidden'; boss.flash = 0
    for (const k of Object.keys(stats)) stats[k] = 0
    clearDrones(); clearOrbs(); clearFxLists()
    bossRoot.visible = false; bossRoot.rotation.set(0, 0, 0); bossRoot.scale.setScalar(1)
    dom.root.hidden = false; dom.boss.hidden = true; dom.dialog.hidden = true; dom.qte.hidden = true
    dom.prompt.hidden = true; dom.end.hidden = true; dom.banner.hidden = true; dom.parry.classList.remove('show')
    document.body.classList.add('story-active'); document.body.classList.remove('story-cinematic')
    if (pedGroup) pedGroup.visible = false
    actions.reset(); setLighting?.(true); setWeather?.('mist')
    placePlayer(0, 320, 0, 3.9, .95)
    loadPromise.catch(() => {})
    objective('CHAPTER 1 · THE BROKEN SKY', 'Survive the plaza')
    speak([
      ['ULTRON', 'Stark. You built me to save the world. I will finish the job.', 'u1'],
      ['TONY', 'You call this saving? This city is a graveyard.', 't1'],
      ['JARVIS', 'Sentry signatures converging. Recommend immediate evasive action.', 'j1']
    ], {onDone: startSentries})
  }
  function startSentries() {
    stage = 'sentries'; unlock(); clearDrones()
    objective('CHAPTER 1 · FIRST CONTACT', 'Destroy Ultron\'s sentries')
    spawnDrone(-8, 311); spawnDrone(8, 309); spawnDrone(0, 302)
    bark('JARVIS', 'Three sentries inbound. Repulsors and strikes are live.', 'j3')
  }
  function onSentriesCleared() {
    if (stage !== 'sentries') return
    stage = 'cutscene'; clearOrbs(); locked = true; cinematic = true; setLock(true); document.body.classList.add('story-cinematic')
    camSnap = true
    bossRoot.visible = true; boss.state = 'entrance'; boss.entrance = 3.8; boss.x = 0; boss.z = 303; boss.phase = 1; boss.hp = BOSS_MAX
    bossRoot.position.set(boss.x, 18, boss.z)
    objective('CHAPTER 1 · THE SINGULARITY', 'Ultron has arrived')
    speak([
      ['ULTRON', 'Sentries are a courtesy. I am the correction.', 'u2'],
      ['TONY', 'Then this is between you and me. No more drones.', 't2'],
      ['ULTRON', 'You mistake me for a machine you can unplug. I am already everywhere.', 'u3']
    ], {onDone: startBoss})
  }
  function startBoss() {
    stage = 'boss'; unlock(); dom.boss.hidden = false
    boss.entrance = 0; boss.state = 'hover'; boss.cd = 1.5; boss.stagger = 0
    boss.hp = Math.min(boss.hp, BOSS_MAX); applyPhaseLook()
    objective('CHAPTER 1 · THE SINGULARITY', 'Break Ultron\'s chassis')
    banner('PHASE I', 'THE SINGULARITY')
    bark('JARVIS', 'He telegraphs every strike. Guard just before impact — or tap K to parry.', 'j4')
  }
  function beginQte(next) {
    if (stage !== 'boss') return
    camSnap = true; bannerTime = 0; dom.banner.hidden = true; dom.parry.classList.remove('show'); barkMsg = null
    if (!dialog) dom.dialog.hidden = true
    stage = 'qte'; clearOrbs(); boss.atk = null; boss.state = 'stagger'; boss.stagger = Math.max(boss.stagger, 1.2)
    locked = true; cinematic = true; setLock(true); document.body.classList.add('story-cinematic')
    dom.prompt.hidden = true; dom.boss.hidden = false
    qte = {next, key: 'SPACE', text: next === 2 ? 'BREAK THE IMPACT' : 'SHATTER THE CORE', timer: 2.1, max: 2.1, resolved: false}
    dom.qte.hidden = false; setText(dom.qteKey, 'SPACE'); setText(dom.qteText, qte.text); dom.qteFill.style.transform = 'scaleX(1)'
  }
  function resolveQte(success) {
    if (!qte || qte.resolved) return
    qte.resolved = true; const next = qte.next; dom.qte.hidden = true
    stats[success ? 'qteWins' : 'qteFails']++
    stage = 'cutscene'
    if (success) {
      slowmo = Math.max(slowmo, .75); showParry(); setText(dom.parry, 'COUNTER'); parryTime = .95
      boss.hp = Math.max(BOSS_MAX * (next === 2 ? .5 : .2), boss.hp - 55); stats.damageDealt += 55
      const p = bossPos().add(new V(0, 2, 0)); fx.flash(p, 0xffe2a6, 2.4, .2); fx.wave(p, 7); fx.hit(p, UP.clone(), 1.4); addShake?.(.16); sound.impact(true)
    } else {
      const dir = pos.clone().sub(bossPos()).setY(0).normalize()
      actions.hurt(15, dir); stats.damageTaken += 15; addShake?.(.15); sound.combat('hurt')
    }
    const lines = next === 2 ? [
      ['ULTRON', 'You improved. So have I.', 'u4'],
      ['JARVIS', 'New chassis telemetry — phase two. He is venting plasma.', 'j2']
    ] : [
      ['ULTRON', 'There will be no upgrade after this, Stark.', 'u5'],
      ['TONY', 'Good. I was getting tired of your voice.', 't3']
    ]
    speak(lines, {onDone: () => startPhase(next)})
  }
  function startPhase(next) {
    stage = 'boss'; unlock(); dom.qte.hidden = true; camSnap = true
    boss.phase = next; boss.stagger = 0; boss.staggerMeter = 0; boss.state = 'hover'; boss.cd = .85
    boss.hp = Math.max(boss.hp, BOSS_MAX * (next === 2 ? .36 : .13))
    applyPhaseLook(); spawnDrone(-7, 307); spawnDrone(7, 305)
    banner(next === 2 ? 'PHASE II' : 'PHASE III', next === 2 ? 'OVERCLOCK' : 'EXTINCTION')
    objective(next === 2 ? 'CHAPTER 1 · OVERCLOCK' : 'CHAPTER 1 · EXTINCTION', next === 2 ? 'Survive the Overclock' : 'End Ultron')
    bark('JARVIS', next === 2 ? 'Guard breakers are live. Use the dodge and wait for his recovery.' : 'Reactor at critical. He is faster — stay close and parry.', next === 2 ? 'j8' : 'j9')
  }
  function applyPhaseLook() {
    const p = boss.phase
    glowLight.intensity = p === 1 ? 12 : p === 2 ? 18 : 26
    eyeLight.intensity = p === 1 ? 5 : p === 2 ? 8 : 12
    setText(dom.bossPhase, p === 1 ? 'PHASE I · THE SINGULARITY' : p === 2 ? 'PHASE II · OVERCLOCK' : 'PHASE III · EXTINCTION')
  }
  function beginFinisher() {
    if (!finisherReady || stage !== 'boss' || finisherDone) return
    stage = 'finisher'; finisher = {t: 0, exploded: false}; finisherDone = true; camSnap = true; bannerTime = 0; dom.banner.hidden = true
    barkMsg = null; if (!dialog) dom.dialog.hidden = true
    locked = true; cinematic = true; setLock(true); document.body.classList.add('story-cinematic'); parryTime = 0; dom.parry.classList.remove('show'); setText(dom.parry, 'PARRY')
    dom.prompt.hidden = true; clearOrbs(); for (const d of drones) if (d.alive) { d.alive = false; scene.remove(d.group) } drones.length = 0
    boss.state = 'stagger'; boss.stagger = 99; boss.atk = null; slowmo = .5
    objective('FINAL BLOW', 'UNIBEAM')
    makeBeam()
  }
  let beam = null, beamGlow = null, beamLight = null
  function makeBeam() {
    const geo = new T.CylinderGeometry(.2, .44, 1, 18, 1, true); geo.translate(0, .5, 0)
    beam = new T.Mesh(geo, new T.MeshBasicMaterial({color: 0xeaf9ff, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false})); beam.visible = false; beam.renderOrder = 20; scene.add(beam)
    beamGlow = new T.Mesh(geo.clone(), new T.MeshBasicMaterial({color: 0x57c8ff, transparent: true, opacity: .7, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false})); beamGlow.scale.set(2.4, 1, 2.4); beamGlow.renderOrder = 19; beam.add(beamGlow)
    beamLight = new T.PointLight(0x8fdcff, 0, 46, 1.6); scene.add(beamLight)
  }
  function updateBeam(show) {
    if (!beam) return
    beam.visible = show; beamLight.intensity = show ? 95 : 0
    if (!show) return
    const a = pos.clone().add(new V(0, 1.2, 0)); const b = bossPos().add(new V(0, 2.05, 0))
    const dir = b.clone().sub(a); const len = dir.length(); dir.normalize()
    beam.position.copy(a); beam.quaternion.setFromUnitVectors(UP, dir); beam.scale.set(1, len, 1)
    beamLight.position.copy(a).addScaledVector(dir, len * .92)
    beam.rotation.y += .2
  }
  function updateFinisher(dt) {
    finisher.t += dt
    const activeBeam = finisher.t > .3 && !finisher.exploded
    updateBeam(activeBeam)
    if (finisher.t > .3 && finisher.t < 1.35) {
      const p = bossPos().add(new V(rand() * .8 - .4, 1.4 + rand() * 1.4, rand() * .8 - .4))
      fx.hit(p, UP.clone(), .7); if (Math.random() < .35) { fx.flash(p, 0xffd07a, .8, .04); debris.hit(p, DOWN.clone(), .45, true) }
    }
    if (finisher.t >= 1.35 && !finisher.exploded) {
      finisher.exploded = true; boss.hp = 0
      const c = bossPos().add(new V(0, 2, 0))
      fx.flash(c, 0xfff0c8, 3.2, .3); fx.wave(bossPos(), 18); fx.hit(c, UP.clone(), 2.2)
      debris.hit(c, DOWN.clone(), 2.4, true); debris.breach(c, new V(0, 0, -1), 2.1); sound.collapse(2.3); addShake?.(.36)
      for (let i = 0; i < 5; i++) { const q = c.clone().add(new V(rand() * 4 - 2, rand() * 3 - 1, rand() * 4 - 2)); fx.flash(q, 0xff7a30, 1.9, .16); fx.hit(q, UP.clone(), 1.2) }
      slowmo = Math.max(slowmo, .55)
    }
    if (finisher.t > 2.55) { updateBeam(false); endVictory() }
  }
  function endVictory() {
    if (stage === 'victory') return
    stopVoice()
    stage = 'victory'; cinematic = true; locked = true; setLock(true); camSnap = true; document.body.classList.add('story-cinematic')
    bossRoot.visible = false; dom.boss.hidden = true; dom.prompt.hidden = true; dom.qte.hidden = true
    objective('EPILOGUE', 'Ultron Protocol terminated')
    unlock(); locked = true; cinematic = true; setLock(true); document.body.classList.add('story-cinematic')
    showEnd('ULTRON PROTOCOL COMPLETE', 'ULTRON DEFEATED',
      `The legion goes dark. Armor integrity ${Math.max(1, Math.round(actions.stats().hp))}% · Parries ${stats.parried} · QTE wins ${stats.qteWins}/${stats.qteWins + stats.qteFails} · Hits landed ${stats.meleeHits + stats.hpShots}.`,
      'PLAY AGAIN')
    document.body.classList.add('story-cinematic')
  }
  function enterDeath() {
    if (stage === 'dead' || stage === 'victory') return
    stopVoice()
    stage = 'dead'; deadShown = true; camSnap = true; clearOrbs(); clearDrones(); clearFxLists()
    dom.prompt.hidden = true; dom.qte.hidden = true; dom.dialog.hidden = true; dom.boss.hidden = true
    locked = true; cinematic = true; setLock(true); document.body.classList.add('story-cinematic')
    showEnd('CRITICAL FAILURE', 'STARK DOWN', 'Ultron adapts with every second you stay on the ground. Guard the tells, parry the sweep, and use the pillars to break his stare.', 'RETRY CHAPTER')
  }
  function stop() {
    stopVoice(); active = false; dialog = null; qte = null; locked = false; cinematic = false; slowmo = 0
    setLock(false); clearDrones(); clearOrbs(); clearFxLists(); updateBeam(false); bossRoot.visible = false
    dom.root.hidden = true; dom.boss.hidden = true; dom.dialog.hidden = true; dom.qte.hidden = true
    dom.prompt.hidden = true; dom.end.hidden = true; dom.banner.hidden = true
    document.body.classList.remove('story-active', 'story-cinematic')
    if (pedGroup) pedGroup.visible = true
  }

  // ---------------- enemy update ----------------
  function updateBoss(dt) {
    if (!bossRoot.visible) return
    const playerY = pos.y
    const px = pos.x, pz = pos.z
    const b = boss
    b.flash = Math.max(0, b.flash - dt * 5)
    if (b.entrance > 0) { updateRig(dt); return }
    const dx = px - b.x, dz = pz - b.z, dist = Math.hypot(dx, dz) || .001
    b.face = Math.atan2(dx, dz)
    if (stage !== 'boss') { updateRig(dt); return }
    if (b.stagger > 0) {
      b.stagger -= dt
      if (b.stagger <= 0) { b.stagger = 0; b.state = 'hover'; b.cd = 1.15; b.atk = null }
      updateRig(dt); return
    }
    const speed = b.phase === 1 ? 2.0 : b.phase === 2 ? 3.0 : 4.0
    if (b.state === 'hover') {
      // hover around the player at a readable distance
      const want = b.phase === 1 ? 7.4 : b.phase === 2 ? 6.4 : 5.4
      const toward = (dist - want)
      let vx = dx / dist * clamp(toward, -1, 1) * speed + -dz / dist * .7
      let vz = dz / dist * clamp(toward, -1, 1) * speed + dx / dist * .7
      b.x += vx * dt; b.z += vz * dt
      // arena leash
      const cx = b.x - ARENA.x, cz = b.z - ARENA.z, cr = Math.hypot(cx, cz)
      if (cr > 20) { b.x = ARENA.x + cx / cr * 20; b.z = ARENA.z + cz / cr * 20 }
      b.cd -= dt
      if (b.cd <= 0) chooseAttack(dist)
    } else if (b.state === 'windup') {
      b.stateT -= dt
      if (b.atk) b.atk.t = Math.max(0, b.stateT)
      if (b.stateT <= 0) resolveAttack(dist)
    } else if (b.state === 'recover') {
      b.stateT -= dt
      if (b.atk?.type === 'volley' && b.atk.left > 0) {
        b.atk.timer -= dt
        if (b.atk.timer <= 0) {
          b.atk.timer = .15; b.atk.left--
          fireAtPlayer(new V(b.x, land.ground(b.x, b.z) + 2.25, b.z).addScaledVector(new V(dx, 0, dz).normalize(), 1.2), 23 + b.phase * 2, 8 + b.phase, .05 * b.phase, true)
          sound.shot(false, 0, 7)
        }
      }
      if (b.stateT <= 0) { b.state = 'hover'; b.atk = null; b.cd = b.phase === 1 ? 1.6 + rand() * .5 : b.phase === 2 ? 1.1 + rand() * .45 : .75 + rand() * .35 }
    } else if (b.state === 'dash') {
      b.stateT -= dt
      const d = b.atk.dir
      b.x += d.x * 30 * dt; b.z += d.z * 30 * dt
      const nd = Math.hypot(px - b.x, pz - b.z)
      if (nd < 3.5 && !b.atk.hit) {
        b.atk.hit = true; const dir = new V(px - b.x, 0, pz - b.z).normalize()
        hurtPlayer(17 + b.phase * 2, dir); fx.wave(new V(b.x, .05, b.z), 3.2); sound.impact(true); addShake?.(.1)
      }
      if (b.stateT <= 0) { b.state = 'recover'; b.stateT = .55; b.atk = {type: 'dashEnd'} }
    }
    updateRig(dt)
  }
  function chooseAttack(dist) {
    const b = boss, r = rand(), p = b.phase
    let type
    if (dist < 5.2 && r < .62) type = 'sweep'
    else if (p === 1) type = r < .55 ? 'slam' : 'volley'
    else if (p === 2) type = r < .32 ? 'dash' : r < .66 ? 'slam' : 'volley'
    else type = r < .36 ? 'dash' : r < .62 ? 'nova' : r < .82 ? 'slam' : 'volley'
    const bp = new V(b.x, 0, b.z)
    b.atk = {type, dir: new V(pos.x - b.x, 0, pos.z - b.z).normalize(), hit: false, left: 0, timer: 0}
    if (type === 'sweep') {
      b.state = 'windup'; b.stateT = .66; b.atk.dur = .66
      b.atk.tele = telegraph(b.x, b.z, 5.5, .66, 0xff4a20)
    } else if (type === 'slam') {
      const R = p === 3 ? 10.5 : 8.6
      b.state = 'windup'; b.stateT = p === 3 ? .82 : 1.0; b.atk.dur = b.stateT; b.atk.radius = R
      b.atk.tele = telegraph(b.x, b.z, R, b.stateT, 0xff6a28)
    } else if (type === 'volley') {
      b.state = 'windup'; b.stateT = .52; b.atk.dur = .52
      b.atk.left = p === 1 ? 3 : p === 2 ? 4 : 5
      b.atk.tele = telegraph(b.x, b.z, 3.2, .52, 0xff8a3a)
    } else if (type === 'dash') {
      b.state = 'windup'; b.stateT = .45; b.atk.dur = .45
      b.atk.tele = telegraph(b.x, b.z, 4.2, .45, 0xff3a2a)
    } else if (type === 'nova') {
      b.state = 'windup'; b.stateT = .9; b.atk.dur = .9; b.atk.radius = 13.5
      b.atk.tele = telegraph(b.x, b.z, 13.5, .9, 0xff2a1a)
    }
    sound.combat('charge')
  }
  function resolveAttack(dist) {
    const b = boss, a = b.atk
    if (!a) { b.state = 'recover'; b.stateT = .5; return }
    const groundY = land.ground(b.x, b.z)
    const bp = new V(b.x, groundY, b.z)
    if (a.type === 'sweep') {
      if (dist < 5.6) { const dir = new V(pos.x - b.x, 0, pos.z - b.z).normalize(); hurtPlayer(15 + b.phase * 2, dir) }
      fx.wave(bp, 5.2); fx.hit(bp.clone().setY(groundY + 1), UP.clone(), 1); sound.impact(true); addShake?.(.09)
      b.state = 'recover'; b.stateT = .72
    } else if (a.type === 'slam') {
      const R = a.radius || 8.6
      shockwave(b.x, b.z, R, 19 + b.phase * 2, 14 + b.phase * 3, 0, 0xff5a1e)
      fx.wave(bp, Math.min(11, R)); debris.hit(bp.clone().setY(groundY + .05), UP.clone(), 1.45, true)
      sound.collapse(Math.min(1.8, R / 6)); addShake?.(.18)
      blocks.damage(bp.clone().setY(groundY + .4), 2.4, UP.clone(), null, false)
      b.state = 'recover'; b.stateT = 1.0
    } else if (a.type === 'volley') {
      a.timer = 0; a.left = a.left || 3
      b.state = 'recover'; b.stateT = .5 + a.left * .15
      sound.combat('cascade')
    } else if (a.type === 'dash') {
      b.state = 'dash'; b.stateT = .56; sound.trick?.('dodge'); addShake?.(.06)
    } else if (a.type === 'nova') {
      shockwave(b.x, b.z, 12, 15, 16, 0, 0xff3a1a)
      shockwave(b.x, b.z, 17, 13, 16, .26, 0xff7a2a)
      fx.wave(bp, 12); sound.collapse(1.6); addShake?.(.22)
      b.state = 'recover'; b.stateT = 1.15
    }
  }
  function updateDrones(dt) {
    const center = stage === 'sentries' ? new V(ARENA.x, 0, 315) : bossPos()
    for (const d of drones) {
      if (!d.alive) continue
      d.flash = Math.max(0, d.flash - dt * 5)
      d.angle += d.dir * d.speed * dt
      const tx = center.x + Math.cos(d.angle) * d.radius
      const tz = center.z + Math.sin(d.angle) * d.radius
      const ty = land.ground(tx, tz) + d.height + Math.sin(clock * 2.1 + d.phase) * .28
      d.pos.x = lerp(d.pos.x, tx, 1 - Math.exp(-dt * 2.4))
      d.pos.z = lerp(d.pos.z, tz, 1 - Math.exp(-dt * 2.4))
      d.pos.y = lerp(d.pos.y, ty, 1 - Math.exp(-dt * 3))
      d.group.position.copy(d.pos)
      const fxDir = pos.clone().setY(pos.y + 1.1).sub(d.pos)
      d.group.rotation.y = Math.atan2(fxDir.x, fxDir.z)
      d.group.rotation.z = Math.sin(clock * 2.5 + d.phase) * .08
      for (const m of d.group.userData.mats) m.emissive?.setScalar(d.flash)
      if (stage === 'boss' && boss.entrance <= 0) {
        d.shootCD -= dt
        if (d.shootCD <= 0 && d.pos.distanceTo(pos) < 46) {
          d.shootCD = 2.4 + rand() * 2.0
          fireAtPlayer(d.pos.clone(), 18, 6, .04)
          sound.shot(false, 0, 5)
        }
      }
    }
    for (let i = drones.length - 1; i >= 0; i--) if (!drones[i].alive) drones.splice(i, 1)
  }
  function updateOrbs(dt) {
    const target = pos.clone().add(new V(0, 1.08, 0))
    for (const o of orbPool) {
      if (!o.alive) continue
      o.life -= dt
      o.pos.addScaledVector(o.vel, dt)
      o.mesh.position.copy(o.pos)
      const r = o.big ? 1.15 : .85
      if (o.pos.distanceToSquared(target) < r * r) {
        const dir = o.vel.clone().normalize()
        o.alive = false; o.mesh.visible = false
        fx.flash(o.pos, 0xffb24a, 1.1, .08)
        hurtPlayer(o.dmg, dir)
        continue
      }
      if (o.life <= 0 || o.pos.y < land.ground(o.pos.x, o.pos.z) - .2) { o.alive = false; o.mesh.visible = false }
    }
  }
  function updateRings(dt) {
    for (let i = telegraphs.length - 1; i >= 0; i--) {
      const t = telegraphs[i]; t.age += dt
      const k = clamp(t.age / t.dur, 0, 1)
      t.m.scale.setScalar(lerp(.18, t.radius, 1 - (1 - k) * (1 - k)))
      t.m.material.opacity = .35 + .45 * Math.abs(Math.sin(t.age * 14))
      if (k >= 1) { scene.remove(t.m); telegraphs.splice(i, 1) }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.age += dt; const k = r.age / r.life
      r.m.scale.setScalar(lerp(r.r * .35, r.r, Math.min(1, k)))
      r.m.material.opacity = .55 * (1 - k)
      if (k >= 1) { scene.remove(r.m); rings.splice(i, 1) }
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i]
      if (s.delay > 0) { s.delay -= dt; if (s.delay <= 0) s.m.visible = true; continue }
      s.age += dt; s.r = Math.min(s.maxR, s.r + s.speed * dt)
      s.m.scale.setScalar(s.r); s.m.material.opacity = clamp(.75 * (1 - s.r / s.maxR) + .12, .12, .7)
      const dx = pos.x - s.x, dz = pos.z - s.z, d = Math.hypot(dx, dz)
      if (!s.hit && Math.abs(d - s.r) < 1.25 && pos.y < land.ground(pos.x, pos.z) + 2.25) {
        s.hit = true; const dir = new V(dx, 0, dz).normalize()
        hurtPlayer(s.dmg, dir)
      }
      if (s.r >= s.maxR - .05) { scene.remove(s.m); shockwaves.splice(i, 1) }
    }
  }
  function updateRig(dt) {
    if (boss.entrance > 0) boss.entrance = Math.max(0, boss.entrance - dt)
    boss.face = Math.atan2(pos.x - boss.x, pos.z - boss.z)
    const g = land.ground(boss.x, boss.z)
    const enter = boss.entrance > 0 ? Math.pow(clamp(boss.entrance / 3.8, 0, 1), 1.7) * 17 : 0
    const hov = boss.stagger > 0 ? .06 : .38 + Math.sin(clock * 1.8) * .12 + (boss.phase >= 2 ? .35 : 0)
    bossRoot.position.set(boss.x, g + enter + hov, boss.z)
    bossRoot.rotation.y = boss.face
    bossRoot.rotation.x = boss.stagger > 0 ? .34 : Math.sin(clock * 1.1) * .025
    bossRoot.rotation.z = boss.state === 'windup' ? Math.sin(clock * 28) * .025 : Math.sin(clock * .8 + 1) * .03 + (boss.flash > 0 ? Math.sin(clock * 50) * .02 * boss.flash : 0)
    const s = boss.phase === 1 ? 1 : boss.phase === 2 ? 1.045 : 1.085
    bossRoot.scale.setScalar(s)
    glowLight.intensity = (boss.phase === 1 ? 12 : boss.phase === 2 ? 18 : 26) * (1 + boss.flash * .9) * (boss.stagger > 0 ? .55 : 1)
    eyeLight.intensity = (3 + boss.phase * 2.5) * (1 + boss.flash)
    if (boss.flash > 0.45) glowLight.color.setHex(0xffe2a6); else glowLight.color.setHex(boss.phase >= 3 ? 0xff1a0e : 0xff3818)
  }

  // ---------------- camera ----------------
  const camPos = new V(), camLook = new V(), tmpP = new V(), tmpL = new V()
  function cameraFrame(dt) {
    if (!active) return
    const pc = pos.clone().add(new V(0, 1.28, 0))
    const bc = bossRoot.position.clone().add(new V(0, 2.15, 0))
    if (stage === 'intro') {
      // Low hero dolly in front of Iron Man, plaza behind him.
      const a = Math.sin(clock * .22) * 1.1
      tmpP.set(pos.x + Math.sin(.66 + a) * 3.5, land.ground(pos.x, pos.z) + 1.45, pos.z - 3.8 + Math.cos(a) * .25)
      tmpL.copy(pc).addScaledVector(UP, .18)
      tmpL.x -= .45
    } else if (dialog || stage === 'cutscene' || stage === 'qte') {
      // Two-shot: low and wide on Ultron with the player's shoulder in frame.
      const a = clock * .1
      tmpP.set(boss.x + 4.8 + Math.sin(a) * .7, land.ground(boss.x, boss.z) + 2.0, boss.z + 8.6)
      tmpL.copy(bc).add(new V(0, -.15, 0))
    } else if (stage === 'finisher') {
      const mid = pc.clone().add(bc).multiplyScalar(.5)
      tmpP.copy(pos).addScaledVector(new V(1, 0, 0), -5.8).addScaledVector(UP, 2.15).addScaledVector(new V(0, 0, 1), 3.4)
      tmpL.copy(mid).addScaledVector(UP, .25)
    } else if (stage === 'victory' || stage === 'dead') {
      const a = clock * .2 + 1.1
      tmpP.set(ARENA.x + Math.sin(a) * 8.5, 3.8, 312 + Math.cos(a) * 8.5); tmpL.set(ARENA.x, 2.1, 312)
    } else { return }
    if (camSnap) { camSnap = false; camPos.copy(tmpP); camLook.copy(tmpL) }
    else { const k = 1 - Math.exp(-dt * 2.6); camPos.lerp(tmpP, k); camLook.lerp(tmpL, k) }
    camera.position.copy(camPos); camera.lookAt(camLook)
  }

  // ---------------- master update ----------------
  function update(dt, raw) {
    if (!active) return
    clock += dt
    if (slowmo > 0) slowmo = Math.max(0, slowmo - raw)
    if (bannerTime > 0) { bannerTime -= raw; if (bannerTime <= 0) dom.banner.hidden = true }
    if (parryTime > 0) { parryTime -= raw; if (parryTime <= 0) { dom.parry.classList.remove('show'); setText(dom.parry, 'PARRY') } }
    if (barkMsg) {
      if (!dialog) { barkMsg.timer -= raw; if (barkMsg.timer <= 0) { barkMsg = null; if (!dialog) dom.dialog.hidden = true } }
      else barkMsg = null
    }
    if (dialog) {
      if (spaceQueued) advanceDialog()
      else {
        dialog.timer += raw
        if (dialog.timer > dialog.dur) advanceDialog()
      }
      spaceQueued = false
      updateRings(dt)
      if (stage !== 'boss') updateDrones(dt)
      updateRig(dt)
      updateHud()
      return
    }
    if (stage === 'sentries') {
      spaceQueued = false
      updateDrones(dt); updateOrbs(dt); updateRings(dt); updateMelee(); updateHud(); return
    }
    if (stage === 'qte') {
      updateRings(dt); updateRig(dt)
      if (qte && !qte.resolved) {
        qte.timer -= raw
        dom.qteFill.style.transform = 'scaleX(' + clamp(qte.timer / qte.max, 0, 1) + ')'
        if (spaceQueued) { spaceQueued = false; resolveQte(true) }
        else if (qte.timer <= 0) { spaceQueued = false; resolveQte(false) }
      }
      spaceQueued = false
      updateHud(); return
    }
    if (stage === 'boss') {
      spaceQueued = false
      if (finisherReady && finisherQueued) { finisherQueued = false; beginFinisher(); updateHud(); return }
      finisherQueued = false
      updateBoss(dt); updateDrones(dt); updateOrbs(dt); updateRings(dt); updateMelee()
      if (actions.dead) enterDeath()
      updateHud(); return
    }
    if (stage === 'finisher') {
      finisherQueued = false; spaceQueued = false
      finisher?.exploded || updateBoss(dt)
      updateRig(dt)
      updateFinisher(dt); updateRings(dt); updateOrbs(dt)
      updateHud(); return
    }
    spaceQueued = false; finisherQueued = false
    if (stage === 'cutscene') { updateRig(dt); updateDrones(dt); updateOrbs(dt); updateRings(dt); updateHud(); return }
    if (stage === 'victory' || stage === 'dead') { updateRings(dt); updateRig(dt); updateHud(); return }
    updateRig(dt); updateRings(dt); updateHud()
  }
  function updateHud() {
    if (!active) return
    if (stage === 'boss' || stage === 'qte' || stage === 'finisher' || stage === 'cutscene') {
      dom.boss.hidden = false
      const k = clamp(boss.hp / BOSS_MAX, 0, 1)
      dom.bossFill.style.width = (k * 100).toFixed(1) + '%'
      setText(dom.bossHpText, Math.ceil(k * 100) + '%')
    } else dom.boss.hidden = true
    if (dom.prompt.hidden === false && (!finisherReady || stage !== 'boss')) dom.prompt.hidden = true
    if (finisherReady && stage === 'boss' && dom.prompt.hidden) dom.prompt.hidden = false
  }

  // raw input listener
  window.addEventListener('keydown', e => {
    if (!active) return
    if (e.code === 'Space' && !e.repeat) spaceQueued = true
    if (e.code === 'KeyF' && !e.repeat) finisherQueued = true
  })

  function blocksKey(code) {
    if (!active) return false
    if (locked) return !['Escape', 'KeyP', 'KeyH', 'KeyM', 'KeyO', 'F3'].includes(code)
    if (stage === 'boss' && finisherReady && code === 'KeyF') return true
    return false
  }
  function setRestart(fn) { dom.again.onclick = () => fn?.() }

  return {
    begin: startStory, stop, preload: () => loadPromise, silence: stopVoice, update, cameraFrame, shotTest, shotApply, blocksKey, setRestart,
    get active() { return active }, get stage() { return stage }, get threat() { return active && !['victory', 'dead', 'intro', 'idle'].includes(stage) },
    get timeScale() { return slowmo > 0 ? .32 : 1 }, get cinematicActive() { return cinematic }, get locked() { return locked },
    get modelReady() { return modelReady }, get bossRoot() { return bossRoot }, get drones() { return drones },
    get bossHp() { return boss.hp }, get bossPhase() { return boss.phase },
    stats: () => ({...stats, stage, phase: boss.phase, bossHp: boss.hp, bossMax: BOSS_MAX, finisherReady, finisherDone,
      dialog: !!dialog, qte: qte ? {timer: qte.timer, key: qte.key} : null, modelReady, drones: drones.filter(d => d.alive).length,
      health: actions.stats().hp, objective: objectiveText, chapter: chapterText, voiceLines: Object.keys(VOICE).length,
      banner: bannerTime > 0 && !dom.banner.hidden, beam: !!beam?.visible, voice: voiceAudio ? {paused: voiceAudio.paused, ready: voiceAudio.readyState, time: +voiceAudio.currentTime.toFixed(2), dur: +(voiceAudio.duration || 0).toFixed(2)} : null}),
    debug: {damageBoss, beginQte, resolveQte, beginFinisher, parrySuccess, spawnDrone, onSentriesCleared}
  }
}
