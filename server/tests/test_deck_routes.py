"""
test_deck_routes.py

Tests for the /api/decks routes in app.py.
Each test gets a "client" (see conftest.py) that calls the API using the
TEST database, with no decks in it, so the real data is never changed.
"""

import app as app_module  # the app.py module, so a test can lower MAX_DECKS_PER_HOUR
from db import fetch_all, fetch_one
from decks import MAX_REQUEST_BYTES, MAX_WRONG_EDIT_CODES, MIN_EDIT_CODE_LENGTH


def make_deck_data(edit_code="secret123"):
    """Return the JSON body for creating a small deck."""
    return {
        "title": "Military Ranks",
        "course": "ms100",
        "instructor": "CPT Smith",
        "description": "Army rank abbreviations.",
        "edit_code": edit_code,
        "cards": [
            {"term": "SPC", "definition": "Specialist"},
            {"term": "SGT", "definition": "Sergeant"},
        ],
    }


def create_deck(client):
    """Create a deck through the API and return the new deck's JSON."""
    response = client.post("/api/decks", json=make_deck_data())
    assert response.status_code == 201
    return response.get_json()


def count_decks():
    """Count the decks saved in the test database."""
    return fetch_one("SELECT COUNT(*) AS deck_count FROM decks")["deck_count"]


# ---------- POST /api/decks ----------


def test_create_deck(client):
    """Creating a deck sends back the new deck, without its edit code."""
    deck = create_deck(client)
    assert deck["title"] == "Military Ranks"
    assert deck["course"] == "MS100"
    assert len(deck["cards"]) == 2
    assert len(deck["date"]) == 10  # e.g. "2026-11-23"
    # The edit code must never be sent back to the webpage.
    assert "edit_code" not in deck
    assert "edit_code_hash" not in deck


def test_create_deck_saves_to_database(client):
    """The database saves a hash of the edit code, not the code itself."""
    deck = create_deck(client)
    saved = fetch_one("SELECT edit_code_hash FROM decks WHERE id = %s", (deck["id"],))
    # The database keeps a hash of the code, never the code itself.
    assert saved["edit_code_hash"] != "secret123"
    assert "secret123" not in saved["edit_code_hash"]


def test_create_deck_keeps_card_order(client):
    """Cards are saved in the same order they were sent."""
    deck = create_deck(client)
    cards = fetch_all("SELECT term FROM cards WHERE deck_id = %s ORDER BY position", (deck["id"],))
    assert [card["term"] for card in cards] == ["SPC", "SGT"]


def test_create_deck_needs_a_long_enough_edit_code(client):
    """A too-short edit code is rejected and nothing is saved."""
    response = client.post("/api/decks", json=make_deck_data(edit_code="abc"))
    assert response.status_code == 400
    assert "Edit code" in response.get_json()["error"]
    assert count_decks() == 0


def test_create_deck_rejects_a_seven_character_edit_code(client):
    """A code one character shorter than MIN_EDIT_CODE_LENGTH is rejected."""
    short_code = "x" * (MIN_EDIT_CODE_LENGTH - 1)
    response = client.post("/api/decks", json=make_deck_data(edit_code=short_code))
    assert response.status_code == 400
    assert count_decks() == 0


def test_create_deck_limits_decks_per_hour(client, monkeypatch):
    """After MAX_DECKS_PER_HOUR decks, the same computer gets a 429 error."""
    # Use a limit of 2 so the test doesn't have to make 10 decks.
    monkeypatch.setattr(app_module, "MAX_DECKS_PER_HOUR", 2)
    create_deck(client)
    create_deck(client)
    response = client.post("/api/decks", json=make_deck_data())
    assert response.status_code == 429
    assert count_decks() == 2


def test_deck_limit_is_per_computer(client, monkeypatch):
    """One computer hitting the limit doesn't stop a different one."""
    monkeypatch.setattr(app_module, "MAX_DECKS_PER_HOUR", 1)
    first_computer = {"X-Forwarded-For": "203.0.113.1"}
    second_computer = {"X-Forwarded-For": "203.0.113.2"}
    assert client.post("/api/decks", json=make_deck_data(), headers=first_computer).status_code == 201
    assert client.post("/api/decks", json=make_deck_data(), headers=first_computer).status_code == 429
    assert client.post("/api/decks", json=make_deck_data(), headers=second_computer).status_code == 201


