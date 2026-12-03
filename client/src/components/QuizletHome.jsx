/**
 * QuizletHome.jsx
 *
 * The main study decks page (URL "/quizlet"). Cadets can:
 *   - see the decks they studied recently in this browser (saved in localStorage),
 *   - search decks by title, class, or instructor,
 *   - narrow the results to one class and sort them,
 *   - share a "class link" (e.g. /quizlet?course=CY300) that opens the page
 *     already showing just that class's decks,
 *   - see how many cards of each deck they know (their "Got it" marks, saved in this browser),
 *   - open a deck, or make a new one.
 * The data comes from GET /api/decks?search=...
 * Filtering by class and sorting happen here in the browser, on the search results.
 */

import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { fetchJson } from "../api.js";
import { SEARCH_DELAY_MS, startDeckSearch } from "../deckSearch.js";
import { clearRecentDecks, copyTextToClipboard, countKnownCards, loadRecentDecks } from "../studyHelpers.js";
import "../study.css";

// The sort choices in the "Sort by" dropdown.
const SORT_OPTIONS = [
  { id: "newest", label: "Newest" },
  { id: "title", label: "Title (A–Z)" },
  { id: "cards", label: "Most cards" },
];

/**
 * getCourseList - lists each class that appears in the decks, once, A to Z.
 * @param {Array} decks - The deck summaries.
 * @param {string} selectedCourse - The class picked right now ("" for all). It is
 *   always kept in the list, so its chip doesn't vanish when a search hides it.
 * @returns {Array} Class names, e.g. ["CY300", "MA206"].
 */
function getCourseList(decks, selectedCourse) {
  const courses = [];
  for (const deck of decks) {
    if (!courses.includes(deck.course)) {
      courses.push(deck.course);
    }
  }
  if (selectedCourse !== "" && !courses.includes(selectedCourse)) {
    courses.push(selectedCourse);
  }
  courses.sort();
  return courses;
}

/**
 * compareDecks - tells sort() which of two decks goes first.
 * @param {Object} first - One deck summary.
 * @param {Object} second - Another deck summary.
 * @param {string} sortOrder - An id from SORT_OPTIONS.
 * @returns {number} Negative if first goes first, positive if second does.
 */
function compareDecks(first, second, sortOrder) {
  if (sortOrder === "title") {
    return first.title.localeCompare(second.title);
  }
  if (sortOrder === "cards") {
    return second.card_count - first.card_count;
  }
  // "newest": a bigger id means the deck was made later.
  return second.id - first.id;
}

/**
 * filterAndSortDecks - keeps the decks for one class (or all), in the chosen order.
 * @param {Array} decks - The deck summaries from the server.
 * @param {string} selectedCourse - The class to keep, or "" for every class.
 * @param {string} sortOrder - An id from SORT_OPTIONS.
 * @returns {Array} A new list of decks (the original list is not changed).
 */
function filterAndSortDecks(decks, selectedCourse, sortOrder) {
  const matchingDecks = [];
  for (const deck of decks) {
    if (selectedCourse === "" || deck.course === selectedCourse) {
      matchingDecks.push(deck);
    }
  }
  matchingDecks.sort((first, second) => compareDecks(first, second, sortOrder));
  return matchingDecks;
}

/**
 * CardCount - "12 cards", plus "✓ 8 known" if the cadet has marked any cards
 * "Got it" in this browser.
 * @param {Object} props
 * @param {Object} props.deck - A deck summary ({ id, card_count, ... }).
 * @returns The card count text.
 */
function CardCount({ deck }) {
  const knownCount = countKnownCards(deck.id, deck.card_count);
  return (
    <span className="muted small">
      {deck.card_count} cards
      {knownCount > 0 && <span className="known-count"> · ✓ {knownCount} known</span>}
    </span>
  );
}

/**
 * makeClassLink - builds the full web address that shows one class's decks.
 * @param {string} course - The class, e.g. "CY300".
 * @returns {string} e.g. "https://cadetportal.vercel.app/quizlet?course=CY300"
 */
function makeClassLink(course) {
  return window.location.origin + "/quizlet?course=" + encodeURIComponent(course);
}

/**
 * QuizletHome - recent decks, a search box, filters, and a grid of matching decks.
 * @returns The study decks page.
 */
