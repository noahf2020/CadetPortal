"""
app.py

The Flask server for the Cadet Portal.
It sends the portal's data (links, ferry hours, shuttle times,
UOD, announcements) to the React webpage as JSON. The data is stored in a
MySQL database (see db.py and storage.py). The portal has no login, so these
routes are read-only.

The study deck routes (/api/decks) are the one exception: cadets can
create decks, and edit or delete them with the deck's edit code.

Run it locally with:  python app.py
Then visit:           http://localhost:5000/api/links
On Vercel, api/index.py (at the top of the repo) loads this same app.
"""

import time

from flask import Flask, jsonify, request

import storage
from db import fetch_one
from decks import (
    LOCKOUT_SECONDS,
    MAX_DECKS_PER_HOUR,
    MAX_REQUEST_BYTES,
    MIN_EDIT_CODE_LENGTH,
    clean_deck_input,
    count_wrong_code,
    edit_code_is_correct,
    hash_edit_code,
    is_locked_out,
)

# Create the Flask application.
app = Flask(__name__)

# Refuse any request bigger than MAX_REQUEST_BYTES (Flask answers with a 413
# error before the route runs), so nobody can send a huge deck.
app.config["MAX_CONTENT_LENGTH"] = MAX_REQUEST_BYTES


# A request that is too big gets a JSON error instead of an HTML page.
@app.errorhandler(413)
def handle_too_large(error):
    """Return a JSON error when a request is bigger than MAX_CONTENT_LENGTH."""
    return jsonify({"error": "That deck is too big to save. Try splitting it into smaller decks."}), 413


# If anything goes wrong that a route didn't handle (for example, the database
# can't be reached), send JSON instead of an HTML error page, so the webpage
# can show the message. Flask still prints the full error in the server log.
@app.errorhandler(500)
def handle_server_error(error):
    """Return a JSON error for any unexpected server problem."""
    return jsonify({"error": "Something went wrong on the server. Try again in a minute."}), 500


# GET /api/health
# A quick check that the server is up and can reach the database.
# Response: 200 { "status": "ok", "database": "connected" }
# Error: 503 { "status": "error", "database": "unreachable" }
@app.route("/api/health")
def get_health():
    """Report whether the database can be reached."""
    try:
        fetch_one("SELECT 1 AS ok")  # the smallest possible query
    except Exception:
        # Any problem (wrong password, database down, no internet) means "unreachable".
        return jsonify({"status": "error", "database": "unreachable"}), 503
    return jsonify({"status": "ok", "database": "connected"})


# GET /api/links
# Response: a list of service links, e.g. [{ "name", "description", "url", "category" }]
@app.route("/api/links")
def get_links():
    """Return the list of quick links to cadet services."""
    return jsonify(storage.load_links())


# GET /api/ferry
# Response: { "note", "running", "schedule": [{ "day", "departs", "times": [...] }] }
#   "running" is false while the ferry is off for the season (the ferry_running setting).
# Error: 404 { "error" } if no ferry schedule is saved.
@app.route("/api/ferry")
def get_ferry():
    """Return the ferry schedule, and whether the ferry is running."""
    ferry = storage.load_schedule("ferry")
    if ferry is None:
        return jsonify({"error": "No ferry schedule yet."}), 404
    ferry["running"] = storage.load_setting("ferry_running", "true") == "true"
    return jsonify(ferry)


# GET /api/shuttle
# Response: { "hours", "note", "routes": [{ "route", "stops": [{ "stop", "minutes": [...] }] }] }
# Error: 404 { "error" } if no shuttle schedule is saved.
@app.route("/api/shuttle")
def get_shuttle():
    """Return the shuttle schedule."""
    shuttle = storage.load_schedule("shuttle")
    if shuttle is None:
        return jsonify({"error": "No shuttle schedule yet."}), 404
    return jsonify(shuttle)


