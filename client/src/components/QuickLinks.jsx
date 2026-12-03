/**
 * QuickLinks.jsx
 *
 * The "hero" area at the top of the page. It shows links to common cadet
 * services (Regulation Wizard, Citemate, etc.) as a carousel of cards.
 * Buttons above the carousel filter the links by category (Military, Academics, ...).
 * The links come from GET /api/links.
 */

import { useEffect, useState } from "react";
import Carousel from "./Carousel.jsx";
import { fetchJson } from "../api.js";

// The filter button that shows every link.
const ALL_CATEGORIES = "All";

/**
 * getCategories - lists each different category in the links, in the order they first appear.
 * @param {Array} links - The links, each with a "category".
 * @returns {Array} The category names, with no repeats and no blanks.
 */
function getCategories(links) {
  const categories = [];
  for (const link of links) {
    if (link.category !== "" && !categories.includes(link.category)) {
      categories.push(link.category);
    }
  }
  return categories;
}

/**
 * QuickLinks - loads the service links, shows the category filter, and hands
 * the matching links to the Carousel.
 * @returns The hero section with the filter and the carousel.
 */
function QuickLinks() {
  // The list of links. It starts empty until the server responds.
  const [links, setLinks] = useState([]);
  // A message to show if the links could not be loaded.
  const [errorMessage, setErrorMessage] = useState("");
  // The category being shown, or "All".
  const [chosenCategory, setChosenCategory] = useState(ALL_CATEGORIES);

  // Ask the server for the links once, when the component first appears.
  useEffect(() => {
    fetchJson("/api/links")
      .then((data) => setLinks(data))
      .catch((error) => setErrorMessage("Couldn't load quick links. " + error.message));
  }, []);

  // Keep only the links in the chosen category.
  const shownLinks = [];
  for (const link of links) {
    if (chosenCategory === ALL_CATEGORIES || link.category === chosenCategory) {
      shownLinks.push(link);
    }
  }

  const categories = getCategories(links);

  return (
    <section className="hero">
      <div className="hero-inner">
        <h1>Everything you need, in one place.</h1>
        <p className="hero-subtitle">Quick access to the services cadets use every day.</p>

        {/* Only show the filter when there is more than one category to pick from. */}
        {categories.length > 1 && (
          <div className="link-filter" role="group" aria-label="Filter links by category">
            {[ALL_CATEGORIES, ...categories].map((category) => (
              <button
                key={category}
                className={category === chosenCategory ? "link-filter-button active" : "link-filter-button"}
                aria-pressed={category === chosenCategory}
                onClick={() => setChosenCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>
        )}

        {/* Show the error instead of the carousel (which would say "Loading..." forever).
            key={chosenCategory} starts the carousel over at the first card when the filter changes. */}
        {errorMessage !== "" ? (
          <p className="hero-error" role="alert">{errorMessage}</p>
        ) : (
          <Carousel key={chosenCategory} links={shownLinks} />
        )}
      </div>
    </section>
  );
}

export default QuickLinks;