function QuizletHome() {
  // What the cadet has typed in the search box.
  const [searchText, setSearchText] = useState("");
  // The decks that match the search. It is null until the server responds.
  const [decks, setDecks] = useState(null);
  // A message to show if the decks could not be loaded.
  const [errorMessage, setErrorMessage] = useState("");
  // The picked class lives in the page address (?course=CY300) instead of in
  // state, so the address can be shared as a "class link".
  const [searchParams, setSearchParams] = useSearchParams();
  const courseInAddress = searchParams.get("course");
  // "" means "All classes". Classes are saved in capitals, so match that.
  const selectedCourse = courseInAddress === null ? "" : courseInAddress.toUpperCase();
  // How the decks are ordered (an id from SORT_OPTIONS).
  const [sortOrder, setSortOrder] = useState("newest");
  // Decks this browser opened recently (newest first).
  const [recentDecks, setRecentDecks] = useState(loadRecentDecks());

  // Ask the server for matching decks when the search text changes.
  // startDeckSearch waits until the cadet stops typing, and ignores answers
  // for old searches (see deckSearch.js).
  useEffect(() => {
    // An empty search (the first load, or a cleared box) runs right away.
    let delayMs = SEARCH_DELAY_MS;
    if (searchText === "") {
      delayMs = 0;
    }

    const cancelSearch = startDeckSearch(
      searchText,
      {
        fetchDecks: fetchJson,
        onDecks: (data) => {
          setDecks(data);
          setErrorMessage("");
        },
        onError: (error) => setErrorMessage("Couldn't load decks. " + error.message),
      },
      delayMs
    );
    // React runs this when searchText changes again (or the page closes),
    // which cancels this search before the next one starts.
    return cancelSearch;
  }, [searchText]);

  /**
   * Pick a class chip by changing the page address.
   * "replace" swaps the address instead of adding a new one, so the Back
   * button doesn't step through every chip the cadet clicked.
   * @param {string} course - The class name, or "" for all classes.
   */
  function selectCourse(course) {
    if (course === "") {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ course: course }, { replace: true });
    }
  }

  /** Empty the "Recently studied" list. */
  function clearRecent() {
    clearRecentDecks();
    setRecentDecks([]);
  }

  // The recent list is only shown before the cadet starts searching, to keep results clear.
  const showRecent = searchText === "" && recentDecks.length > 0;

  return (
    <main className="page">
      <div className="quizlet-header">
        <div>
          <h1 className="page-title">Study Decks</h1>
          <p className="muted">Flashcards for your classes, made by cadets.</p>
        </div>
        <Link to="/quizlet/new" className="button">
          + New deck
        </Link>
      </div>

      {showRecent && <RecentDecks decks={recentDecks} onClear={clearRecent} />}

      <input
        className="search-box"
        type="search"
        placeholder="Search by class (CY300), instructor (MAJ Jones), or topic..."
        value={searchText}
        onChange={(event) => setSearchText(event.target.value)}
      />

      {errorMessage !== "" && <p className="error-message" role="alert">{errorMessage}</p>}

      {decks !== null && decks.length > 0 && (
        <DeckFilters
          courses={getCourseList(decks, selectedCourse)}
          selectedCourse={selectedCourse}
          onSelectCourse={selectCourse}
          sortOrder={sortOrder}
          onSortOrderChange={setSortOrder}
        />
      )}

      {/* key: a new class starts a fresh bar, so an old "Link copied!" message disappears. */}
      {selectedCourse !== "" && <ClassLinkBar key={selectedCourse} course={selectedCourse} />}

      {/* While there is an error and no decks were ever loaded, don't show "Loading..." forever. */}
      {!(errorMessage !== "" && decks === null) && (
        <DeckList decks={decks === null ? null : filterAndSortDecks(decks, selectedCourse, sortOrder)} />
      )}
    </main>
  );
}

/**
 * RecentDecks - a row of small tiles for the decks studied most recently in this browser.
 * @param {Object} props
 * @param {Array} props.decks - The recent deck summaries, newest first.
 * @param {Function} props.onClear - Empties the list.
 * @returns The "Recently studied" section.
 */
