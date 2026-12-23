# The No Limit Poker Train

No Limit Texas Hold'em in the club car of a night train. Six passengers sit across from you, and the country slides past the windows from sunset to sunrise.

![The table](docs/table.jpg)

**Play:** https://dusters777.github.io/Pokertown/

## What's in it

- **People, not robots.** Ten characters with motion-captured seated movement. They blink, watch whoever is acting, reach out to push their chips in, and slide their cards away when they fold. When someone goes broke they get off, and somebody else takes the seat.
- **A real room.** Walnut, burl, brass, velvet and leather, with the lamplight and its bounces baked in Blender. The light over the table is soft and even, so the cards are always easy to read.
- **A moving view.** Mountains, pines, telegraph poles, water, snow and city lights, each at its own distance so the parallax is right.
- **Blinds are stations.** Each blind level is the next stop on the line, named after the poker hands in order. The 14th stop is Pokertown. The strip at the top shows how far you are from the next rise.
- **You play with tickets.** Fold, call, raise and all in are punched railway tickets.
- **Your cards, your way.** The Cards button offers four designs and five brightness levels.
- **Chips are money.** Every chip is on the table: gold 1,000, purple 500, black 100, red 50, blue 10.
- **Works on phones**, upright or sideways. Hover over your cards for a closer look, or tap them.

Keyboard: `F` fold, `C` check or call, `R` bet or raise.

## The poker

The rules are the original Pokertown engine: crypto-secure shuffle, opponents that bluff and think for 3 to 5 seconds, rotating blinds that rise every 20 hands, side pots and re-buys.

The opponents have since learned to stand up to an all-in. At a full table somebody calls yours about two times in three, often by pushing all in too, and now and then with nothing at all. They also get suspicious if you do it constantly. Raise `NERVE` in `js/engine.js` to be called more, lower it for more folds. The original neon version is still here as [`classic.html`](classic.html).

## Files

| File | What it does |
|---|---|
| `js/engine.js` | The rules, the betting and the opponents' thinking |
| `js/main.js` | Turns the game state into the picture; camera, labels, controls |
| `js/people.js`, `js/cast.js` | The passengers, and who they are |
| `js/room.js`, `js/table.js`, `js/cards.js`, `js/chips.js` | The car, the table and what's on it |
| `js/scenery.js`, `js/route.js` | The view from the windows, and the stations |
| `js/sound.js` | All sound, synthesised |

Settings such as `START_CHIPS`, `HANDS_PER_LEVEL`, `BLIND_LEVELS`, `AI_THINK_MIN` and `AI_THINK_MAX` are near the top of `js/engine.js`.

The game is made of several files, so it has to be served by a web server such as GitHub Pages. Opening `index.html` by double-clicking won't work. To run it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000.

Credits and licences for the models, card figures and fonts are in [`assets/CREDITS.md`](assets/CREDITS.md).