def test_create_deck_rejects_a_huge_request(client):
    """A request bigger than MAX_REQUEST_BYTES gets a 413 JSON error."""
    data = make_deck_data()
    data["description"] = "x" * (MAX_REQUEST_BYTES + 1)
    response = client.post("/api/decks", json=data)
    assert response.status_code == 413
    assert "too big" in response.get_json()["error"]
    assert count_decks() == 0


def test_create_deck_needs_a_title(client):
    """Creating a deck with no title gives a 400 error."""
    data = make_deck_data()
    data["title"] = ""
    response = client.post("/api/decks", json=data)
    assert response.status_code == 400
    assert response.get_json()["error"] == "Title is required."


def test_create_deck_rejects_a_too_long_title(client):
    """Creating a deck with a too-long title gives a 400 error."""
    data = make_deck_data()
    data["title"] = "x" * 201
    response = client.post("/api/decks", json=data)
    assert response.status_code == 400


def test_create_deck_rejects_non_json(client):
    """A request body that isn't JSON gives a 400 error."""
    response = client.post("/api/decks", data="hello")
    assert response.status_code == 400


# ---------- GET /api/decks ----------


def test_list_decks_is_empty_at_first(client):
    """With no decks saved, the list is empty."""
    response = client.get("/api/decks")
    assert response.get_json() == []


def test_list_decks_gives_summaries(client):
    """The deck list shows a card count but not the cards."""
    create_deck(client)
    summaries = client.get("/api/decks").get_json()
    assert len(summaries) == 1
    assert summaries[0]["card_count"] == 2
    assert "cards" not in summaries[0]  # summaries leave out the cards


def test_search_decks_by_course_in_any_case(client):
    """Searching for a course works in lower or upper case."""
    create_deck(client)
    assert len(client.get("/api/decks?search=ms100").get_json()) == 1


def test_search_decks_by_card_text(client):
    """Search also finds words on the cards."""
    create_deck(client)
    assert len(client.get("/api/decks?search=SERGEANT").get_json()) == 1
    assert len(client.get("/api/decks?search=calculus").get_json()) == 0


def test_search_treats_percent_as_normal_text(client):
    """Searching for "%" doesn't match every deck."""
    create_deck(client)
    # "%" means "anything" in SQL; it must not match every deck.
    assert len(client.get("/api/decks?search=%25").get_json()) == 0


# ---------- GET /api/decks/<id> ----------


def test_get_one_deck(client):
    """Getting one deck returns its cards, but not its edit code."""
    new_deck = create_deck(client)
    deck = client.get("/api/decks/" + str(new_deck["id"])).get_json()
    assert deck["title"] == "Military Ranks"
    assert deck["cards"][0] == {"term": "SPC", "definition": "Specialist"}
    assert "edit_code_hash" not in deck


def test_get_missing_deck(client):
    """Asking for a deck that doesn't exist gives a 404 error."""
    response = client.get("/api/decks/999999")
    assert response.status_code == 404


# ---------- PUT /api/decks/<id> ----------


def test_update_deck_with_right_code(client):
    """With the right edit code, the deck is changed."""
    deck = create_deck(client)
    data = make_deck_data()
    data["title"] = "Army Ranks"
    data["cards"] = [{"term": "CPT", "definition": "Captain"}]
    response = client.put("/api/decks/" + str(deck["id"]), json=data)
    assert response.status_code == 200
    updated = response.get_json()
    assert updated["title"] == "Army Ranks"
    assert updated["cards"] == [{"term": "CPT", "definition": "Captain"}]


