"""
test_decks.py

Tests for the helper functions in decks.py.
These call the functions directly, with no server or database involved,
so they always run (even without a database set up).
"""

from decks import (
    LOCKOUT_SECONDS,
    MAX_CARDS,
    MAX_WRONG_EDIT_CODES,
    clean_cards,
    clean_deck_input,
    count_wrong_code,
    edit_code_is_correct,
    hash_edit_code,
    is_locked_out,
)


def make_deck_data():
    """Return deck details that pass every check."""
    return {
        "title": " Ranks ",
        "course": "ms100",
        "instructor": "",
        "description": "",
        "cards": [{"term": "SPC", "definition": "Specialist"}],
    }


# ---------- clean_cards ----------
# In some tests the first result is named "_", which means "not needed here".


def test_clean_cards_trims_spaces():
    """Extra spaces around a term or definition are removed."""
    cards, error = clean_cards([{"term": "  SPC ", "definition": " Specialist  "}])
    assert error is None
    assert cards == [{"term": "SPC", "definition": "Specialist"}]


def test_clean_cards_skips_blank_rows():
    """Completely empty card rows are skipped, not saved."""
    cards, error = clean_cards([
        {"term": "SPC", "definition": "Specialist"},
        {"term": "", "definition": "   "},
    ])
    assert error is None
    assert len(cards) == 1


def test_clean_cards_needs_term_and_definition():
    """A card with only a term (or only a definition) is rejected."""
    _, error = clean_cards([{"term": "SPC", "definition": ""}])
    assert error == "Every card needs both a term and a definition."


def test_clean_cards_needs_at_least_one_card():
    """A deck with no real cards is rejected."""
    _, error = clean_cards([{"term": "", "definition": ""}])
    assert error == "A deck needs at least one card."


def test_clean_cards_must_be_a_list():
    """Cards sent as something other than a list are rejected."""
    _, error = clean_cards("not a list")
    assert error == "Cards must be a list."


def test_clean_cards_rejects_too_long_text():
    """A definition over the length limit is rejected."""
    _, error = clean_cards([{"term": "SPC", "definition": "x" * 1001}])
    assert error is not None


def test_clean_cards_rejects_too_many_cards():
    """A deck over the card limit is rejected."""
    too_many = []
    for number in range(MAX_CARDS + 1):
        too_many.append({"term": "Term " + str(number), "definition": "Definition"})
    _, error = clean_cards(too_many)
    assert error == "A deck can have at most " + str(MAX_CARDS) + " cards."


# ---------- clean_deck_input ----------


def test_clean_deck_input_accepts_a_good_deck():
    """A good deck passes, with the title trimmed and the course in capitals."""
    deck, error = clean_deck_input(make_deck_data())
    assert error is None
    assert deck["title"] == "Ranks"
    assert deck["course"] == "MS100"  # course is changed to upper case


def test_clean_deck_input_needs_a_title():
    """A deck with no title is rejected."""
    data = make_deck_data()
    data["title"] = ""
    _, error = clean_deck_input(data)
    assert error == "Title is required."


def test_clean_deck_input_needs_a_course():
    """A deck with a blank course is rejected."""
    data = make_deck_data()
    data["course"] = " "
    _, error = clean_deck_input(data)
    assert error == "Course is required (for example, CY300)."


def test_clean_deck_input_rejects_too_long_title():
    """A title over 200 characters is rejected."""
    data = make_deck_data()
    data["title"] = "x" * 201
    _, error = clean_deck_input(data)
    assert error == "Title must be 200 characters or less."


def test_clean_deck_input_rejects_too_long_course():
    """A course over 50 characters is rejected."""
    data = make_deck_data()
    data["course"] = "x" * 51
    _, error = clean_deck_input(data)
    assert error == "Class must be 50 characters or less."


def test_clean_deck_input_needs_json():
    """A request with no JSON body is rejected."""
    _, error = clean_deck_input(None)
    assert error == "Request body must be JSON."


# ---------- edit codes ----------


def test_edit_code_is_not_saved_as_plain_text():
    """The hashed edit code is not the same as the real code."""
    assert hash_edit_code("secret123") != "secret123"


def test_correct_edit_code_is_accepted():
    """The right edit code passes the check."""
    assert edit_code_is_correct(hash_edit_code("secret123"), "secret123") is True


def test_wrong_edit_code_is_rejected():
    """A wrong edit code fails the check."""
    assert edit_code_is_correct(hash_edit_code("secret123"), "wrong") is False


def test_missing_edit_code_is_rejected():
    """A missing edit code fails the check."""
    assert edit_code_is_correct(hash_edit_code("secret123"), None) is False


# ---------- too many wrong edit codes ----------


def test_no_wrong_codes_is_not_locked():
    """A deck with no wrong codes tried is not locked."""
    assert is_locked_out(None, 1000) is False


def test_too_many_recent_wrong_codes_locks_the_deck():
    """Enough wrong codes, with the last one just now, locks the deck."""
    failures = {"failed_count": MAX_WRONG_EDIT_CODES, "last_failed_at": 1000}
    assert is_locked_out(failures, 1001) is True


def test_a_few_wrong_codes_do_not_lock_the_deck():
    """Fewer wrong codes than the limit don't lock the deck."""
    failures = {"failed_count": MAX_WRONG_EDIT_CODES - 1, "last_failed_at": 1000}
    assert is_locked_out(failures, 1001) is False


def test_lock_ends_after_the_wait():
    """Once the wait is over, the deck is unlocked again."""
    failures = {"failed_count": MAX_WRONG_EDIT_CODES, "last_failed_at": 1000}
    assert is_locked_out(failures, 1000 + LOCKOUT_SECONDS) is False


def test_count_wrong_code_adds_one():
    """Another wrong code soon after the last one adds to the count."""
    failures = {"failed_count": 2, "last_failed_at": 1000}
    assert count_wrong_code(failures, 1010) == 3


def test_count_wrong_code_starts_over_after_the_wait():
    """A wrong code long after the last one starts the count again at 1."""
    failures = {"failed_count": 4, "last_failed_at": 1000}
    assert count_wrong_code(failures, 1000 + LOCKOUT_SECONDS) == 1
