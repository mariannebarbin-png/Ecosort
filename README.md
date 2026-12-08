# EcoSort: Sort the Trash, Save the Village!

**A 3D educational waste segregation game built with A-Frame.**

**[Play EcoSort](https://ecosort-ten.vercel.app/)** · [GitHub repository](https://github.com/mariannebarbin-png/Ecosort)

Course: ITE-18 — Applications Development and Emerging Technologies  
Project category: 3D Game Development / Virtual Learning  
Developer: **BARBIN, MARIANNE BELLO — BJ1** 

## 1. Story and concept

Barangay Bagong Sibol is buried in trash. The garbage collectors have one big rule: “No segregation, no collection.” Nobody sorted their trash, so the truck stopped coming.

The player becomes an Eco Ranger who restores the village by placing waste in the correct bins. As sorting progresses, the sky and grass brighten, trash piles disappear and flowers appear. Completing all three areas brings the garbage truck back.

The project aims to teach waste classification, reinforce learning through immediate feedback, and demonstrate a full-stack interactive 3D application using A-Frame.

## 2. Gameplay and educational features

| Area | Items | Passing requirement | Timer | Hints | Hearts |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| 1. Home Yard | 5 | 3 correct (60%) | None | 3 | — |
| 2. Market and River Bank | 10 | 8 correct (80%) | 2:30 | 1 | — |
| 3. Barangay Clean-up | 15 | 13 correct (about 87%) | 3:30 | 0 | 3 |

Areas unlock sequentially. The third mistake ends an attempt early.

### How to play

1. Open the deployed game and enter a nickname (1–12 permitted characters: letters, numbers, spaces, underscores or hyphens), or choose **Play as guest**. Use a nickname rather than your real name.
2. Choose an unlocked area.
3. Move using WASD or arrow keys. Click and drag the mouse to look around.
4. Walk close to a waste item and click it to pick it up. Click the appropriate bin to sort it.
5. Read the feedback, then continue sorting. Use hints when available.
6. Pass the area to unlock the next one. Review your score and accuracy on the results screen.
7. Use the main menu to view the leaderboard or change your nickname.

### Waste categories

| Bin | Category | Examples |
| --- | --- | --- |
| Green | Biodegradable | Fruit and vegetable scraps, leaves |
| Blue | Recyclable | Clean plastic, cans, glass |
| Black | Residual | Wrappers, Styrofoam, broken ceramic |
| Red | Toxic and hazardous | Batteries, paint, pesticides |

The game's bin colors and selected examples are based on the DENR draft Administrative Order on mandatory waste segregation-at-source (Series of 2014, unsigned draft). Other examples are marked as common practice. The draft is not presented as binding law; actual disposal rules may vary locally. Hazardous waste requires appropriate separate handling.

### Additional features

- Trash-pedia: discover and review 32 waste items; the currently held item is hidden from the guide.
- Immediate sorting feedback, explanations, fun facts and source tags.
- Speed bonuses, combos, accuracy reports and a Village Hero ending.
- Progressive village restoration and code-generated sound effects with a remembered sound setting.
- Named player profiles, persistent scores, unlocked areas and a shared leaderboard.
- Guest mode and local fallback when the API is unavailable.

## 3. Development stack

| Layer | Technology |
| --- | --- |
| 3D framework | A-Frame 1.8.0 (built on Three.js) |
| Frontend | HTML, CSS, vanilla JavaScript |
| Backend | Node.js JavaScript API functions on Vercel |
| Database | Supabase PostgreSQL, accessed through `@supabase/supabase-js` |
| Local persistence | Browser localStorage |
| Testing | Node.js test runner, PGlite, Playwright Core |
| Hosting / version control | Vercel / GitHub |

A-Frame is the primary 3D framework, not a replacement with a standalone Three.js application. The project uses A-Frame entities and custom components for interactive waste items, bins, boundaries and the game clock. JavaScript coordinates game state, input, scoring and village changes.

## 4. Full-stack architecture

```mermaid
flowchart TD
    A[Browser: A-Frame, HTML, CSS, JavaScript] <-->|HTTP / JSON| B[Vercel API functions]
    B <-->|Server-side database access| C[Supabase PostgreSQL]
    A <-->|Device identities and local progress| D[localStorage]
```

The browser renders the 3D scene and sends gameplay data to the API. The backend authenticates named players using device keys, validates submitted runs, recalculates scores and stores results in Supabase. The browser never needs the Supabase secret key.

## 5. Project structure

```text
ecosort/
├── index.html          # A-Frame scene and interface
├── style.css           # Interface styling
├── js/                # Gameplay, UI, input, storage, API client
│   └── components/    # Custom A-Frame components
├── api/               # Vercel API endpoints
│   └── _lib/          # Authentication, repositories, validation
├── shared/            # Shared scoring logic
├── data/              # Item and level definitions
├── database/          # SQL schema and seed data
├── assets/            # Game assets
├── vendor/            # Local framework fallback and license
├── scripts/           # Development server and seed generation
├── tests/             # Automated and browser tests
├── .env.example       # Environment variable template
├── package.json       # Dependencies and scripts
├── vercel.json        # Hosting configuration
└── README.md          # Project documentation
```

## 6. API and database

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check API and database availability |
| GET | `/api/items` | Load waste item definitions |
| GET | `/api/levels` | Load level configuration |
| GET | `/api/progress?nickname=...` | Retrieve authenticated player progress |
| POST | `/api/progress` | Register or authenticate a player and record discoveries |
| POST | `/api/score` | Validate and save a completed run |
| GET | `/api/leaderboard?limit=10` | Retrieve ranked players |

The database contains six main tables:

| Table | Purpose |
| --- | --- |
| `bins` | Four waste categories |
| `items` | 32 waste item definitions |
| `levels` | Three area configurations |
| `players` | Nicknames, hashed device keys and discoveries |
| `runs` | Individual gameplay attempts and results |
| `progress` | Per-player, per-level best results and completion status |

The leaderboard ranks players by the sum of their best scores across levels. A registered nickname does not necessarily appear until a run has been recorded. Failed attempts can contribute to best-score totals; cleared areas count passed levels separately.

### Security and returning players

- Supabase Row Level Security is enabled on all six tables. Public read policies cover game content; player data is handled through server-side API functions.
- A new nickname receives a device key once. The database stores its hash. Existing nicknames require the matching key, sent in the `X-Player-Key` header.
- Scores are recalculated on the server; locked levels, invalid runs and duplicate run IDs are checked. A submission cooldown limits rapid saves.
- The updated client remembers each named identity separately under `ecosort.identity.<nickname>` and keeps local progress under `ecosort.progress.<nickname>` (normalized nickname). Switching profiles no longer intentionally discards the remembered identity.
- Returning players should use the same browser and site origin. Guest progress remains local and guests are not ranked.
- Never publish `.env`, Supabase secret keys or player device keys. Do not disable authentication to recover an old nickname.

## 7. Local installation

Prerequisites: Node.js 20 or newer, npm, and a modern browser.

Extract the project ZIP, open a terminal in the folder containing `package.json`, and run:

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

Without database environment variables, the API uses an in-memory repository. Server-side scores and nicknames are temporary in this mode; browser-local data may persist independently.

### Connect Supabase

For a new database:

1. Create a Supabase project.
2. In SQL Editor, run `database/schema.sql`, then `database/seed.sql`.
3. Copy `.env.example` to `.env` in the project root.
4. Set the following values using your own Supabase project credentials:

```dotenv
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SECRET_KEY=sb_secret_your_server_only_key
```

5. Restart `npm run dev`. The terminal should indicate `API data: Supabase`.

Do not rerun setup scripts on an existing production database without reviewing their effects and backing up data.

## 8. Vercel deployment

The deployed application is available at <https://ecosort-ten.vercel.app/>.

To deploy your own copy, push the source to GitHub, import the repository into Vercel and select the project root containing `package.json` and `vercel.json`. Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the project's Environment Variables for Production. Deploy or redeploy after changing the variables. No custom environment is required.

Verify <https://ecosort-ten.vercel.app/api/health> (or your own deployment's health endpoint). The expected response includes `ok: true`, `mode: "supabase"` and `message: "Database reachable."`.

## 9. Testing and verification

Run the automated tests locally:

```bash
npm test
```

Optional browser smoke test (plays the three areas and saves screenshots in `test-output/`):

Windows PowerShell:

```powershell
$env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"
node tests/browser-smoke.mjs
```

macOS:

```bash
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/browser-smoke.mjs
```

### Production verification — December 8, 2026

| Check | Result |
| --- | --- |
| Vercel production deployment | Successful deployment observed |
| A-Frame runtime | Console reported version 1.8.0 |
| Supabase health endpoint | Database reachable |
| Seed content | 4 bins, 32 items, 3 levels |
| Score submission | HTTP 201; example run 943 points, 5/5 correct |
| Database persistence | Runs and progress verified through SQL queries |
| Leaderboard | Multiple named players displayed |
| Returning player | `ecosort2` reopened with Level 2 available |
| Profile switching and refresh | Passed according to manual developer testing |
| Separate identities | Both `ecosort.identity.ecosort2` and `ecosort.identity.ecosort3` observed in browser storage |

These results reflect the recorded manual deployment tests, not a new execution of the automated test suite. To repeat the switching test, create two new nicknames, complete Level 1 with each, switch between them and refresh. Verify that each retains its own progress. Inspect only storage entry names, never secret values.

## 10. Maintenance and known limitations

- Edit `data/items.json` or `data/levels.json` and run `npm run seed` to regenerate `database/seed.sql`. Review changes before applying them to production. On-screen strings are in `js/strings.js`.
- Device-based identity is not a password-based or cross-device account system. Clearing browser data or losing a device key can prevent access to a nickname even if its scores remain in Supabase.
- Older profiles created before the identity-storage repair may require an authorized credential recovery process. No insecure nickname-only recovery is provided.
- Offline and guest progress are device-local; shared leaderboard updates require a reachable backend.
- A previous test showed an `endLevel()` null-value error involving `unlockedLevel` after an API conflict. Its resolution has not been independently confirmed; retest error handling before final submission.
- The automated suite should be rerun against the final updated source before packaging.

## 11. Developer responsibilities

**BARBIN, MARIANNE BELLO — BJ1** is the developer, responsible for the concept and storyline, game design, A-Frame environment and interactions, UI/UX, backend API, database integration, testing and debugging, deployment, documentation and presentation. 

## 12. Credits and submission

- A-Frame: <https://aframe.io/>; bundled framework license: `vendor/AFRAME-LICENSE.txt`.
- Supabase: <https://supabase.com/>.
- Vercel: <https://vercel.com/>.
- Waste classification reference: DENR draft Administrative Order on mandatory waste segregation-at-source (Series of 2014, unsigned draft), as identified in the original project.

Final deliverables: deployed application, this README, complete source ZIP and project presentation slide deck. Keep the source archive synchronized with the deployed version and exclude private credentials and installed dependencies that can be restored using npm.
