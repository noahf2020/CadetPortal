/**
 * CardEditorRow.jsx
 *
 * One card in the deck editor (DeckEditor.jsx): a numbered panel with a
 * term box, a definition box, and buttons to move the card up or down or
 * remove it. The text boxes grow taller as the cadet types, so long
 * definitions stay readable.
 */

import { useLayoutEffect, useRef } from "react";
import { MAX_CARD_TEXT_LENGTH } from "./CardImport.jsx";

/**
 * growToFitText - makes a text box exactly as tall as the text inside it.
 * Setting the height to "auto" first lets the box shrink when text is deleted.
 * @param {HTMLTextAreaElement|null} textBox - The text box to resize.
 */
function growToFitText(textBox) {
  if (textBox === null) {
    return;
  }
  textBox.style.height = "auto";
  textBox.style.height = textBox.scrollHeight + "px";
}

/**
 * CardEditorRow - the form fields for one card.
 * @param {Object} props
 * @param {Object} props.card - The card, { term, definition }.
 * @param {number} props.index - The card's position (0 is the first card).
 * @param {number} props.cardCount - How many cards the deck has (to know if this is the last one).
 * @param {boolean} props.isIncomplete - true to highlight the card because one side is empty.
 * @param {Function} props.onChange - Called with ("term" or "definition", newText).
 * @param {Function} props.onMove - Called with -1 (move up) or +1 (move down).
 * @param {Function} props.onRemove - Removes this card.
 * @param {Function} props.onDefinitionKeyDown - Called with the key event from the definition box.
 * @returns The card panel.
 */
function CardEditorRow({ card, index, cardCount, isIncomplete, onChange, onMove, onRemove, onDefinitionKeyDown }) {
  // refs give us the real text box elements so we can set their height.
  const termBox = useRef(null);
  const definitionBox = useRef(null);
  const cardNumber = index + 1;

  // Resize both boxes whenever their text changes. This also covers text that
  // changes without typing: loading a deck, importing, moving, or swapping.
  // useLayoutEffect runs before the browser paints, so the box never "jumps".
  useLayoutEffect(() => {
    growToFitText(termBox.current);
    growToFitText(definitionBox.current);
  }, [card.term, card.definition]);

  let panelClassName = "card-editor";
  if (isIncomplete) {
    panelClassName = "card-editor incomplete";
  }

  return (
    <div className={panelClassName}>
      <div className="card-editor-top">
        <span className="card-editor-number">{cardNumber}</span>
        {isIncomplete && <span className="error-text small">Needs both a term and a definition</span>}
        <div className="card-editor-tools">
          <button
            type="button"
            className="icon-button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            title="Move up"
            aria-label={"Move card " + cardNumber + " up"}
          >
            ↑
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => onMove(1)}
            disabled={index === cardCount - 1}
            title="Move down"
            aria-label={"Move card " + cardNumber + " down"}
          >
            ↓
          </button>
          <button
            type="button"
            className="icon-button remove"
            onClick={onRemove}
            title="Remove card"
            aria-label={"Remove card " + cardNumber}
          >
            ✕
          </button>
        </div>
      </div>

      <div className="card-editor-fields">
        <label className="card-field">
          {/* The id lets DeckEditor move the cursor here after adding a card. */}
          <textarea
            id={"card-term-" + index}
            ref={termBox}
            rows={1}
            maxLength={MAX_CARD_TEXT_LENGTH}
            value={card.term}
            onChange={(event) => onChange("term", event.target.value)}
            placeholder="Enter term"
          />
          <span className="card-field-label">Term</span>
        </label>
        <label className="card-field">
          <textarea
            ref={definitionBox}
            rows={1}
            maxLength={MAX_CARD_TEXT_LENGTH}
            value={card.definition}
            onChange={(event) => onChange("definition", event.target.value)}
            onKeyDown={onDefinitionKeyDown}
            placeholder="Enter definition"
          />
          <span className="card-field-label">Definition</span>
        </label>
      </div>
    </div>
  );
}

export default CardEditorRow;
