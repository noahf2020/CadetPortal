"""
storage.py

Every function that reads or saves the portal's data. The data lives in a
MySQL database (see db.py for the connection and setup_database.py for the tables).
Routes in app.py call these functions and never write SQL themselves.

Each function returns plain Python lists and dicts, which Flask sends to the
React webpage as JSON (see the route comments in app.py for each shape).
"""

import json
from datetime import date

from db import fetch_all, fetch_one, get_connection, run_change


def date_to_text(row):
    """
    Change the "date" in a row from a Python date to text like "2026-10-06".
    (Flask would otherwise send dates in a long format like "Tue, 06 Oct 2026 ...".)

    Parameters:
        row (dict): A row from the database that has a "date" key.

    Returns:
        dict: The same row, with the date as text (or "" if there is no date).
    """
    if row["date"] is None:
        row["date"] = ""
    else:
        row["date"] = row["date"].isoformat()
    return row


# ---------- Portal info (read-only) ----------


def load_links():
    """
    Return the quick links, in the order they should be shown.

    Returns:
        list: Each link as { "name", "description", "url", "category" }.
    """
    return fetch_all("SELECT name, description, url, category FROM links ORDER BY position")


def load_announcements():
    """
    Return every announcement, newest first.

    Returns:
        list: Each as { "id", "title", "body", "author", "date" }.
    """
    # Newest first. Two announcements on the same day: the one added last goes first.
    rows = fetch_all("SELECT id, title, body, author, date FROM announcements ORDER BY date DESC, id DESC")
    for row in rows:
        date_to_text(row)
    return rows


def load_uod():
    """
    Return the current Uniform of the Day. The uod table only ever has one row (id 1).

    Returns:
        dict or None: { "date", "uniform", "notes" }, or None if it hasn't been set.
    """
    row = fetch_one("SELECT date, uniform, notes FROM uod WHERE id = 1")
    if row is None:
        return None
    return date_to_text(row)


def save_uod(uniform, notes):
    """
    Set the Uniform of the Day, dated today. Used by update_uod.py (and, later,
    by the UOD email fetch if access is approved).
    "ON DUPLICATE KEY UPDATE" means: add row 1 if it's missing, otherwise change it.

    Parameters:
        uniform (str): The uniform, e.g. "Class B".
        notes (str): Extra details, or "" for none.
    """
    connection = get_connection()
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """INSERT INTO uod (id, date, uniform, notes) VALUES (1, %s, %s, %s)
                   ON DUPLICATE KEY UPDATE date = VALUES(date), uniform = VALUES(uniform), notes = VALUES(notes)""",
                (date.today(), uniform, notes),
            )
        connection.commit()
    finally:
        connection.close()


def load_schedule(name):
    """
    Return a schedule ("ferry" or "shuttle"). Schedules are nested lists
    (routes -> stops -> times) that are always shown whole, so each one is
    saved as a single JSON value instead of being split across many tables.

    Parameters:
        name (str): "ferry" or "shuttle".

    Returns:
        dict or None: The schedule, or None if it isn't in the database.
    """
    row = fetch_one("SELECT data FROM schedules WHERE name = %s", (name,))
    if row is None:
        return None
    return json.loads(row["data"])  # the JSON text from the database -> Python dict


# ---------- Settings (small switches, like "is the ferry running?") ----------
# Change them with:  python change_setting.py ferry_running true


def load_setting(name, default):
    """
    Return one setting from the settings table.

    Parameters:
        name (str): The setting's name, e.g. "ferry_running".
        default (str): The value to use if the setting isn't saved.

    Returns:
        str: The saved value, or the default.
    """
    row = fetch_one("SELECT value FROM settings WHERE name = %s", (name,))
    if row is None:
        return default
    return row["value"]


def load_all_settings():
    """
    Return every saved setting.

    Returns:
        list: Each as { "name", "value" }, sorted by name.
    """
    return fetch_all("SELECT name, value FROM settings ORDER BY name")


def save_setting(name, value):
    """
    Save a setting. It is added if it's new, or changed if it already exists.

    Parameters:
        name (str): The setting's name.
        value (str): The new value.
    """
    run_change(
        """INSERT INTO settings (name, value) VALUES (%s, %s)
           ON DUPLICATE KEY UPDATE value = VALUES(value)""",
        (name, value),
    )


# ---------- Study decks ----------


def make_like_pattern(search_text):
    """
    Turn search text into a pattern for SQL's LIKE, which finds text anywhere inside
    a field. "%" means "anything", so "%rank%" matches "Military Ranks".

    Parameters:
        search_text (str): What the cadet typed, e.g. "rank".

    Returns:
        str: The pattern, e.g. "%rank%".
    """
    # In LIKE, "%" and "_" are special. Put a "\" in front of any the cadet
    # typed so they are searched for as normal characters.
    escaped = search_text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return "%" + escaped.lower() + "%"


