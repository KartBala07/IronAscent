import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createCity} from '../src/city.js'
import {createCrowd} from '../src/pedestrians.js'
import {createCrime} from '../src/crime37.js'

// --- Crowd damage: ray hits, wounds and fatalities ---------------------------
const gradient=()=>({addColorStop(){}})
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
  getImageData(){return {data:[]}}},{get:(target,k)=>target[k]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),city=createCity(scene),crowd=createCrowd(scene,city)
delete globalThis.document
const root=scene.getObjectByName('Pedestrians'),coats=root.getObjectByName('Coats')
const start=new T.Vector3(0,0,320)
crowd.reset()
for(let i=0;i<90;i++)crowd.update(1/60,start,city.ground)
const aliveRows=crowd.minds(start,60)
assert(aliveRows.length>20,'crowd awake')
// Shoot a resident with a ray from six metres away.
const subject=aliveRows.find(r=>!r.dead&&Math.hypot(r.x-13,r.z-320)<12)
assert(subject,'resident near the junction')
const origin=new T.Vector3(subject.x,0.9,subject.z+6),dir=new T.Vector3(0,0,-1)
// Aim at the resident's current position, allowing a small lateral offset.
origin.x=subject.x;origin.z=subject.z+6
const aim=origin.clone().sub(new T.Vector3(subject.x,0.9,subject.z)).normalize().negate()
let shot=crowd.ray(origin,aim,12,.08)
assert(shot&&shot.ped&&shot.person,'ray should find a body')
const victim=shot.person,hpBefore=victim.hp
const hurt=crowd.strike(shot.point,1.0,18,aim,'pulse')
assert(hurt.hurt+hurt.killed>=1,'wound applied')
assert(victim.hp<hpBefore,'health dropped')
const dead=crowd.strike(new T.Vector3(victim.x,city.ground(victim.x,victim.z)+1,victim.z),1.0,500,aim,'pulse')
assert(dead.killed>=1&&victim.dead,'lethal damage downs the resident')
for(let i=0;i<120;i++)crowd.update(1/60,start,city.ground)
const stats=crowd.stats()
assert(stats.downed>=1,'downed counted')
assert(stats.visible===coats.count,'downed bodies are still drawn')
const strip=coats.instanceMatrix.array.subarray(0,coats.count*16)
assert(strip.every(Number.isFinite),'corpse matrices stay finite')
const rows=crowd.minds(start,60)
assert(rows.find(r=>r.dead&&r.hp===0),'corpse state visible')
// Blast the pavement: nearby residents are wounded or downed and the rest flee.
crowd.reset()
for(let i=0;i<30;i++)crowd.update(1/60,start,city.ground)
const nearby=crowd.minds(start,40)
const anchor=nearby.find(r=>Math.hypot(r.x-13,r.z-320)<14)??nearby[0]
const blast=crowd.strike(new T.Vector3(anchor.x,0.8,anchor.z),9,52,new T.Vector3(0,0,1),'blast')
assert(blast.hurt+blast.killed>0,'blast touches nearby residents')
for(let i=0;i<240;i++)crowd.update(1/60,start,city.ground)
const after=crowd.stats()
assert(after.downed+after.wounded>0,'blast wounds persist')
assert(nearby.length>5)
console.log('Crowd damage OK',{blast,downed:after.downed,wounded:after.wounded})

// --- Wanted level and police pursuit -----------------------------------------
const policeScene=new T.Scene()
const notes=[]
const land={ground:()=>0}
let hurtCalls=[],lastHurt=0
const crime=createCrime({scene:policeScene,land,trace:null,fx:null,sound:null,
  notify:(text,seconds)=>notes.push(text),alarm:null,
  hurt:(n,dir)=>{hurtCalls.push(n);return n},dead:()=>false})
assert.equal(crime.stats().wanted,0)
// One assault does not dispatch, a killing does.
crime.report('assault',1)
assert.equal(crime.stats().wanted,0,'single assault stays below a star')
crime.report('homicide',1)
assert.equal(crime.stats().wanted,1,'a killing gets one star')
assert(notes.some(n=>/WANTED/.test(n)),'wanted notice')
assert(crime.active,'pursuit becomes active')
const pos=new T.Vector3(0,0,320),vel=new T.Vector3()
for(let i=0;i<60*4;i++)crime.update(1/60,pos,vel)
let st=crime.stats()
assert(st.cops>=1,'a cruiser dispatches')
assert(st.units[0].kind==='cruiser','first unit is a ground cruiser')
const first=crime.units[0],startDist=Math.hypot(first.p.x-pos.x,first.p.z-pos.z)
for(let i=0;i<60*8;i++)crime.update(1/60,pos,vel)
assert(Math.hypot(first.p.x-pos.x,first.p.z-pos.z)<startDist+5,'police close on the pilot')
for(let i=0;i<60*14&&!hurtCalls.length;i++)crime.update(1/60,pos,vel)
assert(hurtCalls.length>0,'police fire and hurt the pilot')
console.log('Pursuit OK',{units:crime.stats().units.length,shots:crime.stats().shots,hits:hurtCalls.length})
// Destroying a cruiser raises heat and lowers the count.
const cop=crime.units[0],copHp=cop.hp
const hit=crime.strike(cop.p.clone().add(new T.Vector3(1,0,0)),3,60,null,'blast')
assert(hit.hit>=1&&cop.hp<copHp,'officers can be hurt')
const heatNow=crime.heat
crime.report('copKill',1)
assert(crime.heat>heatNow,'cop kill adds heat')
const rayHit=crime.ray(pos.clone().setY(1).add(new T.Vector3(0,0,40)),new T.Vector3(0,0,-1).negate(),80,.05)
assert(rayHit===null||rayHit.police,'ray returns police hit or null')
// Escalation brings air units.
crime.report('building',120)
crime.report('homicide',2)
assert(crime.stats().wanted>=3,'sustained crime escalates stars')
for(let i=0;i<60*6;i++)crime.update(1/60,pos,vel)
assert(crime.stats().units.some(u=>u.kind==='drone'),'air units join at high stars')
// Outfly the pursuit through the sky: nobody sees the pilot, heat cools
// and stars drop while units retire.
const far=new T.Vector3()
let cleared=false
for(let i=0;i<60*70;i++){
  const t=i/60
  far.set(640*Math.sin(t*.11),110,320+560*Math.cos(t*.11))
  crime.update(1/60,far,vel)
  if(i>60*12&&crime.stats().wanted===0&&crime.stats().cops===0){cleared=true;break}
}
assert(cleared,'wanted cools and police retire when unseen')
assert(notes.some(n=>/lost the cops/.test(n)),'lost notice')
crime.reset()
assert.equal(crime.stats().wanted,0)
assert.equal(crime.stats().cops,0)
console.log('Wanted cooling OK')
console.log('WORLD37 OK')
