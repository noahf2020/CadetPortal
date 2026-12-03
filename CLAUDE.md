# CadetPortal

A long-term CY300 project: a web portal for West Point cadets made of a **Python Flask server** (backend API) and a **React webpage** (frontend). It is a single place to find information and links that matter in cadet life.

## Scope

- **In scope (this repo):** the portal. It shows quick links to common services (Regulation Wizard, Citemate, etc.), ferry hours, the Uniform of the Day (UOD) and announcements.
- **Study decks ("Cadet Quizlet") at `/quizlet`:** cadets search flashcard decks by class, instructor, or topic, study them, and make/edit their own. Decks are saved in the `decks` and `cards` tables (or `server/data/decks.json` when no database is set up). Study modes: Flashcards, Learn, Write, Test, and Match, switched with tabs on the deck page. Flashcards receives cards as `{ front, back }` (DeckView swaps them for "definition first"); the other modes receive the deck's `{ term, definition }` cards. Planned: progress tracking (browser localStorage) and PDF-to-deck.
- **No login.** Don't add accounts or authentication. Portal info is public and read-only. The only exception is study decks: anyone can create one, and each deck has an **edit code** (stored hashed) that's needed to edit or delete it.

## Tech Stack

- **Server:** Python 3 + Flask (a REST API that returns JSON)
- **Webpage:** React (calls the Flask API with `fetch`), with `react-router` for page URLs (`/`, `/quizlet`, ...)
- **Data storage:** MySQL on TiDB Cloud (free Serverless tier), using the `pymysql` driver. Connection settings come from environment variables (`server/.env` locally, Vercel project settings online). With no settings (no `DB_HOST`), the server uses the JSON files in `server/data/` instead (`file_storage.py`), so it still runs on a computer without the database password. Decks saved that way stay on that computer.
- **Hosting:** Vercel. `vercel.json` builds the React app from `client/` and runs Flask as a Python serverless function through `api/index.py`. The Vercel project's Root Directory must be the repo root.

## Project Layout

```
CadetPortal/
├── api/index.py         # Vercel entry point: loads server/app.py
├── vercel.json          # Vercel build settings + /api and page rewrites
├── requirements.txt     # Python packages Vercel installs (keep in sync with server/requirements.txt)
├── server/              # Flask backend
│   ├── app.py           # Starts the server and defines routes; picks storage.py or file_storage.py
│   ├── db.py            # Opens MySQL connections; fetch_all / fetch_one helpers; database_is_set_up
│   ├── storage.py       # Every query that reads or saves data
│   ├── file_storage.py  # The same functions as storage.py, using the JSON files (used when no database is set up)
│   ├── data/            # JSON files for file_storage.py (links, ferry, shuttle, uod, announcements, decks)
│   ├── decks.py         # Study deck input checks and edit codes
│   ├── setup_database.py # Run once: creates the tables and fills empty ones from starting_data.py
│   ├── starting_data.py # Data a NEW database starts with (links, ferry, shuttle, example decks)
│   ├── update_uod.py    # Manual UOD update: python update_uod.py "Class B" "notes" (uses storage.save_uod)
│   ├── .env.example     # Template for server/.env (database settings; .env is never committed)
│   ├── conftest.py      # Test setup: uses a separate test database
│   ├── tests/           # pytest tests (test_decks.py, test_deck_routes.py, test_uod.py, test_file_storage.py)
│   └── requirements.txt # Python dependencies (flask, pymysql, certifi, python-dotenv, pytest)
├── client/              # React frontend
│   └── src/
│       ├── main.jsx     # Starts React inside a BrowserRouter
│       ├── App.jsx      # Top bar + the list of page routes
│       ├── api.js       # fetchJson: every API call goes through it; failures become readable Error messages
│       ├── studyHelpers.js # Shared non-component helpers (shuffle, keyboard checks, answer checking, .txt export)
│       └── components/  # One component per file (HomePage, QuizletHome, DeckView, Flashcards, Learn, Write, Test, Match, DeckEditor, ...)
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

- Tables: `links`, `announcements`, `uod` (one row, id 1), `schedules` (ferry and shuttle, each stored whole as JSON), `decks`, `cards`. They are defined in `setup_database.py`.
- All database reading and writing goes through the functions in `storage.py`. Routes should not run SQL directly.
- Always pass values with `%s` placeholders (never build SQL by adding strings together) so queries are safe from SQL injection.
- The live site's data lives only in the database. `starting_data.py` is only copied into empty tables by `setup_database.py`.
- `file_storage.py` is the no-database fallback: it has the same functions as `storage.py`, using the files in `server/data/`. When you add or change a function in `storage.py`, make the same change in `file_storage.py`.
- `storage.py` returns plain lists and dicts in the shapes documented above each route in `app.py`. Dates are sent as text, e.g. `"2026-10-01"`.
- Example announcement record:
  ```json
  { "id": 1, "title": "Formation Change", "body": "Formation is at 0645 tomorrow.", "author": "CPT Smith", "date": "2026-10-01" }
  ```

## Frontend Conventions

- Call the API with `fetchJson` from `client/src/api.js`, never `fetch` directly. Catch errors and show them to the cadet (an `errorMessage` state rendered as `<p className="error-message" role="alert">`). Never leave a page stuck on "Loading..." or a button that silently fails.
- Deck import goes through a preview (`ImportPreview` in `DeckEditor.jsx`): malformed lines are listed by line number and never added silently. Client checks mirror the server's (`MAX_CARD_TEXT_LENGTH`).

## API Conventions

- All API routes start with `/api/` (e.g. `GET /api/announcements`, `POST /api/announcements`).
- Routes return JSON.
- Document each route with a comment above it that gives the method, URL, request body, and response.

## Running the Project

Use two terminals, one for each part:

- Server: `cd server`, `pip install -r requirements.txt` (first time only), then `python app.py`. It runs on http://localhost:5000. To use the shared database instead of the JSON files, first copy `.env.example` to `.env` and fill it in (first time only); `python setup_database.py` only fills a brand-new database.
- Webpage: `cd client`, `npm install` (first time only), then `npm run dev`. Open http://localhost:5173.

Tests: `cd server`, then `python -m pytest`. The route tests use the separate `TEST_DB_NAME` database and are skipped if no database is configured; `test_file_storage.py` always runs, in a temporary folder. Add or update tests when changing `decks.py`, `storage.py`, `file_storage.py`, or the deck routes.

The Vite dev server forwards every `/api/...` request to Flask (see `client/vite.config.js`), so React code calls `fetch("/api/...")` with no full URL and no CORS setup.

## Working Style for Claude

- Explain changes in plain language. This is a learning project.
- Prefer small, incremental changes over large rewrites.
- When there are two ways to do something, choose the simpler and more readable one.
