# CoFee playable ad: Bonk the Fee Dodgers

Latte, the CoFee cat, pops out of her cup with a squeaky mallet. Ten students
with unpaid fees are dodging her around a playground. Bonk all ten before the
timer runs out and the CoFee endcard appears: *"Use CoFee so you don't need
to beat up your students :)"*

**Play it:** https://sanpai42.github.io/cofee-advert-game/ (works on phones and
desktop).

## Hosting

GitHub Pages serves the game from this repo. `.github/workflows/pages.yml`
runs `npm run build` and publishes `dist/` on every push to `main`, so a fix
is live about a minute after it's pushed. The Actions tab shows each deploy.
The Google Ads ZIP is also served, at `/cofee-playable-google-ads.zip`.

## Commands

```sh
npm install
npm run dev      # live-reload server (5173, or the next free port); prints a LAN URL for your phone
npm run build    # dist/index.html (every network) + dist/cofee-playable-google-ads.zip
npm run smoke    # build, then headless Chrome checks at phone, landscape and desktop sizes
npm run equipment  # build, then walk into every piece of playground equipment
npm run perf     # build, then frame times on a simulated slow phone (see Performance)
node scripts/playtest.mjs   # a bot plays 3 rounds: bonks, clock at each bonk, score (balance check)
npm run mock:hs  # a local stand-in for the global high-score API, on :8787
FOG=1 ROUNDS=8 node scripts/playtest.mjs   # the bot only chases what Latte can see
```

Add `?debug` to the URL for `window.__cofee` helpers (`bonkAll()`,
`timeout()`, `teleport(x, y)`) and tracking events in the console. Add
`?muted` to start muted, and `?q=hd` to turn off adaptive resolution.
Add `?hs=<base url>` to point the global high-score board at another
server, e.g. `?hs=http://localhost:8787/v1/game-highscore` for the mock, or
`?hs=off` to turn it off.

## The build

`dist/index.html` is about 207 KB (93 KB gzipped). It has the JS, CSS, SVG
logos and DM Sans font inlined and makes **no network requests** inside an
ad network, as they require. (The global high-score board is the one
exception, and it only runs in a plain browser page; see Gameplay.) One build
runs on every network:

| Container | CTA exit | Lifecycle |
|---|---|---|
| MRAID 2/3 (AppLovin, Unity, ironSource, Mintegral, Vungle…) | `mraid.open(url)` | waits for `ready`; pauses on `viewableChange` / `exposureChange`; mutes on `audioVolumeChange` = 0 |
| Meta | `FbPlayableAd.onCTAClick()` | |
| Google Ads | `ExitApi.exit()` | upload `dist/cofee-playable-google-ads.zip` (see below) |
| Browser | `window.open` | pauses on `visibilitychange` |

"Get CoFee" opens the App Store on iOS, Google Play on Android and
cofee.life everywhere else. "Book a demo" opens cofee.life/contact-us.
Some networks need their own exit snippet or `<meta>` tags in `<head>`. Add
those per network in `src/index.html`.

**Google Ads (App campaigns):** upload `dist/cofee-playable-google-ads.zip`,
not the plain file. It's the same game with Google's two additions in
`<head>`: the `exitapi.js` script and `<meta name="ad.orientation"
content="portrait,landscape">`. Without the exit API, Google makes the
whole ad one click target, so every tap in the game would open the store.
Google allows up to 5 MB per ZIP; this one is about 93 KB. Run it through
Google's HTML5 validator before the first upload.

**Tracking events:** `start`, `first_interaction`, `student_bonked {n, combo, bonus, assist, points, score, t}`,
`complete {seconds, score}`, `timeout {bonked, score}`, `give_up {bonked, t, score}`, `endcard_shown {won, reason, score, easy}`, `easy_mode {on}`,
`interact {item}`, `power_up {kind}`, `endcard_tab {tab}`, `cta_click {target, url}`, `retry`, `mute_toggle {muted}`,
`leaderboard_open {context}`, `leaderboard_submit {rank, best, carried}`.
Each event goes to `window.cofeeAdTrack(e)` if it's defined, and to the parent
frame as `postMessage({ source: 'cofee-playable', event, ... })`.

