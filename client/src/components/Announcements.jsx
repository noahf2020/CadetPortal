/**
 * Announcements.jsx
 *
 * Shows the list of announcements, newest first. The data comes from
 * GET /api/announcements. Recent announcements get a "New" tag, and long
 * ones are cut short with a "Read more" button.
 */

import { useEffect, useState } from "react";
import { fetchJson } from "../api.js";

// Announcements from the last few days get a "New" tag.
const NEW_FOR_DAYS = 3;
// Longer announcements are cut to this many characters until "Read more" is clicked.
const SHORT_LENGTH = 250;

/**
 * isRecent - checks whether a date is within the last NEW_FOR_DAYS days.
 * @param {string} dateText - A date like "2026-12-01" ("" if there is none).
 * @returns {boolean} true if the date is recent.
 */
function isRecent(dateText) {
  if (!dateText) {
    return false;
  }
  const parts = dateText.split("-");
  // new Date(year, monthIndex, day) uses local time, so the day doesn't shift.
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  const daysAgo = (Date.now() - date.getTime()) / millisecondsPerDay;
  return daysAgo < NEW_FOR_DAYS;
}

/**
 * Announcements - shows each announcement's title, author, date, and text.
 * @returns The announcements card (it stretches across the full grid width).
 */
function Announcements() {
  // The list of announcements. It is null until the server responds.
  const [announcements, setAnnouncements] = useState(null);
  // A message to show if the announcements could not be loaded.
  const [errorMessage, setErrorMessage] = useState("");
  // The ids of the long announcements the cadet has opened with "Read more".
  const [openIds, setOpenIds] = useState([]);

  // Ask the server for the announcements once, when the component first appears.
  useEffect(() => {
    fetchJson("/api/announcements")
      .then((data) => setAnnouncements(data))
      .catch((error) => setErrorMessage("Couldn't load announcements. " + error.message));
  }, []);

  /**
   * Open or close one long announcement.
   * @param {number} id - The announcement's id.
   */
  function toggleOpen(id) {
    if (openIds.includes(id)) {
      setOpenIds(openIds.filter((openId) => openId !== id)); // remove it from the list
    } else {
      setOpenIds([...openIds, id]); // add it to the list
    }
  }

  return (
    <section className="card wide">
      <p className="card-label">Announcements</p>
      {errorMessage !== "" && <p className="error-message" role="alert">{errorMessage}</p>}
      {errorMessage === "" && announcements === null && <p className="muted">Loading...</p>}
      {announcements !== null && announcements.length === 0 && <p className="muted">No announcements right now.</p>}
      {announcements !== null &&
        announcements.map((item) => {
          const isLong = item.body.length > SHORT_LENGTH;
          const isOpen = openIds.includes(item.id);
          // Show the whole body, or just the start of a long one.
          let bodyText = item.body;
          if (isLong && !isOpen) {
            bodyText = item.body.slice(0, SHORT_LENGTH).trim() + "...";
          }

          return (
            <article key={item.id} className="announcement">
              <h3>
                {item.title}
                {isRecent(item.date) && <span className="new-tag">New</span>}
              </h3>
              <p className="muted small">
                {item.author} · {item.date}
              </p>
              <p>{bodyText}</p>
              {isLong && (
                <button className="text-button small" onClick={() => toggleOpen(item.id)} aria-expanded={isOpen}>
                  {isOpen ? "Show less" : "Read more"}
                </button>
              )}
            </article>
          );
        })}
    </section>
  );
}

export default Announcements;
