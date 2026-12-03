"""
test_file_storage.py

Tests for file_storage.py, the JSON-file storage the server uses when no
database is set up. Every test points file_storage at an empty temporary
folder (pytest's tmp_path), so the real files in server/data/ are never
changed. These tests don't need a database, so they always run.
"""

import pytest

import file_storage


@pytest.fixture(autouse=True)
def empty_data_folder(tmp_path, monkeypatch):
    """Make file_storage use an empty temporary folder in every test (autouse=True)."""
    monkeypatch.setattr(file_storage, "DATA_FOLDER", str(tmp_path))


def make_deck(title="Military Ranks"):
    """Return a cleaned deck, like the one decks.clean_deck_input gives back."""
    return {
        "title": title,
        "course": "MS100",
        "instructor": "CPT Smith",
        "description": "Army rank abbreviations.",
        "cards": [
            {"term": "SPC", "definition": "Specialist"},
            {"term": "SGT", "definition": "Sergeant"},
        ],
    }


def test_missing_files_give_empty_results():
    assert file_storage.load_links() == []
    assert file_storage.load_announcements() == []
    assert file_storage.load_uod() is None
    assert file_storage.load_schedule("ferry") is None
    assert file_storage.search_decks("") == []


def test_create_and_load_deck():
    new_id = file_storage.create_deck(make_deck(), "fake-hash")
    deck = file_storage.load_deck(new_id)
    assert deck["title"] == "Military Ranks"
    assert deck["cards"][0] == {"term": "SPC", "definition": "Specialist"}
    assert len(deck["date"]) == 10  # e.g. "2026-12-03"
    # The hash is saved, but never sent back with the deck.
    assert "edit_code_hash" not in deck
    assert file_storage.load_edit_code_hash(new_id) == "fake-hash"


def test_new_decks_get_the_next_id():
    first_id = file_storage.create_deck(make_deck(), "fake-hash")
    second_id = file_storage.create_deck(make_deck(), "fake-hash")
    assert second_id == first_id + 1


def test_search_decks():
    file_storage.create_deck(make_deck(), "fake-hash")
    summaries = file_storage.search_decks("")
    assert summaries[0]["card_count"] == 2
    assert "cards" not in summaries[0]  # summaries leave out the cards
    assert len(file_storage.search_decks("ms100")) == 1  # any upper/lower case
    assert len(file_storage.search_decks("SERGEANT")) == 1  # text on a card
    assert len(file_storage.search_decks("calculus")) == 0


def test_update_deck_keeps_id_date_and_edit_code():
    new_id = file_storage.create_deck(make_deck(), "fake-hash")
    old_date = file_storage.load_deck(new_id)["date"]

    changed_deck = make_deck(title="Army Ranks")
    changed_deck["cards"] = [{"term": "CPT", "definition": "Captain"}]
    file_storage.update_deck(new_id, changed_deck)

    deck = file_storage.load_deck(new_id)
    assert deck["title"] == "Army Ranks"
    assert deck["cards"] == [{"term": "CPT", "definition": "Captain"}]
    assert deck["date"] == old_date
    assert file_storage.load_edit_code_hash(new_id) == "fake-hash"


def test_delete_deck():
    new_id = file_storage.create_deck(make_deck(), "fake-hash")
    file_storage.delete_deck(new_id)
    assert file_storage.load_deck(new_id) is None
    assert file_storage.load_edit_code_hash(new_id) is None


def test_missing_deck():
    assert file_storage.load_deck(999) is None
    assert file_storage.load_edit_code_hash(999) is None