## Gameplay

- **Controls:** drag anywhere for a floating joystick. Tap the ground to walk
  there, routed around equipment. Tap a student to chase and auto-bonk them.
  Keep a student in range for 1 s and Latte bonks automatically (a ring
  fills around them as it charges), or bonk sooner with the button, a second
  finger, or Space/J/Enter. Desktop also
  supports WASD and arrow keys.
- **Easy mode:** a button on the quest card (or the E key) starts a round
  with no clock: the timer shows ∞ and never runs out, so players can just
  bonk for fun. Easy runs still score, but they're not ranked. They never
  change the personal best and are never posted to the global board. The
  endcard tags the score EASY MODE, and replays stay in easy mode. A link
  under "Play again" switches between easy mode and the timed game.
- **Give up:** a button under the minimap ends the round straight to the
  endcard (with a sad trombone), for players who'd rather see the pitch.
- **Fog of war:** Latte can't see behind the slide tower, dome, playhouse,
  hedges, trees or bushes. Students in shadow are hidden. A **?** marks where
  you last saw one. Students also can't see Latte through cover, so you can
  sneak up on them.
- **Students:** each one has a personality. *Jukers* sidestep at the last
  moment. *Hiders* duck behind cover you can't see into. *Sliders* climb up
  and escape down the slide, and can't be bonked while on it. *Sprinters* are
  fast but tire quickly. *Plodders* are slow but keep going. All of them steer
  smoothly around obstacles, slow down in the sandbox, and get winded when
  chased hard. A winded student is slow for 2.5 s, which is your window to strike.
- **Game feel:** each bonk freezes the action briefly (hit-stop), flashes two
  manga impact frames, and pops a halftone comic word (BONK!, WHAM!, POW!,
  then KA-POW!, then KA-BOOM!, then MEGA BONK! as the combo grows). The squeak
  rises in pitch with the combo. Students who spot Latte let out a tiny,
  faint cartoon scream.
- **The clock is a fuse:** it doesn't start until Latte walks about 13 m
  from the Dream School door (or lands a bonk), so players can learn the
  controls first. It starts at 16 s, and each bonk adds roughly the
  time needed to reach the nearest remaining student (3 to 7 s, capped at 18 s
  on the clock). A bonk landed with equipment (the basketball rebound, a
  slide landing, a see-saw catapult or a swing fling) pays a flat +5 s, even past the cap. The aim: a win takes a few tries, and a loss is a near
  miss rather than a wipeout. Measured with 8 rounds of each playtest bot
  (2026-12-16, after winded time doubled to 2.5 s). Neither bot uses equipment, the fountain, the dome or the
  hammer:
  - The bot that sees through the fog wins 6 in 8 rounds, with 2 to 5.9 s
    to spare.
  - The fog-limited bot, closer to a first-time player, wins 2 in 8, and
    its losses end at 3 to 9 of 10.
  - The crunch comes after the first three or four bonks, when the
    remaining students are spread out and hidden. That's where the tools
    (+10 s fountain, +5 s assists, dome and app reveals) make up the
    difference.

  Check with `ROUNDS=8 node scripts/playtest.mjs` and
  `FOG=1 ROUNDS=8 node scripts/playtest.mjs` after changing any tunable in
  `src/js/config.js`.
- **Score:** a small ★ bubble under the counter. The end screen shows a
  scoreboard: this run's score and finish time, then the high score and its
  time. Returning players see the high score on the quest card. The record is
  kept in localStorage when the ad network allows it.
