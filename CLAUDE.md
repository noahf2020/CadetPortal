# CadetPortal

A long-term CY300 project: a web portal for West Point cadets made of a **Python Flask server** (backend API) and a **React webpage** (frontend). It is a single place to find information and links that matter in cadet life.

## Scope

- **In scope (this repo):** the portal. It shows quick links to common services (Regulation Wizard, Citemate, etc.), ferry hours, the Uniform of the Day (UOD) and announcements. Seasonal switches live in the `settings` table, not in code: `ferry_running` ("false" covers the ferry hours with "Not running until spring"), `uod_live` ("false" makes `/api/uod` send `uod_default`, e.g. "LSAF", with `"live": false`). Change them with `python change_setting.py <name> <value>`.
- **Study decks ("Cadet Quizlet") at `/quizlet`:** cadets search flashcard decks by class, instructor, or topic, study them, and make/edit their own. Decks are saved in the `decks` and `cards` tables.
  - **Study modes:** Flashcards, Learn, Write, Test, and Match, switched with tabs on the deck page (`DeckView.jsx`). Flashcards receives cards as `{ front, back, key }` (DeckView swaps front/back for "definition first"); the other modes receive `{ term, definition }` cards.
  - **Progress and stars (no login, so saved in browser localStorage per deck):** Flashcards has "Got it" / "Still learning" buttons and an end-of-round "study the missed cards" screen. Cards can be starred in Flashcards or the All terms list. DeckView owns this state and saves it; its "Study" picker (All / Starred / Still learning) filters the cards for Flashcards, Learn, Write, and Test. Match always gets every card so its saved best time stays fair. Deck tiles and the home page banner show "known" counts.
  - **Browse page:** "Recently studied" decks (localStorage), class filter chips, and sorting, all done in the browser on the search results. The picked class is kept in the address (`/quizlet?course=CY300`) so it can be shared as a "class link". The home page banner (`QuizletCard.jsx`) lists the 3 most recent decks.
  - **Exam prep** (`/quizlet/study?decks=3,7,12`, up to `MAX_COMBINED_DECKS` = 10, see `comboStudy.js`): `DeckView.jsx` loads one deck (`/quizlet/:deckId`) or several and passes all their cards to `StudyArea.jsx` (the mode tabs, "Study" picker, and modes). Each card gets a `studyKey` (deck id + `|` + `makeCardKey`) so cards stay unique across decks, and DeckView keeps stars, marks, and review dates per deck (`studyData`), so combined study updates each deck's own progress. QuizletHome picks decks with a "select" mode and a "Study all <class> decks together" button.
  - **Spaced repetition** (`reviewSchedule.js`, pure functions tested by `npm test`): Flashcards "Got it" moves a card to the next gap in `REVIEW_GAPS_IN_DAYS` (1, 3, 7, 14, 30 days); "Still learning" makes it due today. Saved per deck under `cadetPortal.review.<deckId>`. The "Study" picker has "Due for review"; `?filter=due` opens a page on it; the home banner (`QuizletCard.jsx`) counts due cards across every deck with a schedule.
  - **Study counts:** `POST /api/decks/<id>/study` adds one to `deck_studies`; DeckView sends it at most once a day per deck per browser (`shouldCountStudyToday`). Deck summaries and full decks include `study_count`; QuizletHome sorts by "Most studied".
  - **Test mode** can print a paper test with an answer key (`PrintableTest.jsx`; `@media print` in `App.css` hides the rest of the page).
  - **PDF import** reads the PDF's text in the browser with `pdfjs-dist` (`client/src/pdfText.js`) and puts it in the import paste box for the cadet to tidy; table columns become tabs. Scanned PDFs (pictures) can't be read.
- **No login.** Don't add accounts or authentication. Portal info is public and read-only. The only exception is study decks: anyone can create one, and each deck has an **edit code** (stored hashed, at least `MIN_EDIT_CODE_LENGTH` = 8 characters, mirrored in `DeckEditor.jsx`) that's needed to edit or delete it. Requests over `MAX_REQUEST_BYTES` get a 413.

## Tech Stack

- **Server:** Python 3 + Flask (a REST API that returns JSON)
- **Webpage:** React (calls the Flask API with `fetch`), with `react-router` for page URLs (`/`, `/quizlet`, ...). `pdfjs-dist` reads PDFs for deck import.
- **Data storage:** MySQL on TiDB Cloud (free Serverless tier), using the `pymysql` driver. Connection settings come from environment variables (`server/.env` locally, Vercel project settings online).
- **Hosting:** Vercel. `vercel.json` builds the React app from `client/` and runs Flask as a Python serverless function through `api/index.py`. The Vercel project's Root Directory must be the repo root.

