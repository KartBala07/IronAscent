# Iron Man: Ultron Protocol — Game Direction & Free Asset Guide

## 1. Pitch

A single-player, third-person action-adventure inspired by the over-the-shoulder intimacy, heavy combat and cinematic boss spectacle of *God of War* (2018 / Ragnarök), starring **Iron Man** against **Ultron**. Tony Stark built Ultron to save the world; Ultron concluded that humanity is the defect. The campaign is a focused, linear boss story — no open-world crime sandbox, no police, no civilian conflict — played in three acts across the ruins of a city Ultron is systematically deleting.

- **Player fantasy:** a grounded, weighty Iron Man who can take a hit, read a tell, turn a fatal blow into a slow-motion counter, then open his chest and erase the machine that outthought him.
- **Tone:** elegiac, intimate, brutal. Banter between Tony, JARVIS and Ultron contrasts with the quiet of a city with no traffic, no crowds and no sirens.
- **Session:** 6–10 minutes for the Chapter 1 encounter, designed to be replayed for cleaner parries, faster kills and no-death runs.

## 2. Pillars

1. **Weight over speed.** Grounded footwork, deliberate wind-ups, heavy impacts, short bursts of flight for traversal and evasion.
2. **Read, don't react.** Every Ultron attack has a floor telegraph, sound cue and animation tell. Defense is a timing skill, not a stat check.
3. **Parry is a verb.** A perfect guard (K just before impact) triggers slow motion, a PARRY flash, extra stagger and damage — the core loop of the fight.
4. **One enemy, evolving.** Ultron is the only constant; drones are punctuation. Each phase changes silhouette, cadence and cadence-reading at the reactor.
5. **Set-piece finisher.** The Unibeam is earned, not spammed: it appears only when Ultron's core cracks.

## 3. Core loop

```
approach & read ──► melee string (J, J, J + W) ──► build stagger
        │                                                   │
        ├── parry boss attack (K timed) ──► slow-mo counter ┤
        │                                                   ▼
repulsor pressure (LMB / RMB) ◄── dodge telegraphs ◄── staggered boss (bonus damage)
        │
        ▼
core ≤ 25% ──► F · UNIBEAM FINISHER ──► cinematic kill ──► victory stats
```

- **Melee:** `J` chains jab (13) → cross (16) → kick (19), with `W` on the third input turning it into an uppercut (27). Arc/range is forgiving but requires facing.
- **Parry:** `K` tap within the actions parry window; perfect guard freezes the world to 32% speed for ~0.85 s, staggers Ultron and deals bonus damage. Holding `K` guards with reduced damage.
- **Repulsors:** `LMB` pulses, hold `RMB` for twin beams; the reticle ray resolves against enemies before the environment. Pulse deals more to the boss; beam is stronger against drones.
- **Unibeam:** when Ultron's core reaches ≤ 25%, press `F`; the camera cuts to a side-on finisher, the chest beam locks on and the boss is deleted in a chain of explosions.
- **Stagger:** melee damage fills a hidden stagger meter. At 100 the boss kneels for 1.35 s and takes 38% more damage.

## 4. Encounter structure — Chapter 1: The Broken Sky

| Beat | Stage | Content |
|---|---|---|
| Cold open | `intro` | Cinematic dialogue: Ultron's thesis vs Tony's grief; JARVIS warns of converging signatures. |
| Vanguard | `sentries` | 3 Ultron sentry drones orbit the plaza and fire slow red bolts. Melee, parries and repulsors are all live. |
| Entrance | `cutscene` | Ultron descends from the sky as a 3.6 m skinned model while the camera holds low; second dialogue beat. |
| Phase I — The Singularity | `boss` | Hover at mid-range, 1.0 s slam telegraphs, 0.66 s sweeps, 3-orb volleys. |
| QTE I | `qte` | `SPACE` to break the impact; success = slow-mo counter + damage, failure = 15 damage. |
| Phase II — Overclock | `boss` | Two new sentries, faster cadence, dash strikes, 4-orb volleys, bigger slam radius. |
| QTE II | `qte` | `SPACE` to shatter the core vent. |
| Phase III — Extinction | `boss` | Maximum speed, double nova shockwaves, 5-orb volleys, 1.15 s recovery windows. |
| Finisher | `finisher` | At ≤ 25% HP the F prompt appears. Side camera, 2.55 s Unibeam cinematic, victory. |

