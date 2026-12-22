# Emerge

A fast-movement multiplayer arena shooter built with Three.js for the **Gnome Tavern Hackathon on Gno.land** — playable in the **browser** (desktop & mobile) and as a **native Android app** with full gamepad and multi-touch controls, silent auto-provisioned Guest Wallet (zero extension or wallet-connect prompt required on mobile APK), on-chain ELO leaderboards, GRC721 trophy skins, and escrowed GNOT wager rooms.

- **Play in Browser:** https://playemerge.xyz
- **Live Gno.land Mainnet (`gnoland-1`):** https://gno.land/r/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/emerge
- **Live Gno.land Testnet (`onyx-1` v3):** https://onyx.testnets.gno.land/r/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/v3/emerge
- **Download Android App:** **[emerge-v2.4.0.apk](https://github.com/githoboman/Emerge/raw/main/release/emerge-v2.4.0.apk)** (direct download · 4.0 MB signed release APK · cross-plays with browser rooms)

![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![WebRTC](https://img.shields.io/badge/WebRTC-P2P-333333?style=flat-square&logo=webrtc&logoColor=white)
![Android APK](https://img.shields.io/badge/Android-APK_v2.3.2-3DDC84?style=flat-square&logo=android&logoColor=white)
![Gno.land](https://img.shields.io/badge/Gno.land-onyx--1-FF4655?style=flat-square)
![No server](https://img.shields.io/badge/backend-none-2ea043?style=flat-square)

- **Movement:** bunny hopping, air strafing, double jump, slides, jump pads
- **Weapons:** VX-9 rifle (auto, red-dot sight, spray pattern), Hornet SMG, Breacher-8 pump shotgun, LR-7 Longbolt sniper (bolt-action, scoped; a scoped headshot kills), K-12 sidearm, Hammer .50 heavy pistol and the Arc Knife (one hit kills). Newer arrivals: the Volt Carbine (its bolt jumps to a second enemy), the Bramble MG (60 rounds, settles the longer you fire), the Comet Rail (one slow beam through everyone in line, weaker after each body) and the Firefly sidearm. Includes bullet holes, headshots, and animated reloads, bolt cycling and slashes
- **Utility:** frag grenades (with knockback) and a blink disc you throw and then teleport to
- **Jetpack:** a pickup on the four outdoor maps. Hold jump in the air to fly for about 4.5 seconds of fuel; it stops climbing about 9 m above the ground, and the pack is gone after 20 seconds either way
- **Opening story:** a 20-second scene drawn live with the game's own characters. It plays once and can be skipped; **Settings → Watch the story** plays it again
- **Characters:** ten to choose from (a fox, a bee, a garden gnome, an axolotl, a mushroom and more), each with its own body, hands and secondary motion. The choice is cosmetic: everyone has the same hitbox and speed.
- **World interactions** (on the two toy-scale maps): ziplines, bouncers, puffballs that explode and set each other off, pickups (health, utility, and a damage-boosting Sugar Rush), and loose props you can kick and shoot around (Rapier physics, visual only)
- **Maps** (original layouts, built from classic arena-design principles). Every map is built at its drawn size and then stretched 1.6× across the ground (`src/maps/stretch.js`): rooms, streets and the gaps between things are wider, while stairs, ledges, jump heights and movement stay the same. Nothing extra is drawn, so it costs no performance. Add `?stretch=1` to the address to play the original sizes:
  - **Overgrown:** a back garden seen from four centimetres up, 250 x 166 m. Toadstools, a hollow log, flowerpots, a pond and a tree stump in the middle.
  - **Lights Out:** a study desk at night, 205 x 134 m. Books, dominoes, a keyboard and a chessboard.
  - **Maple Court:** two houses facing each other across a cul-de-sac, with staggered trucks, side yards and backyards for flanking, and trampolines up to the roofs.
  - **Sunstone:** a desert market town with three lanes (a long road, a mid street with an arch choke, and a covered bazaar) crossing at a central plaza, plus rooftops and walled team bases.
  - **Saltworks:** a 5v5 plant & defuse map in a coastal salt works, with two sites (a boiling-house yard and a sunken boat slip) linked by a terraced mid courtyard.
  - **Drill Hall:** a compact, mirrored indoor warehouse for 1v1 and 2v2. Plywood and drywall can be shot through; concrete and steel stop bullets.
  - **The Sandpit:** a playground sandpit, 192 x 192 m, built for Battle Royale. A big sandcastle in the middle (its keep is reached by a jump pad), four smaller forts, upturned buckets, a dump truck and loot crates everywhere.
- **Modes:**
  - **Takeover:** up to 8 v 8 over five zones, on the two toy-scale maps. Every zone you hold pays a point a second and the centre pays double; first to 1500.
  - **Battle Royale:** one life each, on The Sandpit. Everyone starts with a pistol and opens loot crates for a real gun. A storm circle closes in five steps (shown on the minimap, the dashed ring is where it goes next) and hurts anyone outside it. Last one standing wins.
  - **Free For All:** first to 20 kills.
  - **Team Deathmatch:** first team to 40 kills.
  - **Capture the Flag:** 3 captures wins. Dropped flags return after 15 seconds, and you can't blink while carrying the flag.
  - **Plant & Defuse:** attackers carry a charge to one of two sites and defenders stop or defuse it. One life per round, money and a buy menu between rounds, and sides swap at half time.
- **Music:** synthesised live in the browser, with layers that come in as the fight heats up
- **HUD:** round timer, respawns, score, kill streaks, kill feed and scoreboard, plus a **minimap**:
  - Teammates are always shown.
  - Enemies appear only while you can see them.
  - Teammates' death spots are marked.
  - Press **M** for the full-screen map.
- **Bots:** 0–15 bots at Easy, Medium, Hard or Legendary. They pathfind, push or hold depending on their gun, take cover when hurt, throw grenades and knife you up close (see [Bot AI](#bot-ai))
- **Multiplayer:** peer-to-peer, with no game server. Create a room and share the link (see [How multiplayer works](#how-multiplayer-works))

## How multiplayer works

There is no game server. The whole game is a static site, and players connect directly to each other.

```mermaid
flowchart LR
    A[Player A] <-- WebRTC data channel --> B[Player B]
    A <-. relay fallback: MQTT over WSS .-> R[(Public MQTT brokers)] <-. relay .-> C[Player C]
    A -. signalling .-> S[Nostr · MQTT · BitTorrent trackers]
    B -. signalling .-> S
```

- **Redundant signalling.** Peers find each other through several independent public signalling networks at once (Nostr relays, MQTT brokers, BitTorrent trackers) using [Trystero](https://github.com/dmotz/trystero). Whichever introduces two players first wins, and links fail over between networks.
- **Relay fallback.** On restrictive networks the direct WebRTC connection can fail (UDP blocked, client isolation, no NAT hairpinning). Every player also joins a room topic on public MQTT brokers over secure WebSockets, and any peer without a working direct link has its traffic relayed through them. Latency is slightly higher, but the match still connects.
- **One identity per peer.** Each player has an app-level id, learnt in a small handshake on every link, so the game sees one peer however many links it has to them.
- **Host-authoritative state.** One player's browser is the host. It owns the match and round state, the bots, and everyone's money and inventory; the others mirror it.
- **Host election without synchronised clocks.** The player who has been hosting longest wins (ties go to the lower id). Hosts broadcast their hosting *age* rather than a timestamp, so clocks on different machines never need to agree. A newcomer never takes over an existing room, and two rooms that formed separately merge automatically once their players can see each other.
- **Host migration.** If the host leaves or goes silent, the lowest remaining id takes over, rebuilds the bots and re-syncs everyone. The match keeps going.

## Bot AI

Bots navigate with **A\*** over a waypoint graph for each map, then acquire targets, strafe, jump, throw grenades and switch to the knife up close. Each difficulty is a set of tuned parameters rather than a different code path:

| | Reaction time | Aim error | View range | Headshot bias | Grenade use |
|---|---|---|---|---|---|
| **Easy** | slow | high | narrow | rare | rare |
| **Legendary** | fast | low | wide | frequent | frequent |

Medium and Hard sit in between. Other parameters cover turn speed, spray control, burst length and how quickly a bot forgets a target it lost sight of.

## Controls

Emerge has dedicated control schemes for **Desktop (Keyboard & Mouse)**, **Mobile App / Touchscreens**, and **Gamepad Controllers**.

### Desktop (Keyboard & Mouse)
| Key | Action |
|---|---|
| WASD | Move |
| Space | Jump. Press again in the air to double jump. Hold it to bunny hop, or to fly with a jetpack |
| Shift / C | Crouch. Slides if you're running |
| LMB / RMB | Fire / aim down sights |
| 1, 2, 3, wheel | Primary / sidearm / knife |
| V | Quick knife |
| H | Show or hide the in-game help |
| R | Reload |
| G | Grenade |
| Q (or E) | Throw the blink disc. Press again to teleport to it |
| B | Loadout / buy menu |
| F | Inspect · plant · defuse |
| T | First person / third person |
| Tab / M | Scoreboard / big map |
| ← → ↑ ↓ | Look around without a mouse (hold to turn faster) |
| Z | Quick turn (180°) |
| / and . | Fire / aim, from the keyboard |

### Mobile App & Touch Controls

The Android app and mobile browsers use a dedicated **landscape multi-touch HUD** (separate from desktop keyboard/mouse controls, enabled automatically on touch screens or configurable under **Settings → Touch controls** and **Touch look speed**):

| Control | Location | Action |
|---|---|---|
| **Floating Virtual Joystick** | Left 40% of screen | Touch & drag anywhere on the left to move in any direction: push a little to walk, all the way to run. The stick follows your thumb if it slides past the edge |
| **Touch Look** | Right 60% of screen | Drag anywhere outside buttons to aim & turn (also works while holding **FIRE**) |
| **FIRE** | Bottom-right (large red button) | Hold to shoot; drag finger while firing to track moving targets |
| **AIM** | Above FIRE | Tap to toggle Aim Down Sights / sniper scope |
| **JUMP** | Bottom-right (yellow button) | Tap to jump / double jump, hold to bunny hop |
| **SLIDE** | Left of FIRE | Hold to crouch or slide while running |
| **RELOAD** | Right of AIM | Reload current weapon |
| **SWAP** | Secondary cluster | Cycle between primary, sidearm, and knife |
| **NADE / BLINK / USE** | Secondary cluster | Throw frag grenade / throw & warp to blink disc / hold to plant or defuse |
| **Pause / Scores / Map / Buy / View** (icons) | Top center bar | Open pause menu, hold for scoreboard, toggle full map, open loadout/buy menu, or switch first / third person |
| **Android Back Button** | System gesture / button | Toggle pause in-game, close buy menu, or minimize app from main menu |

Every button has its own drawn icon. The smaller ones also carry a word: **FOCUS** (aim), **REFILL** (reload), **SKID** (slide), **HOP** (jump), **GRAB** (use), **WARP** (blink), **TOSS** (grenade) and **SWAP**. The big red button is fire.

**Make the buttons your size:** open **Controls → Touch → Open the editor** (also in Settings and the pause menu). Drag any button to move it, pinch or use the slider to size it, and set the size of all buttons, the move stick and how see-through they are. The layout is saved on the device.

### Gamepad Controllers (Desktop & Mobile)

Plug in or pair a controller and the game says so, in the browser and in the Android app. Browsers only reveal a pad after its first button press; the Android app notices it straight away. Xbox, PlayStation, Nintendo and common USB pads are recognised, including ones the browser cannot map by itself. While you use it, the on-screen hints show that controller's buttons; touch the mouse or the screen to switch back. If it disconnects, the game pauses. Test the buttons and set the look speed under **Settings**.

Every button except Start can be changed under **Controls → Gamepad**, which also has ready-made layouts, a stick swap and a live button test. These are the defaults:

| Input | In a match |
|---|---|
| Left stick / right stick | Move / look |
| RT / LT | Fire / aim down sights (or scope) |
| A | Jump / double jump (hold to bunny hop) |
| B / L3 | Crouch / slide |
| X / Y | Reload / swap weapon |
| LB / RB | Frag grenade / blink disc, then warp |
| R3 | Quick knife |
| D-pad Up / Left | Big map / loadout and buy menu |
| D-pad Down | First person / third person |
| D-pad Right | Inspect · plant · defuse (hold) |
| View / Start | Scoreboard (hold) / pause |

Touch and controllers get light **aim assist** (switch it off in Settings). It never works with a mouse or through walls, and it does not change where shots land.

In menus the left stick or D-pad moves the highlight, **A** selects, **B** goes back, **LB / RB** switch tabs and **Start** plays.

## First person or third person

Pick the view next to the mode on the Play screen, in Settings, or switch at any time with **T**, the touch **View** button or **D-pad Down**. The camera glides between the two views instead of cutting. Hold **T** in third person to swap shoulders. In third person the camera sits over the shoulder and slides in before it can go through a wall. Shots still leave from your character and go to whatever the crosshair is on; a small ✕ appears when something is in the way. Sniper scopes zoom in as usual. Movement and hit detection are the same in both views, so players in either can share a room.

## Phones

Emerge is played in landscape. Open it upright on a phone and it asks you to turn the phone (with a button that does it for you where the browser allows). Turning upright during a solo match holds the match until you turn back. Graphics are tuned per device. A desktop gets everything. A phone browser gets lighter grass, at most 1.5× screen density and plain shadows. The Android app is the lightest: lower resolution again, small shadow maps updated less often, simpler far-away characters and no idle toy animations unless you pick High. If a phone still cannot keep up, the game lowers its drawing resolution by itself, then turns shadows off, and raises the resolution again once it is running smoothly.

## Android App

A native Android build (`com.emerge.game`, built with Capacitor) is included in this repository with landscape orientation lock, immersive full-screen mode, keep-screen-on, touch & Bluetooth controller support, and cross-play with browser rooms.

- **Direct Download:** **[Download emerge-v2.4.0.apk](https://github.com/githoboman/Emerge/raw/main/release/emerge-v2.4.0.apk)** (4.0 MB, signed release APK — click to download automatically)

### Sideloading on Android

1. Download **[emerge-v2.4.0.apk](https://github.com/githoboman/Emerge/raw/main/release/emerge-v2.4.0.apk)** onto your Android device (Android 8.0+ / API 26+).
2. Open the downloaded file and allow installing apps from your browser or file manager if prompted.
3. Launch **Emerge** — play Solo vs Bots offline or join/create peer-to-peer Online Rooms with browser and mobile friends.

### Building the APK from source

Requires Node.js, JDK 21, and the Android SDK (`ANDROID_HOME` / `ANDROID_SDK_ROOT`):

```bash
npm install
npm run build:www
npx cap sync android
cd android
# Linux / macOS:
./gradlew assembleRelease
# Windows PowerShell:
.\gradlew.bat assembleRelease
```

The built APK is output to `android/app/build/outputs/apk/release/app-release.apk`.

## Development
```bash
npm install
npm run build   # bundles src/ -> dist/game.js
npm run serve   # http://127.0.0.1:8123
```
Add `?local=1` to the URL to test multiplayer between tabs of the same browser without WebRTC. It swaps the network layer for a `BroadcastChannel` transport behind the same interface. Add `?touch=1` to preview the mobile touch overlay on desktop.

### Tests

`test/` has headless-browser scripts (Puppeteer), including `test/gamepad.mjs` and `test/touch.mjs`. They open game clients over the local transport and check real behaviour: joining, mode rules, rounds and the plant economy, host migration, map integrity, combat, movement, gamepad/touch controls, and frame-time performance. Start the dev server, then run any script:

```bash
# Linux / macOS (expects /usr/bin/google-chrome by default, override with CHROME):
npm run serve &
node test/migrate.mjs

# Windows PowerShell:
Start-Process -WindowStyle Hidden npm.cmd -ArgumentList 'run','serve'
$env:CHROME = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node test/gamepad.mjs
```

Fonts: Archivo and Space Mono (SIL Open Font License), self-hosted in `fonts/`.

## Rooms
- **Host tools:** pause with Esc and the player list appears. The host can send a player to the **AFK box**, a sealed glass room above the map where nobody can shoot or be shot, or **kick** them.
- **AFK:** in an online room, a player who sends no input for 60 seconds is moved to the AFK box automatically. Press **Enter** to rejoin.

## Performance
- **Settings → Graphics quality:** Low turns shadows off and lowers resolution. Medium is the default. High sharpens shadows and resolution.
- **Settings → Show FPS:** shows frame rate and the worst frame time.
- **Sound:** matches have no song. Each world plays its own real-world background instead (garden birds and wind, a bedroom's hum and crickets, a street, a desert market, the sea and gulls, a warehouse), rendered once into a loop (`src/ambience.js`), so it keeps playing through a stutter. Gunshots have a crack, a low body and an echo; hits thud, headshots ring like a helmet. In big fights, far-away sound effects are dropped instead of overloading the phone's audio.
- **Look:** the gamepad right stick uses a smooth response curve measured on the stick's whole tilt, so rolling it round turns at an even speed, with a turn boost when held at the edge (about 1.5 s for a full 360). Fast mouse flicks are never dropped, and aim assist does not slow a fast swing.
- **Final build (2.3.0):**
  - Characters are drawn 30% bigger (`CHAR_SCALE` in `src/config.js`), and their hitboxes grow with them, so the body you see is the body you hit. Movement is unchanged.
  - Enemies carry a red arrow over their heads, hidden behind walls. Teammates get a small blue dot you can see through walls.
  - The crosshair and the sniper scope turn red while an enemy is under them, brighter on the head.
  - Easy bots run at 74% speed, react slower and chase less.
  - Grass is short on every device, so it never hides a player.
  - A new app icon and splash screen, drawn from the game's own fox.
- **Update 2.3.2:**
  - **Online play:** Play → Online has four sections. **Match** finds real opponents: 1 v 1 (first to 10), real players only, or players plus bots. **Players** lists who is around, to join or invite. **Room** is for friends with a code, and private rooms never show theirs. **Settings** covers match size, which modes to look for, and who can see or invite you. Practice bots leave and scores reset when the first real player arrives.
  - **Gno.land pages:** a simple home with your next step, and a page each for Profile, Ranks, Clans, Trophies, Wagers and Wallet.
  - **Maple Court:** counters, workbenches and patio tables moved clear of the back doors at both team starts.
  - **Characters:** a little broader, with hitboxes to match.
  - **Gun balance:** Comet Rail takes two hits at any range, weakens through each body, is poor from the hip and has a clearer sight. Hammer .50 needs three body shots, Bramble MG fires slower with 60 rounds, and the Longbolt cycles slower.
- **Update 2.3.1:**
  - Doorways, arches and low ceilings on every map were raised so the bigger characters fit under them (`raiseHeadroom` in `src/maps/stretch.js`; check with `node test/headroom.mjs`). The Sandpit's castle walkways sit higher too.
  - No white flash when the app opens: a branded loading screen shows from the first frame.
  - The Gno.land page fills the whole screen on phones and in the app, and also works with the phone held upright.
- **Game pace:** the world runs at 90% of real time (`GAME_PACE` in `src/config.js`), which keeps every move the same shape, just a little calmer.
- **Guns** for you and every other player are built in quiet moments after a match loads, so buying or picking up a new gun doesn't stall the game.

## Gno.land Integration (`gnoland-1` Mainnet + `onyx-1` Testnet)

Emerge integrates on-chain progression, clans, daily arena bounties, trophy NFTs, and escrowed GNOT wager rooms on Gno.land, while keeping **Solo vs Bots** and **Online P2P** rooms 100% playable without a wallet. All 7 maps (including **The Sandpit**) and all 6 modes (including **Battle Royale**) are recorded on-chain (`REALM_HAS_ROYALE = true`). The client automatically promotes from `onyx-1` to `gnoland-1` mainnet as soon as GPAS enables the mainnet realm, and includes a manual network selector in the **Gno.land → Wallet** sub-tab.

- **Handshake (`gno/r/handshake`)**: deployed on **`gnoland-1`** (`gno.land/r/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/handshake`, height `2451205`, TX `4Ov6aguDtVXPXUaK8LytH/A5B1oeHw3+vyR10CIH4XI=`) and **`onyx-1`** (`.../v3/handshake`, height `2034630`) — proof that 2 to 8 people agreed on a statement. In a 1 v 1, both players sign the score for free on their own devices. One player then seals it, and any realm can check it with `Verified(id)`. See [gno/r/handshake/README.md](gno/r/handshake/README.md).
- **Christmas shirt 2026 (`gno/r/xmas`, realm `emerge_xmas`)**: deployed on **`gnoland-1`** (`gno.land/r/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/emerge_xmas`, height `2451207`, TX `f0MJ+JC8GNRW804PaG+iBlnv7mWGBiB1DtClPEWKfzw=`) and **`onyx-1`** (`.../v3/emerge_xmas`, height `2034636`) — a limited, numbered shirt for players who took part in the Christmas event (21 Dec 2026 to 7 Jan 2027). Saving a match checks you in, and after 3 more matches you can claim it in the Gno.land tab. The shirt can't be sent or sold, and owners wear a red Christmas knit in every match, which other players can see. See [gno/r/xmas/README.md](gno/r/xmas/README.md).
- **Pure Gno ELO & Validation Package (`gno/p/emerge_elo`)**:
  - **Mainnet (`gnoland-1`):** `gno.land/p/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/emerge_elo` (deployed at height `2356259`, TX `UK8Ac5AtxFUyAhovl5NgMUN0k5V5sw6cDESQ8vRd7t0=`)
  - **Testnet (`onyx-1`):** `gno.land/p/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/v3/emerge_elo` (height `1930787`; v2 at `1905247`; v1 at `1788550`)
  - Deterministic integer ELO/MMR rating calculation, rank tiers, and match/profile/clan tag validation across all **7 maps** (`garden`, `desk`, `maple`, `sunstone`, `saltworks`, `drill`, `sandpit`) and **6 modes** (`zones`/Takeover, `ffa`, `tdm`, `ctf`, `plant`, `br`/Battle Royale), verified with `gno test`.
- **Emerge Realm (`gno/r/emerge`)**:
  - **Mainnet (`gnoland-1`):** `gno.land/r/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/emerge` (deployed at height `2356264`, TX `+X9d9Q3moZU/dKyPv4Faxyw4qq2H27UOMdKeIe5+k9I=`) — Live gnoweb: https://gno.land/r/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/emerge
  - **Testnet (`onyx-1`):** `gno.land/r/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/v3/emerge` (height `1930789`) — Live gnoweb: https://onyx.testnets.gno.land/r/g16dhnqycg38jrqk4ek055g5djl36a9m06fukrrs/v3/emerge
  - **RPC Endpoints**: `https://rpc.gno.land` (`gnoland-1`) · `https://rpc.onyx.testnets.gno.land` (`onyx-1`)
  - **Match History & Global Leaderboards**: submits match stats (`RecordMatch`) at match end and renders live `gnoweb` markdown views (`/`, `?clans`, `?bounty`, `?map/<id>`, `?mode/<id>`, `?player/<addr>`, `?matches`, `?trophies`, `?wagers`).
  - **On-Chain Clans & Squad Leaderboard (`[TAG]`)**: players create or join 2–5 character clans (`CreateClan`, `JoinClan`, `LeaveClan`) whose members' combined ELO ranks on `GetClansJSON()` and `?clans`.
  - **Deterministic Daily Arena Bounties**: 7 rotating daily objectives (e.g. *Takeover Control*, *Garden Raider*, *Clan & Online Rep*) automatically evaluated inside `RecordMatch` for bonus ELO and an on-chain consecutive daily streak (`GetDailyBountyJSON`).
  - **Player Profiles & Callsign Registry**: claim a unique callsign, preferred skin colour, and default loadout (`SetProfile`), auto-loaded when connecting a wallet, with exported JSON endpoints (`GetProfileJSON`, `ResolveCallsign`, `GetOverviewJSON`, `GetLeaderboardJSON`, `GetWagerRoomsJSON`).
  - **Cross-Realm Gamer Reputation Helpers**: other Gno realms (DAOs, tournament brackets, GRC20 faucets, NFT drops) can import `r/.../emerge` directly and query `GetPlayerRating(addr)`, `GetPlayerTier(addr)`, `IsVerifiedPlayer(addr)`, `HasTrophy(addr, badgeKey)`, `GetClanOf(addr)`, `GetBountyStreak(addr)`, and `ResolveCallsign(callsign)`.
  - **GRC721 Trophy Skins (`EMTROPHY`)**: mints GRC721 achievement NFTs on combat/victory milestones that unlock exclusive skins in the Emerge colour picker.
  - **GNOT Wager / Tournament Rooms**: create and join escrowed `ugnot` stake rooms (`CreateWagerRoom`, `JoinWagerRoom`, `ReportWagerWinner`, `CancelWagerRoom`) with consensus payout and timeout refund across all 6 maps and 5 modes.
- **Tests**: `node test/gno.mjs` verifies the **Gno.land** tab UI, guest wallet persistence, locked trophy skins, Solo vs Bots preservation, and match-end payload emission; `gno test` verifies all Gno unit/realm tests.

### Reusable Gno Mobile & WebView Signer (`src/gno-mobile-signer.js`)

Browser extensions like Adena do not exist inside Capacitor/Android APKs, React Native WebViews, or mobile browsers. Emerge packages its Gno signing transport as a standalone, **zero-Node-polyfill** ES module (`src/gno-mobile-signer.js`) that other Gno builders can drop into any browser, WebGL game, or mobile hybrid app to sign and broadcast `/vm.m_call` transactions and run `vm/qeval` queries:

```js
import { createGnoMobileClient } from './src/gno-mobile-signer.js';

const gno = createGnoMobileClient({
  appName: 'MyGnoApp',
  chainId: 'onyx-1',
  realmPath: 'gno.land/r/g1.../myrealm',
  rpcEndpoints: ['https://rpc.onyx.testnets.gno.land'],
});

// Auto-provisions (or restores) a persistent BIP-39 g1... wallet in localStorage
await gno.connectGuestWallet();

// Query read-only state via vm/qeval and broadcast a signed /vm.m_call transaction
const overview = JSON.parse(await gno.qevalString('GetOverviewJSON("")'));
const tx = await gno.callRealm('RecordScore', ['1500']);
```