## Project Layout

```
CadetPortal/
├── api/index.py         # Vercel entry point: loads server/app.py
├── vercel.json          # Vercel build settings + /api and page rewrites
├── requirements.txt     # Python packages Vercel installs (keep in sync with server/requirements.txt)
├── server/              # Flask backend
│   ├── app.py           # Starts the server and defines routes
│   ├── db.py            # Opens MySQL connections; fetch_all / fetch_one helpers
│   ├── storage.py       # Every query that reads or saves data
│   ├── decks.py         # Study deck input checks and edit codes
│   ├── setup_database.py # Run once: creates the tables and fills empty ones from starting_data.py
│   ├── starting_data.py # Data a NEW database starts with (links, ferry, shuttle, example decks)
│   ├── update_uod.py    # Manual UOD update: python update_uod.py "Class B" "notes" (uses storage.save_uod)
│   ├── change_setting.py # Turns settings on/off: python change_setting.py ferry_running true
│   ├── .env.example     # Template for server/.env (database settings; .env is never committed)
│   ├── conftest.py      # Test setup: uses a separate test database
│   ├── tests/           # pytest tests (test_decks.py, test_deck_routes.py, test_uod.py, test_portal_routes.py)
│   └── requirements.txt # Python dependencies (flask, pymysql, certifi, python-dotenv, pytest)
├── client/              # React frontend
│   └── src/
│       ├── main.jsx     # Starts React inside a BrowserRouter
│       ├── App.jsx      # Top bar + the list of page routes
│       ├── api.js       # fetchJson: every API call goes through it; failures become readable Error messages
│       ├── studyHelpers.js # Shared non-component helpers (shuffle, keyboard checks, answer checking, .txt export, clipboard, and the localStorage helpers for recent decks, stars, and progress)
│       ├── pdfText.js   # Reads a PDF's text in the browser (pdfjs-dist, loaded only when a PDF is picked)
│       ├── deckSearch.js # Deck search on /quizlet: waits until typing stops and ignores late answers (tested in deckSearch.test.js)
│       ├── reviewSchedule.js # Spaced repetition dates (tested in reviewSchedule.test.js)
│       ├── comboStudy.js # Exam prep links: readDeckIds / makeStudyLink (tested in comboStudy.test.js)
│       ├── study.css    # Styles for progress, stars, the "Study" picker, and the banner's recent decks; imported by DeckView, QuizletHome, and QuizletCard
│       ├── portal.css   # Styles for the home page extras (link filter, next shuttle, "New" tag) and NotFound; loaded after App.css
│       └── components/  # One component per file (HomePage, QuizletHome, DeckView, StudyArea, Flashcards, Learn, Write, Test, Match, DeckEditor, ...)
├── README.md
└── CLAUDE.md
```

Keep this layout up to date if the structure changes.

## Coding Rules (most important)

1. **Clean and basic code.** Write code a beginner can read top to bottom.
   - Avoid complex functions, clever one-liners, deep nesting, decorators beyond Flask's `@app.route`, metaclasses, and heavy abstractions.
   - Keep each function short and focused on one job.
   - Use plain loops and `if` statements instead of dense comprehensions or chained functional tricks when they are hard to read.
   - Don't add libraries unless they are really needed. Ask before adding a new dependency.
2. **Comment and document everything.**
   - Every file starts with a short header comment explaining what the file is for.
   - Every function or React component has a docstring/comment explaining what it does, its inputs, and what it returns.
   - Add inline comments on any line or block whose purpose isn't obvious.
   - Python: use `"""docstrings"""`. JavaScript/React: use `/** JSDoc-style */` comments.
3. **Clear names.** Use descriptive variable and function names (`load_announcements`, not `la`).
4. **Consistent style.**
   - Python: PEP 8, `snake_case` for functions and variables.
   - React: functional components with hooks (`useState`, `useEffect`), `PascalCase` for component names, `camelCase` for variables.
5. **Simple error handling.** Check for missing or bad input and return a clear error message (for example, a JSON `{"error": "..."}` with a 400 status). Don't add elaborate exception hierarchies.

## Data (MySQL)

