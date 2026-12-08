## EcoSort: Sort the Trash, Save the Village!

A 3D browser game that teaches kids (and everyone in the community) what kind of waste an item is and which bin it goes in. Built with A-Frame, plain HTML, CSS and JavaScript, with a JavaScript backend on Vercel.

Play it here: 

## Developer: BARBIN, MARIANNE BELLO, BJ1
Game design and storyline, 3D front end (A-Frame), UI/UX, backend API (Vercel functions), testing, deployment, documentation, presentation. There are no other team members.

## Contents
Story and concept
How to play
Teaching features
Where the sorting rules come from
Development stack
Architecture
Project structure
API
Database and security
Setup and install
Testing
How to add items and levels
Known limitations
Team
Credits and license


## Story and concept

Barangay Bagong Sibol is buried in trash. The garbage collectors have one big rule: "No segregation, no collection." Nobody sorted their trash, so the truck stopped coming.

You are the new Eco Ranger. Every piece of trash you put in the right bin makes the village visibly cleaner: the gray sky turns blue, the grass gets greener, piles of trash bags disappear and flowers pop up. Each area you clean opens a bigger part of the village:

Area	What opens	Trash	Pass with	Timer	Hints	Hearts
1. Home Yard	Your house, garden and the sorting station	5	3 correct (60%)	none	3	-
2. Market and River Bank	Sari-sari store, market stalls, river bank	10	8 correct (80%)	2:30	1	-
3. Barangay Clean-up	Creek and footbridge, barangay hall, more houses	15	13 correct (about 87%)	3:30	0	3

## Run it on your computer (about 2 minutes)

You need [Node.js](https://nodejs.org) 20 or newer (the LTS version is fine).

```bash
cd ecosort
npm install
npm run dev
```

Open **http://localhost:3000** in Chrome, Edge or Firefox.

No account is needed. With no database settings, the API uses an in-memory
database, so nicknames, scores and the leaderboard work until you stop the
server.

## Optional: use your real Supabase database

1. In Supabase, open **SQL Editor > New query**, paste `database/schema.sql`
   and click **Run**. Do the same with `database/seed.sql`.
2. Copy `.env.example` to `.env` and fill in `SUPABASE_URL` and
   `SUPABASE_SECRET_KEY` (the secret key starts with `sb_secret_`).
3. Restart `npm run dev`. The terminal should say `API data: Supabase`.

The secret key stays on the server only. The browser never talks to
Supabase directly; it calls the `/api` endpoints instead.

## Tests

```bash
npm test                                # database + API tests (8 tests)
# optional: plays all 3 areas in Chrome and saves screenshots to test-output/
# Windows (PowerShell):
$env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"; node tests/browser-smoke.mjs
# macOS:
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/browser-smoke.mjs
```

## Editing items or levels

Edit `data/items.json` or `data/levels.json`, then run `npm run seed` to
rebuild `database/seed.sql`. Every item has a `basis`: `denr_draft` only if
the DENR draft order names that material, otherwise `common_practice`.
All on-screen words are in `js/strings.js`.

## What works in this build

- All 3 areas, unlocked in order (you must pass one to open the next):

  | Area | Trash | Pass with | Timer | Hints | Hearts |
  |---|---|---|---|---|---|
  | 1. Home Yard | 5 | 3 correct (60%) | none | 3 | - |
  | 2. Market and River Bank | 10 | 8 correct (80%) | 2:30 | 1 | - |
  | 3. Barangay Clean-up | 15 | 13 correct (about 87%) | 3:30 | 0 | 3 |

  Every area allows 2 mistakes; the 3rd ends it early. (Area 3 was reduced
  from 20 to 15 pieces of trash, so its pass mark is 13 of 15.)
- Walk, look, pick up, sort, put back, hints; optional mouse lock (Menu)
- Trash-pedia (Tab): every item you have sorted, grouped by bin, with
  "X of 32 discovered"; the item in your hands stays hidden so it can't be
  used to cheat; also lists waste that is handled separately
- Village Hero ending after Area 3: the garbage truck drives back in, then
  your total score, overall accuracy and the bin you mixed up most (with a tip)
- Sound effects made in code (no sound files); Sound On/Off is remembered
- Feedback card after every drop (why, fun fact, DENR source tag, points)
- Scoring with speed bonus and combo; level report with the rule for each mistake
- The village gets brighter, trash piles vanish and flowers pop up as you sort
- Nickname claim with device key, server-checked scores, leaderboard
- Offline fallback: the game still works if the API is down

Coming next: final polish and the full documentation.
