import * as T from 'three'

// Wanted level, police dispatch and pursuit. Heat rises from hurting or
// killing residents, wrecking the city or hitting officers. Units spawn out
// of sight, orbit and close on the pilot, fire tracers, and give up when the
// pilot stays unseen long enough for the heat to cool.
const V=T.Vector3
const {PI,sin,cos,min,max,abs,hypot,exp,atan2}=Math
const clamp=(x,a,b)=>x<a?a:x>b?b:x
const approach=(a,b,k,dt)=>a+(b-a)*(1-exp(-k*dt))
const fract=x=>x-Math.floor(x)
const rand=(()=>{let s=0x9e3779b9;return()=>((s=Math.imul(s^s>>>15,2246822519)+0x6d2b79f5>>>0)/4294967296)})()
const STAR=[.7,1.9,3.4,5.0,7.0] // heat needed for each star

export function createCrime({scene,land,trace,fx,sound,notify,alarm,hurt,dead,hero,onWanted}){
  const group=new T.Group();group.name='Police';scene.add(group)
  const units=[],bullets=[]
  let enabled=true,clock=0,heat=0,level=0,flee=0,spawnCD=.4,hudFlash=0

  // Shared geometry & materials keep six cruisers to a handful of batches
  // through the scene graph by reuse rather than per-unit GPU allocations.
  const box=new T.BoxGeometry(1,1,1)
  const wheel=new T.CylinderGeometry(1,1,1,10).rotateZ(PI/2)
  const ball=new T.SphereGeometry(1,10,7)
  const ringGeo=new T.CircleGeometry(1,18).rotateX(-PI*.5)
  const paint=c=>new T.MeshStandardMaterial({color:c,roughness:.52,metalness:.42})
  const mats={paint:paint(0x182230),white:paint(0xd9e3ec),blue:paint(0x1c4c9c),glass:new T.MeshStandardMaterial({color:0x0f2230,roughness:.14,metalness:.86}),
    rubber:new T.MeshStandardMaterial({color:0x070a0e,roughness:.94}),gun:paint(0x2a3442),armor:paint(0x1b2b3e)}
  const redMat=new T.MeshBasicMaterial({color:0xff3a26,toneMapped:false})
  const blueMat=new T.MeshBasicMaterial({color:0x3f8dff,toneMapped:false})
  const lampMat=new T.MeshBasicMaterial({color:0xfff3c4,toneMapped:false})
  const scanMat=new T.MeshBasicMaterial({color:0x9ff0ff,toneMapped:false})
  const shadeMat=new T.MeshBasicMaterial({color:0x02060a,transparent:true,opacity:.34,depthWrite:false})
  const tracerMat=new T.MeshBasicMaterial({color:0xffd27a,toneMapped:false})

  function piece(g,mat,sx,sy,sz,x,y,z,rx=0,ry=0,rz=0,geo=box){
    const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(rx,ry,rz);g.add(m);return m
  }

  function model(kind,index){
    const g=new T.Group();g.name='APD '+kind
    const parts={lights:[]}
    if(kind==='cruiser'){
      piece(g,mats.paint,1.88,.46,4.36,0,0,0)
      piece(g,mats.white,1.82,.24,1.02,0,.32,1.5)
      piece(g,mats.white,1.82,.24,.94,0,.32,-1.68)
      piece(g,mats.white,1.62,.5,2.12,0,.45,-.14)
      piece(g,mats.glass,1.55,.32,1.86,0,.48,-.12)
      piece(g,mats.blue,.035,.17,3.05,.945,.02,.05)
      piece(g,mats.blue,.035,.17,3.05,-.945,.02,.05)
      piece(g,mats.paint,.5,.1,.1,0,-.28,2.2)
      piece(g,mats.gun,1.02,.16,.12,0,-.08,2.24)
      piece(g,mats.gun,.16,.2,.16,.52,0,2.15);piece(g,mats.gun,.16,.2,.16,-.52,0,2.15)
      piece(g,mats.white,.3,.12,.42,1.02,.44,.78);piece(g,mats.white,.3,.12,.42,-1.02,.44,.78)
      piece(g,mats.glass,.04,.16,.78,1.03,.5,-.12);piece(g,mats.glass,.04,.16,.78,-1.03,.5,-.12)
      for(const [x,z] of [[.94,1.36],[-.94,1.36],[.94,-1.36],[-.94,-1.36]])
        piece(g,mats.rubber,.36,.24,.36,x,-.48,z,0,0,0,wheel)
      piece(g,mats.armor,.9,.08,.3,0,.73,-.16)
      parts.red=piece(g,redMat,.34,.13,.26,-.26,.83,-.16)
      parts.blue=piece(g,blueMat,.34,.13,.26,.26,.83,-.16)
      piece(g,scanMat,.2,.05,.12,0,.83,-.16)
      piece(g,lampMat,.26,.1,.05,.6,.08,2.19);piece(g,lampMat,.26,.1,.05,-.6,.08,2.19)
      piece(g,redMat,.28,.09,.05,.6,.08,-2.19);piece(g,redMat,.28,.09,.05,-.6,.08,-2.19)
      parts.radius=2.35;parts.hover=.82;parts.hp=145;parts.alt=0;parts.range=52;parts.dmg=5;parts.speed=25
    }else if(kind==='drone'){
      piece(g,mats.armor,1.02,.34,1.72,0,0,0)
      piece(g,mats.blue,.16,.1,1.25,0,.23,.05)
      piece(g,mats.paint,2.42,.1,.44,0,.1,-.08)
      piece(g,mats.gun,.28,.28,.95,1.05,0,-.12)
      piece(g,mats.gun,.28,.28,.95,-1.05,0,-.12)
      piece(g,scanMat,.34,.09,.07,0,.02,.86)
      parts.red=piece(g,redMat,.16,.15,.16,-.34,.28,-.22,0,0,0,ball)
      parts.blue=piece(g,blueMat,.16,.15,.16,.34,.28,-.22,0,0,0,ball)
      for(const s of [-1,1])piece(g,lampMat,.22,.06,.06,s*.55,-.05,.93)
      parts.radius=1.65;parts.hover=0;parts.hp=88;parts.alt=5;parts.range=60;parts.dmg=4;parts.speed=31
    }else{
      piece(g,mats.paint,2.86,.86,5.7,0,0,0)
      piece(g,mats.white,2.24,.42,3.05,0,.62,-.2)
      piece(g,mats.blue,.06,.2,4.9,1.46,.06,.05);piece(g,mats.blue,.06,.2,4.9,-1.46,.06,.05)
      piece(g,mats.armor,.68,.56,2.58,1.68,.08,-.2);piece(g,mats.armor,.68,.56,2.58,-1.68,.08,-.2)
      piece(g,mats.glass,1.5,.44,1.4,0,.72,1.42)
      piece(g,mats.gun,.18,.18,1.5,.8,-.22,4.0);piece(g,mats.gun,.18,.18,1.5,-.8,-.22,4.0)
      piece(g,mats.armor,.86,.12,.3,0,1.02,-.2)
      parts.red=piece(g,redMat,.5,.16,.28,-.5,1.14,-.2)
      parts.blue=piece(g,blueMat,.5,.16,.28,.5,1.14,-.2)
      piece(g,lampMat,.32,.14,.06,1.1,.05,2.86);piece(g,lampMat,.32,.14,.06,-1.1,.05,2.86)
      for(const s of [-1,1]){
        piece(g,scanMat,.16,.5,.34,s*1.7,-1.42,-.9)
        piece(g,mats.rubber,.9,.14,1.25,s*1.68,-.68,-1.9)
      }
      piece(g,mats.rubber,.3,.2,.3,0,-.72,1.4,0,0,0,wheel)
      parts.radius=3.3;parts.hover=0;parts.hp=420;parts.alt=8;parts.range=74;parts.dmg=7;parts.speed=19
    }
    const shadow=new T.Mesh(ringGeo,shadeMat)
    g.visible=false;shadow.visible=false
    group.add(g,shadow)
    return {kind,g,shadow,...parts,index}
  }

  const stats={units:0,kills:0,maxWanted:0,shots:0}
  function lineup(n){
    if(n<=0)return []
    if(n===1)return ['cruiser']
    if(n===2)return ['cruiser','cruiser']
    if(n===3)return ['cruiser','cruiser','drone']
    if(n===4)return ['cruiser','cruiser','cruiser','drone','drone']
    return ['cruiser','cruiser','cruiser','drone','drone','gunship']
  }
  function wantedLevel(){
    let n=0
    for(const threshold of STAR)if(heat>=threshold)n++
    return n
  }
  function syncHud(flash=false){
    if(onWanted)onWanted(level)
    if(typeof document==='undefined')return
    const el=document.getElementById('wanted')
    if(!el)return
    const stars=el.querySelectorAll('i')
    for(let i=0;i<stars.length;i++)stars[i].classList.toggle('lit',i<level)
    el.dataset.level=String(level)
    el.hidden=level===0
    el.classList.toggle('notice',flash)
    if(flash)hudFlash=1.8
  }
  function setLevel(next){
    if(next===level)return
    const was=level;level=next
    if(next>was){
      notify?.('WANTED   '+'★'.repeat(next)+'☆'.repeat(5-next)+'   /   POLICE DISPATCHED',2.15)
      stats.maxWanted=max(stats.maxWanted,next)
    }else if(next===0)notify?.('You lost the cops',1.75)
    else notify?.('WANTED DOWN   '+'★'.repeat(next)+'☆'.repeat(5-next),1.5)
    syncHud(true)
  }
  function addHeat(amount){
    if(!enabled||!(amount>0))return
    heat=min(10.4,heat+amount)
    const next=wantedLevel()
    if(next!==level)setLevel(next)
  }
  // Crimes reported by the game. `amount` is people, removed city cells or
  // officers depending on the kind.
  function report(kind,amount=1){
    if(!enabled)return
    if(kind==='assault')addHeat(min(1.7,.5*amount))
    else if(kind==='homicide')addHeat(min(3.1,1.35*amount))
    else if(kind==='building')addHeat(min(.8,.03+.032*min(24,amount)))
    else if(kind==='cop')addHeat(min(1.6,.5*amount))
    else if(kind==='copKill')addHeat(min(3.4,1.35*amount))
    else if(kind==='ram')addHeat(.3)
  }

  // --- Police units ---------------------------------------------------------
  function spawn(kind,pos,index){
    const u=model(kind,index)
    u.p=new V();u.vel=new V();u.maxhp=u.hp
    u.slot=units.length;u.phase=rand()*PI*2;u.cool=.6+rand()*.8
    u.orbit=(u.slot*2.4)%6.28;u.dir=u.slot%2?1:-1;u.side=u.slot%3===0?1:-1
    u.flash=0;u.leaving=false;u.retire=0;u.hostile=.7+rand()*.6;u.blocked=0;u.bank=0
    // Spawn on the far side of the nearest pavement, preferably out of view.
    let x=pos.x,z=pos.z,g=0
    for(let i=0;i<12;i++){
      const a=rand()*PI*2,r=62+rand()*46
      x=pos.x+sin(a)*r;z=pos.z+cos(a)*r;g=land.ground(x,z)
      if(kind==='cruiser'&&g<-4.5)continue
      if(abs(x)>870||abs(z)>870||z<-1300)continue
      break
    }
    const floor=land.ground(x,z)
    u.p.set(x,kind==='cruiser'?floor+u.hover:max(floor+u.alt,pos.y+u.alt),z)
    u.yaw=atan2(pos.x-x,pos.z-z)
    u.g.visible=true;u.shadow.visible=true
    units.push(u);stats.units++
    if(alarm)alarm(u.p,18)
    return u
  }
  function removeUnit(i){
    const u=units[i]
    u.g.visible=false;u.shadow.visible=false
    group.remove(u.g);group.remove(u.shadow)
    units.splice(i,1)
  }
  function clearUnits(){
    for(let i=units.length-1;i>=0;i--)removeUnit(i)
    for(const b of bullets){b.mesh.visible=false;b.live=false}
  }
  function destroyUnit(u){
    const i=units.indexOf(u);if(i<0)return
    u.hp=0;stats.kills++
    fx?.hit?.(u.p.clone().setY(u.p.y+.2),new V(0,1,0),u.kind==='gunship'?1.5:.85)
    fx?.flash?.(u.p,0xffb14a,u.kind==='gunship'?3:2,.2)
    fx?.wave?.(u.p,u.kind==='gunship'?7:4)
    sound?.impact?.(true)
    if(alarm)alarm(u.p,22)
    removeUnit(i)
    addHeat(u.kind==='gunship'?1.5:.95)
  }

  // Player attacks call this to hit officers in a radius and along a ray.
  function strike(point,radius,damage,dir=null,type='blast'){
    let hit=0,killed=0
    for(let i=units.length-1;i>=0;i--){
      const u=units[i]
      if(u.leaving||u.hp<=0)continue
      const d=u.p.distanceTo(point)
      if(d>radius+u.radius)continue
      const fall=(type==='pulse'||type==='beam'||type==='melee'||type==='ram')?1:1-.6*min(1,d/(radius+u.radius))
      const dmg=damage*fall
      if(dmg<1)continue
      u.hp-=dmg;u.flash=.14;hit++
      fx?.flash?.(u.p,0xffd27a,.9,.08)
      if(u.hp<=0){destroyUnit(u);killed++}
    }
    return {hit,killed}
  }
  function ray(origin,dir,maxDistance,r=.05){
    let best=null
    for(const u of units){
      if(u.leaving||u.hp<=0)continue
      const cy=u.kind==='cruiser'?.15:u.kind==='drone'?.02:.2
      const top=u.kind==='gunship'?.55:u.kind==='cruiser'?.2:.18
      for(const [oy,rad] of [[cy,u.kind==='gunship'?2.0:u.kind==='cruiser'?1.45:.95],[cy+top,u.kind==='gunship'?1.9:u.kind==='cruiser'?1.2:.7]]){
        const cx=u.p.x-origin.x,cyy=u.p.y+oy-origin.y,cz=u.p.z-origin.z
        const a=dir.x*cx+dir.y*cyy+dir.z*cz
        const d2=cx*cx+cyy*cyy+cz*cz
        const rr=rad+r,disc=a*a-d2+rr*rr
        if(disc<0||a<0)continue
        const dist=max(0,a-Math.sqrt(disc))
        if(dist>maxDistance||best&&dist>=best.distance)continue
        const point=origin.clone().addScaledVector(dir,dist)
        const normal=point.clone().sub(new V(u.p.x,u.p.y+oy,u.p.z))
        if(normal.lengthSq()<1e-5)normal.copy(dir).negate();else normal.normalize()
        maxDistance=dist
        best={unit:u,point,distance:dist,normal,police:true,point2:null}
      }
    }
    return best
  }

  // --- Police fire ----------------------------------------------------------
  function bullet(from,dir,dmg,life=2.8){
    let b=bullets.find(x=>!x.live)
    if(!b){
      const mesh=new T.Mesh(ball,tracerMat);mesh.scale.set(.105,.105,.3);group.add(mesh)
      b={mesh};bullets.push(b)
      if(bullets.length>80)return
    }
    b.live=true;b.life=life;b.dmg=dmg;b.dir=dir.clone();b.p=from.clone()
    b.mesh.visible=true;b.mesh.position.copy(from)
    b.mesh.quaternion.setFromUnitVectors(new V(0,0,1),dir)
  }
  function fire(u,pos,vel){
    if(!enabled||dead?.())return
    if(u.cool>0)return
    const chest=pos.clone().setY(pos.y+1.02)
    const from=u.p.clone();from.y+=(u.kind==='cruiser'?.62:u.kind==='drone'?-.02:.55)
    const delta=chest.sub(from),dist=delta.length()
    if(dist>u.range||dist<2.5)return
    // Keep quiet behind cover: an officer only fires with a clear line.
    if(trace&&trace(from.clone(),delta.clone().normalize(),dist-.5,.22))return
    u.cool=(u.kind==='cruiser'?1.72:u.kind==='gunship'?2.05:1.18)/max(.62,u.hostile)*(1-level*.035)
    const lead=dist/(u.kind==='drone'?55:48)
    const aim=pos.clone().setY(pos.y+1.02).addScaledVector(vel,lead*.36).sub(from)
    const spread=u.kind==='gunship'?.05:u.kind==='drone'?.085:.12
    const shots=u.kind==='gunship'?3:1
    for(let i=0;i<shots;i++){
      const d=aim.clone();d.x+=(rand()-.5)*spread*dist;d.y+=(rand()-.5)*spread*dist*.65;d.z+=(rand()-.5)*spread*dist
      d.normalize()
      bullet(from.clone().addScaledVector(d,u.kind==='gunship'?1.6:.8),d,u.dmg)
    }
    stats.shots+=shots
    fx?.flash?.(from,0xffd27a,.75,.055)
    sound?.combat?.('hostile')
  }
  function stepBullets(dt,pos){
    const chest=new V(pos.x,pos.y+1.0,pos.z)
    for(const b of bullets){
      if(!b.live)continue
      b.life-=dt
      const step=b.dir.clone().multiplyScalar((b.dir.length()>0?52:52)*dt)
      b.mesh.position.add(step)
      b.p.add(step)
      const g=land.ground(b.p.x,b.p.z)
      if(b.life<=0||b.p.y<g+.06||abs(b.p.x)>920||abs(b.p.z)>920||b.p.z<-1330){
        b.live=false;b.mesh.visible=false
        if(b.p.y<g+.2)fx?.flash?.(b.p.clone().setY(g+.1),0xffc46b,.55,.06)
        continue
      }
      if(!dead?.()&&b.p.distanceToSquared(chest)<.64*.64){
        b.live=false;b.mesh.visible=false
        const dir=b.dir.clone();dir.y=0;if(dir.lengthSq()<1e-4)dir.set(0,0,1);else dir.normalize()
        hurt?.(b.dmg,dir)
        fx?.flash?.(chest,0xffc27a,1.1,.09)
      }
    }
  }

  // --- Unit behaviour -------------------------------------------------------
  function stepUnit(u,dt,pos,vel){
    const dX=pos.x-u.p.x,dZ=pos.z-u.p.z,dist=Math.hypot(dX,dZ)
    let moving=true
    if(u.leaving){
      u.retire+=dt
      const ax=-dX/(dist||1),az=-dZ/(dist||1)
      u.vel.x=approach(u.vel.x,ax*24,2,dt);u.vel.z=approach(u.vel.z,az*24,2,dt)
      if(u.kind!=='cruiser')u.vel.y=approach(u.vel.y,4,2,dt)
      if(u.retire>3.4||dist>150){u.gone=true;return}
    }else if(!dead?.()){
      // Orbit the pilot at a personal angle, closing when far away.
      u.orbit+=dt*(u.kind==='cruiser'?.26:.38)*u.dir
      let radius=u.kind==='cruiser'?10.5:u.kind==='drone'?11.5:17
      let tx=pos.x+sin(u.orbit+u.slot*1.7)*radius
      let tz=pos.z+cos(u.orbit+u.slot*1.7)*radius
      if(u.kind==='cruiser'&&dist>22){tx=pos.x+dX/dist*9;tz=pos.z+dZ/dist*9}
      let vx=tx-u.p.x,vz=tz-u.p.z
      const len=Math.hypot(vx,vz)||1
      let speed=u.speed+level*1.7
      if(u.kind==='cruiser'&&dist<9)speed*=.55
      if(len<2)speed*=len/2
      u.vel.x=approach(u.vel.x,vx/len*speed,2.1,dt)
      u.vel.z=approach(u.vel.z,vz/len*speed,2.1,dt)
      if(u.kind!=='cruiser'){
        const wantY=max(land.ground(tx,tz)+u.alt,pos.y+u.alt*.82,2.2)
        u.vel.y=approach(u.vel.y,clamp((wantY-u.p.y)*1.5,-7,9),2,dt)
      }
    }else{
      u.vel.x*=.94;u.vel.z*=.94
    }

    // Ground cruisers hug the road surface, pop over low cover and stay out
    // of walls with a short forward probe and tangential slide.
    let px=u.p.x,pz=u.p.z
    const sp=Math.hypot(u.vel.x,u.vel.z)
    if(sp>1.5&&trace){
      const dir=new V(u.vel.x/sp,0,u.vel.z/sp)
      const probe=trace(new V(u.p.x,u.p.y-.05,u.p.z),dir,sp*dt+1.4,u.kind==='cruiser'?.58:1.05)
      if(probe){
        // A wall, trunk or wreck ahead: steer tangentially around it instead
        // of ramming straight in; after a moment try the other side. Air
        // units also pull up over the obstacle.
        u.blocked=(u.blocked||0)+dt
        if(u.blocked>.45){u.side=-u.side;u.blocked=0}
        const tx=-dir.z*u.side,tz=dir.x*u.side
        u.vel.x=approach(u.vel.x,tx*sp*.92,9,dt)
        u.vel.z=approach(u.vel.z,tz*sp*.92,9,dt)
        if(u.kind!=='cruiser')u.p.y=approach(u.p.y,max(u.p.y,land.ground(u.p.x,u.p.z)+u.alt)+3,2.6,dt)
      }else u.blocked=max(0,(u.blocked||0)-dt*2)
    }else u.blocked=0
    px+=u.vel.x*dt;pz+=u.vel.z*dt
    if(u.kind!=='cruiser')u.p.y+=u.vel.y*dt
    if(u.kind==='cruiser'){
      const floor=land.ground(px,pz)+u.hover
      u.p.y=approach(u.p.y,floor,5.5,dt)
    }else{
      const floor=land.ground(px,pz)+1.6
      if(u.p.y<floor+1)u.p.y=approach(u.p.y,floor+1.5,5,dt)
    }
    u.p.x=px;u.p.z=pz

    const yawWant=Math.hypot(u.vel.x,u.vel.z)>1.2?atan2(u.vel.x,u.vel.z):atan2(dX,dZ)
    u.yaw+=Math.atan2(Math.sin(yawWant-u.yaw),Math.cos(yawWant-u.yaw))*(1-Math.exp(-5*dt))
    const side=u.vel.x*Math.cos(u.yaw)-u.vel.z*Math.sin(u.yaw)
    u.bank=approach(u.bank,clamp(-side*.012,-.34,.34),4,dt)
    u.g.position.copy(u.p)
    u.g.rotation.set(0,u.yaw,u.bank,'YXZ')
    u.g.visible=true
    const groundY=land.ground(u.p.x,u.p.z)
    const height=max(0,u.p.y-groundY)
    u.shadow.position.set(u.p.x,groundY+.035,u.p.z)
    const sc=u.kind==='gunship'?3.4:u.kind==='drone'?1.35:1.85
    u.shadow.scale.set(sc+.1*height,1,sc*1.5+.12*height)
    u.shadow.visible=true

    // light bar: red / blue alternation with a dark beat.
    const beat=(clock*7.4+u.phase)%1
    u.flash=max(0,u.flash-dt)
    const flash=u.flash>0
    if(u.kind!=='drone')u.g.scale.setScalar(flash?1.04:1)
    // fire at the pilot
    if(!u.leaving&&!dead?.()&&dist<u.range){
      u.cool-=dt
      if(u.cool<=0)fire(u,pos,vel)
    }
  }

  // --- Update loop ----------------------------------------------------------
  function update(dt,pos,vel){
    clock+=dt
    if(hudFlash>0){
      hudFlash-=dt
      if(hudFlash<=0){const el=typeof document!=='undefined'&&document.getElementById('wanted');el&&el.classList.remove('notice')}
    }
    if(!enabled){heat=0;if(level)setLevel(0);return}
    // Seen by any officer keeps the heat on; leaving line of sight cools it.
    let seen=false
    for(const u of units)if(!u.leaving&&hypot(u.p.x-pos.x,u.p.z-pos.z)<92)seen=true
    if(level>0){
      if(seen)flee=0;else flee+=dt
      if(flee>8)heat=max(0,heat-dt*(.13+.045*level))
      const next=wantedLevel()
      if(next!==level)setLevel(next)
    }
    const want=lineup(level)
    let active=0
    for(const u of units)if(!u.leaving)active++
    for(let i=0;i<units.length;i++){
      const u=units[i]
      if(i>=want.length&&!u.leaving){u.leaving=true;u.retire=0}
      else if(i<want.length&&u.leaving){u.leaving=false;u.retire=0}
    }
    if(active<want.length){
      spawnCD-=dt
      if(spawnCD<=0){
        let kind=want[active]
        // If the wanted lineup shrank in between, pick the next valid role.
        if(!kind)kind=want[want.length-1]
        spawn(kind,pos,active)
        spawnCD=max(.55,1.65-level*.18)
      }
    }else spawnCD=.45
    for(let i=units.length-1;i>=0;i--){
      const u=units[i]
      stepUnit(u,dt,pos,vel)
      if(u.flash>0)u.flash-=dt
      if(u.gone)removeUnit(i)
    }
    // Light bars flash together but each unit has a phase so the pattern
    // ripples down the pursuit line.
    const beat=(clock*7.4)%1
    redMat.color.setHex(beat<.5?0xff2a18:0x52140b)
    blueMat.color.setHex(beat<.5?0x142a5c:0x3d8dff)
    stepBullets(dt,pos)
    syncHud(false)
  }

  function reset(){
    clearUnits()
    heat=0;level=0;flee=0;spawnCD=.4;hudFlash=0
    syncHud(false)
  }
  function setActive(value){
    value=!!value
    if(value===enabled)return
    enabled=value
    if(!enabled){clearUnits();heat=0;level=0;flee=0;syncHud(false)}
  }
  function statsOut(){
    return {wanted:level,heat:+heat.toFixed(2),active:enabled,
      cops:units.filter(u=>!u.leaving&&u.hp>0).length,
      units:units.map(u=>({kind:u.kind,x:+u.p.x.toFixed(1),y:+u.p.y.toFixed(1),z:+u.p.z.toFixed(1),hp:Math.round(u.hp),leaving:u.leaving})),
      bullets:bullets.filter(b=>b.live).length,kills:stats.kills,shots:stats.shots,maxWanted:stats.maxWanted}
  }
  return {report,update,reset,setActive,ray,strike,stats:statsOut,
    get level(){return level},get heat(){return heat},
    get active(){return level>0||units.some(u=>!u.leaving)},
    get enabled(){return enabled},get units(){return units}}
}
