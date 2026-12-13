# Alpha One

An original, single-player 5v5 hostage-rescue FPS for desktop browsers. You play on the rescue team with four AI squadmates against five AI captors. Everything runs locally: no matchmaking, accounts, paid services, external asset requests or game installation.

## Play

Use Node.js 22.12+ and npm. You need a keyboard, mouse, and a modern browser with WebGL 2 and hardware acceleration. A Chromium-based browser is recommended.

```sh
npm ci
npm start
```

Open the URL Vite prints (usually `http://localhost:5173`). Select a map and difficulty, click **Deploy**, buy equipment, then **Start round**. The buy window also expires automatically after 20 seconds. Click the game to capture the mouse if needed. For best results, open the game in its own tab rather than an embedded preview.

If the frame rate is low, select **Settings → Graphics → Performance** before deploying. This reduces the render resolution and disables dynamic shadows. Some texture and antialiasing options are set when the world or graphics context is created; refresh the page to fully apply a preset. Software rendering is much slower than GPU acceleration.

### Controls

- **WASD** move; **Shift** walk quietly.
- **Mouse** look; **left click** fire; **right click** aim; **R** reload. If mouse capture is unavailable, use the arrow keys to look and Space to fire.
- **E** when prompted: escort the hostage. The orange square on the radar is the hostage; the blue ring is extraction. Your teammates have cyan markings. Enemies do not appear on the radar.
- Hold **Tab** for the scoreboard. After elimination, click to cycle living squadmates.
- **P** or **Esc** pauses. Switching windows also pauses play.

### Win the match

Rescue the hostage by leading them into extraction, or eliminate the opposing team. The captors win if your team is eliminated or 105 seconds run out. Friendly fire is always active. Killing the hostage loses the round for the responsible team. If the escort is eliminated, another rescuer can take over. First team to four rounds wins; there is no side swap.

Start with $2,000 and an Arc-9. The Vektor costs $1,400, the Atlas $2,700 and armor $600. Purchases replace your current loadout without refunds. Survivors carry their equipment into the next round; ammunition replenishes between rounds. A win pays $2,800 and a loss $1,900, up to $9,000. Enemy eliminations pay $300; eliminating a teammate costs $600 and killing the hostage costs $1,000.

Finished matches update a local skill rank from Rookie to Colonel. Wins earn more points at higher difficulty; losses cost points, offset by eliminations, assists and rescues. Every 100 points advances a tier. Leaving a match early does not count. Career totals, the last five scores and settings live in `localStorage` on this browser and origin. Clearing site data resets them. Private browsing may prevent persistence.

### Operations

- **Blackridge** — temperate mountain hydro facility with fog, pipe bridges and a central intake.
- **Port Ember** — temperate freight terminal with container lanes and open crossings.
- **Sunfall** — subtropical coastal resort with palms, courtyard gardens and shaded promenades.

Recruit, Pro and Specialist change the opponents' reaction delay, field of view, vision and hearing ranges, accuracy, recoil buildup and coordination. Squadmates use Pro tuning except on Recruit, where two of them are also recruits. Bots test view direction and unobstructed sight against map collision volumes. Sounds and reports are temporary position snapshots, not continuous tracking. Bots know the map and public objective state. They can split up, investigate, escort, seek shelter and converge on extraction. Decorative details like foliage are not solid obstacles.

## Development and verification

```sh
npm test                    # deterministic simulation and career tests
npm run build               # static distribution in dist/
npm run preview             # serve the build locally
```

For the separate browser suite, leave port 4173 free (do not run preview concurrently):

```sh
npx playwright install chromium
npm run test:e2e
```

Alternatively set `CHROME_BIN` to the full path of an installed Chrome executable. The suite builds and serves production assets, launches all three maps, exercises purchasing, movement, firing and pause, and checks an accelerated match through to the saved career page. The simulation tests cover all nine map/difficulty combinations. No network connection is needed to play after installation. Serve the built files at a web root, not via `file://`.

### Architecture

- `src/sim.js` — fixed 60 Hz simulation with injectable randomness, A* routing over a visibility graph, damage, economy and match states. `src/maps.js` supplies the shared collision and navigation layout.
- `src/world.js`, `src/models.js`, `src/renderer.js` — Three.js/WebGL 2 scenes, batched environment geometry, scanned materials, animated procedural characters and a separate first-person pass. The environments and models are stylized, not photorealistic.
- `src/audio.js` — generated Web Audio effects with spatial panning. `src/main.js`, `src/ui.js`, `src/hud.js` and `src/profile.js` handle input, menus, scoring and storage.

## License

Project code and original artwork: [MIT](LICENSE). See [asset credits](CREDITS.md) for public-domain and CC0 sources and dependency licenses. Alpha One is independent and uses no assets from another game.
