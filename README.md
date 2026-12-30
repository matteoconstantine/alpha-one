# Open Strike

An original, single-player 5v5 FPS for desktop browsers. Join the **Allies** alongside four AI squadmates against five AI **Hostiles**. Play Hostage Rescue or either side of Bomb Defusal on two maps. Everything runs locally: no accounts, matchmaking, external asset requests or game installation.

## Play

Use Node.js 22.12+ and npm. You need a keyboard, mouse, and a modern browser with WebGL 2 and hardware acceleration. A Chromium-based browser is recommended.

```sh
npm ci
npm start
```

Open the URL Vite prints (usually `http://localhost:5173`) in its own tab. Choose the mode, role (for Defusal), map and difficulty. Click **Deploy**, buy equipment, then **Start round**. The 20-second buy phase also ends automatically. Click the game to capture the mouse if needed.

The top-right **skill rank badge** opens Career, including your local stats, assignment medals and five most recent results. The **gear** opens Settings with mute, master, music and effects volume, mouse sensitivity, field of view, invert look, reduced camera motion, a high-contrast crosshair and all controls. You can also open Settings while paused. **Tactical map** on the setup screen shows the selected site before you deploy.

### Win the match

First team to four rounds wins. Friendly fire is always on. Teams keep their roles throughout a match. Each round starts with 105 seconds on the clock.

- **Hostage Rescue** — Lead the civilian to the green extraction ring, or eliminate the Hostiles. The Hostiles win on timeout or if all Allies are eliminated. A lost escort can be replaced. The team responsible for a civilian casualty loses the round.
- **Bomb Defusal · Attack** — You start with the case. Use the marked A or B zone; the on-screen interaction takes three seconds. A dropped case is picked up automatically by a nearby attacker. After a plant, hold the site for the 40-second countdown or eliminate the defenders.
- **Bomb Defusal · Defend** — Prevent a plant until timeout or eliminate the attackers before a plant. Once planted, the clock keeps running even if all attackers are eliminated. Defusing takes six seconds, or three with a kit. Releasing the interaction key or moving interrupts progress.

The compass and radar update with the objective. Only your squad appears on radar; it does not reveal enemy positions. The Allies wear field uniforms, helmets and blue identifiers. Hostiles wear mixed civilian and field clothing with caps, scarves or face coverings.

### Controls

- **WASD** move; hold **Shift** to sprint. Returning to a ready stance takes a moment. Hold **C** or **Ctrl** to crouch, lowering the camera and hitbox and reducing spread. Use **C** if your browser reserves Ctrl shortcuts.
- **Mouse** look; **left click** fire; hold **right click** to aim. **1** primary, **2** pistol, **R** reload. If mouse capture is unavailable, drag or use the arrow keys to look and Space to fire.
- **E** when prompted: press once to escort, or hold while stationary to plant or defuse. The HUD shows interaction progress.
- Hold **Tab** for the scoreboard. After elimination, left/right click to cycle living squadmates.
- **M** opens the tactical map. Click open ground to rally two nearby squadmates for 16 seconds. **Q** marks the point you are looking at.
- **P** or **Esc** pauses. Switching windows also pauses play. After a match, **Round replay** reviews each recorded round.

### Equipment and progression

Start with $2,000 and a Service Pistol. The shop is available only during the buy phase. Choose a Compact SMG ($1,400) or Patrol Rifle ($2,700) as your primary. A Kevlar vest costs $600. Only Defusal defenders can buy a kit ($400). The pistol stays available in slot 2. Replacing a primary gives no refund. Survivors keep their equipment and remaining armor; ammunition replenishes between rounds. A win pays $2,800 and a loss $1,900, up to $9,000. Enemy eliminations, plants and defuses pay $300 each. Eliminating a teammate costs $600 and killing the hostage costs $1,000.

Both modes share a skill rank from Rookie to Colonel. Wins earn more points at higher difficulty; eliminations, assists and objective contributions offset losses. Every 100 points advances a tier. Leaving early does not count. The game keeps rank, stats, history, settings and match setup in `localStorage` on this browser and origin (`open-strike-v1`). Existing profiles retain their rank and earlier results are counted as Rescue. Clearing site data resets everything. Private browsing may prevent persistence.

### Operations

