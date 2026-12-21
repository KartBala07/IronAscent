// Every pedestrian carries its own small recurrent neural network. The net
// reads a dozen normalised senses (who is nearby, what is happening, how busy
// the pavement is, the person's own temperament and two personal oscillators)
// and drives eight impulses: where to glance, how much to talk with the hands,
// how sociable and curious to feel, how to drift across the pavement, how fast
// to walk, whether to stop for a moment and whether to check a phone.
//
// Weights are generated once from a seed unique to each person, so no two
// residents share a brain, and the same resident behaves the same way after a
// reset. The network thinks at roughly 10 Hz on a per-person staggered clock
// while the smoothed drives are integrated every frame, which keeps a whole
// avenue of thinkers far below a millisecond.

export const SENSES=12,HIDDEN=8,DRIVES=8
const W=SENSES*HIDDEN+HIDDEN*HIDDEN+HIDDEN*DRIVES+HIDDEN+DRIVES
const HH=SENSES*HIDDEN,HO=HH+HIDDEN*HIDDEN,B=HO+HIDDEN*DRIVES
// Drives: glance, talk, social, drift, tempo, curiosity, pause, phone.
const BIAS=[0,-1.15,-.72,0,-.08,-.55,-1.25,-1.35]

const clamp=(x,a,b)=>x<a?a:x>b?b:x
const fract=x=>x-Math.floor(x)

function rng(seed){
  let s=seed>>>0||1
  return ()=>{
    s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0
    return s/4294967296
  }
}

// Personal seeds should not collide even for neighbours standing next to
// each other. Mix a running serial with the route position of the person.
export function mindSeed(serial,start){
  let h=(serial*2654435761)^Math.imul((start*977)|0,40503)
  h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13
  return h>>>0||1
}

export function createBrain(seed){
  const r=rng(seed),w=new Float32Array(W)
  for(let i=0;i<HH;i++)w[i]=(r()+r()-1)*.95
  for(let i=0;i<HIDDEN*HIDDEN;i++)w[HH+i]=(r()+r()-1)*.5
  for(let i=0;i<HIDDEN*DRIVES;i++)w[HO+i]=(r()+r()-1)*1.1
  for(let i=0;i<HIDDEN;i++)w[B+i]=(r()-.5)*.6
  for(let o=0;o<DRIVES;o++)w[B+HIDDEN+o]=BIAS[o]+(r()-.5)*.35
  return {
    seed,w,h:new Float32Array(HIDDEN),out:new Float32Array(DRIVES),
    thinks:0,mode:0,partner:null,partnerOk:false,phoneFlag:0,miss:0,
    timer:0,cool:0,clock:0,shaken:0,danger:0,moodClock:0,beat:0,
    glance:0,talk:0,drift:0,tempo:0,pause:0,phone:0,point:0,watch:0,chat:0,
    glanceT:0,talkT:0,driftT:0,tempoT:0,pauseT:0,phoneT:0,pointT:0,watchT:0,chatT:0
  }
}

// Reset everything that is state rather than personality. Called from start()
// so a reset of the city reproduces identical opening poses.
export function armMind(b,p){
  b.h.fill(0);b.out.fill(0);b.thinks=0
  b.mode=0;b.partner=null;b.partnerOk=false;b.phoneFlag=0;b.miss=0
  b.timer=0;b.cool=1.1+3.4*fract(p.look);b.shaken=0;b.danger=0
  b.moodClock=p.look*3.1;b.beat=p.look*7.7
  b.clock=.03+.085*fract(p.look*1.7)
  b.glance=b.talk=b.drift=b.tempo=b.pause=b.phone=b.point=b.watch=b.chat=0
  b.glanceT=b.talkT=b.driftT=b.tempoT=b.pauseT=b.phoneT=b.pointT=b.watchT=b.chatT=0
}