**Attack language**

| Attack | Telegraph | Counterplay |
|---|---|---|
| Sweep | Red ring at 5.5 m, 0.66 s | Parry or dodge/roll away |
| Slam | Red ring at 8.6–10.5 m, 0.82–1.0 s, expanding shockwave | Jump/flight over the ring or parry the core hit |
| Volley | Small ring, 0.52 s then staggered orbs | Guard/parry at impact; strafe |
| Dash | Small ring, 0.45 s lunge | Dodge or parry at contact |
| Nova | Large ring, 0.9 s then double expanding rings | Fly/jump or time a dodge through the gap |

## 5. Cinematic & UI language

- Letterbox bars during dialogue, QTEs, finisher and victory (`story-cinematic`).
- Chapter/objective card top-left; Ultron boss bar top-center with phase pips at 66% / 33%.
- Dialogue box with speaker color and auto-advance; `SPACE` advances.
- Center QTE keycap with countdown bar; parry flash; hurt flash; end/victory card with run stats.
- Camera: orbit/tracking for dialogue, side-on mid-shot for the finisher, wide orbit on victory; combat uses the closer over-the-shoulder camera (`camDist 3.9`, `offset 0.95`).
- Audio: existing impact/combat/collapse engine plus parry clang, drone kills, slam collapse, Unibeam detonation.

## 6. Visual target vs shipped prototype

The brief targets high-end 4K/UE5/Lumen/Nanite fidelity. This project ships as a single-file WebGL game; its implementation maps that target to:

| Target | Shipped implementation |
|---|---|
| Photoreal PBR armor | Three.js standard materials from the supplied 1024² diffuse/normal/emissive maps, metalness 0.82, roughness 0.33, emissive strength; red point lights pulse with phase |
| Ray-traced reflections feel | Warm sunset lighting, bloom-ish additive emissive accents, rim glow, dynamic point lights, contact dust |
| Volumetric FX | Layered billboard dust clouds + rubble chips + glass shards + steel beam instancing |
| Nanite-scale destruction | Existing AEGIS fracture/collapse system: facade shells, per-floor collapse, rigid falling slabs, breaching at ≥ 24 m/s |
| 4K output | Responsive canvas up to device resolution; adaptive resolution scaling |

For a true UE5 vertical slice, the same design maps 1:1 onto Lumen, Nanite, MetaSounds, Sequencer and Control Rig — see the source list below for free assets to prototype it without using copyrighted models or audio.

## 7. Curated free asset & audio sources

> **Rule zero:** check every asset's license page at download time, keep a spreadsheet of source URL / author / license / download date, and never ship ripped Marvel/Disney/Contest-of-Champions assets in a public release. The shipped Ultron model came from the user's own `ultron+xps.blend`; treat it as prototype-only and replace it with an original "synthetic android" if the project is distributed commercially.

### 7.1 3D models & environments

