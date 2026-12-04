/**
 * DeckView.jsx
 *
 * The page for studying decks. It handles two addresses:
 *   /quizlet/:deckId              -> one deck
 *   /quizlet/study?decks=3,7,12   -> several decks together ("exam prep"),
 *                                    studied as one big set of cards
 * Either one can end in "?filter=due" (or "&filter=due") to start on the
 * cards due for review.
 *
 * It shows:
 *   - the deck's details (one deck: edit, copy, export, and link buttons;
 *     several decks: a link to each deck),
 *   - how many cards the cadet has marked "Got it" (a progress bar), and how many are due for review,
 *   - the study modes (see StudyArea.jsx).
 *
 * The decks come from GET /api/decks/:deckId (once per deck).
 * Stars, "Got it" progress, and review dates are saved in this browser, per
 * deck (see studyHelpers.js and reviewSchedule.js), so studying decks together
 * updates each deck's own progress.
 */

import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import StudyArea from "./StudyArea.jsx";
import {
  addOrRemoveKey,
  copyTextToClipboard,
  downloadTextFile,
  formatStudyCount,
  keepKeysInDeck,
  loadKnownCards,
  loadReviewSchedule,
  loadStarredCards,
  makeCardKey,
  makeDeckText,
  rememberRecentDeck,
  saveKnownCards,
  saveReviewSchedule,
  saveStarredCards,
  shouldCountStudyToday,
} from "../studyHelpers.js";
import { keepScheduleInDeck, listDueKeys, scheduleAnswer, todayText } from "../reviewSchedule.js";
import { makeStudyLink, readDeckIds } from "../comboStudy.js";
import { fetchJson } from "../api.js";
import "../study.css";

/**
 * loadSavedStudyData - reads a deck's stars, "Got it" marks, and review dates
 * from this browser. Anything saved for cards that were since edited or
 * deleted is dropped, and the tidied data is saved back.
 * @param {Object} deck - The full deck, { id, cards, ... }.
 * @returns {Object} { starred: [card keys], known: [card keys], review: { card key: { step, due } } }
 */
function loadSavedStudyData(deck) {
  const cardKeys = [];
  for (const card of deck.cards) {
    cardKeys.push(makeCardKey(card));
  }
  const starred = keepKeysInDeck(loadStarredCards(deck.id), deck.cards);
  const known = keepKeysInDeck(loadKnownCards(deck.id), deck.cards);
  const review = keepScheduleInDeck(loadReviewSchedule(deck.id), cardKeys);
  saveStarredCards(deck.id, starred);
  saveKnownCards(deck.id, known);
  saveReviewSchedule(deck.id, review);
  return { starred: starred, known: known, review: review };
}

/**
 * countStudy - adds one to a deck's "Studied N times" count on the server,
 * at most once a day from this browser.
 * @param {number} deckId - The deck's id.
 */
function countStudy(deckId) {
  if (!shouldCountStudyToday(deckId, todayText())) {
    return;
  }
  fetchJson("/api/decks/" + deckId + "/study", { method: "POST" }).catch(() => {
    // The count is only for the "Most studied" sort. If it fails, studying
    // still works, so the cadet doesn't need to see an error.
  });
}

/**
 * makeStudyKey - a key for one card that is unique across several decks
 * (two decks could have the same card).
 * @param {number} deckId - The card's deck.
 * @param {string} cardKey - The card's key within its deck (from makeCardKey).
 * @returns {string} e.g. '3|["SPC","Specialist"]'
 */
function makeStudyKey(deckId, cardKey) {
  return deckId + "|" + cardKey;
}

/**
 * DeckView - loads one or more decks from the server and shows them for studying.
 * @returns The deck page.
 */