// A waking block resumes people analytically. Drop stale social state when a
// block has been asleep, but keep weights and clocks so behaviour is stable.
export function wakeMind(b,p){
  b.mode=0;b.partner=null;b.partnerOk=false;b.phoneFlag=0;b.miss=0
  b.timer=0;b.cool=.6+2.6*fract(p.look)
  b.pause=b.phone=b.point=b.watch=b.chat=0
  b.pauseT=b.phoneT=b.pointT=b.watchT=b.chatT=0
}

const pre=new Float32Array(HIDDEN)

// One forward pass through the recurrent network with a leaky hidden state.
export function think(b,s){
  const w=b.w,h=b.h,out=b.out
  let k=0
  for(let i=0;i<HIDDEN;i++){
    let sum=w[B+i]
    for(let j=0;j<SENSES;j++)sum+=w[k++]*s[j]
    const row=HH+i*HIDDEN
    for(let j=0;j<HIDDEN;j++)sum+=w[row+j]*h[j]
    pre[i]=Math.tanh(sum)
  }
  for(let i=0;i<HIDDEN;i++)h[i]+=(pre[i]-h[i])*.45
  for(let o=0;o<DRIVES;o++){
    let sum=w[B+HIDDEN+o]
    const row=HO+o*HIDDEN
    for(let j=0;j<HIDDEN;j++)sum+=w[row+j]*h[j]
    out[o]=Math.tanh(sum)
  }
  b.thinks++
}

// Slow clocks, act timers and cool-downs advance every frame.
export function driftMind(b,p,dt){
  const f=fract(p.look*3.3)
  b.moodClock+=dt*(.13+.09*f)
  b.beat+=dt*(1.25+.95*f)
  if(b.timer>0)b.timer=Math.max(0,b.timer-dt)
  if(b.cool>0)b.cool=Math.max(0,b.cool-dt)
  if(b.shaken>0)b.shaken=Math.max(0,b.shaken-dt*.16)
}

// Fill the network's senses from what the person can perceive right now.
export function sense(b,p,ctx,s){
  const f=fract(p.look)
  s[0]=1
  s[1]=Math.sin(b.moodClock);s[2]=Math.cos(b.moodClock)
  s[3]=ctx.near;s[4]=ctx.elev;s[5]=ctx.fast
  s[6]=ctx.crowd
  s[7]=ctx.danger
  s[8]=clamp((p.pace-1.325)/.285,-1,1)
  s[9]=Math.sin(b.beat);s[10]=Math.cos(b.beat)
  s[11]=b.shaken
}

function endMode(b,p,cool){
  if(b.partner){
    const q=b.partner
    if(q.mind&&q.mind.partner===p){
      q.mind.partner=null;q.mind.partnerOk=false
      if(q.mind.mode===2){q.mind.mode=0;q.mind.timer=0;q.mind.cool=.8+2.4*fract(q.look)}
      q.mind.chatT=0;q.mind.pauseT=0
    }
    b.partner=null
  }
  b.partnerOk=false;b.mode=0;b.timer=0;b.miss=0;b.phoneFlag=0
  b.cool=cool
  b.chatT=0;b.pauseT=0;b.phoneT=0;b.pointT=0;b.watchT=0
}

