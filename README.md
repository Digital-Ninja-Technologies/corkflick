# Counters Soccer

A browser game of Nigerian bottle-cap football. Two teams of drink corks, a crushed paper ball, and a flick of the finger. Play the computer, or a friend on the same device.

## Run it

```sh
npm install
npm start
```

Then open http://localhost:8000. Any static web server works too. Opening `index.html` straight from disk does not, because the browser blocks the textures and sounds.

The game itself has no server and no accounts. Clubs, settings and players' own sounds are kept in the browser.

## What is where

| File | What it does |
| --- | --- |
| `index.html` | Page, input, menus, flat 2D drawing |
| `sim.js` | Physics. No drawing code |
| `match.js` | Rules, turns, fouls, free kicks, clock, penalty shootout |
| `ai.js` | Computer opponent |
| `looks.js` | Clubs, neighbourhood and special teams, cork brands, prize corks, pitches, adverts |
| `sounds.js` | Sound playback and the Sounds page |
| `onboard.js` | First visit: title, team set-up, training lessons, prize cork and first match |
| `pad.js` | Playing with a game controller: menus, aiming, placing corks, button names |
| `menu.js` | The word animation: a cork flicks the letters into place |
| `cup.js` | Tournament rules: draw, groups, tables, knockout rounds |
| `tournament.js` | Draws the tournament page |
| `logo.js`, `logo.svg`, `icon.svg`, `icon.png`, `share.jpg` | The logo and how it moves, the browser icon and the link preview. The drawing is made by `source/logo.py` |
| `studio.svg` | The Digital Ninja Technologies logo. `source/studio.py` draws it and writes the moving version into `index.html`, where `Boot` plays it and runs the loading screen (the count, and the tips in `TIPS`) |
| `film.js` | The short film behind the title: six real plays, each with its own camera |
| `record.js` | A player's match record, joined safely between phones |
| `advertise.html`, `privacy.html`, `terms.html`, `page.css` | The plain pages, opened from Settings |
| `account.js` | Optional Google sign-in that saves the team and corks online |
| `privacy.html` | What the save keeps, and how to delete it |
| `live.js` | Counts visits and matches, and loads the adverts put up from the dashboard |
| `admin/` | The owner's dashboard at `/admin`: player numbers and advert uploads |
| `view3d.js` | **Built file.** Edit `source/view3d.js`, then run `npm run build` |
| `sound/`, `voice/`, `tex/` | Street sounds, spoken lines, textures |
| `music/` | The game's two songs, made by `source/music.py`. Only add a song we made or have written permission to use, then list it in `SONGS` in `sounds.js` |
| `source/` | 3D view source, and the scripts that make the sounds, textures and Veritas banner |

Saving with Google needs a client ID from the Google console. Put the same one in `GOOGLE` in `index.html` and `GOOGLE_ID` on the match room (`rooms/wrangler.jsonc`), then deploy both. While it is blank, nothing about accounts shows. `rooms/player.js` keeps the saves.

The feedback button opens WhatsApp. Its number is `FEEDBACK` in `index.html`; leave it blank to hide the button.

If the 3D view cannot start, the game falls back to the flat drawing.

Put adverts up from the dashboard at `/admin`. `rooms/desk.js` keeps them, the counts and the owner's sign-in. The first Google account to open `/admin#setup=CODE` owns the dashboard; `DESK_CODE` in `rooms/wrangler.jsonc` is the SHA-256 of that code, and a new value hands the dashboard to the next account that uses the new code.

To change an advert that is built in, edit `ADS` (painted on the floor) or `BANNERS` (standing beside the pitch) in `looks.js`.

## Still placeholder

- Rule details such as the 30 second turn and next-goal-wins are assumptions, not confirmed rules.
- Spoken lines come from `source/voice-lines.py`: the open Kokoro voice model, with the vowels, timing and melody written by hand for a Nigerian lilt. They are a stand-in; recordings by real speakers can replace them, file for file.
- Street sounds are generated in code, not recorded.

## Credits

- Music: "Street Final" and "Sunday Evening" are original, written in code for this game. Instruments from the FluidR3 GM sound set by Frank Wen, MIT licence.
- [three.js](https://threejs.org), MIT
- Hand model from [@webxr-input-profiles/assets](https://www.npmjs.com/package/@webxr-input-profiles/assets), MIT
- Sky lighting from [@pmndrs/assets](https://www.npmjs.com/package/@pmndrs/assets), CC0
- Banner lettering in Istok Web, SIL Open Font License. Page fonts Barlow and Passion One load from Google Fonts. The logo's letters are drawn from Passion One, SIL Open Font License

Drink brands and advertisers are made up, except Veritas. The Veritas name and logo belong to their owner.

## Formations

Each side picks a formation before a match and keeps it until full time. The line-ups are `FORMATIONS` in `sim.js`, one list for 8 a side and one for 11, and the word under each is `STYLE` in `index.html`. The computer picks one at random and shows it first. Shootouts and training always use the usual line-up.

## Playing a friend by link

`friend.js` is the game's side and `rooms/` is the match room, which runs on Cloudflare Workers with one Durable Object per match. The room runs the same `sim.js` and `match.js` as the game, so it decides every result.

- Put the room online: `cd rooms && npx wrangler deploy`
- Then set `ROOMS` in `index.html` to its address. While `ROOMS` is blank, the "Play a friend by link" button stays hidden.
- Only the addresses in `SITES` (`rooms/worker.js`) may use the room. To test on your own computer, run `npx wrangler dev --var EXTRA_SITES:http://localhost:8000` and set `ROOMS` to `http://localhost:8787`.
- If you change `sim.js` or `match.js`, put the room online again so both sides agree.

## Tournaments

4 to 16 players join by one link. Four go straight to the semi-finals. With more there is a group stage first:

| Players | Groups | Through to |
| --- | --- | --- |
| 5 | One | First four to the semi-finals |
| 6 to 8 | Two | First two to the semi-finals |
| 9 to 11 | Three | First two, and the two best thirds, to the quarter-finals |
| 12 to 16 | Four | First two to the quarter-finals |

Group matches can end in a draw. Knockout matches go to next goal wins. A player who leaves gives their remaining matches away 3-0, and a player who has not been seen for 24 hours can be claimed against. A tournament is kept for a week after it was last used.

`cup.js` holds the rules and `rooms/cup.js` is the online room for a tournament, one Durable Object each. Every match is an ordinary match room that reports its score back. If you change `cup.js`, put the room online again.