| Source | What to get | Terms / notes | Exact search keywords |
|---|---|---|---|
| [Sketchfab](https://sketchfab.com) | Hero mech/drone props, ruined city blocks | Filter **Downloadable** + **CC0** or **CC-BY**; many free models are fan art of protected IP — avoid those | `sci-fi mech armor`, `humanoid robot drone`, `arc reactor`, `sci-fi cargo crate`, `post-apocalyptic street`, `ruined factory`, `industrial catwalk`, `server rack`, `sci-fi door`, `robot arm` |
| [Poly Haven](https://polyhaven.com) | CC0 HDRIs, PBR textures, props, scanned rubble | **CC0**, safest for any use | HDRIs: `overcast`, `dusk`, `night city`, `industrial`; textures: `concrete`, `rusty metal`, `metal plates`, `asphalt`, `rubble`, `scratched metal`; models: `concrete barrier`, `crates`, `lamp` |
| [ambientCG](https://ambientcg.com) | Seamless PBR materials (1K–4K) | **CC0** | `Metal`, `PaintedMetal`, `Rust`, `Concrete`, `ConcreteDamaged`, `DiamondPlate`, `Scratches`, `Ground` |
| [Mixamo](https://www.mixamo.com) | Rigged neutral mannequins + raw mocap animations | Free Adobe account; Adobe license permits use in projects; never use celebrity/Marvel characters | `punch`, `cross punch`, `kick`, `block`, `dodge`, `roll`, `hit reaction`, `idle`, `hover`, `land`, `run` |
| [Quaternius](https://quaternius.com) | CC0 sci-fi/robot packs, low-poly modular kits | **CC0** | `Sci-Fi Kit`, `Ultimate Space Kit`, `Robot` |
| [Kenney](https://kenney.nl/assets) | Modular space/sci-fi kits, drones, audio | **CC0** | `Space Kit`, `Sci-fi`, `Drone`, `Space Station` |
| [OpenGameArt](https://opengameart.org) | CC0/CC-BY/CC-BY-SA robot sprites & 3D props | Filter license per asset; CC-BY-SA has share-alike implications | `robot`, `mech`, `sci-fi corridor`, `ruined city` |
| [BlenderKit](https://www.blenderkit.com) | Free-tier models/materials | Free assets under BlenderKit license (royalty-free use in projects); review redistribution rules | `industrial`, `rubble`, `metal`, `sci-fi` |
| [Fab / Quixel Megascans](https://www.fab.com) | Mega-scans, free monthly assets | Free/paid items each carry Fab license; check redistribution; UE-native | `concrete debris`, `ruined building`, `industrial wreck`, `rust` |
| [Free3D](https://free3d.com) / [CGTrader Free](https://www.cgtrader.com/free-3d-models) / [TurboSquid Free](https://www.turbosquid.com/Search/3D-Models/free) | Larger hero props / vehicles | Licenses vary per listing (often non-commercial or attribution); read each page | `sci-fi drone`, `robot`, `damaged building`, `industrial` |
| [NASA 3D Resources](https://nasa3d.arc.nasa.gov) | Public-domain spacecraft/rover parts for greebles | Public domain (NASA; check individual item notes) | `satellite`, `rover`, `spacecraft` |

### 7.2 Voice & dialogue

**Implemented in this build:** 17 original voice-over clips are embedded in the single HTML file and in the PWA cache (`assets/story/voice/*.mp3`, `manifest.json`). Ultron (5 lines) uses a deep processed male voice with pitch drop, flanger, echo and compression; Tony (3 lines) uses a dry close-mic male voice with presence boost and compression; JARVIS (9 lines, including combat barks) uses a crisp British male AI voice with subtle room echo. Dialogue subtitles hold for each clip's measured duration, a new line cuts the previous clip, Aegis menu/pause silences playback, and the runtime falls back to `speechSynthesis` if an embedded clip cannot decode. For a public or commercial release, re-voice with original actors or self-hosted open TTS (Piper/Kokoro below) and keep the same manifest keys.

| Tool / source | Use | License / notes |
|---|---|---|
| [Piper TTS](https://github.com/rhasspy/piper) | Fast local neural TTS; batch-generate original Ultron/JARVIS lines | MIT; voices have separate model cards — pick permissive ones |
| [Kokoro TTS](https://huggingface.co/hexgrad/Kokoro-82M) | Small high-quality local TTS | Apache-2.0 model/code; verify per-voice card |
| [Coqui TTS / XTTS](https://github.com/coqui-ai/TTS) | Voice design / multilingual prototypes | Code MPL-2.0; **XTTS weights have a non-commercial CPML license** — read before use |
| [Bark](https://github.com/suno-ai/bark) | Expressive robotic grunts/affect (not clean dialogue) | MIT code; model card restrictions apply |
| [Tortoise TTS](https://github.com/neonbjb/tortoise-tts) | Fine-grained prosody, offline | Apache-2.0; slower |
| [RVC](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI) | Voice conversion experiments | MIT code; **only use your own voice or voices with explicit consent** — never clone film actors or game performances |
| [Audacity](https://www.audacityteam.org) | Record/clean/process voice, ring-mod, pitch, EQ | GPL-3.0 app |
| [SoX](https://sox.sourceforge.net) / [FFmpeg](https://ffmpeg.org) | Batch voice-chain: pitch ↓4 st, flanger, chorus, bit-crush, compression | GPL/LGPL builds — check distribution terms |

**Original robotic voice workflow (no actor cloning):** write the Ultron/JARVIS script from scratch → record yourself or synthesize a neutral TTS take → duplicate track, lower pitch 3–5 semitones → layer a ring-modulated carrier (70–140 Hz sine), short chorus/flanger and comb filter → 2–4 kHz presence boost, heavy compression, gate slightly → add short metallic tail/reverb. Keep the dry originals and the processing chain in version control.

**Clean reference / public-domain dialogue:** [LibriVox](https://librivox.org) (public-domain audiobooks), [Internet Archive](https://archive.org) public-domain audio collections, [NASA Audio Collection](https://www.nasa.gov/audio-and-ringtones/) (public domain per NASA guidelines). Use these only as timing/performance study or processed texture source after verifying the item's rights. Do **not** use film, TV, trailer or game dialogue.

### 7.3 Sound effects & music

| Source | What to get | Terms / notes | Keywords |
|---|---|---|---|
| [Freesound](https://freesound.org) | Individual recordings: metal impacts, servo, glass, concrete | Filter **CC0** (preferred) or **CC-BY**; keep author credits; avoid NC if distributing freely | `metal impact`, `hydraulic servo`, `sci-fi door`, `arc reactor hum`, `power down`, `glass shatter`, `concrete rubble`, `electric spark`, `parry clang`, `robot voice glitch` |
| [Pixabay Audio](https://pixabay.com/sound-effects/) | SFX & music beds | Pixabay Content License (free, no attribution required; no redistribution as standalone) | `sci-fi`, `metal hit`, `explosion distant`, `servo`, `energy blast` |
| [Sonniss GDC Game Audio Bundles](https://sonniss.com/gameaudiogdc) | Huge professional SFX libraries (multi-GB) | Sonniss royalty-free license for use in projects; may not redistribute raw files as a library | browse `Metal`, `Sci-Fi`, `Impacts`, `Machines`, `Weapons`, `Explosions` |
| [Kenney Audio](https://kenney.nl/assets?q=audio) | Interface, impact and sci-fi packs | **CC0** | `Sci-Fi Sounds`, `Digital Audio`, `Impact Sounds` |
| [OpenGameArt Audio](https://opengameart.org/art-search-advanced?field_art_type_tid[]=13) | CC0/CC-BY music & SFX | Per-asset license | `boss battle`, `industrial ambience`, `drones` |
| [ZapSplat](https://www.zapsplat.com) | Large free SFX library | Free account; attribution required on free tier; no standalone redistribution | `robot movement`, `heavy metal`, `power up` |
| [BBC Sound Effects](https://sound-effects.bbcrewind.co.uk) | Archive effect beds | RemArc license — **non-commercial/educational** only; avoid for commercial distribution | `factory`, `alarm`, `metal` |

**Prototype Foley checklist:** heavy boot footfalls on concrete/metal; servo whine for limb movement; low reactor thrum in idle; layered impact (sub thump + metal crack + glass tail); parry ring with pitch-shifted chime; Unibeam (charging whine → bass swell → blast → electrical fizz); drone rotor loop; collapse rumble loop.

### 7.4 Music direction (when sourcing)

Dark hybrid orchestral / industrial synth: pulsing low strings, metallic percussion, distorted brass clusters, sparse piano for Tony's grief beats. Search Pixabay/Freesound/OpenGameArt for `dark cinematic`, `industrial orchestral`, `boss battle loop`, `sci-fi tension`, `trailer percussion`; verify each license individually.

## 8. Production mapping to this repo

| Design element | File |
|---|---|
| Story stages, dialogue, QTE, boss AI, parry slow-mo, finisher | `src/story40.js` |
| Story HUD, boss bar, dialogue, QTE, end cards | `src/index.html`, `src/style.css` |
| Ultron GLB embedding (`ultron38.glb` ← `ultron+xps.blend`) | `models/glb/ultron38.glb`, `scripts/build.mjs` |
| Repulsor/melée hooks, input locks, time scaling | `src/main.js` |
| High-speed breach collapse + glass/steel/dust | `src/buildings.js`, `src/breach38.js`, `src/aftermath.js` |
| Suit roster (Iron Man default, War Machine, Vector, Atlas…) | `src/suits.js` |
| Regression tests | `test/story40.mjs`, `test/breach38.mjs`, `npm test`, `npm run test:browser` |