def search_decks(search_text):
    """
    Return a short summary of every deck that matches the search.
    A deck matches if the text is in its title, course, instructor, description,
    or any card's term or definition. Upper/lower case does not matter.

    Parameters:
        search_text (str): The search words. An empty string returns every deck.

    Returns:
        list: Each as { "id", "title", "course", "instructor", "description",
              "date", "card_count", "study_count" }.
    """
    # The card count is worked out by a small query inside the main one.
    # LEFT JOIN keeps decks that were never studied; COALESCE turns their
    # missing count (NULL) into 0.
    select_part = """
        SELECT d.id, d.title, d.course, d.instructor, d.description, d.date,
               (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS card_count,
               COALESCE(s.study_count, 0) AS study_count
        FROM decks d
        LEFT JOIN deck_studies s ON s.deck_id = d.id
    """

    search_text = search_text.strip()
    if search_text == "":
        rows = fetch_all(select_part + " ORDER BY d.id")
    else:
        pattern = make_like_pattern(search_text)
        # LOWER() makes the comparison ignore upper/lower case.
        where_part = """
            WHERE LOWER(d.title) LIKE %s
               OR LOWER(d.course) LIKE %s
               OR LOWER(d.instructor) LIKE %s
               OR LOWER(d.description) LIKE %s
               OR EXISTS (
                   SELECT 1 FROM cards c
                   WHERE c.deck_id = d.id
                     AND (LOWER(c.term) LIKE %s OR LOWER(c.definition) LIKE %s)
               )
            ORDER BY d.id
        """
        # The same pattern fills all six %s spots.
        rows = fetch_all(select_part + where_part, (pattern,) * 6)

    for row in rows:
        date_to_text(row)
    return rows


def load_deck(deck_id):
    """
    Return one deck with all of its cards. The edit code hash is NOT included,
    so the result is safe to send to the webpage.

    Parameters:
        deck_id (int): The deck's id.

    Returns:
        dict or None: { "id", "title", "course", "instructor", "description", "date",
                        "study_count", "cards": [{ "term", "definition" }] },
                      or None if there is no such deck.
    """
    deck = fetch_one(
        """SELECT d.id, d.title, d.course, d.instructor, d.description, d.date,
                  COALESCE(s.study_count, 0) AS study_count
           FROM decks d
           LEFT JOIN deck_studies s ON s.deck_id = d.id
           WHERE d.id = %s""",
        (deck_id,),
    )
    if deck is None:
        return None

    deck["cards"] = fetch_all(
        "SELECT term, definition FROM cards WHERE deck_id = %s ORDER BY position",
        (deck_id,),
    )
    return date_to_text(deck)


def load_edit_code_hash(deck_id):
    """
    Return the saved (hashed) edit code for a deck, to check a cadet's code against.

    Parameters:
        deck_id (int): The deck's id.

    Returns:
        str or None: The hash, or None if there is no such deck.
    """
    row = fetch_one("SELECT edit_code_hash FROM decks WHERE id = %s", (deck_id,))
    if row is None:
        return None
    return row["edit_code_hash"]


def insert_cards(cursor, deck_id, cards):
    """
    Save a deck's cards. "position" remembers their order.

    Parameters:
        cursor: An open database cursor (part of a bigger save).
        deck_id (int): The deck the cards belong to.
        cards (list): The cards, each { "term", "definition" }.
    """
    position = 0
    for card in cards:
        cursor.execute(
            "INSERT INTO cards (deck_id, position, term, definition) VALUES (%s, %s, %s, %s)",
            (deck_id, position, card["term"], card["definition"]),
        )
        position = position + 1


def create_deck(deck, edit_code_hash):
    """
    Save a new deck and its cards.
    It is one "transaction": either everything is saved, or (if something fails) nothing is.

    Parameters:
        deck (dict): The cleaned deck from decks.clean_deck_input
                     ({ "title", "course", "instructor", "description", "cards" }).
        edit_code_hash (str): The hashed edit code.

    Returns:
        int: The new deck's id.
    """
    connection = get_connection()
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """INSERT INTO decks (title, course, instructor, description, edit_code_hash, date)
                   VALUES (%s, %s, %s, %s, %s, %s)""",
                (deck["title"], deck["course"], deck["instructor"], deck["description"],
                 edit_code_hash, date.today()),
            )
            new_id = cursor.lastrowid  # the id the database picked for the new deck
            insert_cards(cursor, new_id, deck["cards"])
        connection.commit()  # save everything at once
        return new_id
    except Exception:
        connection.rollback()  # undo the half-finished save
        raise
    finally:
        connection.close()


