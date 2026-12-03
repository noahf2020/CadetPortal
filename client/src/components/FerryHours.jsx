/**
 * FerryHours.jsx
 *
 * Shows the ferry schedule. The data comes from GET /api/ferry.
 * While the ferry is off for the season ("running" is false), a
 * "Not running until spring" notice covers the hours.
 * Turn it back on with:  python change_setting.py ferry_running true
 */

import { useEffect, useState } from "react";
import { fetchJson } from "../api.js";

/**
 * ClosedNotice - the "not running" message shown while the ferry is off.
 * @returns The notice.
 */
function ClosedNotice() {
  return (
    <div className="ferry-closed-notice" role="status">
      <p className="ferry-closed-title">Not running until spring</p>
      <p className="small">The ferry is off for the winter. The hours below are from last season.</p>
    </div>
  );
}

/**
 * FerryHours - shows each day/departure point with its list of times.
 * @returns The ferry hours card.
 */
function FerryHours() {
  // The ferry data. It is null until the server responds.
  const [ferry, setFerry] = useState(null);
  // A message to show if the schedule could not be loaded.
  const [errorMessage, setErrorMessage] = useState("");

  // Ask the server for the ferry schedule once, when the component first appears.
  useEffect(() => {
    fetchJson("/api/ferry")
      .then((data) => setFerry(data))
      .catch((error) => setErrorMessage("Couldn't load ferry hours. " + error.message));
  }, []);

  // Show an error, or a loading message until the data arrives.
  if (ferry === null) {
    return (
      <section className="card">
        <p className="card-label">Ferry Hours</p>
        {errorMessage !== "" ? (
          <p className="error-message" role="alert">{errorMessage}</p>
        ) : (
          <p className="muted">Loading...</p>
        )}
      </section>
    );
  }

  // The list of departure times for each day.
  const schedule = (
    <div className="ferry-schedule">
      {ferry.schedule.map((row) => (
        <div key={row.day + row.departs} className="ferry-row">
          <p className="ferry-heading">
            From {row.departs} <span className="muted">· {row.day}</span>
          </p>
          {/* Each departure time is shown as a small rounded "chip". */}
          <div className="chips">
            {row.times.map((time) => (
              <span key={time} className="chip">
                {time}
              </span>
            ))}
          </div>
        </div>
      ))}
      <p className="muted small">{ferry.note}</p>
    </div>
  );

  // Only "running: false" means closed (an older server without the setting means open).
  const ferryIsRunning = ferry.running !== false;

  return (
    <section className="card">
      <p className="card-label">Ferry Hours</p>
      {ferryIsRunning ? (
        schedule
      ) : (
        // The hours are faded out, with the notice laid on top of them.
        <div className="ferry-closed-area">
          {schedule}
          <ClosedNotice />
        </div>
      )}
    </section>
  );
}

export default FerryHours;