function DeckView() {
  // One deck: its id from the address, e.g. "2" for /quizlet/2.
  // Several decks: deckId is undefined and the ids are in "?decks=...".
  const { deckId } = useParams();
  const [searchParams] = useSearchParams();
  let deckIds = [];
  if (deckId !== undefined) {
    deckIds = [deckId];
  } else {
    deckIds = readDeckIds(searchParams.get("decks"));
  }
  const isCombined = deckId === undefined;
  // The ids as one piece of text, so the effect below can tell when they change.
  const deckIdsText = deckIds.join(",");
  // "?filter=due" (from the home page's "Review now") starts on the due cards.
  const initialFilter = searchParams.get("filter") === "due" ? "due" : "all";

  // The loaded decks. It is null until the server responds.
  const [decks, setDecks] = useState(null);
  // How many of the requested decks couldn't be loaded (for example, deleted ones).
  const [missingCount, setMissingCount] = useState(0);
  // An error message if no deck could be loaded.
  const [errorMessage, setErrorMessage] = useState("");
  // Each deck's saved stars, marks, and review dates: { deckId: { starred, known, review } }.
  const [studyData, setStudyData] = useState({});
  // A message after clicking "Copy link", e.g. "Link copied!"
  const [copyMessage, setCopyMessage] = useState("");

  // Load the decks when the page appears (or the ids in the address change).
  useEffect(() => {
    const idsToLoad = deckIdsText === "" ? [] : deckIdsText.split(",");
    if (idsToLoad.length === 0) {
      setErrorMessage("No decks were picked. Go back to Study Decks and pick the decks to study together.");
      return;
    }

    // If the address changes before the answers arrive, ignore the old answers.
    let isCurrentLoad = true;
    setDecks(null);
    setErrorMessage("");

    // Ask for every deck at once. A deck that fails gives { failed, message }
    // instead of stopping the others.
    const requests = [];
    for (const id of idsToLoad) {
      const request = fetchJson("/api/decks/" + id).catch((error) => {
        // A deleted deck's review dates would keep counting as "due" on the
        // home page, so forget them. ("Deck not found." is the server's 404 message.)
        if (error.message === "Deck not found.") {
          saveReviewSchedule(id, {});
        }
        return { failed: true, message: error.message };
      });
      requests.push(request);
    }

    Promise.all(requests).then((results) => {
      if (!isCurrentLoad) {
        return;
      }
      const loadedDecks = [];
      let firstErrorMessage = "";
      for (const result of results) {
        if (result.failed) {
          if (firstErrorMessage === "") {
            firstErrorMessage = result.message; // show the first problem
          }
        } else {
          loadedDecks.push(result);
        }
      }

      if (loadedDecks.length === 0) {
        // e.g. "Deck not found." (404) or "Couldn't reach the server..."
        const what = idsToLoad.length === 1 ? "this deck" : "these decks";
        setErrorMessage("Couldn't load " + what + ". " + firstErrorMessage);
        return;
      }

      const savedData = {};
      for (const deck of loadedDecks) {
        savedData[deck.id] = loadSavedStudyData(deck);
        countStudy(deck.id);
      }
      // Only a single deck goes in "Recently studied", so exam prep doesn't fill the list.
      if (loadedDecks.length === 1 && idsToLoad.length === 1) {
        rememberRecentDeck(loadedDecks[0]);
      }
      setStudyData(savedData);
      setMissingCount(idsToLoad.length - loadedDecks.length);
      setDecks(loadedDecks);
    });

    return () => {
      isCurrentLoad = false;
    };
  }, [deckIdsText]);

  if (errorMessage !== "") {
    return (
      <main className="page">
        <Link to="/quizlet" className="back-link">← All decks</Link>
        <p className="error-message" role="alert">{errorMessage}</p>
      </main>
    );
  }

  if (decks === null) {
    return (
      <main className="page">
        <p className="muted">Loading...</p>
      </main>
    );
  }

  // Put every deck's cards in one list, each with its deck id and a unique
  // studyKey, and collect the starred, known, and due ones.
  const today = todayText();
  const allCards = [];
  const starredKeys = [];
  const knownKeys = [];
  const dueKeys = [];
  for (const deck of decks) {
    const deckData = studyData[deck.id];
    const deckDueKeys = listDueKeys(deckData.review, today);
    for (const card of deck.cards) {
      const cardKey = makeCardKey(card);
      const studyKey = makeStudyKey(deck.id, cardKey);
      allCards.push({ term: card.term, definition: card.definition, deckId: deck.id, cardKey: cardKey, studyKey: studyKey });
      if (deckData.starred.includes(cardKey)) {
        starredKeys.push(studyKey);
      }
      if (deckData.known.includes(cardKey)) {
        knownKeys.push(studyKey);
      }
      if (deckDueKeys.includes(cardKey)) {
        dueKeys.push(studyKey);
      }
    }
  }

  /**
   * findCard - the card with a given studyKey.
   * @param {string} studyKey - The card's studyKey.
   * @returns {Object} The card, { term, definition, deckId, cardKey, studyKey }.
   */
  function findCard(studyKey) {
    for (const card of allCards) {
      if (card.studyKey === studyKey) {
        return card;
      }
    }
    return null;
  }

  /**
   * changeDeckData - saves new study data for one deck, in the page and in this browser.
   * @param {number} changedDeckId - The deck.
   * @param {Object} newDeckData - Its new { starred, known, review }.
   */
  function changeDeckData(changedDeckId, newDeckData) {
    saveStarredCards(changedDeckId, newDeckData.starred);
    saveKnownCards(changedDeckId, newDeckData.known);
    saveReviewSchedule(changedDeckId, newDeckData.review);
    // A new object (not a changed old one), so React redraws the page.
    setStudyData({ ...studyData, [changedDeckId]: newDeckData });
  }

  /**
   * Star or unstar a card.
   * @param {string} studyKey - The card's studyKey.
   */
  function toggleStar(studyKey) {
    const card = findCard(studyKey);
    const deckData = studyData[card.deckId];
    const isStarred = deckData.starred.includes(card.cardKey);
    const newStarred = addOrRemoveKey(deckData.starred, card.cardKey, !isStarred);
    changeDeckData(card.deckId, { ...deckData, starred: newStarred });
  }

  /**
   * Mark a card "Got it" or "Still learning", and schedule its next review.
   * @param {string} studyKey - The card's studyKey.
   * @param {boolean} gotIt - true for "Got it", false for "Still learning".
   */
  function markCard(studyKey, gotIt) {
    const card = findCard(studyKey);
    const deckData = studyData[card.deckId];
    const newKnown = addOrRemoveKey(deckData.known, card.cardKey, gotIt);
    const newReview = scheduleAnswer(deckData.review, card.cardKey, gotIt, todayText());
    changeDeckData(card.deckId, { ...deckData, known: newKnown, review: newReview });
  }

  /** Forget every "Got it" mark for these decks (review dates are kept). */
  function resetProgress() {
    const newStudyData = {};
    for (const deck of decks) {
      saveKnownCards(deck.id, []);
      newStudyData[deck.id] = { ...studyData[deck.id], known: [] };
    }
    setStudyData(newStudyData);
  }

  /** Copy this page's web address (without the filter), to send to classmates. */
  function copyStudyLink() {
    const loadedIds = [];
    for (const deck of decks) {
      loadedIds.push(deck.id);
    }
    const studyLink = window.location.origin + makeStudyLink(loadedIds);
    copyTextToClipboard(studyLink)
      .then(() => setCopyMessage("Link copied!"))
      // If the browser blocks copying, show the link so it can be copied by hand.
      .catch(() => setCopyMessage("Copy this link: " + studyLink));
  }

  // Numbers for the progress bar.
  const knownCount = knownKeys.length;
  const knownPercent = allCards.length > 0 ? Math.round((knownCount / allCards.length) * 100) : 0;

  // What a printed test and Match's saved best time are named after.
  let testTitle = decks[0].title;
  let testCourse = decks[0].course;
  let matchId = String(decks[0].id);
  if (isCombined) {
    const courses = [];
    const ids = [];
    for (const deck of decks) {
      if (!courses.includes(deck.course)) {
        courses.push(deck.course);
      }
      ids.push(deck.id);
    }
    testTitle = "Exam prep: " + decks.length + " decks";
    testCourse = courses.join(", ");
    matchId = "combo-" + ids.join("-");
  }

  return (
    <main className="page">
      <Link to="/quizlet" className="back-link">← All decks</Link>

      {isCombined ? (
        <CombinedHeader decks={decks} cardCount={allCards.length} missingCount={missingCount} onCopyLink={copyStudyLink} />
      ) : (
        <SingleDeckHeader deck={decks[0]} onCopyLink={copyStudyLink} />
      )}
      {copyMessage !== "" && <p className="muted small copy-message" aria-live="polite">{copyMessage}</p>}

      {/* How much the cadet knows, from their "Got it" marks, and what's due for review. */}
      <div className="deck-progress">
        <div className="deck-progress-text">
          <span>
            You know <strong>{knownCount}</strong> of {allCards.length} cards
            {dueKeys.length > 0 && <span className="due-count"> · 🔁 {dueKeys.length} due for review</span>}
            {knownCount === 0 && <span className="muted"> · mark cards "Got it" in Flashcards</span>}
          </span>
          {knownCount > 0 && (
            <button type="button" className="text-button" onClick={resetProgress}>
              Reset progress
            </button>
          )}
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="Cards you know"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={knownPercent}
        >
          <div className="progress-fill" style={{ width: knownPercent + "%" }} />
        </div>
      </div>

      <StudyArea
        cards={allCards}
        starredKeys={starredKeys}
        knownKeys={knownKeys}
        dueKeys={dueKeys}
        onToggleStar={toggleStar}
        onMarkCard={markCard}
        initialFilter={initialFilter}
        matchId={matchId}
        testTitle={testTitle}
        testCourse={testCourse}
      />
    </main>
  );
}