def update_deck(deck_id, deck):
    """
    Replace a deck's details and cards. The id, date, and edit code stay the same.

    Parameters:
        deck_id (int): The deck to change.
        deck (dict): The cleaned new details (see create_deck).
    """
    connection = get_connection()
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """UPDATE decks SET title = %s, course = %s, instructor = %s, description = %s
                   WHERE id = %s""",
                (deck["title"], deck["course"], deck["instructor"], deck["description"], deck_id),
            )
            # Simplest way to replace the cards: delete the old ones, add the new ones.
            cursor.execute("DELETE FROM cards WHERE deck_id = %s", (deck_id,))
            insert_cards(cursor, deck_id, deck["cards"])
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def load_edit_code_failures(deck_id):
    """
    Return the wrong edit codes tried on a deck (used to stop guessing).

    Parameters:
        deck_id (int): The deck's id.

    Returns:
        dict or None: { "failed_count", "last_failed_at" }, or None if no wrong
                      codes were tried. last_failed_at is a time in seconds
                      (from time.time()).
    """
    return fetch_one(
        "SELECT failed_count, last_failed_at FROM edit_code_failures WHERE deck_id = %s",
        (deck_id,),
    )


def save_edit_code_failures(deck_id, failed_count, failed_at):
    """
    Save how many wrong edit codes were tried on a deck, and when the last one was.

    Parameters:
        deck_id (int): The deck's id.
        failed_count (int): How many wrong codes in a row.
        failed_at (int): When the last wrong code was tried, in seconds.
    """
    run_change(
        """INSERT INTO edit_code_failures (deck_id, failed_count, last_failed_at) VALUES (%s, %s, %s)
           ON DUPLICATE KEY UPDATE failed_count = VALUES(failed_count), last_failed_at = VALUES(last_failed_at)""",
        (deck_id, failed_count, failed_at),
    )


def clear_edit_code_failures(deck_id):
    """
    Forget the wrong edit codes for a deck (after the right code is used).

    Parameters:
        deck_id (int): The deck's id.
    """
    run_change("DELETE FROM edit_code_failures WHERE deck_id = %s", (deck_id,))


def delete_deck(deck_id):
    """
    Delete a deck and all of its cards.

    Parameters:
        deck_id (int): The deck to delete.
    """
    connection = get_connection()
    try:
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM cards WHERE deck_id = %s", (deck_id,))
            cursor.execute("DELETE FROM edit_code_failures WHERE deck_id = %s", (deck_id,))
            cursor.execute("DELETE FROM deck_studies WHERE deck_id = %s", (deck_id,))
            cursor.execute("DELETE FROM decks WHERE id = %s", (deck_id,))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def count_recent_deck_creations(sender, since):
    """
    Count the decks one computer has created since a given time
    (used to limit how many decks it can make an hour).

    Parameters:
        sender (str): The computer's internet (IP) address.
        since (int): The start of the time window, in seconds (from time.time()).

    Returns:
        int: How many decks it created since then.
    """
    row = fetch_one(
        "SELECT COUNT(*) AS deck_count FROM deck_creations WHERE sender = %s AND created_at >= %s",
        (sender, since),
    )
    return row["deck_count"]


def save_deck_creation(sender, created_at, forget_before):
    """
    Remember that a computer created a deck, and forget old records so the
    table stays small.

    Parameters:
        sender (str): The computer's internet (IP) address.
        created_at (int): When the deck was created, in seconds.
        forget_before (int): Records older than this (in seconds) are deleted.
    """
    connection = get_connection()
    try:
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM deck_creations WHERE created_at < %s", (forget_before,))
            cursor.execute(
                "INSERT INTO deck_creations (sender, created_at) VALUES (%s, %s)",
                (sender, created_at),
            )
        connection.commit()
    finally:
        connection.close()


def record_deck_study(deck_id):
    """
    Add one to a deck's study count (shown as "Studied 12 times").

    Parameters:
        deck_id (int): The deck that was studied.

    Returns:
        int: The deck's new study count.
    """
    # The first time, this adds a row with a count of 1. After that, the row's
    # deck_id is already taken, so "ON DUPLICATE KEY UPDATE" adds 1 instead.
    run_change(
        """INSERT INTO deck_studies (deck_id, study_count) VALUES (%s, 1)
           ON DUPLICATE KEY UPDATE study_count = study_count + 1""",
        (deck_id,),
    )
    row = fetch_one("SELECT study_count FROM deck_studies WHERE deck_id = %s", (deck_id,))
    return row["study_count"]
