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
 *     and how many times cadets have studied it,
 *   - pick several decks (or a whole class) and study them together ("exam prep"),
 *   - open a deck, or make a new one.
 * The data comes from GET /api/decks?search=...
 * Filtering by class and sorting happen here in the browser, on the search results.
 */

import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { fetchJson } from "../api.js";
import { SEARCH_DELAY_MS, startDeckSearch } from "../deckSearch.js";
import {
  clearRecentDecks,
  copyTextToClipboard,
  countKnownCards,
  formatStudyCount,
  loadRecentDecks,
} from "../studyHelpers.js";
import { MAX_COMBINED_DECKS, makeStudyLink } from "../comboStudy.js";
import "../study.css";

// The sort choices in the "Sort by" dropdown.
const SORT_OPTIONS = [
  { id: "newest", label: "Newest" },
  { id: "title", label: "Title (A–Z)" },
  { id: "cards", label: "Most cards" },
  { id: "studied", label: "Most studied" },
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
  if (sortOrder === "studied") {
    return second.study_count - first.study_count;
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
 * "Got it" in this browser, plus "Studied 5 times" if the server sent a study count.
 * @param {Object} props
 * @param {Object} props.deck - A deck summary ({ id, card_count, study_count, ... }).
 * @returns The card count text.
 */
function CardCount({ deck }) {
  const knownCount = countKnownCards(deck.id, deck.card_count);
  // Recent decks saved in the browser have no study_count, so check it's there.
  const hasStudies = deck.study_count !== undefined && deck.study_count > 0;
  return (
    <span className="muted small">
      {deck.card_count} cards
      {knownCount > 0 && <span className="known-count"> · ✓ {knownCount} known</span>}
      {hasStudies && <span> · {formatStudyCount(deck.study_count)}</span>}
    </span>
  );
}

/**
 * getDeckIds - the ids of a list of decks.
 * @param {Array} decks - Deck summaries.
 * @returns {Array} Their ids.
 */
function getDeckIds(decks) {
  const deckIds = [];
  for (const deck of decks) {
    deckIds.push(deck.id);
  }
  return deckIds;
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
  // true while the cadet is picking decks to study together.
  const [isSelecting, setIsSelecting] = useState(false);
  // The picked decks' summaries (kept even if a new search hides them).
  const [selectedDecks, setSelectedDecks] = useState([]);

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

  /**
   * Add a deck to the picked decks, or take it out if it's already picked.
   * @param {Object} deck - The deck summary that was clicked.
   */
  function toggleSelectedDeck(deck) {
    const keptDecks = [];
    let wasSelected = false;
    for (const selectedDeck of selectedDecks) {
      if (selectedDeck.id === deck.id) {
        wasSelected = true;
      } else {
        keptDecks.push(selectedDeck);
      }
    }
    if (!wasSelected && keptDecks.length < MAX_COMBINED_DECKS) {
      keptDecks.push(deck);
    }
    setSelectedDecks(keptDecks);
  }

  /** Stop picking decks and forget the picks. */
  function stopSelecting() {
    setIsSelecting(false);
    setSelectedDecks([]);
  }

  /** Empty the "Recently studied" list. */
  function clearRecent() {
    clearRecentDecks();
    setRecentDecks([]);
  }

  // The recent list is only shown before the cadet starts searching, to keep results clear.
  const showRecent = searchText === "" && recentDecks.length > 0;
  // The decks to show, after the class filter and sorting (null while loading).
  const shownDecks = decks === null ? null : filterAndSortDecks(decks, selectedCourse, sortOrder);

  return (
    <main className="page">
      <div className="quizlet-header">
        <div>
          <h1 className="page-title">Study Decks</h1>
          <p className="muted">Flashcards for your classes, made by cadets.</p>
        </div>
        <div className="deck-actions">
          {/* Exam prep: pick several decks and study them as one set. */}
          <button
            type="button"
            className="button secondary"
            onClick={isSelecting ? stopSelecting : () => setIsSelecting(true)}
            aria-pressed={isSelecting}
          >
            {isSelecting ? "Cancel exam prep" : "📚 Exam prep: study decks together"}
          </button>
          <Link to="/quizlet/new" className="button">
            + New deck
          </Link>
        </div>
      </div>

      {isSelecting && (
        <p className="muted select-hint">
          Click the decks to study together (up to {MAX_COMBINED_DECKS}), then press <strong>Study together</strong>.
        </p>
      )}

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
      {selectedCourse !== "" && shownDecks !== null && (
        <ClassLinkBar key={selectedCourse} course={selectedCourse} classDecks={shownDecks} />
      )}

      {/* While there is an error and no decks were ever loaded, don't show "Loading..." forever. */}
      {!(errorMessage !== "" && decks === null) && (
        <DeckList
          decks={shownDecks}
          isSelecting={isSelecting}
          selectedDecks={selectedDecks}
          onToggleDeck={toggleSelectedDeck}
        />
      )}

      {isSelecting && <SelectionBar selectedDecks={selectedDecks} onCancel={stopSelecting} />}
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
 * so an instructor or classmate can post it for the whole class, and a
 * button to study all of the class's decks together.
 * @param {Object} props
 * @param {string} props.course - The picked class.
 * @param {Array} props.classDecks - The class's decks shown on the page, in order.
 * @returns The class link bar.
 */
function ClassLinkBar({ course, classDecks }) {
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
      {/* Studying a whole class only makes sense with 2 or more decks. */}
      {classDecks.length > 1 && (
        <Link to={makeStudyLink(getDeckIds(classDecks.slice(0, MAX_COMBINED_DECKS)))} className="button">
          📚 Study {Math.min(classDecks.length, MAX_COMBINED_DECKS)} {course} decks together
        </Link>
      )}
      {copyMessage !== "" && <span className="muted small class-link-message" aria-live="polite">{copyMessage}</span>}
    </div>
  );
}

/**
 * DeckList - shows the decks as a grid of clickable deck tiles.
 * Normally a tile opens its deck. While picking decks for exam prep, a tile
 * is a button that picks or un-picks the deck instead.
 * @param {Object} props
 * @param {Array|null} props.decks - The deck summaries to show, or null while loading.
 * @param {boolean} props.isSelecting - true while picking decks.
 * @param {Array} props.selectedDecks - The picked decks.
 * @param {Function} props.onToggleDeck - Called with a deck to pick or un-pick it.
 * @returns The grid of decks, or a loading / "no results" message.
 */
function DeckList({ decks, isSelecting, selectedDecks, onToggleDeck }) {
  if (decks === null) {
    return <p className="muted">Loading...</p>;
  }

  if (decks.length === 0) {
    return <p className="muted">No decks found. Try a different search or class, or make a new deck.</p>;
  }

  const selectedIds = getDeckIds(selectedDecks);
  const isFull = selectedDecks.length >= MAX_COMBINED_DECKS;

  return (
    <div className="deck-grid">
      {decks.map((deck) => {
        // The inside of the tile is the same either way.
        const tileContent = (
          <>
            <div className="chips">
              <span className="chip">{deck.course}</span>
              {/* Only show the instructor chip if the deck has an instructor. */}
              {deck.instructor !== "" && <span className="chip">{deck.instructor}</span>}
            </div>
            <h3>{deck.title}</h3>
            <p className="muted small">{deck.description}</p>
            <p className="muted small"><CardCount deck={deck} /></p>
          </>
        );

        if (!isSelecting) {
          return (
            <Link key={deck.id} to={"/quizlet/" + deck.id} className="card deck-tile">
              {tileContent}
            </Link>
          );
        }

        const isSelected = selectedIds.includes(deck.id);
        return (
          <button
            key={deck.id}
            type="button"
            className={isSelected ? "card deck-tile selectable selected" : "card deck-tile selectable"}
            aria-pressed={isSelected}
            // Once the limit is reached, only picked decks can be clicked (to un-pick them).
            disabled={isFull && !isSelected}
            onClick={() => onToggleDeck(deck)}
          >
            <span className="select-check" aria-hidden="true">{isSelected ? "✓" : ""}</span>
            {tileContent}
          </button>
        );
      })}
    </div>
  );
}

/**
 * SelectionBar - a bar stuck to the bottom of the screen while picking decks:
 * how many decks and cards are picked, and a button to study them together.
 * @param {Object} props
 * @param {Array} props.selectedDecks - The picked deck summaries.
 * @param {Function} props.onCancel - Stops picking.
 * @returns The bar.
 */
function SelectionBar({ selectedDecks, onCancel }) {
  let cardCount = 0;
  for (const deck of selectedDecks) {
    cardCount = cardCount + deck.card_count;
  }
  const deckWord = selectedDecks.length === 1 ? "deck" : "decks";

  return (
    <div className="selection-bar" role="region" aria-label="Picked decks">
      {/* role="status" announces the new count to screen readers as decks are picked. */}
      <span role="status">
        <strong>{selectedDecks.length}</strong> {deckWord} picked · {cardCount} cards
      </span>
      <div className="selection-bar-buttons">
        <button type="button" className="button secondary" onClick={onCancel}>
          Cancel
        </button>
        {selectedDecks.length === 0 ? (
          <button type="button" className="button" disabled>
            Study together
          </button>
        ) : (
          <Link to={makeStudyLink(getDeckIds(selectedDecks))} className="button">
            Study together →
          </Link>
        )}
      </div>
    </div>
  );
}

export default QuizletHome;
