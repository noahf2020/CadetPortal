# CadetPortal

A web portal for West Point cadets: one place for the links and daily information that matter in cadet life, plus **Study Decks**, a cadet-made flashcard tool.

Built for CY300 with a **Python Flask** server, a **React** webpage, and a **MySQL** database.
Live site: https://usma-cadet-portal.vercel.app

## Features

**Portal home page**
- Quick Links to common cadet services, with buttons to filter them by category
- Uniform of the Day, with a "Last updated" date and a warning when it wasn't updated today. While live UOD data is off, it shows a default uniform (LSAF) with a note.
- Ferry hours (covered by "Not running until spring" while the ferry is off for the season)
- Shuttle times, with the next shuttle at each stop highlighted
- Announcements, newest first, with a "New" tag on recent ones and "Read more" on long ones
- A "Page not found" page for mistyped addresses

**Study Decks (`/quizlet`)**
- Search decks by class, instructor, topic, or any term inside a deck
- Filter the results by class and sort them (newest, title, most cards, or **most studied**). The picked class stays in the address (`/quizlet?course=CY300`), so it can be shared as a class link.
- **"Studied N times"** on every deck, so cadets can find the decks their classmates actually use. Each browser counts a deck at most once a day.
- **Exam prep: study several decks together.** Pick up to 10 decks (or press "Study all CY300 decks together" on a class), and study them as one set in any mode. The combined set has its own link (`/quizlet/study?decks=3,7,12`) to share with classmates, and each card's stars and progress still count toward its own deck.
- **Spaced repetition ("Due for review").** Marking a card "Got it" in Flashcards schedules its next review: after 1 day, then 3, 7, 14, and 30. "Still learning" sends it back to the start. The "Study" picker's **Due for review** option shows just those cards, and the home page says how many are due today with a **Review now** button.
- "Recently studied" decks, and the 3 most recent on the home page banner
- Make, edit, copy, and delete decks (no login: each deck has its own **edit code**, stored hashed)
- Bulk-add cards by pasting, from a `.txt` file, or from a **PDF** (the text is read in the browser; scanned PDFs can't be read). Cards are split by tab (default), comma, dash, or a custom separator. A **preview** shows the cards before they are added and lists any malformed lines by line number.
- Export any deck to a `.txt` file in the same format, or copy a link to it
- Five study modes:
  - **Flashcards**: flip through cards, shuffle, mark each "Got it" or "Still learning", then study just the missed cards. Can show the definition first.
  - **Learn**: rounds of multiple-choice questions, then typed answers, until every card is mastered
  - **Write**: type the term for each definition (small typos are allowed); missed cards can be studied again
  - **Test**: pick how many questions and which kinds (multiple choice, true/false, written), answer them on one page, then see the score and right answers. It can also **print** a paper test with an answer key.
  - **Match**: match every term to its definition against the clock; the best time is saved
- **Stars and progress**: star cards, then study all cards, cards due for review, starred cards only, or the ones still being learned. Stars, progress, review dates, and recent decks are saved in the browser (there are no accounts).
- Keyboard shortcuts:

  | Mode | Keys |
  |---|---|
  | Flashcards | `Space` flip, `←` `→` previous / next, `1` still learning, `2` got it, `S` star |
  | Learn, Write | `Enter` checks the typed answer, then goes to the next card |

- Screen reader support in the study modes: right/wrong feedback, the Match count, and the Learn progress bar are announced, and Test results are shown in words as well as colors.

Every page shows a clear message if the server can't be reached or a save fails, so cadets know to retry.

## Prerequisites

| Tool | Version | Check with |
|---|---|---|
| Python | 3.10 or newer | `python --version` |
| Node.js (includes npm) | 20.19 or newer (Vite 7 needs it) | `node --version` |
| A MySQL database | TiDB Cloud (free) or local, see step 1 | |

### Dependencies

**Server (Python)**, listed in `server/requirements.txt`:

| Package | What it's for |
|---|---|
| `flask` | The web server and API routes |
| `pymysql` | Talks to the MySQL database |
| `certifi` | Trusted certificates for the encrypted (SSL) database connection |
| `python-dotenv` | Reads database settings from `server/.env` |
| `pytest` | Runs the automated tests (not needed by the running server) |

**Webpage (JavaScript)**, listed in `client/package.json`:

| Package | Version | What it's for |
|---|---|---|
| `react`, `react-dom` | 19 | The user interface |
| `react-router` | 8 | Page addresses (`/`, `/quizlet`, `/quizlet/3`, ...) |
| `pdfjs-dist` | 6 | Reads the text of a PDF for deck import (loaded only when a PDF is picked) |
| `vite` | 7 | Development server and production build (dev only) |
| `@vitejs/plugin-react` | 5 | Lets Vite build React code (dev only) |

## Running the project (clean checkout)

Use two terminals: one for the server, one for the webpage.

### 1. Set up the database (first time only)

The server reads its database settings from `server/.env`. This file holds a password, so it is **never committed**. Copy the template:

```
cd server
copy .env.example .env        # Mac/Linux: cp .env.example .env
```

Then fill in `server/.env` using **one** of these options:

- **Option A: the team's shared TiDB Cloud database.** Get the host, user, and password from a teammate in person or by direct message (never in git or a group chat). Use `DB_NAME=cadet_portal`.
- **Option B: your own free TiDB Cloud database.** Sign up at https://tidbcloud.com and create a **Serverless** cluster. Then open **Connect**, choose "General", and copy the host, port, user, and password.
- **Option C: a local database with Docker** (no account needed):
  ```
  docker run -d --name cadetportal-db -p 4000:4000 pingcap/tidb:v8.5.1
  ```
  and in `server/.env` set:
  ```
  DB_HOST=127.0.0.1
  DB_PORT=4000
  DB_USER=root
  DB_PASSWORD=
  DB_SSL=false
  ```

Keep `TEST_DB_NAME` different from `DB_NAME`, because the tests empty the deck tables in the test database.

### 2. Server (runs on http://localhost:5000)

First time only: install the packages, then create the tables and add the starting data (quick links, ferry and shuttle schedules, and two example decks from `server/starting_data.py`):
```
cd server
python -m pip install -r requirements.txt
python setup_database.py
```

Every time:
```
cd server
python app.py
```

### 3. Webpage (open http://localhost:5173)

```
cd client
npm install        # first time only
npm run dev
```

The webpage's dev server forwards every `/api/...` request to Flask, so both must be running.

### 4. Check that it works

1. Open http://localhost:5173. You should see the quick links, ferry, and shuttle times. A new database has no UOD or announcements yet: set the UOD with `python update_uod.py "Class B"` (see below).
2. Go to **Study Decks**, then **+ New deck**. Paste a few `term<TAB>definition` lines, click **Preview pasted cards**, then **Add**. Pick an edit code (at least 8 characters) and click **Create deck**.
3. Reload the deck page. The deck is still there.
4. Go back to **Study Decks** and search for one of your terms. The deck shows up.
5. Open it and try **Flashcards**, **Learn**, **Write**, **Test**, and **Match**.
6. In Flashcards, mark a card **Still learning**. The page now says "1 due for review", and the **Study** picker's **Due for review** option shows that card. Go to the home page: the banner says 1 card is due, with a **Review now** button.
7. Back on **Study Decks**, the deck tile says "Studied 1 time". Sort by **Most studied**.
8. Press **Exam prep: study decks together**, click two decks, then **Study together**. Both decks' cards are in one set. (Or click a class chip, then **Study all ... decks together**.)

## Updating the Uniform of the Day

The UOD is updated by hand for now (the email fetch is waiting on access approval). From the `server` folder:

```
python update_uod.py "Class B"
python update_uod.py "ACUs" "Bring a fleece; rain expected after 1500."
```

It saves the uniform with today's date, and the portal shows that date as **Last updated**. If the UOD wasn't updated today, the portal shows a warning telling cadets to confirm with their chain of command. Run `python update_uod.py` with no words after it to see the current UOD.

This uses the database in `server/.env`. If that is the team's shared database, the change shows on the live site right away.

## Portal switches (ferry season, live UOD)

Some things are switched on and off with settings in the database, so no code has to change. From the `server` folder:

```
python change_setting.py                      # show every setting
python change_setting.py ferry_running true   # the ferry is running again (removes the "Not running until spring" cover)
python change_setting.py uod_live true        # show the UOD saved with update_uod.py again
python change_setting.py uod_default "LSAF"   # the uniform shown while uod_live is false
```

A new database starts with the ferry off, live UOD off, and LSAF as the default (see `STARTING_SETTINGS` in `server/starting_data.py`).

## Edit code and spam protection

- **Edit codes are at least 8 characters.** Decks made earlier with shorter codes still work.
- **Wrong codes lock the deck.** After 5 wrong edit codes in a row, a deck can't be edited or deleted for 15 minutes, so nobody can guess its code by trying lots of them. Using the right code resets the count.
- **Deck creation is limited.** One computer (internet address) can create at most 10 decks an hour. The server also refuses any request over 4 MB.

The numbers are `MIN_EDIT_CODE_LENGTH`, `MAX_WRONG_EDIT_CODES`, `LOCKOUT_SECONDS`, `MAX_DECKS_PER_HOUR`, and `MAX_REQUEST_BYTES` in `server/decks.py`. If you change `MIN_EDIT_CODE_LENGTH`, change it in `client/src/components/DeckEditor.jsx` too.

## Running the tests

```
cd server
python -m pytest
```

The tests cover the deck checks, the `/api/decks` routes (including the wrong edit code lockout, the hourly deck limit, and the request size limit), UOD updates, and the portal routes (links, ferry, shuttle, announcements, settings, health check). The database tests use a **separate test database** (`TEST_DB_NAME` in `server/.env`), so they never change real data. If no database is set up, they are skipped.

If typing just `pytest` gives "not recognized", use `python -m pytest`. That happens when Python's Scripts folder isn't on your PATH.

The webpage has its own tests for the plain JavaScript helpers: the deck search (`deckSearch.test.js`), the spaced repetition schedule (`reviewSchedule.test.js`), and the exam prep links (`comboStudy.test.js`). They use Node's built-in test runner, so there is nothing extra to install:

```
cd client
npm test
```

## Deploying to Vercel

`vercel.json` builds the webpage and runs the Flask server as a serverless function (`api/index.py`).
1. In the Vercel project settings, set **Root Directory** to the repo root (leave it blank).
2. Under **Environment Variables**, add `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` (the same values as `server/.env`, with `DB_NAME=cadet_portal`).
3. Redeploy. Changed variables only take effect on a new deployment.
4. Check it: open `/api/health` on the live site. It should say `"database": "connected"`.

If a new version adds database tables, run `python setup_database.py` against the shared database **before** deploying it. It only adds missing tables and fills empty ones, so it's safe to run again.

> **This version adds two tables:** `deck_creations` (the 10-decks-an-hour limit) and `deck_studies` (the "Studied N times" counts). Run `python setup_database.py` against the shared database before deploying, or creating and opening decks on the live site will fail.

## Project layout

```
CadetPortal/
├── api/index.py             # Vercel entry point (loads server/app.py)
├── vercel.json              # Vercel build + routing settings
├── requirements.txt         # Python packages for Vercel (same as server/, minus pytest)
├── server/                  # Flask backend
│   ├── app.py               # Starts the server and defines the API routes
│   ├── db.py                # Connects to the MySQL database
│   ├── storage.py           # Every query that reads or saves data
│   ├── decks.py             # Study deck input checks and edit codes
│   ├── setup_database.py    # Creates the tables and adds the starting data
│   ├── starting_data.py     # The data a new database starts with
│   ├── update_uod.py        # Manually updates the Uniform of the Day
│   ├── change_setting.py    # Turns portal switches on and off (ferry season, live UOD)
│   ├── .env.example         # Template for server/.env (database settings)
│   ├── conftest.py          # Test setup (separate test database)
│   └── tests/               # Automated tests (pytest)
└── client/                  # React frontend
    ├── package.json         # Frontend dependencies
    └── src/
        ├── App.jsx          # Top bar + page routes
        ├── api.js           # fetchJson: calls the server, turns failures into clear messages
        ├── studyHelpers.js  # Shared helpers for the study modes (shuffle, answer checks, saving stars and progress)
        ├── deckSearch.js    # Deck search: waits until typing stops, ignores late answers (tested in deckSearch.test.js)
        ├── reviewSchedule.js # Spaced repetition: when each card is due for review (tested in reviewSchedule.test.js)
        ├── comboStudy.js    # Exam prep: reads and makes /quizlet/study?decks=... links (tested in comboStudy.test.js)
        ├── pdfText.js       # Reads a PDF's text in the browser for deck import
        ├── App.css          # Main styles for every page
        ├── study.css        # Styles for progress, stars, and the "Study" picker
        ├── portal.css       # Styles for the home page extras and the "Page not found" page
        └── components/      # One component per file, e.g.:
            ├── QuizletHome.jsx  # Study Decks page: search, filters, sorting, picking decks for exam prep
            ├── DeckView.jsx     # Loads one deck (/quizlet/3) or several (/quizlet/study?decks=3,7) and keeps their progress
            ├── StudyArea.jsx    # The mode tabs, the "Study" picker, and the chosen study mode
            ├── Flashcards.jsx, Learn.jsx, Write.jsx, Test.jsx, Match.jsx  # The five study modes
            ├── DeckEditor.jsx   # Make or edit a deck (with CardEditorRow.jsx and CardImport.jsx)
            └── QuizletCard.jsx  # Home page banner: recent decks and "due for review"
```

## API

| Method | URL | What it does |
|---|---|---|
| GET | `/api/health` | Checks that the server can reach the database |
| GET | `/api/links` | Quick links |
| GET | `/api/ferry` | Ferry schedule, plus `running` (false while it's off for the season) |
| GET | `/api/shuttle` | Shuttle schedule |
| GET | `/api/uod` | Uniform of the Day, plus `live` (false while showing the default uniform) |
| GET | `/api/announcements` | Announcements, newest first |
| GET | `/api/decks?search=...` | Search decks (summaries, each with `card_count` and `study_count`) |
| GET | `/api/decks/<id>` | One full deck with its cards and `study_count` |
| POST | `/api/decks/<id>/study` | Add one to the deck's study count (the webpage sends it once a day per browser) |
| POST | `/api/decks` | Create a deck (needs a new edit code of 8+ characters; at most 10 an hour per computer) |
| PUT | `/api/decks/<id>` | Update a deck (needs its edit code; locked for 15 minutes after 5 wrong codes) |
| DELETE | `/api/decks/<id>` | Delete a deck (needs its edit code; same lockout) |

Every route returns JSON. Errors look like `{ "error": "..." }`.

## Known limitations

- **No live UOD, meals, or ferry data.** The plan was to read these from the daily emails and the Corps Central page. West Point email can't be automated, and Corps Central is a private SharePoint site with the same protections, so the UOD is updated by hand (`update_uod.py`) and meals were dropped.
- **Domain.** The site runs at https://usma-cadet-portal.vercel.app, not cadetportal.com.
- **Progress is per browser.** With no accounts, stars, progress, and recent decks are saved in the browser and don't follow a cadet to another device.
- **Study counts can be inflated.** Each browser counts a deck once a day, but someone could call the API directly to raise a count. Since counts only change the "Most studied" order, that risk was accepted.
- **Reviews are scheduled from Flashcards only.** Learn, Write, and Test don't change review dates yet.
- **The deck limit uses the internet address.** Cadets on the same network may share one address, so they share the 10-decks-an-hour limit.
