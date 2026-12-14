# Alpha One

An original, single-player 5v5 hostage-rescue FPS for desktop browsers. You play on the rescue team with four AI squadmates against five AI captors. Everything runs locally: no matchmaking, accounts, paid services, external asset requests or game installation.

## Play

Use Node.js 22.12+ and npm. You need a keyboard, mouse, and a modern browser with WebGL 2 and hardware acceleration. A Chromium-based browser is recommended.

```sh
npm ci
npm start
```

Open the URL Vite prints (usually `http://localhost:5173`). Select a map and difficulty, click **Deploy**, buy equipment, then **Start round**. The buy window also expires automatically after 20 seconds. Click the game to capture the mouse if needed. For best results, open the game in its own tab rather than an embedded preview.

### Graphics

Change **Settings → Graphics** in the lobby or while paused. Changes apply immediately, including during a match. The menu and HUD stay at browser resolution.

- **High** (default) — up to 1× pixel ratio / 2.1 megapixels, 2048² sun shadows, planar reflections at 43% resolution every other frame, contact occlusion, light shafts, reduced-resolution bloom and film grading.
- **Ultra** — up to 1.6× / 4.2 megapixels, 4096² sun shadows, 70% reflections every frame, more occlusion and haze samples, and the full bloom chain.
- **Performance** — up to 0.75× / 1.05 megapixels. Keeps material detail, contact shadows, atmosphere and ACES tone mapping, but skips the live mirror, shadow map and post-processing chain.

All presets use a filtered sky probe for reflections when floating-point render targets are available. Without that support, the game uses Performance with extra sky fill. Software WebGL can be much slower than a hardware GPU.

### Controls

- **WASD** move at a run; hold **Shift** to walk quietly.
- **Mouse** look; **left click** fire; hold **right click** to aim through the optic; **R** reload. Mouse sensitivity follows the zoom transition. If mouse capture is unavailable, use the arrow keys to look and Space to fire.
- **E** when prompted: escort the hostage. The orange square on the radar is the hostage; the blue ring is extraction. Your teammates have cyan markings. Enemies do not appear on the radar.
- Hold **Tab** for the scoreboard. After elimination, click to cycle living squadmates.
- **P** or **Esc** pauses. Switching windows also pauses play.

### Win the match

Rescue the hostage by leading them into extraction, or eliminate the opposing team. The captors win if your team is eliminated or 105 seconds run out. Friendly fire is always active. Killing the hostage loses the round for the responsible team. If the escort is eliminated, another rescuer can take over. First team to four rounds wins; there is no side swap.

Start with $2,000 and an Arc-9. The Vektor costs $1,400, the Atlas $2,700 and armor $600. Purchases replace your current loadout without refunds. Survivors carry their equipment into the next round; ammunition replenishes between rounds. A win pays $2,800 and a loss $1,900, up to $9,000. Enemy eliminations pay $300; eliminating a teammate costs $600 and killing the hostage costs $1,000.

Finished matches update a local skill rank from Rookie to Colonel. Wins earn more points at higher difficulty; losses cost points, offset by eliminations, assists and rescues. Every 100 points advances a tier. Leaving a match early does not count. Career totals, the last five scores and settings live in `localStorage` on this browser and origin. Clearing site data resets them. Private browsing may prevent persistence.

### Operations

- **Blackridge** — temperate hydro facility with a spillway, elevated pipe bridges and morning light through the pines.
- **Port Ember** — temperate freight terminal with rusted container lanes, a working waterfront skyline and sunset reflections on wet asphalt.
- **Sunfall** — subtropical resort with tiled shopfronts, courtyard gardens, a palm-lined promenade and a marina.

Recruit, Pro and Specialist change the opponents' reaction delay, field of view, vision and hearing ranges, accuracy, recoil buildup and coordination. Squadmates use Pro tuning except on Recruit, where two of them are also recruits. Bots test view direction and unobstructed sight against map collision volumes. Sounds and reports are temporary position snapshots, not continuous tracking. Bots know the map and public objective state. They can split up, investigate, escort, seek shelter and converge on extraction. Decorative details like foliage are not solid obstacles.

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

Alternatively set `CHROME_BIN` to the full path of an installed Chrome executable. The suite builds and serves production assets, opens each map, checks the active WebGL programs, and exercises shopping, aiming, movement, firing, the ten-player board, pause and graphics switching. A separate accelerated match runs through to the saved career page. The simulation tests cover all nine map/difficulty combinations. No network connection is needed to play after installation. Serve the built files at a web root, not via `file://`.

### Art pipeline

All WebP assets are checked in. No baking, external art tools or network requests to third-party services are needed at launch. To regenerate them with the same Chromium setup as the browser tests:

```sh
node scripts/bake-surfaces.mjs          # all seven 1024² sets; pass names to select a subset
node scripts/bake-surfaces.mjs --check  # compare encoded bytes without writing
node scripts/bake-armory.mjs            # render the shop images from the in-game rigs
```

The surface generator uses seeded, tileable fields. Its color maps are sRGB; normals use +Y and the packed data maps store occlusion, roughness and metalness in R, G and B. Exact WebP bytes can vary between browser versions.

### Architecture

- `src/sim.js` — fixed 60 Hz simulation with injectable randomness, A* routing over a visibility graph, damage, economy and match states. `src/maps.js` supplies the shared collision and navigation layout.
- `src/world.js`, `src/scenery.js`, `src/surfaces.js` — merged and instanced site geometry, signs, surface sets, road markings and a single reflected view shared by the puddles. Decorative skylines are separate from collision and bot navigation.
- `src/lighting.js`, `src/post.js` — procedural HDR sky and PMREM probe, radius-filtered PCF sun shadows (Three.js r187's replacement for soft PCF), depth-based ambient occlusion and shadowed haze. The first-person layer joins the scene before selective HDR bloom, grading and a single ACES display transform.
- `src/renderer.js`, `src/models.js`, `src/viewmodel*.js`, `src/view-motion.js` — interpolated actor poses, shared material atlases, articulated gloves and equipment, look inertia, spring recovery, transient lights and pooled effects. Camera animations are separate from the fixed-step game rules.
- `src/audio.js` — generated Web Audio effects with spatial panning. `src/main.js`, `src/ui.js`, `src/hud.js` and `src/profile.js` handle input, menus, scoring and storage.

## License

Project code and original artwork: [MIT](LICENSE). See [asset credits](CREDITS.md) for public-domain and CC0 sources and dependency licenses. Alpha One is independent and uses no assets from another game.
