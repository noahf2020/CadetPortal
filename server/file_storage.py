"""
file_storage.py

Reads and saves the portal's data using the JSON files in server/data/.
app.py uses this file instead of storage.py when no database is set up
(no DB_HOST in server/.env), so the portal still works on a computer that
doesn't have the database password.

It has the same functions as storage.py (load_links, search_decks,
create_deck, ...) and gives back data in the same shapes, so the routes in
app.py work the same with either one.

The files only exist on the computer running the server, so decks saved here
are NOT shared with anyone else. The live site always uses the database,
because Vercel doesn't let the server save files.
"""

import json
import os
from datetime import date

# The "data" folder next to this file, so it works no matter where the
# server is started from.
DATA_FOLDER = os.path.join(os.path.dirname(__file__), "data")


# ---------- Reading and writing the files ----------


def load_json(file_name):
    """
    Read a JSON file from the data folder.

    Parameters:
        file_name (str): The file's name, e.g. "links.json".

    Returns:
        The data in the file (usually a list or a dict),
        or None if the file doesn't exist.
    """
    file_path = os.path.join(DATA_FOLDER, file_name)
    if not os.path.exists(file_path):
        return None

    # "utf-8" makes sure special characters are read correctly on Windows.
    with open(file_path, "r", encoding="utf-8") as file:
        return json.load(file)


def load_list(file_name):
    """
    Read a JSON file that holds a list (links, announcements, decks).

    Parameters:
        file_name (str): The file's name, e.g. "decks.json".

    Returns:
        list: The items in the file, or an empty list if the file doesn't exist.
    """
    items = load_json(file_name)
    if items is None:
        return []
    return items


def save_json(file_name, data):
    """
    Write data to a JSON file in the data folder, replacing what was there.

    Parameters:
        file_name (str): The file's name, e.g. "decks.json".
        data: The data to save (usually a list or a dict).
    """
    file_path = os.path.join(DATA_FOLDER, file_name)
    # indent=2 keeps the file easy for people to read and edit by hand.
    with open(file_path, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=2)


# ---------- Portal info (read-only) ----------


def load_links():
    """
    Return the quick links, in the order they should be shown.

    Returns:
        list: Each link as { "name", "description", "url", "category" }.
    """
    return load_list("links.json")


def load_announcements():
    """
    Return every announcement.

    Returns:
        list: Each as { "id", "title", "body", "author", "date" }.
    """
    return load_list("announcements.json")


def load_uod():
    """
    Return the current Uniform of the Day.

    Returns:
        dict or None: { "date", "uniform", "notes" }, or None if uod.json is missing.
    """
    return load_json("uod.json")


def load_schedule(name):
    """
    Return a schedule from its file (ferry.json or shuttle.json).

    Parameters:
        name (str): "ferry" or "shuttle".

    Returns:
        dict or None: The schedule, or None if its file is missing.
    """
    return load_json(name + ".json")


# ---------- Study decks ----------
# Every deck is saved in decks.json, with its cards inside it:
#   { "id": 1, "title": "Military Ranks", "course": "MS100", "instructor": "CPT Smith",
#     "description": "...", "edit_code_hash": "scrypt:...", "date": "2026-10-06",
#     "cards": [{ "term": "CPT", "definition": "Captain" }] }


def find_deck(decks, deck_id):
    """
    Find one deck in a list of decks by its id.

    Parameters:
        decks (list): All decks from decks.json.
        deck_id (int): The id to look for.

    Returns:
        dict or None: The matching deck, or None if there is no such deck.
    """
    for deck in decks:
        if deck["id"] == deck_id:
            return deck
    return None


def deck_matches_search(deck, search_text):
    """
    Check whether a deck matches the search. The text can be in the title,
    course, instructor, description, or any card's term or definition
    (the same fields storage.search_decks checks in the database).

    Parameters:
        deck (dict): A deck from decks.json.
        search_text (str): The search words, already lowercase and trimmed.

    Returns:
        bool: True if the deck matches.
    """
    searchable_parts = [deck["title"], deck["course"], deck["instructor"], deck["description"]]
    for card in deck["cards"]:
        searchable_parts.append(card["term"])
        searchable_parts.append(card["definition"])

    for part in searchable_parts:
        if search_text in part.lower():
            return True
    return False


