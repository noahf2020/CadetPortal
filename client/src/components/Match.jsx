/**
 * Match.jsx
 *
 * The Match study mode: a timed game. Terms and definitions are mixed up in
 * a grid of tiles. Click a term and then its definition (or the other way
 * around) to clear them. Clear the whole grid as fast as you can.
 * Your best time for each deck is saved in this browser (localStorage).
 */

import { useEffect, useState } from "react";
import { shuffleCards } from "../studyHelpers.js";

// How many term/definition pairs one game uses.
const PAIRS_PER_GAME = 6;
// How long (in milliseconds) a wrong pair stays red before it resets.
const WRONG_FLASH_MS = 600;

/**
 * makeTiles - picks cards for a game and turns each into two tiles.
 * @param {Array} cards - The deck's cards.
 * @returns {Array} Shuffled tiles, each { id, pairId, text }.
 *   The two tiles from the same card share a pairId.
 */
function makeTiles(cards) {
  const pickedCards = shuffleCards(cards).slice(0, PAIRS_PER_GAME);
  const tiles = [];
  for (let i = 0; i < pickedCards.length; i++) {
    tiles.push({ id: "term-" + i, pairId: i, text: pickedCards[i].term });
    tiles.push({ id: "definition-" + i, pairId: i, text: pickedCards[i].definition });
  }
  return shuffleCards(tiles);
}

/**
 * formatTime - shows milliseconds as seconds with one decimal, like "12.3s".
 * @param {number} milliseconds - The time to show.
 * @returns {string} The formatted time.
 */
function formatTime(milliseconds) {
  return (milliseconds / 1000).toFixed(1) + "s";
}

/**
 * loadBestTime - reads this deck's best Match time from the browser.
 * @param {number} deckId - The deck's id.
 * @returns {number|null} The best time in milliseconds, or null if there isn't one.
 */
function loadBestTime(deckId) {
  try {
    const saved = window.localStorage.getItem("match-best-" + deckId);
    if (saved === null) {
      return null;
    }
    const bestTime = Number(saved);
    // Ignore a saved value that isn't a number (for example, if it was edited by hand).
    if (Number.isNaN(bestTime)) {
      return null;
    }
    return bestTime;
  } catch {
    // localStorage can be blocked (e.g. private browsing). Then there's no best time.
    return null;
  }
}

/**
 * saveBestTime - saves this deck's best Match time in the browser.
 * If the browser blocks saving, the game still works; it just won't remember the time.
 * @param {number} deckId - The deck's id.
 * @param {number} milliseconds - The new best time.
 */
function saveBestTime(deckId, milliseconds) {
  try {
    window.localStorage.setItem("match-best-" + deckId, String(milliseconds));
  } catch {
    // Saving failed (e.g. private browsing). Nothing else to do.
  }
}

/**
 * Match - runs the Match game.
 * @param {Object} props
 * @param {Array} props.cards - The deck's cards, each { term, definition }.
 * @param {number} props.deckId - The deck's id (used to save the best time).
 * @returns The start screen, the game grid, or the finished screen.
 */