# GET /api/uod
# Response: { "date", "uniform", "notes", "live" }
#   When the uod_live setting is "false", the saved UOD is skipped and the
#   response is the default uniform: { "date": "", "uniform": "LSAF", "notes": "", "live": false }
# Error: 404 { "error" } if no Uniform of the Day is saved.
@app.route("/api/uod")
def get_uod():
    """Return the current Uniform of the Day (or the default, while live data is off)."""
    if storage.load_setting("uod_live", "true") == "false":
        default_uniform = storage.load_setting("uod_default", "LSAF")
        return jsonify({"date": "", "uniform": default_uniform, "notes": "", "live": False})

    uod = storage.load_uod()
    if uod is None:
        return jsonify({"error": "No Uniform of the Day yet."}), 404
    uod["live"] = True
    return jsonify(uod)


# GET /api/announcements
# Response: a list of announcements, e.g. [{ "id", "title", "body", "author", "date" }]
@app.route("/api/announcements")
def get_announcements():
    """Return all announcements."""
    return jsonify(storage.load_announcements())


# ---------- Study decks (the portal's Quizlet) ----------


# GET /api/decks?search=cy300
# "search" is optional. It matches the title, course, instructor, description,
# or the text of any card.
# Response: a list of deck summaries,
#   e.g. [{ "id", "title", "course", "instructor", "description", "date", "card_count" }]
@app.route("/api/decks", methods=["GET"])
def get_decks():
    """Return a short summary of every deck that matches the search."""
    search_text = request.args.get("search", "")
    return jsonify(storage.search_decks(search_text))


# GET /api/decks/<deck_id>
# Response: one full deck,
#   e.g. { "id", "title", "course", "instructor", "description", "date",
#          "cards": [{ "term", "definition" }] }
# Error: 404 { "error" } if there is no deck with that id.
@app.route("/api/decks/<int:deck_id>", methods=["GET"])
def get_deck(deck_id):
    """Return one deck, including all of its cards."""
    deck = storage.load_deck(deck_id)
    if deck is None:
        return jsonify({"error": "Deck not found."}), 404
    return jsonify(deck)


# POST /api/decks
# Request body: { "title", "course", "instructor", "description", "edit_code",
#                 "cards": [{ "term", "definition" }] }
# Response: 201 with the new deck (without its edit code).
# Errors: 400 { "error" } if something is missing or wrong,
#         429 if this computer already made MAX_DECKS_PER_HOUR decks in the last hour,
#         413 if the request is bigger than MAX_REQUEST_BYTES.
@app.route("/api/decks", methods=["POST"])
def create_deck():
    """Create a new deck and save it to the database."""
    # Stop one computer from filling the database with decks.
    now = int(time.time())  # the time right now, in seconds
    sender = get_sender_address()
    one_hour_ago = now - 60 * 60
    if storage.count_recent_deck_creations(sender, one_hour_ago) >= MAX_DECKS_PER_HOUR:
        message = "You can make at most " + str(MAX_DECKS_PER_HOUR) + " decks an hour. Try again later."
        return jsonify({"error": message}), 429

    data = request.get_json(silent=True)  # silent=True gives None instead of crashing on bad JSON
    new_deck, error = clean_deck_input(data)
    if error is not None:
        return jsonify({"error": error}), 400

    edit_code = data.get("edit_code", "")
    if not isinstance(edit_code, str) or len(edit_code) < MIN_EDIT_CODE_LENGTH:
        message = "Edit code must be at least " + str(MIN_EDIT_CODE_LENGTH) + " characters."
        return jsonify({"error": message}), 400

    new_id = storage.create_deck(new_deck, hash_edit_code(edit_code))
    storage.save_deck_creation(sender, now, one_hour_ago)  # count it toward the hourly limit
    return jsonify(storage.load_deck(new_id)), 201


# PUT /api/decks/<deck_id>
# Request body: { "title", "course", "instructor", "description", "edit_code",
#                 "cards": [{ "term", "definition" }] }
# Response: the updated deck (without its edit code).
# Errors: 404 if the deck does not exist, 403 if the edit code is wrong,
#         429 after too many wrong codes, 400 if something is missing or wrong.
@app.route("/api/decks/<int:deck_id>", methods=["PUT"])
def update_deck(deck_id):
    """Replace a deck's details and cards, if the edit code is correct."""
    data = request.get_json(silent=True)
    error_response = check_edit_code(deck_id, data)
    if error_response is not None:
        return error_response

    new_details, error = clean_deck_input(data)
    if error is not None:
        return jsonify({"error": error}), 400

    # The id, date, and edit code stay the same.
    storage.update_deck(deck_id, new_details)
    return jsonify(storage.load_deck(deck_id))


