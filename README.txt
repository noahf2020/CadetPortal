README.txt
==========
Project Title: Cadet Portal (with Study Decks, a cadet-made flashcard tool)
---------------------------------------------------------------------------
Authors: CDT Frank, CDT Denson
Date: December 4, 2026
Live site: https://usma-cadet-portal.vercel.app


1. Overview
-----------
Cadet Portal is a web application that puts the links and daily information
that matter in cadet life in one place, plus Study Decks: a free, cadet-made
flashcard tool organized by class and instructor. It has three parts:
  - a Python Flask server (the API, in server/),
  - a React webpage (the user interface, in client/),
  - a MySQL database (TiDB Cloud) that stores every deck and portal setting.

Portal home page:
  - Quick links to cadet services (Regulation Wizard, Citemate, ...),
    filtered by category
  - Uniform of the Day, ferry hours, shuttle times (next shuttle
    highlighted), and announcements
  - A "Due for review today" box with a "Review now" button

Study Decks (the main feature, at /quizlet):
  - Search decks by class, instructor, topic, or any term inside a deck;
    filter by class; sort by newest, title, most cards, or MOST STUDIED.
  - "Studied N times" on every deck, so cadets find the decks their
    classmates actually use.
  - Make, edit, copy, and delete decks. There are no accounts: each deck
    has its own edit code (at least 8 characters, stored hashed). After 5
    wrong codes the deck is locked for 15 minutes.
  - Bulk-add cards by pasting, from a .txt file, or from a PDF, with a
    preview that lists any malformed lines. Export any deck to .txt.
  - Five study modes: Flashcards, Learn, Write, Test (can print a paper
    test with an answer key), and Match (timed, best time saved).
  - EXAM PREP: study up to 10 decks together as one set (for example,
    every CY300 deck before a WPR), with its own shareable link.
  - SPACED REPETITION: each "Got it" in Flashcards schedules the card's
    next review (1, then 3, 7, 14, and 30 days); "Still learning" sends it
    back. A "Due for review" option studies just the cards due today.
  - Stars, progress, and review dates are saved in the browser.
  - Spam protection: at most 10 new decks per hour from one computer, and
    no request over 4 MB.
  - Screen reader support in the study modes.


2. Files
--------
Top level:
  - README.txt          This file.
  - README.md           Longer developer guide (same information, with
                        more detail on deploying and the API).
  - CLAUDE.md           Coding rules and notes for the AI assistant used
                        to help build the project.
  - requirements.txt    Python modules needed to run the server.
  - vercel.json         Settings for hosting the site on Vercel.
  - api/index.py        Starts the Flask server on Vercel (loads
                        server/app.py).
  - .gitignore          Files git should not save (passwords, caches).

server/  (Python, Flask)
  - app.py              The main server program: starts Flask and defines
                        every API route (/api/links, /api/decks, ...).
  - db.py               Connects to the MySQL database.
  - storage.py          Every database query that reads or saves data.
  - decks.py            Checks deck input, hashes edit codes, and holds
                        the limits (edit code length, lockout, deck limit).
  - setup_database.py   Run once: creates the tables and adds starting data.
  - starting_data.py    The data a new database starts with (quick links,
                        ferry and shuttle schedules, 7 example decks).
  - update_uod.py       Command-line tool to set the Uniform of the Day.
  - change_setting.py   Command-line tool for portal switches (ferry season,
                        live UOD).
  - requirements.txt    Python modules for the server, plus pytest.
  - .env.example        Template for server/.env (database settings).
  - conftest.py         pytest setup: uses a separate test database.
  - tests/test_decks.py         Unit tests for deck checks, edit code
                                hashing, and the lockout (no database
                                needed).
  - tests/test_deck_routes.py   Tests for the /api/decks routes (creating,
                                searching, editing, deleting, lockout, deck
                                limit, size limit, study counts).
  - tests/test_portal_routes.py Tests for links, ferry, shuttle,
                                announcements, settings, health check.
  - tests/test_uod.py           Tests for updating the Uniform of the Day.