/**
 * SingleDeckHeader - one deck's title, class, instructor, study count, and
 * buttons to edit, copy, export, or link to it.
 * @param {Object} props
 * @param {Object} props.deck - The full deck.
 * @param {Function} props.onCopyLink - Copies the deck's link.
 * @returns The header.
 */
function SingleDeckHeader({ deck, onCopyLink }) {
  /** Download the deck as a tab-separated .txt file (the same format the editor imports). */
  function exportDeck() {
    // Remove characters that aren't allowed in file names, like / and ?.
    const safeTitle = deck.title.replace(/[\\/:*?"<>|]+/g, "").trim();
    downloadTextFile((safeTitle || "deck") + ".txt", makeDeckText(deck.cards));
  }

  return (
    <div className="quizlet-header">
      <div>
        <h1 className="page-title">{deck.title}</h1>
        <div className="chips">
          {/* The class chip opens every deck for that class. */}
          <Link to={"/quizlet?course=" + encodeURIComponent(deck.course)} className="chip chip-link">
            {deck.course}
          </Link>
          {deck.instructor !== "" && <span className="chip">{deck.instructor}</span>}
          {deck.study_count > 0 && <span className="muted small">{formatStudyCount(deck.study_count)}</span>}
        </div>
        <p className="muted">{deck.description}</p>
      </div>
      <div className="deck-actions">
        <Link to={"/quizlet/" + deck.id + "/edit"} className="button secondary">
          Edit deck
        </Link>
        {/* "state" passes the deck to the new-deck form, which fills itself in with it. */}
        <Link to="/quizlet/new" state={{ copyFrom: deck }} className="button secondary">
          Make a copy
        </Link>
        <button className="button secondary" onClick={exportDeck}>
          Export .txt
        </button>
        <button className="button secondary" onClick={onCopyLink}>
          🔗 Copy link
        </button>
      </div>
    </div>
  );
}

/**
 * CombinedHeader - the header for several decks studied together: how many
 * cards, a link to each deck, and a button to copy the combined link.
 * @param {Object} props
 * @param {Array} props.decks - The loaded decks.
 * @param {number} props.cardCount - How many cards they have together.
 * @param {number} props.missingCount - How many picked decks couldn't be loaded.
 * @param {Function} props.onCopyLink - Copies the combined set's link.
 * @returns The header.
 */
function CombinedHeader({ decks, cardCount, missingCount, onCopyLink }) {
  return (
    <div className="quizlet-header">
      <div>
        <p className="card-label">Exam prep</p>
        <h1 className="page-title">
          {decks.length} decks · {cardCount} cards
        </h1>
        <div className="chips">
          {decks.map((deck) => (
            <Link key={deck.id} to={"/quizlet/" + deck.id} className="chip chip-link">
              {deck.course} · {deck.title}
            </Link>
          ))}
        </div>
        {missingCount > 0 && (
          <p className="muted small">
            {missingCount === 1 ? "1 deck" : missingCount + " decks"} couldn't be loaded (it may have been deleted).
          </p>
        )}
      </div>
      <div className="deck-actions">
        <button className="button secondary" onClick={onCopyLink}>
          🔗 Copy link
        </button>
      </div>
    </div>
  );
}

export default DeckView;
