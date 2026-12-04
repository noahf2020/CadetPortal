/**
 * DeckEditor.jsx
 *
 * The form for making a new deck (URL "/quizlet/new") or editing one
 * (URL "/quizlet/:deckId/edit").
 *   - New deck:  sends POST /api/decks. The cadet picks an edit code.
 *   - Copy deck: a new deck that starts filled in with another deck's details.
 *                The deck page's "Make a copy" button opens "/quizlet/new"
 *                and passes the deck along as { copyFrom: deck }.
 *   - Edit deck: loads GET /api/decks/:deckId, then sends PUT (save) or
 *                DELETE (delete). The cadet must type the deck's edit code.
 *
 * The page has three sections (deck details, cards, edit code) and a save bar
 * that stays at the bottom of the screen. Each card is a CardEditorRow, and
 * the "Import cards" panel is CardImport.
 */

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { fetchJson } from "../api.js";
import { forgetRecentDeck, saveReviewSchedule } from "../studyHelpers.js";
import CardEditorRow from "./CardEditorRow.jsx";
import CardImport from "./CardImport.jsx";

// The shortest edit code the server accepts (MIN_EDIT_CODE_LENGTH in server/decks.py).
const MIN_EDIT_CODE_LENGTH = 8;

/**
 * makeBlankCard - creates an empty card for a new row in the form.
 * @returns {Object} A card with an empty term and definition.
 */
function makeBlankCard() {
  return { term: "", definition: "" };
}

/**
 * isBlankCard - checks if a card has no term and no definition.
 * @param {Object} card - The card to check.
 * @returns {boolean} True if both fields are empty.
 */
function isBlankCard(card) {
  return card.term.trim() === "" && card.definition.trim() === "";
}

/**
 * isIncompleteCard - checks if a card has only one side filled in.
 * The server rejects these, so the editor points them out.
 * @param {Object} card - The card to check.
 * @returns {boolean} True if exactly one of term / definition is empty.
 */
function isIncompleteCard(card) {
  const hasTerm = card.term.trim() !== "";
  const hasDefinition = card.definition.trim() !== "";
  return hasTerm !== hasDefinition;
}

/**
 * makeFormSnapshot - turns the form's contents into one piece of text.
 * Comparing two snapshots is an easy way to tell if anything changed.
 * @param {Object} form - { title, course, instructor, description, cards }
 * @returns {string} The form as JSON text.
 */
function makeFormSnapshot(form) {
  return JSON.stringify(form);
}

/**
 * DeckEditor - the create / edit deck page.
 * @returns The deck form page.
 */
