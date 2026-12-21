import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createCity} from '../src/city.js'
import {createCrowd} from '../src/pedestrians.js'
import {SENSES,HIDDEN,DRIVES,createBrain,mindSeed,think,armMind} from '../src/mind37.js'

// Same painting stub as test/crowd.mjs: the production city and crowd do the
// real work, only the 2D canvas is replaced.
const gradient=()=>({addColorStop(){}})
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
  getImageData(){return {data:[]}}},{get:(target,k)=>target[k]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),city=createCity(scene),crowd=createCrowd(scene,city)
delete globalThis.document
const root=scene.getObjectByName('Pedestrians')
const coats=root.getObjectByName('Coats')
const start=new T.Vector3(0,0,320)
function positions(batch=coats){
  const arr=batch.instanceMatrix.array
  return Array.from({length:batch.count},(_,i)=>new T.Vector3().fromArray(arr,i*16+12))
}
function frame(dt,p=start){
  crowd.update(dt,p,city.ground)
  for(const node of root.children){
    assert(node.count<=node.instanceMatrix.count,node.name+' capacity')
    assert(node.instanceMatrix.array.subarray(0,node.count*16).every(Number.isFinite),node.name+' matrices')
    assert(node.instanceColor.array.subarray(0,node.count*3).every(Number.isFinite),node.name+' colours')
  }
  return crowd.stats()
}

// 1. Each resident owns a distinct network and its state is reset cleanly.
crowd.reset();frame(0)
const initial=positions()
const people=crowd.minds(start,180)
assert(people.length>90,'expected a dense sample of pedestrians near the junction')
assert.equal(new Set(people.map(p=>p.seed)).size,people.length,'seeds must be unique per resident')
assert(new Set(people.map(p=>p.fingerprint)).size>people.length*.9,'weights must differ between residents')
// Two brains made from the same seed reproduce, different seeds diverge.
const a=createBrain(mindSeed(7,1234)),b=createBrain(mindSeed(7,1234)),c=createBrain(mindSeed(8,1234))
assert.deepEqual(Array.from(a.w),Array.from(b.w),'seeded brains reproduce')
assert.notDeepEqual(Array.from(a.w),Array.from(c.w),'different seeds give different weights')
// A single forward pass reacts to senses and carries recurrent memory.
const s1=Array.from({length:SENSES},(_,i)=>i===0?1:0),s2=s1.slice();s2[3]=1
const o1=Array.from({length:DRIVES},()=>0)
armMind(a,{look:0})
think(a,Float32Array.from(s1))
const outA=Array.from(a.out)
armMind(b,{look:0})
think(b,Float32Array.from(s2))
const outB=Array.from(b.out)
assert.notDeepEqual(outA,outB,'senses change the output')
assert(a.h.some(v=>Math.abs(v)>1e-4),'hidden state is populated')
armMind(a,{look:0})
think(a,Float32Array.from(s1))
assert.deepEqual(Array.from(a.out),outA,'armMind clears memory')
void o1

// 2. Calm life: over a few seconds around the junction some people pause,
// check phones, chat in pairs and move at a personal tempo, and no two
// residents behave identically.
crowd.reset()
const modes=Array.from({length:4},()=>new Set())
let idle=0,chat=0,jog=0,phone=0,maxPause=0,maxDrift=0,tempoSpread=new Set()
for(let i=0;i<60*24;i++){
  const st=frame(1/60,start).minds
  idle=Math.max(idle,st.idle);chat=Math.max(chat,st.chat);jog=Math.max(jog,st.jog);phone=Math.max(phone,st.phone)
  if(i%6===0)for(const p of crowd.minds(start,80)){
    modes[0].add(p.seed+':'+p.mode)
    if(p.mode===2)modes[2].add(p.seed)
    if(p.mode===1)modes[1].add(p.seed)
    maxPause=Math.max(maxPause,p.pause);maxDrift=Math.max(maxDrift,Math.abs(p.tempo))
    if(Math.abs(p.tempo)>.05)tempoSpread.add(p.seed)
  }
}
console.log('Calm junction acts',{idle,chat,jog,phone,pausers:modes[1].size,chatters:modes[2].size,tempoVaries:tempoSpread.size})
assert(idle>0,'someone should pause at some point')
assert(chat>0,'someone should chat at some point')
assert(modes[1].size>=4,'several different residents pause')
assert(modes[2].size>=4,'several different residents chat')
assert(maxPause>.9,'pause drive reaches a full stop')
assert(maxDrift>.15,'tempo varies per resident')
assert(tempoSpread.size>30,'tempo differs across many residents')
for(const r of crowd.minds(start,80)){
  assert(r.thinks>20,'everyone thinks on their own clock')
}

// 3. A pilot passing low and fast draws eyes, pointers and gawkers, and
// those watching are spread across the crowd rather than one scripted block.
crowd.reset()
let gawk=0,watchers=new Set(),pointers=new Set()
for(let i=0;i<60*10;i++){
  const t=i/60
  const p=new T.Vector3(10+Math.sin(t*1.1)*11,3.2+1.5*Math.sin(t*.6),322+Math.cos(t*1.1)*11)
  const st=frame(1/60,p)
  gawk=Math.max(gawk,st.minds.gawk)
  if(i%4===0)for(const r of crowd.minds(p,55)){
    if(r.watch>.3)watchers.add(r.seed)
    if(r.point>.5)pointers.add(r.seed)
  }
}
console.log('Low pass',{gawk,watchers:watchers.size,pointers:pointers.size})
assert(gawk>=1,'someone stops to watch the pilot')
assert(watchers.size>=8,'many residents turn to look')
assert(pointers.size>=1,'someone points at the pilot')

// 4. Panic still overrides every calm drive, and a reset restores the exact
// opening poses along with clean minds.
crowd.reset()
for(let i=0;i<60*8;i++)frame(1/60,start)
const alertY=new T.Vector3(22,4,280)
const n=crowd.alarm(alertY,47)
assert(n>0)
for(let i=0;i<60;i++)frame(1/60,start)
const alarmed=crowd.stats()
assert.equal(alarmed.alerted,n);assert.equal(alarmed.running,n)
crowd.reset();frame(0)
assert.deepEqual(initial,positions(),'reset reproduces opening positions')
for(const r of crowd.minds(start,120)){
  assert.equal(r.mode,0,'reset clears acts');assert.equal(r.thinks,0,'reset clears think count')
  assert(r.hidden.every(v=>v===0),'reset clears hidden state')
}

// 5. Cost stays in the frame budget with every brain running.
crowd.reset();frame(0)
const t0=performance.now()
for(let i=0;i<600;i++)crowd.update(1/60,start,city.ground)
const perFrame=(performance.now()-t0)/600
console.log('Neural crowd frame cost',perFrame.toFixed(2),'ms')
assert(perFrame<8,'crowd frame budget exceeded')
console.log('CROWD37 OK')