def search_decks(search_text):
    """
    Return a short summary of every deck that matches the search.
    Upper/lower case does not matter.

    Parameters:
        search_text (str): The search words. An empty string returns every deck.

    Returns:
        list: Each as { "id", "title", "course", "instructor", "description",
              "date", "card_count" } (the cards themselves are left out).
    """
    search_text = search_text.strip().lower()

    summaries = []
    for deck in load_list("decks.json"):
        if search_text == "" or deck_matches_search(deck, search_text):
            summaries.append({
                "id": deck["id"],
                "title": deck["title"],
                "course": deck["course"],
                "instructor": deck["instructor"],
                "description": deck["description"],
                "date": deck["date"],
                "card_count": len(deck["cards"]),
            })
    return summaries


def load_deck(deck_id):
    """
    Return one deck with all of its cards. The edit code hash is NOT included,
    so the result is safe to send to the webpage.

    Parameters:
        deck_id (int): The deck's id.

    Returns:
        dict or None: { "id", "title", "course", "instructor", "description", "date",
                        "cards": [{ "term", "definition" }] }, or None if there is no such deck.
    """
    deck = find_deck(load_list("decks.json"), deck_id)
    if deck is None:
        return None

    public_deck = dict(deck)  # a copy, so the saved deck keeps its hash
    public_deck.pop("edit_code_hash", None)
    return public_deck


def load_edit_code_hash(deck_id):
    """
    Return the saved (hashed) edit code for a deck, to check a cadet's code against.

    Parameters:
        deck_id (int): The deck's id.

    Returns:
        str or None: The hash, or None if there is no such deck.
    """
    deck = find_deck(load_list("decks.json"), deck_id)
    if deck is None:
        return None
    return deck["edit_code_hash"]


def create_deck(deck, edit_code_hash):
    """
    Save a new deck in decks.json, dated today.

    Parameters:
        deck (dict): The cleaned deck from decks.clean_deck_input
                     ({ "title", "course", "instructor", "description", "cards" }).
        edit_code_hash (str): The hashed edit code.

    Returns:
        int: The new deck's id (one more than the biggest id in use).
    """
    decks = load_list("decks.json")

    biggest_id = 0
    for saved_deck in decks:
        if saved_deck["id"] > biggest_id:
            biggest_id = saved_deck["id"]

    new_deck = {
        "id": biggest_id + 1,
        "title": deck["title"],
        "course": deck["course"],
        "instructor": deck["instructor"],
        "description": deck["description"],
        "edit_code_hash": edit_code_hash,
        "date": date.today().isoformat(),  # e.g. "2026-12-03"
        "cards": deck["cards"],
    }
    decks.append(new_deck)
    save_json("decks.json", decks)
    return new_deck["id"]


def update_deck(deck_id, deck):
    """
    Replace a deck's details and cards. The id, date, and edit code stay the same.

    Parameters:
        deck_id (int): The deck to change.
        deck (dict): The cleaned new details (see create_deck).
    """
    decks = load_list("decks.json")
    saved_deck = find_deck(decks, deck_id)
    if saved_deck is None:
        return

    saved_deck["title"] = deck["title"]
    saved_deck["course"] = deck["course"]
    saved_deck["instructor"] = deck["instructor"]
    saved_deck["description"] = deck["description"]
    saved_deck["cards"] = deck["cards"]
    save_json("decks.json", decks)


def delete_deck(deck_id):
    """
    Delete a deck. Its cards are stored inside it, so they go too.

    Parameters:
        deck_id (int): The deck to delete.
    """
    decks = load_list("decks.json")
    saved_deck = find_deck(decks, deck_id)
    if saved_deck is None:
        return

    decks.remove(saved_deck)
    save_json("decks.json", decks)