function Match({ cards, deckId }) {
  // "ready" (before starting), "playing", or "done".
  const [phase, setPhase] = useState("ready");
  // The tiles in this game.
  const [tiles, setTiles] = useState([]);
  // The id of the tile clicked first (null if none is picked).
  const [selectedTileId, setSelectedTileId] = useState(null);
  // The pairIds that have been matched and cleared.
  const [matchedPairIds, setMatchedPairIds] = useState([]);
  // The two tile ids of a wrong guess, shown in red for a moment.
  const [wrongTileIds, setWrongTileIds] = useState([]);
  // When the game started (from Date.now()), and how long it has been going.
  const [startTime, setStartTime] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  // The fastest finish for this deck, or null.
  const [bestMs, setBestMs] = useState(() => loadBestTime(deckId));
  // true if the last game beat the old best time.
  const [isNewBest, setIsNewBest] = useState(false);

  // While playing, update the timer 10 times a second.
  useEffect(() => {
    if (phase !== "playing") {
      return;
    }
    const timerId = setInterval(() => {
      setElapsedMs(Date.now() - startTime);
    }, 100);
    // Stop the timer when the game ends or the page changes.
    return () => clearInterval(timerId);
  }, [phase, startTime]);

  const pairCount = tiles.length / 2;

  /** Set up a fresh grid and start the clock. */
  function startGame() {
    setTiles(makeTiles(cards));
    setSelectedTileId(null);
    setMatchedPairIds([]);
    setWrongTileIds([]);
    setStartTime(Date.now());
    setElapsedMs(0);
    setIsNewBest(false);
    setPhase("playing");
  }

  /** Stop the clock and save the time if it's a new best. */
  function finishGame() {
    const finalMs = Date.now() - startTime;
    setElapsedMs(finalMs);
    setPhase("done");

    if (bestMs === null || finalMs < bestMs) {
      saveBestTime(deckId, finalMs);
      setBestMs(finalMs);
      setIsNewBest(true);
    }
  }

  /**
   * Handle a click on a tile.
   * @param {Object} tile - The tile that was clicked.
   */
  function clickTile(tile) {
    // Ignore clicks while a wrong pair is flashing red, or on cleared tiles.
    if (wrongTileIds.length > 0 || matchedPairIds.includes(tile.pairId)) {
      return;
    }

    // First tile of a pair: just select it.
    if (selectedTileId === null) {
      setSelectedTileId(tile.id);
      return;
    }

    // Clicking the same tile again unselects it.
    if (selectedTileId === tile.id) {
      setSelectedTileId(null);
      return;
    }

    // Second tile: check whether the two tiles came from the same card.
    let selectedTile = null;
    for (const otherTile of tiles) {
      if (otherTile.id === selectedTileId) {
        selectedTile = otherTile;
      }
    }

    if (selectedTile.pairId === tile.pairId) {
      const newMatchedPairIds = [...matchedPairIds, tile.pairId];
      setMatchedPairIds(newMatchedPairIds);
      setSelectedTileId(null);
      if (newMatchedPairIds.length === pairCount) {
        finishGame();
      }
    } else {
      // Wrong: show both in red, then clear them after a moment.
      setWrongTileIds([selectedTileId, tile.id]);
      setSelectedTileId(null);
      setTimeout(() => setWrongTileIds([]), WRONG_FLASH_MS);
    }
  }

  /**
   * Pick the CSS class for a tile based on whether it is selected, wrong, or cleared.
   * @param {Object} tile - The tile.
   * @returns {string} The class names.
   */
  function tileClassName(tile) {
    if (matchedPairIds.includes(tile.pairId)) {
      return "match-tile matched";
    }
    if (wrongTileIds.includes(tile.id)) {
      return "match-tile wrong";
    }
    if (tile.id === selectedTileId) {
      return "match-tile selected";
    }
    return "match-tile";
  }

  // ----- Before the first game. -----
  if (phase === "ready") {
    return (
      <section className="card study-panel center-text">
        <p className="card-label">Match</p>
        <p className="study-prompt">Match every term with its definition as fast as you can.</p>
        {bestMs !== null && <p className="muted">Your best time: {formatTime(bestMs)}</p>}
        <button className="button" onClick={startGame}>
          Start game
        </button>
      </section>
    );
  }

  // ----- Game finished. -----
  if (phase === "done") {
    return (
      <section className="card study-panel center-text">
        <p className="card-label">{isNewBest ? "New best time!" : "Finished"}</p>
        <p className="study-score">{formatTime(elapsedMs)}</p>
        {!isNewBest && <p className="muted">Your best time: {formatTime(bestMs)}</p>}
        <button className="button" onClick={startGame} autoFocus>
          Play again
        </button>
      </section>
    );
  }

  // ----- Playing. -----
  return (
    <section className="study-panel">
      <div className="study-progress match-header">
        <span className="match-timer">{formatTime(elapsedMs)}</span>
        {/* role="status" makes screen readers announce each new match. */}
        <span className="muted small" role="status">
          {matchedPairIds.length} / {pairCount} matched
        </span>
      </div>
      <div className="match-grid">
        {tiles.map((tile) => (
          <button
            key={tile.id}
            className={tileClassName(tile)}
            aria-pressed={tile.id === selectedTileId}
            onClick={() => clickTile(tile)}
          >
            {tile.text}
            {/* Only screen readers hear this; sighted cadets see the tile fade. */}
            {matchedPairIds.includes(tile.pairId) && <span className="visually-hidden"> (matched)</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

export default Match;