- **Global high scores (temporary):** an online board at
  `https://highscores.dev.cofee.life/v1/game-highscore`. It's off inside any ad container
  (MRAID, Meta, Google), so ads stay offline. In a browser it shows only once
  the API's `/health` answers. If the server stops, the board hides and
  the game is exactly as before.
  - After the first round, the endcard asks for a name. The name and a
    random player id are kept in localStorage, and every later run with a
    score is posted automatically under that name, with the finish time and
    device (touch or keyboard).
  - Players from before the board keep their record. Once per player, after
    their first ranked run, the personal best saved on their device goes on
    the board too (`POST /scores/carryover`), unless the new run already
    beat it. The name box says so ("Your best from before, 3,120, goes on
    too"), and the carried row reads "From: An earlier version" when
    expanded. Easy-mode runs don't trigger it. A server without that route
    answers 404, and the game keeps the best to try again later, with the
    board still up.
  - The board slides in from the left. Open it with the arrow tab on the
    left edge (on the quest card and the endcard) or a swipe right on the
    endcard. It shows one row per player (their best run), ten to a page,
    with your row highlighted. Tap a row to expand it: the full name
    (long ones are clipped), score, time, device and when it was played.
    Until a player has opened the board once, it nudges: 2 s into the quest
    card and each endcard, its edge tugs about 5% into the screen, with the
    tab riding on it, and back. Taps pass straight through it.
  - The server stores the IP.
  - To try it locally, run `npm run mock:hs` and open
    `?hs=http://localhost:8787/v1/game-highscore`.
- **Tie-break:** two runs on the same score are split by finish time, kept to
  the millisecond (`42.317s`). Only a win has a finish time. The time is game
  time, so it advances in frame steps (about 17 ms at 60 fps).

  | Source | Points | The trade-off |
  |---|---|---|
  | Bonk | 100 each | |
  | Combo | +60 per link for a bonk within 3.2 s of the last, up to +180 | waiting for students to bunch up costs time |
  | Assist | +180 the first time per tool (hoop, slide, see-saw, swing), +80 after | the walk and set-up cost time; variety pays more than farming |
  | Speed | on a win, +20 per second under 90 s, including time on equipment | rushing skips combos and assists |

  The aim is that a speedrun, a tool tour and a combo hunt all land in the
  same range, and the small calls decide who places first. Tunables are in
  `CONFIG.score`.
- **Bushes and hedges:** not solid. Walk through them slowly, like the sandpit. You
  can't see into one, so students can hide in them, and so can you. From
  inside one, students only sense Latte when she's almost touching them.
- **Ambush:** in the open, students spot Latte about 19 m away, freeze for a
  third of a second, then bolt. A student who first notices her within
  12 m (she crept up from a bush, round a building or out of the fog) is
  frozen in fright for 0.9 s. They tremble, with a "GASP!!" and a double
  "!!". Auto-bonk takes them in 0.35 s, so a quick player always lands the
  hit. Hiding students found up close freeze the same way. The tunables are
  `startleRange`, `startleFreeze`, `senseRadiusInBush` and
  `player.startledBonkDelay`.
- **Playground equipment:** the clock pauses (the timer shows a pause icon)
  while Latte uses any of it. Walk into a piece to use it, and a sign shows
  what it does when you're close. Every reveal (the dome, the slide top, the
  see-saw flight and the benches) uses the same effect, `reveal()` in
  `main.js`: the camera zooms out and an edge arrow with a distance points at
  each remaining student.

  | Equipment | What it does |
  |---|---|
  | Slide | Walk into the tower or chute from any side to climb up and see over everything, then whoosh down with a speed boost. Landing next to a student bonks them. |
  | Roundabout | Hop on, bonk while it spins, push any direction to fling off with a boost. |
  | Swings | Swing for a moment, then YEET! Latte flies at the nearest student, like the see-saw, and the landing bonks them. |
  | See-saw | Stomp an end to get catapulted onto the nearest student. Landing bonks them. |
  | Dome | Climb to the top for a lookout: the camera zooms out and edge arrows point at every student. Reusable after 5 s. |
  | Sandbox | Dig up the **storm hammer** (MJÖLNIR!): for 16 s it auto-bonks after 0.1 s in range and reaches 30% further. Every hit calls down forked green lightning with green impact frames and rolling thunder, and the sky darkens into a storm while it lasts. The next one is buried somewhere else 30 s later. |
  | Hoop | Take a free throw. It swishes, then rebounds onto the nearest student. |
  | Fountain | Take a sip (HYDRATE!) for +10 s on the clock (it can go past the usual cap) and a 5 s speed boost. 45 s cooldown. |
  | Dream School | Latte starts on its doorstep. Ring the bell (PAY UP!) to freeze nearby students. |
  | Benches | Sit and check the CoFee app: for 4 s the camera zooms out and edge arrows point at every student. |