- **Blackridge** — temperate alpine waterworks. The tram depot opens onto the intake yard below an elevated pipe bridge and spillway.
- **Sunfall** — subtropical marina quarter. A produce market opens onto the palm-lined promenade, courtyard gardens and central fountain.

Recruit, Pro and Specialist change reaction delay, field of view, vision and hearing ranges, accuracy, recoil buildup and coordination. Squadmates use Pro tuning except on Recruit, where two are also recruits. Bots test view direction and height-aware sight against map collision volumes. Sounds and reports are temporary position snapshots, not continuous tracking. Bots split up, investigate, escort, recover a lost case and reassign objectives. Defenders do not know the opposing carrier's position or intended site. Decorative details like foliage are not solid obstacles.

### Graphics

The game always uses the highest supported rendering path. On WebGL 2 with floating-point render targets this includes cached 4096² architecture shadows plus a moving-actor depth pass, a filtered HDR sky probe, reprojected planar reflections, depth occlusion, shadowed haze, weather, bloom and film grading. Intermediate buffers are capped at 1.6× pixel ratio and 4.2 megapixels; the HUD stays at browser resolution. Browsers without renderable floating-point textures use direct lighting, shadows, sky fill and ACES tone mapping. Software WebGL can be much slower than a hardware GPU.

## Development and verification

```sh
npm test                    # simulation, career, camera, rig and layout tests
npm run build               # static distribution in dist/
npm run preview             # serve the build locally
```

For the separate browser suite, leave port 4173 free (do not run preview concurrently):

```sh
npx playwright install chromium
npm run test:e2e
```

Alternatively set `CHROME_BIN` to the full path of an installed Chrome executable. The suite serves production assets, runs Rescue, Attack and Defend on both maps and checks active WebGL programs, console errors, shopping, sprinting, crouching, aiming, slot changes, the ten-player board, pause, settings and Career. It advances the browser clock between inputs while running normal simulation ticks. A separate match plays through the round timers to a saved Career result. The simulation tests cover all 18 map/difficulty/role combinations. No network connection is needed to play after installation. Serve the built files at a web root, not via `file://`.

### Art pipeline

All WebP assets are checked in. No baking, external art tools or network requests to third-party services are needed at launch. To regenerate them with the same Chromium setup as the browser tests:

```sh
node scripts/bake-surfaces.mjs          # all seven 1024² sets; pass names to select a subset
node scripts/bake-surfaces.mjs --check  # compare encoded bytes without writing
node scripts/bake-armory.mjs            # render the shop images from the in-game rigs
```

The surface generator uses seeded, tileable fields. Its color maps are sRGB; normals use +Y and the packed data maps store occlusion, roughness and metalness in R, G and B. Exact WebP bytes can vary between browser versions.

### Architecture

- `src/sim.js` — fixed 60 Hz simulation with injectable randomness, perception, escort logic, damage and match states. `src/defusal.js` owns case possession, task assignment, interactions and the planted clock. `src/equipment.js` supplies the shared shop and inventory rules.
- `src/maps.js`, `src/spatial.js` — shared collision and navigation layouts, sight tests and A* routing over a visibility graph. Interior walls, doors, counters and ceilings use the same layout as the renderer.
- `src/world.js`, `src/buildings.js`, `src/scenery.js`, `src/surfaces.js` — merged and instanced site geometry, interiors, signs, surface sets, road markings and a single reflected view shared by puddles. Decorative skylines are separate from collision and bot navigation.
- `src/lighting.js`, `src/post.js` — procedural HDR sky and PMREM probe, radius-filtered PCF sun shadows (Three.js r187's replacement for soft PCF), depth-based ambient occlusion and shadowed haze. The first-person layer joins the scene before selective HDR bloom, grading and a single ACES display transform.
- `src/renderer.js`, `src/models.js`, `src/actor-art.js`, `src/viewmodel*.js`, `src/view-motion.js` — interpolated human poses, shared material atlases, articulated gloves and equipment, look inertia, spring recovery, transient lights and pooled effects. Camera animations are separate from the fixed-step game rules.
- `src/audio.js` — generated Web Audio effects with spatial panning. `src/main.js`, `src/ui.js`, `src/hud.js` and `src/profile.js` handle input, menus, scoring and storage.

## License

Project code and original artwork: [MIT](LICENSE). See [asset credits](CREDITS.md) for public-domain and CC0 sources and dependency licenses. Open Strike is independent and uses no assets from another game.
