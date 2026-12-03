/**
 * ShuttleTimes.jsx
 *
 * Shows the West Point shuttle schedule. The data comes from GET /api/shuttle.
 * Each route lists its stops and the minutes past the hour when the shuttle
 * arrives at each stop. While the shuttles are running, the next arrival at
 * each stop is highlighted, with how many minutes away it is.
 */

import { useEffect, useState } from "react";
import { fetchJson } from "../api.js";

// The hours the shuttles run (24-hour clock), used if the server's data
// doesn't include start_hour and end_hour. They match "7am to 6pm".
const DEFAULT_START_HOUR = 7;
const DEFAULT_END_HOUR = 18;
// How often the card checks the clock again (30 seconds, in milliseconds).
const CLOCK_UPDATE_MS = 30 * 1000;

/**
 * findNextArrival - works out which of a stop's times comes next.
 * The times repeat every hour, so a time that already passed this hour
 * comes around again next hour.
 * @param {Array} minutes - The stop's minutes past the hour, e.g. ["05", "35"].
 * @param {number} currentMinute - The minute right now (0 to 59).
 * @returns {Object} { minuteText, wait }: the next time (e.g. "35") and how
 *   many minutes away it is.
 */
function findNextArrival(minutes, currentMinute) {
  let next = null;
  for (const minuteText of minutes) {
    let wait = Number(minuteText) - currentMinute;
    if (wait < 0) {
      wait = wait + 60; // already passed this hour, so it's next hour
    }
    if (next === null || wait < next.wait) {
      next = { minuteText: minuteText, wait: wait };
    }
  }
  return next;
}

/**
 * ShuttleTimes - shows the Northbound and Southbound routes side by side.
 * @returns The shuttle times card.
 */
function ShuttleTimes() {
  // The shuttle data. It is null until the server responds.
  const [shuttle, setShuttle] = useState(null);
  // A message to show if the schedule could not be loaded.
  const [errorMessage, setErrorMessage] = useState("");
  // The time right now. It is updated every 30 seconds so the highlights move.
  const [now, setNow] = useState(() => new Date());

  // Ask the server for the shuttle schedule once, when the component first appears.
  useEffect(() => {
    fetchJson("/api/shuttle")
      .then((data) => setShuttle(data))
      .catch((error) => setErrorMessage("Couldn't load shuttle times. " + error.message));
  }, []);

  // Check the clock every 30 seconds. The timer stops when the card goes away.
  useEffect(() => {
    const timerId = setInterval(() => setNow(new Date()), CLOCK_UPDATE_MS);
    return () => clearInterval(timerId);
  }, []);

  // Show an error, or a loading message until the data arrives.
  if (shuttle === null) {
    return (
      <section className="card wide">
        <p className="card-label">Shuttle Times</p>
        {errorMessage !== "" ? (
          <p className="error-message" role="alert">{errorMessage}</p>
        ) : (
          <p className="muted">Loading...</p>
        )}
      </section>
    );
  }

  // Are the shuttles running right now?
  const startHour = shuttle.start_hour ?? DEFAULT_START_HOUR; // "??" means "if it's missing, use this"
  const endHour = shuttle.end_hour ?? DEFAULT_END_HOUR;
  const currentHour = now.getHours();
  const isRunning = currentHour >= startHour && currentHour < endHour;

  return (
    <section className="card wide">
      <p className="card-label">Shuttle Times</p>
      <p>{shuttle.hours}</p>
      {isRunning ? (
        <p className="muted small">The next shuttle at each stop is highlighted.</p>
      ) : (
        <p className="shuttle-status">No shuttles are running right now.</p>
      )}

      {/* One column per route (Northbound and Southbound). */}
      <div className="shuttle-routes">
        {shuttle.routes.map((route) => (
          <div key={route.route}>
            <p className="schedule-heading">{route.route}</p>

            {/* One line per stop: the stop name, then its minutes past the hour. */}
            {route.stops.map((stop) => {
              // Only look for the next arrival while the shuttles are running.
              let next = null;
              if (isRunning) {
                next = findNextArrival(stop.minutes, now.getMinutes());
              }

              return (
                <div key={stop.stop} className="shuttle-stop">
                  <span>{stop.stop}</span>
                  <span className="shuttle-minutes">
                    {stop.minutes.map((minuteText, index) => {
                      const isNext = next !== null && minuteText === next.minuteText;
                      return (
                        <span key={index} className={isNext ? "shuttle-time next" : "shuttle-time"}>
                          :{minuteText}
                        </span>
                      );
                    })}
                    {next !== null && (
                      <span className="shuttle-wait">{next.wait === 0 ? "now" : next.wait + " min"}</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <p className="muted small">{shuttle.note}</p>
    </section>
  );
}

export default ShuttleTimes;