## Performance

Built to hold 60 fps on weak phones inside an ad webview.

- **Adaptive resolution** (`quality.js`). Weak phones are limited by how many
  pixels they fill, so the canvas starts from a pixel budget: 1.0 MP, or
  0.6 MP on phones with 4 or fewer cores or 2 GB or less of memory. During
  play, if frames average below about 40 fps over 1.5 s, the resolution
  steps down by 20%, as far as 0.75x. It climbs back only after a run of easy
  frames, and stops adjusting after two drops. 120 Hz screens are held to
  60 fps.
- **Static props are sprites.** The trees, bushes, hedges, benches, tower,
  chute, dome, hoop and Dream School are painted once into small bitmaps and
  stamped. That's one `drawImage` instead of dozens of vector paths, and
  nothing to re-rasterise as the camera zooms. Off-screen props are skipped.
- **Few full-screen passes:** the ground image, then the fog. The background
  fill only runs near the world's edge. The canvas is opaque
  (`alpha: false`), so the compositor doesn't blend it with the page.
- **Fog** is drawn at quarter resolution, blurred there, and stretched once.
- **No per-frame garbage or layout:**
  - The draw list, effect lists and minimap backdrop are reused.
  - HUD text and CSS variables are written only when they change.
  - Layout is measured on resize, not per frame.
  - The storm glow is a GPU transform, not an animated shadow.
- **Audio:**
  - The noise sounds share one buffer instead of filling a new one per sound.
  - The 2.2 s reverb is built when the page is idle, not inside the first
    touch.

`npm run perf` runs the bot around the playground in headless Chrome. It
uses a 390x844 phone viewport at 3x density with the CPU slowed 4x, and
prints frame times. Options: `THROTTLE=6`, `SECONDS=10`, `PROFILE=1` (the
hottest functions), `GPU=1` (canvas through SwiftShader), and
`URL=http://localhost:5173/?q=hd` (fixed resolution).

Headless Chrome draws on the CPU, so it can't stand in for a real phone's
GPU. Before an ad goes live, play it on a real low-end Android phone.

## Source map

```
src/index.html      page shell (HUD, BONK button, joystick, endcard root)
src/styles.css      CoFee tokens, safe areas, endcard (portrait + landscape)
src/js/main.js      boot, loop, bonk resolution, fog visibility, HUD, minimap
src/js/config.js    every gameplay tunable
src/js/brand.js     CoFee colours, Latte's SVG paths, copy, links
src/js/world.js     playground layout, solids, sight blockers, spawns
src/js/render.js    ground (painted once), equipment art, static-prop sprites
src/js/quality.js   adaptive render resolution
src/js/player.js    Latte + the mallet: movement, swing, drawing
src/js/score.js     scoring: bonks, combos, assists, speed; best score
src/js/interact.js  playground equipment (swings, see-saw, dome, dig, hoop, ...)
src/js/students.js  escape AI (context steering, stamina, juke/hide/slide) + art
src/js/fog.js       fog-of-war shadows (one feathered layer, quarter resolution)
src/js/fx.js        particles, comic words, impact frames
src/js/pathfind.js  A* for tap-to-move
src/js/collision.js circle-vs-world collision, line of sight
src/js/camera.js    following camera with look-ahead and shake
src/js/input.js     joystick, taps, keys
src/js/audio.js     Web Audio synthesis: SFX, music loop, jingle
src/js/ad.js        MRAID / Meta / Google bridge and tracking
src/js/endcard.js   the CoFee endcard
src/js/leaderboard.js  the global high-score board (temporary; hides if its API is down)
```

## Brand sources

- Colours: `cofee-web/src/index.css` (`--color-cofee-*`).
- Font: DM Sans.
- Logo: `cofee-super-admin/src/assets/images/cofee_logo_short.svg`.
- Wordmark: `cofee-web/src/assets/images/long-logo-white.svg`.
- Latte: `cofee-super-admin/src/components/latte-cat/LatteCat.tsx`. The game
  reuses her exact paths, and the cup style comes from `CupAvatar`.
- Copy, stats and store links: cofee.life. If these change, update `src/js/brand.js`.
