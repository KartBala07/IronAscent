# Iron Man: Ultron Protocol

**[Play Iron Man: Ultron Protocol](https://kartbala07.github.io/IronManUltronProtocol/)** · [Design & free-asset guide](docs/ULTRON_PROTOCOL.md) · [Engine notes](docs/ENGINE.md)

<p align="center">
  <a href="https://kartbala07.github.io/IronManUltronProtocol/"><img src="docs/media/banner.svg" width="100%" alt="Iron Man: Ultron Protocol"></a>
</p>

A single-player, third-person action-adventure boss campaign starring Iron Man against **Ultron** and his evolving robotic legion. Built as a complete browser-native fan project on the **[AEGIS](https://github.com/Mnilax/aegis) engine by [Mnilax](https://x.com/mnilax)**, it adds a focused, cinematic story encounter in the spirit of *God of War* (2018 / Ragnarök) **without taking away the rest of the game**: the home menu still offers **Free flight**, **Freeflow brawl**, **Invasion**, **Gate run** and **Northstar Pier** alongside the story, plus the 27-suit hangar.

## The story mode

- **Chapter 1 · The Broken Sky** — dialogue scene in the ruined plaza, then Ultron's sentries attack. Destroy all three to draw Ultron out.
- **Ultron** descends as a three-phase boss (The Singularity → Overclock → Extinction) built from the supplied `ultron+xps.blend`, embedded and lit in-engine with PBR textures, glowing red eyes/core and an arena point light.
- **Phase transitions** trigger cinematic QTEs (`SPACE`) and dialogue beats with Tony, JARVIS and Ultron.
- **Unibeam finisher** — at low core integrity the prompt `F · UNIBEAM FINISHER` appears. Fire the chest beam for the finishing cinematic and the victory screen.
- **Voice-over** — every main dialogue line and combat bark (17 clips: 5 Ultron, 3 Tony, 9 JARVIS) plays as embedded voice audio with speaker-distinct processing (flanged deep Ultron, dry Tony, crisp JARVIS). Subtitles auto-hold for the exact clip length; opening a dialogue line stops the previous clip and pausing silences it. `speechSynthesis` is a fallback if an audio clip cannot decode.

## Combat

- **Heavy melee:** `J` chains jab → cross → kick (add `W` on the third hit for an uppercut). Each swing hits Ultron or drones in front of you; melee builds **stagger** until Ultron drops to one knee.
- **Parry & slow-motion counter:** tap `K` just before an attack connects (`K` held guards). A perfect guard triggers the **PARRY** flash, brief slow motion, bonus stagger and damage.
- **Repulsors:** `LMB` palm pulses, hold `RMB` for twin beams. The reticle ray hits Ultron and drones directly; lasers are stronger against drones, pulses stronger against the boss.
- **Unibeam finisher:** press `F` when prompted.
- **Dodge & movement:** `WASD`, `Shift` sprint/boost, `L` evade/roll, `Space` lift off, `C` descend, `E` dive, `Q` shockwave, `X` fracture, `V` vault.
- **Telegraphed boss attacks:** ground slam shockwaves (jump/flight avoids them), sweep, dash strike, orb volleys and the phase-three nova rings. Every telegraph is shown on the floor in red.
- **Destructible environment:** shockwaves and high-speed flight break the city. Flying into a building at **24 m/s (~86 km/h) or faster** punches a ragged breach: the struck storey shears, floors above collapse, glass shatters and settles, steel beam ends sag from the torn slab edge and concrete dust billows outward. Slower contacts just scrape.
- **Suit hangar:** 27 armors, starting with the iconic red-and-gold **Iron Man** default suit, plus **War Machine**, **Vector**, **Atlas** and the rest of the AEGIS fleet. Every armor keeps its own flight balance, damage and visual palette.

## What was removed

Per the redesign brief, the **open-world crime layer, police/wanted system, civilian damage and ram-conflict mechanics** were removed from the game flow, along with all Invincible crossover branding. Pedestrians remain only as an optional ambient neural crowd in the non-story modes and are hidden during the story. The arcade modes the user asked to keep — **Free flight**, **Freeflow brawl**, **Invasion**, **Gate run** and **Northstar Pier** — are still selectable from the home menu and are covered by `test/modes40.mjs`.

## Run locally

```bash
npm ci
npm run build      # dist/IronManUltronProtocol.html + PWA shell
npm start          # http://127.0.0.1:4173/
npm test           # simulation checks
npm run test:browser  # build + Chromium checks (set STEEL_BROWSER to Chrome if needed)
```

The game is one self-contained HTML file with embedded models, textures, fonts, music and story voice-over clips. It ships as an installable PWA (manifest, service worker, icons) and works offline after first load.

## Credits & rights

**AEGIS by [Mnilax](https://x.com/mnilax)** · <https://github.com/Mnilax/aegis> · <https://x.com/mnilax>

**Iron Man: Ultron Protocol** modifications by [KartBala07](https://github.com/KartBala07). Original AEGIS code/assets remain under the [AEGIS Attribution License](LICENSE); attribution, license and third-party notices are in [CREDITS.md](CREDITS.md).

Iron Man and Ultron are characters of Marvel. This is a non-commercial, unofficial fan project, not endorsed by Marvel, the original AEGIS author, or any model/texture author. The bundled Ultron mesh and maps came from the user-supplied `ultron+xps.blend` (Marvel Contest of Champions fan rip); replace them with original or licensed assets before any commercial distribution.

## Development guide

| If you change… | Start here | Check |
|---|---|---|
| Story flow, boss AI, QTEs, finisher, voice-over | [src/story40.js](src/story40.js) · [assets/story/voice/](assets/story/voice/) | [test/story40.mjs](test/story40.mjs) |
| Free flight, freeflow brawl, invasion, gate run, pier | [src/main.js](src/main.js) | [test/modes40.mjs](test/modes40.mjs) |
| Flight combat, melee, parry | [src/pilot-actions.js](src/pilot-actions.js) | [test/attack34.mjs](test/attack34.mjs) |
| Suit roster & palettes | [src/suits.js](src/suits.js) | [test/suits.mjs](test/suits.mjs) |
| High-speed building breaches | [src/buildings.js](src/buildings.js) · [src/breach38.js](src/breach38.js) | [test/breach38.mjs](test/breach38.mjs) |
| City destruction & physics | [src/buildings.js](src/buildings.js) · [src/collapse.js](src/collapse.js) | `npm test` |
| PWA shell | [site/](site/) | [test/pwa37.mjs](test/pwa37.mjs) |

See **[docs/ULTRON_PROTOCOL.md](docs/ULTRON_PROTOCOL.md)** for the full game-direction document and curated free asset/audio/voice sources.