# DELETE /api/decks/<deck_id>
# Request body: { "edit_code" }
# Response: { "message": "Deck deleted." }
# Errors: 404 if the deck does not exist, 403 if the edit code is wrong,
#         429 after too many wrong codes.
@app.route("/api/decks/<int:deck_id>", methods=["DELETE"])
def delete_deck(deck_id):
    """Delete a deck, if the edit code is correct."""
    data = request.get_json(silent=True)
    error_response = check_edit_code(deck_id, data)
    if error_response is not None:
        return error_response

    storage.delete_deck(deck_id)
    return jsonify({"message": "Deck deleted."})


# POST /api/decks/<deck_id>/study
# Counts one study session of a deck (the webpage sends this at most once a
# day per deck from each browser). No request body is needed.
# Response: { "study_count" } (the new count).
# Error: 404 { "error" } if there is no deck with that id.
@app.route("/api/decks/<int:deck_id>/study", methods=["POST"])
def study_deck(deck_id):
    """Add one to a deck's study count."""
    if storage.load_edit_code_hash(deck_id) is None:  # None means there is no such deck
        return jsonify({"error": "Deck not found."}), 404
    return jsonify({"study_count": storage.record_deck_study(deck_id)})


def get_sender_address():
    """
    Find the internet (IP) address of the computer that sent this request.

    On Vercel, requests pass through Vercel's servers first, so request.remote_addr
    is Vercel's address. Vercel puts the real sender's address first in the
    "X-Forwarded-For" header, so that is used when it is there.

    Returns:
        str: The sender's address, e.g. "203.0.113.7".
    """
    forwarded_for = request.headers.get("X-Forwarded-For", "")
    if forwarded_for != "":
        # The header can list several addresses ("client, proxy1, proxy2"); the first is the sender.
        # [:64] keeps it within the deck_creations column, even if the header is junk.
        return forwarded_for.split(",")[0].strip()[:64]
    if request.remote_addr is None:
        return "unknown"
    return request.remote_addr


def check_edit_code(deck_id, data):
    """
    Check the edit code sent to change or delete a deck. After
    MAX_WRONG_EDIT_CODES wrong codes in a row, the deck is locked for a while
    (see decks.py), so nobody can guess the code by trying lots of them.

    Parameters:
        deck_id (int): The deck being changed or deleted.
        data (dict or None): The request's JSON body (it should have "edit_code").

    Returns:
        None if the code is right. Otherwise the error to send back:
        404 (no such deck), 429 (locked), or 403 (wrong code).
    """
    edit_code_hash = storage.load_edit_code_hash(deck_id)
    if edit_code_hash is None:
        return jsonify({"error": "Deck not found."}), 404

    now = int(time.time())  # the time right now, in seconds
    failures = storage.load_edit_code_failures(deck_id)
    if is_locked_out(failures, now):
        minutes = str(LOCKOUT_SECONDS // 60)
        message = "Too many wrong edit codes. Wait " + minutes + " minutes, then try again."
        return jsonify({"error": message}), 429

    edit_code = None
    if isinstance(data, dict):
        edit_code = data.get("edit_code")

    if not edit_code_is_correct(edit_code_hash, edit_code):
        storage.save_edit_code_failures(deck_id, count_wrong_code(failures, now), now)
        return jsonify({"error": "Wrong edit code."}), 403

    # The right code: forget any earlier wrong tries.
    if failures is not None:
        storage.clear_edit_code_failures(deck_id)
    return None


# Only start the server when this file is run directly (python app.py).
if __name__ == "__main__":
    # debug=True restarts the server automatically when the code changes.
    app.run(port=5000, debug=True)