- Tables: `links`, `announcements`, `uod` (one row, id 1), `schedules` (ferry and shuttle, each stored whole as JSON), `decks`, `cards`, `settings` (name/value switches), `edit_code_failures` (wrong edit codes per deck; after `MAX_WRONG_EDIT_CODES` the deck is locked for `LOCKOUT_SECONDS`, see `decks.py` and `check_edit_code` in `app.py`), `deck_studies` (study count per deck), `deck_creations` (who created a deck when; `POST /api/decks` allows `MAX_DECKS_PER_HOUR` per IP address, found by `get_sender_address` in `app.py`). They are defined in `setup_database.py`. When you add a table, run `python setup_database.py` against the shared database before deploying.
- All database reading and writing goes through the functions in `storage.py`. Routes should not run SQL directly.
- Always pass values with `%s` placeholders (never build SQL by adding strings together) so queries are safe from SQL injection.
- The database is the only place data lives; there are no data files. `starting_data.py` is only copied into empty tables by `setup_database.py`. So the 7 example decks in `STARTING_DECKS` (ids 1–7) only appear in a new database; changing them does not change the live site's decks.
- `storage.py` returns plain lists and dicts in the shapes documented above each route in `app.py`. Dates are sent as text, e.g. `"2026-10-01"`.
- Example announcement record:
  ```json
  { "id": 1, "title": "Formation Change", "body": "Formation is at 0645 tomorrow.", "author": "CPT Smith", "date": "2026-10-01" }
  ```

## Frontend Conventions

- Call the API with `fetchJson` from `client/src/api.js`, never `fetch` directly. Catch errors and show them to the cadet (an `errorMessage` state rendered as `<p className="error-message" role="alert">`). Never leave a page stuck on "Loading..." or a button that silently fails.
- The deck editor is split into `DeckEditor.jsx` (the page, sections, sticky save bar), `CardEditorRow.jsx` (one card, auto-growing text boxes) and `CardImport.jsx` (the collapsible import panel).
- Deck import goes through a preview (`ImportPreview` in `CardImport.jsx`): malformed lines are listed by line number and never added silently. Client checks mirror the server's (`MAX_CARD_TEXT_LENGTH`).
- Browser-only data uses localStorage. New code should go through helpers in `studyHelpers.js` rather than calling `localStorage` in components (the helpers survive blocked storage and bad JSON). Keys: `cadetPortal.recentDecks`, `cadetPortal.starred.<deckId>`, `cadetPortal.known.<deckId>`, `cadetPortal.review.<deckId>` (review schedule), `cadetPortal.counted.<deckId>` (last day the study was counted), and `match-best-<deckId>` (saved by `Match.jsx` itself; combined sets use `combo-3-7-12` as the id).
- Cards have no ids, so stars and progress identify a card by `makeCardKey(card)` (its term + definition). Editing a card's text resets its star and progress; DeckView drops stale keys with `keepKeysInDeck` when a deck loads.

## API Conventions

- All API routes start with `/api/` (e.g. `GET /api/announcements`, `POST /api/announcements`).
- Routes return JSON.
- Document each route with a comment above it that gives the method, URL, request body, and response.

## Running the Project

Use two terminals, one for each part:

- Server: `cd server`, `pip install -r requirements.txt` (first time only), copy `.env.example` to `.env` and fill it in (first time only), `python setup_database.py` (first time only), then `python app.py`. It runs on http://localhost:5000.
- Webpage: `cd client`, `npm install` (first time only), then `npm run dev`. Open http://localhost:5173.

Tests: `cd server`, then `python -m pytest`. The route tests use the separate `TEST_DB_NAME` database and are skipped if no database is configured. Add or update tests when changing `decks.py`, `storage.py`, or any route. The `client` fixture empties `decks`, `cards`, `edit_code_failures`, `deck_creations`, `deck_studies`, and `settings` before each test.

Client tests: `cd client`, then `npm test`. They use Node's built-in test runner (`node --test`, no extra library) and live next to the code as `*.test.js` (e.g. `src/deckSearch.test.js`). Only plain `.js` helpers are tested this way, not React components, so keep logic worth testing in plain functions.

The Vite dev server forwards every `/api/...` request to Flask (see `client/vite.config.js`), so React code calls `fetch("/api/...")` with no full URL and no CORS setup.

## Working Style for Claude

- Explain changes in plain language. This is a learning project.
- Prefer small, incremental changes over large rewrites.
- When there are two ways to do something, choose the simpler and more readable one.