def test_update_deck_with_wrong_code(client):
    """With a wrong edit code, the deck is NOT changed (403 error)."""
    deck = create_deck(client)
    data = make_deck_data(edit_code="wrong-code")
    data["title"] = "Hacked"
    response = client.put("/api/decks/" + str(deck["id"]), json=data)
    assert response.status_code == 403
    saved = fetch_one("SELECT title FROM decks WHERE id = %s", (deck["id"],))
    assert saved["title"] == "Military Ranks"


def test_update_missing_deck(client):
    """Editing a deck that doesn't exist gives a 404 error."""
    response = client.put("/api/decks/999999", json=make_deck_data())
    assert response.status_code == 404


# ---------- DELETE /api/decks/<id> ----------


def test_delete_deck_with_right_code(client):
    """With the right edit code, the deck and its cards are deleted."""
    deck = create_deck(client)
    response = client.delete("/api/decks/" + str(deck["id"]), json={"edit_code": "secret123"})
    assert response.status_code == 200
    assert count_decks() == 0
    # Its cards are deleted too.
    cards = fetch_all("SELECT id FROM cards WHERE deck_id = %s", (deck["id"],))
    assert cards == []


def test_delete_deck_with_wrong_code(client):
    """With a wrong edit code, the deck is NOT deleted (403 error)."""
    deck = create_deck(client)
    response = client.delete("/api/decks/" + str(deck["id"]), json={"edit_code": "wrong-code"})
    assert response.status_code == 403
    assert count_decks() == 1


# ---------- too many wrong edit codes ----------


def try_wrong_codes(client, deck_id, how_many):
    """Send a wrong edit code to the delete route the given number of times."""
    for attempt in range(how_many):
        client.delete("/api/decks/" + str(deck_id), json={"edit_code": "wrong-code"})


def test_too_many_wrong_codes_locks_the_deck(client):
    """After too many wrong codes, even the right code is refused for a while (429)."""
    deck = create_deck(client)
    try_wrong_codes(client, deck["id"], MAX_WRONG_EDIT_CODES)
    response = client.delete("/api/decks/" + str(deck["id"]), json={"edit_code": "secret123"})
    assert response.status_code == 429
    assert count_decks() == 1


def test_right_code_resets_the_wrong_count(client):
    """Using the right code forgets earlier wrong codes."""
    deck = create_deck(client)
    try_wrong_codes(client, deck["id"], MAX_WRONG_EDIT_CODES - 1)
    response = client.put("/api/decks/" + str(deck["id"]), json=make_deck_data())
    assert response.status_code == 200
    # The count starts over, so a few more wrong codes still don't lock the deck.
    try_wrong_codes(client, deck["id"], MAX_WRONG_EDIT_CODES - 1)
    response = client.delete("/api/decks/" + str(deck["id"]), json={"edit_code": "secret123"})
    assert response.status_code == 200


# ---------- POST /api/decks/<id>/study ----------


def test_new_deck_has_no_studies(client):
    """A new deck starts with a study count of 0, in the summary and the full deck."""
    deck = create_deck(client)
    assert deck["study_count"] == 0
    summaries = client.get("/api/decks").get_json()
    assert summaries[0]["study_count"] == 0


def test_studying_a_deck_counts_up(client):
    """Each study adds one, and the count shows in search results."""
    deck = create_deck(client)
    first = client.post("/api/decks/" + str(deck["id"]) + "/study")
    second = client.post("/api/decks/" + str(deck["id"]) + "/study")
    assert first.get_json()["study_count"] == 1
    assert second.get_json()["study_count"] == 2
    summaries = client.get("/api/decks").get_json()
    assert summaries[0]["study_count"] == 2


def test_studying_a_missing_deck(client):
    """Studying a deck that doesn't exist gives a 404 error."""
    response = client.post("/api/decks/9999/study")
    assert response.status_code == 404


def test_deleting_a_deck_removes_its_study_count(client):
    """A deleted deck's study count is deleted too."""
    deck = create_deck(client)
    client.post("/api/decks/" + str(deck["id"]) + "/study")
    client.delete("/api/decks/" + str(deck["id"]), json={"edit_code": "secret123"})
    assert fetch_one("SELECT COUNT(*) AS row_count FROM deck_studies")["row_count"] == 0