function DeckEditor() {
  // The deck id from the URL. It is undefined on the "new deck" page.
  const { deckId } = useParams();
  const isEditing = deckId !== undefined;
  // navigate("/some/url") sends the cadet to another page.
  const navigate = useNavigate();
  // The deck to copy, if the cadet clicked "Make a copy" on a deck page.
  // location.state is whatever the link passed along (null if nothing).
  const location = useLocation();
  let copyFrom = null;
  if (!isEditing && location.state && location.state.copyFrom) {
    copyFrom = location.state.copyFrom;
  }

  // What the form starts with: a copy of another deck, or an empty deck.
  let startingForm = { title: "", course: "", instructor: "", description: "", cards: [makeBlankCard(), makeBlankCard()] };
  if (copyFrom) {
    startingForm = {
      title: "Copy of " + copyFrom.title,
      course: copyFrom.course,
      instructor: copyFrom.instructor,
      description: copyFrom.description,
      cards: copyFrom.cards,
    };
  }

  // One piece of state for each form field.
  const [title, setTitle] = useState(startingForm.title);
  const [course, setCourse] = useState(startingForm.course);
  const [instructor, setInstructor] = useState(startingForm.instructor);
  const [description, setDescription] = useState(startingForm.description);
  const [cards, setCards] = useState(startingForm.cards);
  const [editCode, setEditCode] = useState("");
  // The form as it was last loaded, used to spot unsaved changes.
  const [savedSnapshot, setSavedSnapshot] = useState(makeFormSnapshot(startingForm));
  // A message if saving or loading fails, e.g. "Title is required."
  const [errorMessage, setErrorMessage] = useState("");
  // true while a save or delete is being sent, so the buttons can't be double-clicked.
  const [isSaving, setIsSaving] = useState(false);
  // true after the cadet first clicks Save, so incomplete cards are highlighted
  // only then (not while they are still typing).
  const [triedToSave, setTriedToSave] = useState(false);
  // true when the "Import cards" panel is open.
  const [showingImport, setShowingImport] = useState(false);
  // A message saying how the last import went, e.g. "Added 12 card(s)."
  const [importMessage, setImportMessage] = useState("");
  // The index of the card whose term box should get the cursor next, or null.
  const [cardToFocus, setCardToFocus] = useState(null);

  // Is the form different from when it was loaded?
  const currentSnapshot = makeFormSnapshot({ title, course, instructor, description, cards });
  const hasUnsavedChanges = currentSnapshot !== savedSnapshot;

  // When editing, load the deck once and fill in the form with its details.
  useEffect(() => {
    if (!isEditing) {
      return;
    }
    fetchJson("/api/decks/" + deckId)
      .then((deck) => {
        setTitle(deck.title);
        setCourse(deck.course);
        setInstructor(deck.instructor);
        setDescription(deck.description);
        setCards(deck.cards);
        setSavedSnapshot(makeFormSnapshot({
          title: deck.title,
          course: deck.course,
          instructor: deck.instructor,
          description: deck.description,
          cards: deck.cards,
        }));
      })
      .catch((error) => setErrorMessage("Couldn't load this deck. " + error.message + " Reload the page to try again."));
  }, [deckId, isEditing]);

  // While there are unsaved changes, ask the browser to warn the cadet if they
  // close the tab, reload, or type a new address. (The browser shows its own message.)
  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }
    /** Tell the browser to show its "Leave site?" warning. */
    function warnBeforeLeaving(event) {
      event.preventDefault();
      event.returnValue = ""; // older browsers need this line too
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    // React runs this "cleanup" when the changes are saved or the page closes.
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges]);

  // After a card is added, put the cursor in its term box.
  // This has to wait until React has drawn the new card, which is why it's an effect.
  useEffect(() => {
    if (cardToFocus === null) {
      return;
    }
    const termBox = document.getElementById("card-term-" + cardToFocus);
    if (termBox !== null) {
      termBox.focus();
    }
    setCardToFocus(null);
  }, [cardToFocus]);

  /**
   * Change the term or the definition of one card.
   * @param {number} index - Which card to change.
   * @param {string} field - Either "term" or "definition".
   * @param {string} value - The new text.
   */
  function updateCard(index, field, value) {
    const updatedCards = [...cards]; // copy, because React state must not be changed directly
    updatedCards[index] = { ...updatedCards[index], [field]: value };
    setCards(updatedCards);
  }

  /** Add an empty card to the end and put the cursor in it. */
  function addCard() {
    setCards([...cards, makeBlankCard()]);
    setCardToFocus(cards.length); // the new card's index
  }

  /**
   * Remove one card. If it was the last card, an empty one takes its place,
   * so there is always somewhere to type.
   * @param {number} index - Which card to remove.
   */
  function removeCard(index) {
    const remainingCards = [];
    for (let i = 0; i < cards.length; i++) {
      if (i !== index) {
        remainingCards.push(cards[i]);
      }
    }
    if (remainingCards.length === 0) {
      remainingCards.push(makeBlankCard());
    }
    setCards(remainingCards);
  }

  /**
   * Move a card one place up or down by swapping it with its neighbor.
   * @param {number} index - Which card to move.
   * @param {number} direction - -1 to move up, +1 to move down.
   */
  function moveCard(index, direction) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= cards.length) {
      return;
    }
    const reorderedCards = [...cards];
    reorderedCards[index] = cards[newIndex];
    reorderedCards[newIndex] = cards[index];
    setCards(reorderedCards);
  }

  /** Swap the term and definition on every card (handy if an import came in backwards). */
  function swapAllCards() {
    const swappedCards = [];
    for (const card of cards) {
      swappedCards.push({ term: card.definition, definition: card.term });
    }
    setCards(swappedCards);
  }

  /**
   * Pressing Tab in the LAST card's definition adds a new card, so a cadet
   * can type a whole deck without touching the mouse.
   * @param {KeyboardEvent} event - The key press.
   * @param {number} index - Which card's definition box it happened in.
   */
  function handleDefinitionKeyDown(event, index) {
    const isLastCard = index === cards.length - 1;
    if (event.key === "Tab" && !event.shiftKey && isLastCard) {
      event.preventDefault(); // stop the cursor jumping to the next box on the page
      addCard();
    }
  }

  /**
   * Add imported cards (from the Import panel) to the end of the deck.
   * Empty cards are dropped first so the imported cards don't sit below blank ones.
   * @param {Array} importedCards - The good cards, each { term, definition }.
   * @param {number} skippedLineCount - How many lines had problems and were left out.
   */
  function addImportedCards(importedCards, skippedLineCount) {
    const filledCards = [];
    for (const card of cards) {
      if (!isBlankCard(card)) {
        filledCards.push(card);
      }
    }
    setCards([...filledCards, ...importedCards]);

    let message = "Added " + importedCards.length + " card(s).";
    if (skippedLineCount > 0) {
      message = message + " Left out " + skippedLineCount + " line(s) with problems.";
    }
    setImportMessage(message);
    setShowingImport(false);
  }

  /**
   * Find the number of the first card that has only one side filled in.
   * @returns {number} The card's index, or -1 if every card is fine.
   */
  function findFirstIncompleteCard() {
    for (let i = 0; i < cards.length; i++) {
      if (isIncompleteCard(cards[i])) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Send the form to the server. On success, go to the deck's page.
   * Incomplete cards are caught here first, so the cadet is taken straight to them.
   * @param {Event} event - The form's submit event.
   */
  function saveDeck(event) {
    // Stop the browser from reloading the page, which forms do by default.
    event.preventDefault();
    setTriedToSave(true);

    const incompleteIndex = findFirstIncompleteCard();
    if (incompleteIndex !== -1) {
      setErrorMessage("Card " + (incompleteIndex + 1) + " needs both a term and a definition.");
      setCardToFocus(incompleteIndex);
      return;
    }

    const deckData = {
      title: title,
      course: course,
      instructor: instructor,
      description: description,
      cards: cards,
      edit_code: editCode,
    };

    // New decks are created with POST. Existing decks are replaced with PUT.
    const url = isEditing ? "/api/decks/" + deckId : "/api/decks";
    const method = isEditing ? "PUT" : "POST";

    setIsSaving(true);
    setErrorMessage("");
    fetchJson(url, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(deckData),
    })
      .then((data) => navigate("/quizlet/" + data.id))
      // e.g. "Title is required." or "Couldn't reach the server..."
      // The form keeps everything the cadet typed, so they can fix it and try again.
      .catch((error) => {
        setErrorMessage("Couldn't save the deck. " + error.message);
        setIsSaving(false);
      });
  }

  /** Delete the deck (after asking the cadet to confirm), then go back to the deck list. */
  function deleteDeck() {
    if (!window.confirm("Delete this deck for everyone? This cannot be undone.")) {
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    fetchJson("/api/decks/" + deckId, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ edit_code: editCode }),
    })
      .then(() => {
        forgetRecentDeck(deckId); // so "Recently studied" doesn't link to a deleted deck
        saveReviewSchedule(deckId, {}); // an empty schedule is removed, so its cards stop counting as "due"
        navigate("/quizlet");
      })
      .catch((error) => {
        setErrorMessage("Couldn't delete the deck. " + error.message);
        setIsSaving(false);
      });
  }

  /**
   * Ask before leaving with the Cancel link if there are unsaved changes.
   * @param {Event} event - The link's click event.
   */
  function confirmCancel(event) {
    if (hasUnsavedChanges && !window.confirm("Leave without saving? Your changes will be lost.")) {
      event.preventDefault(); // stay on the page
    }
  }

  // Where "Cancel" goes: back to the deck, or back to the deck list.
  const cancelUrl = isEditing ? "/quizlet/" + deckId : "/quizlet";

  // Count the cards for the save bar.
  let filledCardCount = 0;
  let incompleteCardCount = 0;
  for (const card of cards) {
    if (!isBlankCard(card)) {
      filledCardCount = filledCardCount + 1;
    }
    if (isIncompleteCard(card)) {
      incompleteCardCount = incompleteCardCount + 1;
    }
  }

  return (
    <main className="page deck-editor-page">
      <Link to={cancelUrl} className="back-link" onClick={confirmCancel}>← Cancel</Link>
      <h1 className="page-title">{isEditing ? "Edit deck" : "Create a new deck"}</h1>
      <p className="muted">
        {copyFrom
          ? 'Copying "' + copyFrom.title + '". Change anything you like, then pick your own edit code.'
          : "Add a title and some cards. Anyone can study your deck once it's saved."}
      </p>

      <form className="deck-form" onSubmit={saveDeck}>
        {/* ---------- Section 1: deck details ---------- */}
        <section className="card form-section">
          <h2 className="form-section-title">Deck details</h2>
          <label>
            Title
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Military Ranks"
              required
            />
          </label>

          <div className="form-row">
            <label>
              Class
              <input
                value={course}
                onChange={(event) => setCourse(event.target.value)}
                placeholder="e.g. CY300"
                required
              />
            </label>
            <label>
              <span>Instructor <span className="optional-tag">optional</span></span>
              <input value={instructor} onChange={(event) => setInstructor(event.target.value)} placeholder="e.g. MAJ Jones" />
            </label>
          </div>

          <label>
            <span>Description <span className="optional-tag">optional</span></span>
            <textarea
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What does this deck cover? Which WPR is it for?"
            />
          </label>
        </section>

        {/* ---------- Section 2: cards ---------- */}
        <section className="form-section-plain">
          <div className="cards-header">
            <h2 className="form-section-title">Cards <span className="muted">({filledCardCount})</span></h2>
            <div className="cards-header-buttons">
              <button
                type="button"
                className={showingImport ? "button secondary active-toggle" : "button secondary"}
                onClick={() => setShowingImport(!showingImport)}
                aria-expanded={showingImport}
              >
                {showingImport ? "Close import" : "⇪ Import cards"}
              </button>
              <button type="button" className="button secondary" onClick={swapAllCards} title="Swap the term and definition on every card">
                ⇄ Swap terms &amp; definitions
              </button>
            </div>
          </div>

          {showingImport && <CardImport onAddCards={addImportedCards} />}
          {/* aria-live makes screen readers announce the message when it changes. */}
          {importMessage !== "" && <p className="small import-result" aria-live="polite">{importMessage}</p>}

          <div className="card-editor-list">
            {cards.map((card, index) => (
              <CardEditorRow
                key={index}
                card={card}
                index={index}
                cardCount={cards.length}
                isIncomplete={triedToSave && isIncompleteCard(card)}
                onChange={(field, value) => updateCard(index, field, value)}
                onMove={(direction) => moveCard(index, direction)}
                onRemove={() => removeCard(index)}
                onDefinitionKeyDown={(event) => handleDefinitionKeyDown(event, index)}
              />
            ))}
          </div>

          <button type="button" className="add-card-button" onClick={addCard}>
            + Add card
          </button>
          <p className="muted small center-text">
            Tip: press <kbd>Tab</kbd> in the last definition to add another card.
          </p>
        </section>

        {/* ---------- Section 3: edit code ---------- */}
        <section className="card form-section">
          <h2 className="form-section-title">Edit code</h2>
          <label>
            {isEditing ? "Enter this deck's edit code" : "Pick an edit code"}
            <input
              type="password"
              value={editCode}
              onChange={(event) => setEditCode(event.target.value)}
              placeholder={isEditing ? "The code chosen when this deck was made" : "At least " + MIN_EDIT_CODE_LENGTH + " characters"}
              minLength={isEditing ? undefined : MIN_EDIT_CODE_LENGTH}
              required
            />
          </label>
          <p className="muted small">
            {isEditing
              ? "You need the deck's edit code to save changes or delete it."
              : "There are no accounts, so this code is how you prove the deck is yours. Write it down: you'll need it to edit or delete the deck later."}
          </p>
        </section>

        {/* ---------- Save bar: stays stuck to the bottom of the screen ---------- */}
        <div className="save-bar">
          <div className="save-bar-status">
            <span className="save-bar-count">
              {filledCardCount} {filledCardCount === 1 ? "card" : "cards"}
              {incompleteCardCount > 0 && (
                <span className="warning-text"> · {incompleteCardCount} incomplete</span>
              )}
              {hasUnsavedChanges && <span className="muted"> · unsaved changes</span>}
            </span>
            {errorMessage !== "" && <p className="error-message" role="alert">{errorMessage}</p>}
          </div>
          <div className="save-bar-buttons">
            {isEditing && (
              <button type="button" className="button danger" onClick={deleteDeck} disabled={isSaving}>
                Delete
              </button>
            )}
            <button type="submit" className="button" disabled={isSaving}>
              {getSaveButtonText(isSaving, isEditing)}
            </button>
          </div>
        </div>
      </form>
    </main>
  );
}

/**
 * getSaveButtonText - the words on the save button.
 * @param {boolean} isSaving - true while the save is being sent.
 * @param {boolean} isEditing - true when editing an existing deck.
 * @returns {string} e.g. "Saving..." or "Create deck".
 */
function getSaveButtonText(isSaving, isEditing) {
  if (isSaving) {
    return "Saving...";
  }
  if (isEditing) {
    return "Save changes";
  }
  return "Create deck";
}

export default DeckEditor;