function RecentDecks({ decks, onClear }) {
  return (
    <section className="recent-decks" aria-label="Recently studied">
      <div className="recent-decks-header">
        <p className="card-label">Recently studied</p>
        <button type="button" className="text-button" onClick={onClear}>
          Clear
        </button>
      </div>
      <div className="recent-decks-row">
        {decks.map((deck) => (
          <Link key={deck.id} to={"/quizlet/" + deck.id} className="recent-deck-tile">
            <span className="chip">{deck.course}</span>
            <span className="recent-deck-title">{deck.title}</span>
            <CardCount deck={deck} />
          </Link>
        ))}
      </div>
    </section>
  );
}

/**
 * DeckFilters - clickable class chips and a "Sort by" dropdown.
 * @param {Object} props
 * @param {Array} props.courses - The class names to offer as chips.
 * @param {string} props.selectedCourse - The picked class, or "" for all.
 * @param {Function} props.onSelectCourse - Called with the class name ("" for all).
 * @param {string} props.sortOrder - The picked sort id.
 * @param {Function} props.onSortOrderChange - Called with the new sort id.
 * @returns The filter bar.
 */
function DeckFilters({ courses, selectedCourse, onSelectCourse, sortOrder, onSortOrderChange }) {
  return (
    <div className="deck-filters">
      <div className="filter-chips" role="group" aria-label="Filter by class">
        <button
          type="button"
          className={selectedCourse === "" ? "filter-chip active" : "filter-chip"}
          aria-pressed={selectedCourse === ""}
          onClick={() => onSelectCourse("")}
        >
          All classes
        </button>
        {courses.map((courseName) => (
          <button
            key={courseName}
            type="button"
            className={selectedCourse === courseName ? "filter-chip active" : "filter-chip"}
            aria-pressed={selectedCourse === courseName}
            onClick={() => onSelectCourse(courseName)}
          >
            {courseName}
          </button>
        ))}
      </div>
      <label className="sort-label">
        Sort by
        <select value={sortOrder} onChange={(event) => onSortOrderChange(event.target.value)}>
          {SORT_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/**
 * ClassLinkBar - "Showing CY300 decks" with a button to copy the class link,
 * so an instructor or classmate can post it for the whole class.
 * @param {Object} props
 * @param {string} props.course - The picked class.
 * @returns The class link bar.
 */
function ClassLinkBar({ course }) {
  // A message after clicking the button, e.g. "Link copied!"
  const [copyMessage, setCopyMessage] = useState("");
  const classLink = makeClassLink(course);

  /** Copy the class link to the clipboard. */
  function copyClassLink() {
    copyTextToClipboard(classLink)
      .then(() => setCopyMessage("Link copied! Paste it in an email, Teams, or a class chat."))
      // Some browsers block the clipboard; then show the link so it can be copied by hand.
      .catch(() => setCopyMessage("Couldn't copy automatically. Copy this link: " + classLink));
  }

  return (
    <div className="class-link-bar">
      <span>
        Showing <strong>{course}</strong> decks
      </span>
      <button type="button" className="button secondary" onClick={copyClassLink}>
        🔗 Copy class link
      </button>
      {copyMessage !== "" && <span className="muted small class-link-message" aria-live="polite">{copyMessage}</span>}
    </div>
  );
}

/**
 * DeckList - shows the decks as a grid of clickable deck tiles.
 * @param {Object} props
 * @param {Array|null} props.decks - The deck summaries to show, or null while loading.
 * @returns The grid of decks, or a loading / "no results" message.
 */
function DeckList({ decks }) {
  if (decks === null) {
    return <p className="muted">Loading...</p>;
  }

  if (decks.length === 0) {
    return <p className="muted">No decks found. Try a different search or class, or make a new deck.</p>;
  }

  return (
    <div className="deck-grid">
      {decks.map((deck) => (
        <Link key={deck.id} to={"/quizlet/" + deck.id} className="card deck-tile">
          <div className="chips">
            <span className="chip">{deck.course}</span>
            {/* Only show the instructor chip if the deck has an instructor. */}
            {deck.instructor !== "" && <span className="chip">{deck.instructor}</span>}
          </div>
          <h3>{deck.title}</h3>
          <p className="muted small">{deck.description}</p>
          <p className="muted small"><CardCount deck={deck} /></p>
        </Link>
      ))}
    </div>
  );
}

export default QuizletHome;
