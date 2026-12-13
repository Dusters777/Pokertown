# GRID HOLD'EM 3D — No Limit Texas Hold'em

The real-time 3D version of GRID HOLD'EM. It's the same poker engine as the original (crypto-shuffled deck, AI that bluffs and thinks 3-5 seconds, rotating blinds that rise every 20 hands, side pots, re-buy), rendered as a lit 3D arena:

- Glass cards with real refraction, reflections and thickness, dealt from a deck with an arc and flipped in the air
- Chip towers that show exactly how much each player has: purple = 1,000, yellow = 500, cyan = 100, pink = 50, white = 10. Every chip is drawn, one tower per color, so a bigger stack is a taller (or extra) tower. Bets are pushed forward and chips fly to the winner.
- Every card, chip tower, bet, the deck and the discard pile has its own spot, measured so nothing touches anything else on desktop or phone
- Hover over your cards to enlarge them 50% (on a phone: tap your cards to enlarge, tap again to shrink)
- At showdown, each player's two cards pop up above their head (winning cards outlined in green)
- D, SB and BB badges on the nameplates; the camera frames the whole table to fit any screen
- Six helmeted "program" players in chairs with light-line suits that glow green on their turn and yellow when they win. They turn their heads toward whoever is acting.
- A padded black rail with neon trim, a felt with fibre texture, an overhead spotlight with soft shadows, floating dust, a reflective grid floor, a distant skyline and light cycles racing around the arena
- Bloom (glow) post-processing and synthesized sound effects for card flicks, chip clacks and your turn (use the Sound button to mute)
- Works on phones: when you hold the phone upright, the table turns into a tall oval
- The next hand is dealt automatically 3.5 seconds after each hand ends (change `NEXT_HAND_DELAY`). You only get a prompt when you need to re-buy.

## Put it on GitHub

It's one file. Use it on its own, or next to the original:

1. In your repo, click **Add file → Create new file** and name it `3d.html`. You can also name it `index.html` in a new repo.
2. Paste the whole file in and commit.
3. With GitHub Pages turned on (Settings → Pages → Deploy from branch → main → / root), open `https://<your-username>.github.io/<repo-name>/3d.html`.

The 3D engine (three.js 0.170.0) loads from the jsDelivr CDN, so the page needs an internet connection and a browser with WebGL. Every modern desktop and phone browser has WebGL.

## Tweaking

The game settings are the same as in the original: `START_CHIPS`, `HANDS_PER_LEVEL`, `BLIND_LEVELS`, `AI_THINK_MIN` and `AI_THINK_MAX` near the top of the script. Glow strength is set in the `UnrealBloomPass(..., 0.6, 0.4, 0.92)` line (strength, radius, threshold).
