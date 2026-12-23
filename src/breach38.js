import * as T from 'three'

// High-speed flight breaches. The building system cuts the hole and drops the
// floors above it; this layer supplies the loose material it leaves behind:
// glass shards that fall and settle on the street, and bent steel beam ends
// that sag out of the torn slab edge under their own weight.
export function createBreachFX(scene, land) {
  const V = T.Vector3, rand = Math.random, spin = () => rand() * 2 - 1
  const clamp = T.MathUtils.clamp
  const UP = new V(0, 1, 0), X = new V(1, 0, 0)
  const temp = new T.Object3D()
  const q = new T.Quaternion(), q2 = new T.Quaternion()
  const side = new V(), vert = new V(), radial = new V(), v = new V(), p = new V()

  // ---- Glass ------------------------------------------------------------
  const G = 640
  const gGeo = new T.BufferGeometry()
  gGeo.setAttribute('position', new T.BufferAttribute(new Float32Array([
    -.5, -.30, 0, .46, -.20, 0, .34, .26, 0, -.22, .32, 0
  ]), 3))
  gGeo.setIndex([0, 1, 2, 0, 2, 3])
  const gMat = new T.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: .58, side: T.DoubleSide,
    depthWrite: false
  })
  const gMesh = new T.InstancedMesh(gGeo, gMat, G)
  gMesh.name = 'Shattered glass'
  gMesh.frustumCulled = false
  gMesh.renderOrder = 2
  gMesh.count = 0
  gMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(gMesh)
  const gTint = [0xd7f5ff, 0x9fdcf0, 0x7fc4dd, 0xffffff, 0xbfeefa].map(c => new T.Color(c))
  const glass = Array.from({ length: G }, () => ({
    alive: false, p: new V(), v: new V(), q: new T.Quaternion(), axis: new V(1, 0, 0),
    spin: 0, size: .1, age: 0, life: 0, rest: false, bounces: 0, tint: 0
  }))
  let gCursor = 0, gLive = 0, gTotal = 0

  function shatter(point, dir, radius, speed) {
    dir = dir.clone().setY(dir.y * .35)
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1)
    dir.normalize()
    side.crossVectors(dir, UP)
    if (side.lengthSq() < 1e-5) side.set(1, 0, 0)
    side.normalize()
    vert.crossVectors(side, dir).normalize()
    const count = clamp(Math.round(46 + radius * 9 + speed * .55), 54, 260)
    for (let i = 0; i < count; i++) {
      let e = null
      for (let k = 0; k < 12; k++) {
        const c = glass[(gCursor++) % G]
        if (!c.alive) { e = c; break }
      }
      if (!e) e = glass[(gCursor++) % G]
      const plate = rand() < .78
      const h = spin() * radius * .95, vy = spin() * radius * .8
      // Glass hangs around the facade opening; deeper panes come out later.
      p.copy(point).addScaledVector(side, h).addScaledVector(vert, vy)
      p.addScaledVector(dir, (plate ? .15 : -.55) + spin() * .9)
      e.alive = true; e.age = 0; e.life = 3.4 + rand() * 2.6; e.rest = false; e.bounces = 0
      e.size = (plate ? .042 + rand() * .105 : .075 + rand() * .15)
      e.p.copy(p)
      radial.copy(side).multiplyScalar(spin()).addScaledVector(vert, spin() * .7 + .35)
      e.v.copy(radial).multiplyScalar(2.5 + rand() * 7)
        .addScaledVector(dir, (plate ? 1 + rand() * 6 : -1.5 - rand() * 5) - speed * .05 * rand())
      e.v.y += 1.5 + rand() * 3.8
      e.axis.set(spin(), spin(), spin()).normalize()
      e.spin = spin() * 14
      e.q.setFromAxisAngle(e.axis, rand() * 6.283)
      e.tint = i % gTint.length
      gTotal++
    }
  }

  // ---- Steel ------------------------------------------------------------
  const BS = 7, BG = 24
  const bMesh = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshLambertMaterial({ color: 0xffffff }),
    BG * BS
  )
  bMesh.name = 'Bent steel beams'
  bMesh.frustumCulled = false
  bMesh.count = 0
  bMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(bMesh)
  const bTint = [0xb46a3c, 0xa65a33, 0xc27a48, 0x8f5b3c, 0xbf8a58].map(c => new T.Color(c))
  const beams = Array.from({ length: BG }, () => ({
    alive: false, anchor: new V(), base: new V(), axis: new V(), len: 2, wid: .16, thick: .12,
    age: 0, life: 9, delay: 0, bend: 0, vel: 0, target: 1, seed: 0, tint: 0
  }))
  let bCursor = 0, bLive = 0, bTotal = 0

  function bendBeams(point, dir, radius, speed) {
    dir = dir.clone().setY(dir.y * .3)
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1)
    dir.normalize()
    side.crossVectors(dir, UP)
    if (side.lengthSq() < 1e-5) side.set(1, 0, 0)
    side.normalize()
    vert.crossVectors(side, dir).normalize()
    const count = clamp(Math.round(2 + radius * .55 + speed * .015), 3, BG)
    for (let i = 0; i < count; i++) {
      const e = beams[(bCursor++) % BG]
      if (e.alive) continue
      const a = rand() * Math.PI * 2, rr = radius * (.42 + rand() * .56)
      e.anchor.copy(point)
        .addScaledVector(side, Math.cos(a) * rr)
        .addScaledVector(vert, Math.sin(a) * rr * .78)
        .addScaledVector(dir, -.65 + rand() * 1.0)
      // Floor beams stick out across the hole; tie beams run back into it.
      const along = i % 4 === 3
      const ang = along ? rand() * Math.PI * 2 : spin() * .2
      e.base.copy(along ? dir : side).multiplyScalar(i % 2 ? 1 : -1)
      if (along) e.base.applyAxisAngle(UP, ang)
      e.base.y = -(rand() * .18)
      e.base.normalize()
      e.axis.crossVectors(UP, e.base).normalize()
      e.len = clamp((along ? 2.8 : 3.2) + radius * .3 + rand() * 1.3, 2.6, 6.6)
      e.wid = .24 + rand() * .18
      e.thick = .22 + rand() * .18
      e.age = 0; e.life = 9 + rand() * 5; e.delay = rand() * .085
      e.bend = 0; e.vel = 0
      e.target = 1.16 + rand() * .8
      e.seed = rand() * 9
      e.tint = i % bTint.length
      e.alive = true
      bLive++; bTotal++
    }
  }

  function update(dt) {
    // Glass falls ballistically, bounces once on pavement and lies flat.
    let vis = 0
    for (let i = 0; i < G; i++) {
      const e = glass[i]
      if (!e.alive) continue
      e.age += dt
      if (e.rest) {
        if (e.age > e.life) { e.alive = false; continue }
      } else {
        e.v.y -= 22 * dt
        e.p.addScaledVector(e.v, dt)
        q2.setFromAxisAngle(e.axis, e.spin * dt)
        e.q.premultiply(q2)
        const ground = land.ground(e.p.x, e.p.z) + .025
        if (e.p.y < ground) {
          e.p.y = ground
          if (e.bounces++ < 1) {
            e.v.y = Math.abs(e.v.y) * .24
            e.v.x *= .48; e.v.z *= .48; e.spin *= .45
          } else {
            e.rest = true
            e.v.setScalar(0)
            e.q.setFromAxisAngle(UP, rand() * 6.283)
            e.q.multiply(q2.setFromAxisAngle(X, -Math.PI / 2))
          }
        }
      }
      let scale = e.size
      const left = e.life - e.age
      if (left < .55) scale *= Math.max(0, left / .55)
      if (scale <= 0) { e.alive = false; continue }
      temp.position.copy(e.p)
      temp.quaternion.copy(e.q)
      temp.scale.set(scale, scale * .62, scale)
      temp.updateMatrix()
      gMesh.setMatrixAt(vis, temp.matrix)
      gMesh.setColorAt(vis, gTint[e.tint])
      vis++
    }
    gMesh.count = vis
    if (vis || gMesh.userData.live) {
      gMesh.instanceMatrix.needsUpdate = true
      if (gMesh.instanceColor) gMesh.instanceColor.needsUpdate = true
    }
    gMesh.userData.live = vis
    gLive = vis

    // Beams sag with a damped plastic hinge. Once bent they stay bent for
    // the wreckage lifetime while the spring settles.
    let bvis = 0
    for (let i = 0; i < BG; i++) {
      const e = beams[i]
      if (!e.alive) continue
      e.age += dt
      if (e.age > e.life) { e.alive = false; bLive = Math.max(0, bLive - 1); continue }
      const time = e.age - e.delay
      if (time > 0) {
        const k = 30, damp = 5.2
        e.vel += (k * (e.target - e.bend) - damp * e.vel) * dt
        e.bend += e.vel * dt
      }
      const wob = time > 0 ? Math.exp(-time * 1.9) * Math.sin(time * 13 + e.seed) * .1 : 0
      p.copy(e.anchor)
      const seg = e.len / BS
      const fade = clamp((e.life - e.age) / .7, 0, 1)
      for (let s = 0; s < BS; s++) {
        const t = (s + .5) / BS
        const ang = Math.max(0, e.bend) * Math.pow(t, 1.35) + (wob + Math.sin(time * 7 + e.seed + s) * .01) * t
        q.setFromAxisAngle(e.axis, ang)
        v.copy(e.base).applyQuaternion(q)
        p.addScaledVector(v, seg * .5)
        temp.position.copy(p)
        q2.setFromUnitVectors(X, v)
        temp.quaternion.copy(q2)
        temp.scale.set(seg * 1.035, e.wid * fade, e.thick * fade)
        temp.updateMatrix()
        bMesh.setMatrixAt(bvis, temp.matrix)
        bMesh.setColorAt(bvis, bTint[e.tint])
        bvis++
        p.addScaledVector(v, seg * .5)
      }
    }
    bMesh.count = bvis
    if (bvis || bMesh.userData.live) {
      bMesh.instanceMatrix.needsUpdate = true
      if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true
    }
    bMesh.userData.live = bvis
  }

  function impact(point, dir, radius, speed) {
    shatter(point, dir, radius, speed)
    bendBeams(point, dir, radius, speed)
  }

  function reset() {
    for (const e of glass) e.alive = false
    for (const e of beams) e.alive = false
    gLive = bLive = gTotal = bTotal = 0
    gMesh.count = bMesh.count = 0
    gMesh.userData.live = bMesh.userData.live = 0
  }

  return {
    impact, update, reset,
    stats: () => ({ glass: gLive, beams: bLive, glassTotal: gTotal, beamsTotal: bTotal })
  }
}