// Translate the network's impulses into a small set of acts. Called right
// after think(). Panic, alarms and spectators keep their existing rules; the
// brain only adds life while a person is calm.
export function decide(b,p,s){
  const y=b.out,f=fract(p.look*5.1)
  const pos=x=>x>0?x:0
  b.glanceT=y[0]*.62
  b.driftT=p.spectator?0:y[3]*.36
  b.tempoT=p.spectator?0:y[4]
  b.talkT=pos(y[1])*.8
  const social=pos(y[2]),curious=pos(y[5]),pause=pos(y[6]),phone=pos(y[7])

  if(p.spectator){
    // People already standing at a rail still glance about with their own
    // network, but never queue, chat or wander on the ride circuits.
    b.mode=0;b.pauseT=b.phoneT=b.pointT=b.watchT=b.chatT=0
    return
  }
  // Danger silences every optional act at the speed of the next think, and
  // the advance loop gates the drives off immediately between thinks too.
  if(s[7]>.1){
    if(b.mode)endMode(b,p,1+2.2*fract(p.look*7))
    b.pauseT=b.phoneT=b.pointT=b.watchT=b.chatT=b.talkT=0
    return
  }
  const near=s[3],elev=s[4],fast=s[5]

  if(b.mode){
    if(b.mode===2&&!b.partnerOk){
      b.miss+=.1
      if(b.miss>.62)endMode(b,p,1.3+1.8*fract(p.look*9))
    }else{
      b.miss=0
      if(b.timer<=0)endMode(b,p,b.mode===1?1.4+2.8*fract(p.look*11):1.3+2.2*fract(p.look*13))
    }
  }
  if(!b.mode&&b.cool<=0){
    if(pause>.14||(phone>.1&&pause>-.05)){
      b.mode=1;b.timer=1.7+3.5*f;b.phoneFlag=phone>.35?1:0
    }else if(curious>.34&&near>.34&&(elev>.02||fast>.25)&&curious>=pause){
      b.mode=3;b.timer=1.5+2.6*f;b.pointT=curious>.45&&near>.4?1:0
    }else if(social>.42){
      b.mode=2;b.timer=1.9+2.6*f;b.partner=null;b.partnerOk=false;b.miss=0
    }else b.cool=.7+2.4*f
  }

  switch(b.mode){
    case 1: // a short pause: phone, shop window or a look around
      b.pauseT=1;b.phoneT=b.phoneFlag;b.watchT=0;b.pointT=0;b.chatT=0
      b.glanceT=b.phoneFlag?.06:y[0]*.4+.34*Math.sin(b.moodClock*4.1+f*6)
      break
    case 2: // chat with a neighbour: stop, face them and gesture
      b.pauseT=1;b.phoneT=0;b.watchT=0;b.pointT=0;b.chatT=1
      b.talkT=Math.max(.5,b.talkT)
      b.glanceT=0;b.tempoT=0;b.driftT=0
      break
    case 3: // gawk at the passing pilot, point or shade the eyes
      b.pauseT=near>.78?.94:.52;b.phoneT=0;b.chatT=0;b.watchT=1
      b.pointT=curious>.45&&near>.4?1:0
      b.talkT=.2;b.glanceT=0;b.tempoT=0;b.driftT=0
      break
    default:
      b.pauseT=0;b.phoneT=0;b.pointT=0;b.chatT=0
      b.watchT=curious>-.08&&near>.12?Math.min(1,(curious+.18)*1.7)*Math.min(1.5,near*2):0
      b.pointT=curious>.6&&near>.45&&fast>.3?1:0
  }
  // After a blast, people are slower and keep glancing back over a shoulder.
  if(b.shaken>.12&&!b.mode){
    b.tempoT=Math.min(b.tempoT,-.34*b.shaken)
    b.glanceT+=Math.sin(b.beat*.63)*.62*b.shaken
  }
}

// Frame-rate smoothing of the drives. Rate constants are in 1/s so the feel
// does not change with frame rate.
export function smoothMind(b,dt){
  const k=1-Math.exp(-dt*2.8),kf=1-Math.exp(-dt*5.2),kt=1-Math.exp(-dt*1.7)
  b.glance+=(b.glanceT-b.glance)*kf
  b.talk+=(b.talkT-b.talk)*kf
  b.drift+=(b.driftT-b.drift)*kt
  b.tempo+=(b.tempoT-b.tempo)*kt
  b.pause+=(b.pauseT-b.pause)*k
  b.phone+=(b.phoneT-b.phone)*kf
  b.point+=(b.pointT-b.point)*kf*1.4
  b.watch+=(b.watchT-b.watch)*k
  b.chat+=(b.chatT-b.chat)*k
}
