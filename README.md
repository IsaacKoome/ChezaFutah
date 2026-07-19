# ChezaFutah

ChezaFutah is a mobile-friendly 3D football game inspired by the Kenyan childhood game ChezaFunga.

Score a goal and you become the goalkeeper. If someone scores against you, you return to the pitch and fight for another chance in goal. There is no passing: every outfield player competes for the ball and their own score.

## Play locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Controls

- Move with WASD, the arrow keys, or the on-screen directional pad.
- Hold Shift or **SPRINT** to accelerate.
- Shoot or kick off with Space or the on-screen **SHOOT** button.
- On scoring, defend the goal until another player scores against you.

## Version 2

The V3 match experience is now the home page. V2 remains available at `/v2`, and the original V1 remains playable at `/classic`.

### Version 3

- A CC0 production humanoid rig with 43 captured animation clips, runtime blending for idle, jogging, sprinting, celebrations and goalkeeper movement, plus a football-specific procedural kick layer.
- Articulated 3D kit pieces driven directly by the animation skeleton, including jersey fabric materials, shorts, socks, boots and keeper gloves.
- Facial rigs with animated eyes, blinking, gaze, brows, nose, ears, mouth and match-dependent expressions.
- A rebuilt Kanjo Grounds environment with concrete terraces, roofs, structural supports, perimeter fencing, benches, flags, Nairobi buildings, lit windows and a denser crowd.
- Layered procedural stadium sound with crowd beds, chants, dynamic goal surges, ball impacts, tackles, saves and referee whistles.
- Ultra, balanced and performance graphics profiles.

Asset provenance and licensing are documented in `THIRD_PARTY_ASSETS.md`.

### Version 2

V2 includes:

- A fully 3D floodlit Kenyan neighbourhood ground with stands, crowd, pitch detail, shadows, fog and broadcast camera movement.
- Articulated procedural players with individual kits, skin tones, running animation, goalkeeper gloves and floating nameplates.
- A physically simulated ball powered by Rapier, including spin, friction, bounce, collisions, shooting and goalkeeper saves.
- Six competing AI players, the original scorer-becomes-keeper rotation, standings, match commentary, sound and mobile touch controls.
- Performance modes for high- and low-powered devices.

V2 remains playable at `/v2`.

## Deploy to Vercel

The repository is configured as a standard Next.js project. Import it into Vercel and leave the project root at the repository root. Vercel will run `npm run build` and deploy the generated Next.js application.

The original Cloudflare-compatible build remains available with `npm run build:sites`.

## Technology

- Next.js 16
- React 19
- TypeScript
- React Three Fiber / Three.js
- React Three Rapier
- Drei and postprocessing
- CSS and Tailwind CSS processing