client/  (JavaScript, React)
  - package.json, package-lock.json   JavaScript modules for the webpage.
  - vite.config.js      Development server settings (forwards /api to Flask).
  - index.html          The page React draws into.
  - src/main.jsx        Starts React.
  - src/App.jsx         Top bar and the list of page addresses.
  - src/api.js          Calls the server and turns failures into clear
                        messages.
  - src/studyHelpers.js Shared helpers: shuffling, answer checking, and
                        saving stars, progress, and review dates.
  - src/reviewSchedule.js  Spaced repetition: when each card is due.
  - src/comboStudy.js   Exam prep: reads and makes multi-deck links.
  - src/deckSearch.js   Deck search that waits until typing stops.
  - src/pdfText.js      Reads a PDF's text for deck import.
  - src/*.test.js       JavaScript tests for the files above (npm test).
  - src/App.css, study.css, portal.css   Page styles.
  - src/components/     One file per part of the page:
      HomePage, QuickLinks, UniformOfTheDay, FerryHours, ShuttleTimes,
      Announcements, Carousel, QuizletCard (home page banner);
      QuizletHome (Study Decks page), DeckView (one deck or exam prep),
      StudyArea (mode tabs and the "Study" picker), Flashcards, Learn,
      Write, Test, PrintableTest, Match (study modes); DeckEditor,
      CardEditorRow, CardImport (making and editing decks); NotFound.


3. Running the Program
----------------------
Fastest way to see it: open https://usma-cadet-portal.vercel.app

To run it on your own computer you need two terminals (one for the server,
one for the webpage).

Step 1 - Database settings (first time only).
  The database password is NOT in this archive. Copy the template:
      cd server
      copy .env.example .env          (Mac/Linux: cp .env.example .env)
  Then fill in server/.env with ONE of:
    a) The team's database details (ask CDT Frank or CDT Denson).
    b) A free TiDB Cloud database: https://tidbcloud.com -> create a
       Serverless cluster -> Connect -> copy the host, port, user, and
       password.
    c) A local database with Docker (no account needed):
           docker run -d --name cadetportal-db -p 4000:4000 pingcap/tidb:v8.5.1
       and in server/.env set:
           DB_HOST=127.0.0.1
           DB_PORT=4000
           DB_USER=root
           DB_PASSWORD=
           DB_SSL=false

Step 2 - Server (runs on http://localhost:5000).
      cd server
      python -m pip install -r requirements.txt     (first time only)
      python setup_database.py                      (first time only)
      python app.py

Step 3 - Webpage (in a second terminal).
      cd client
      npm install                                   (first time only)
      npm run dev
  Then open http://localhost:5173 in a browser.

Optional tools (from the server folder):
      python update_uod.py "Class B" "Bring a fleece."
      python change_setting.py ferry_running true


4. Running the Tests
--------------------
Python tests (pytest):
      cd server
      python -m pip install -r requirements.txt
      python -m pytest
  With no database set up, the 23 unit tests in tests/test_decks.py run
  and the 39 database tests are skipped. With a database in server/.env,
  all 62 tests run against a SEPARATE test database (TEST_DB_NAME), so
  real data is never changed.

JavaScript tests (no extra install beyond npm install):
      cd client
      npm test


5. Dependencies
---------------
  - Python 3.10 or newer, with the modules in requirements.txt:
      flask          the web server and API
      pymysql        talks to the MySQL database
      certifi        trusted certificates for the encrypted connection
      python-dotenv  reads server/.env
      pytest         runs the tests (in server/requirements.txt)
    Install with:  python -m pip install -r server/requirements.txt
  - Node.js 20.19 or newer (includes npm), for the webpage. The modules
    (react, react-dom, react-router, pdfjs-dist, vite) are installed by
    "npm install" from client/package.json.
  - A MySQL-compatible database (see Step 1).


6. Input
--------
  - Everything is entered in the webpage: searches, new decks, cards
    (typed, pasted, or imported from a .txt or PDF file), and answers in
    the study modes.
  - server/.env supplies the database connection details.


7. Output
---------
  - Decks, cards, study counts, and portal settings are saved in the
    MySQL database.
  - Stars, progress, review dates, and Match best times are saved in the
    browser (localStorage).
  - Decks can be exported to a .txt file, and tests can be printed.


8. Contact
----------
If you have trouble running the program, contact CDT Frank at Noah.Frank@westpoint.edu.
