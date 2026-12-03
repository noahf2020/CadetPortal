"""
test_portal_routes.py

Tests for the portal's info routes in app.py: quick links, ferry, shuttle,
announcements, the Uniform of the Day settings, and the health check.
Uses the TEST database (see conftest.py), never the real one. Each test puts
in only the data it needs.
"""

import json

from db import run_change
from storage import save_setting

# A small ferry schedule, in the same shape as starting_data.STARTING_FERRY.
TEST_FERRY = {
    "note": "Test ferry.",
    "schedule": [{"day": "Weekdays", "departs": "West Point", "times": ["07:00"]}],
}


def save_schedule(name, schedule):
    """Save a ferry or shuttle schedule in the test database (replacing any old one)."""
    run_change("DELETE FROM schedules WHERE name = %s", (name,))
    run_change("INSERT INTO schedules (name, data) VALUES (%s, %s)", (name, json.dumps(schedule)))


def add_announcement(title, date):
    """Add one announcement to the test database."""
    run_change(
        "INSERT INTO announcements (title, body, author, date) VALUES (%s, %s, %s, %s)",
        (title, "Body text.", "CPT Smith", date),
    )


# ---------- GET /api/links ----------


def test_links_come_back_in_order(client):
    """Quick links are sent in their saved order (position), not by name."""
    run_change("DELETE FROM links")
    run_change(
        "INSERT INTO links (position, name, description, url, category) VALUES (%s, %s, %s, %s, %s)",
        (1, "Citemate", "Citations.", "https://citemate.dev", "Academics"),
    )
    run_change(
        "INSERT INTO links (position, name, description, url, category) VALUES (%s, %s, %s, %s, %s)",
        (0, "Regulation Wizard", "Regulations.", "https://regulationwizard.com/", "Military"),
    )
    links = client.get("/api/links").get_json()
    assert [link["name"] for link in links] == ["Regulation Wizard", "Citemate"]
    assert links[0]["category"] == "Military"


# ---------- GET /api/ferry and /api/shuttle ----------


def test_ferry_is_running_by_default(client):
    """With no ferry_running setting saved, the ferry counts as running."""
    save_schedule("ferry", TEST_FERRY)
    ferry = client.get("/api/ferry").get_json()
    assert ferry["running"] is True
    assert ferry["schedule"][0]["times"] == ["07:00"]


def test_ferry_off_for_the_season(client):
    """Setting ferry_running to "false" tells the webpage the ferry isn't running."""
    save_schedule("ferry", TEST_FERRY)
    save_setting("ferry_running", "false")
    ferry = client.get("/api/ferry").get_json()
    assert ferry["running"] is False


def test_missing_shuttle_gives_clear_error(client):
    """With no shuttle schedule saved, the API gives a clear 404 message."""
    run_change("DELETE FROM schedules WHERE name = %s", ("shuttle",))
    response = client.get("/api/shuttle")
    assert response.status_code == 404
    assert response.get_json()["error"] == "No shuttle schedule yet."


# ---------- GET /api/announcements ----------


def test_announcements_are_newest_first(client):
    """Announcements come back newest first, whatever order they were added in."""
    run_change("DELETE FROM announcements")
    add_announcement("Old news", "2026-10-01")
    add_announcement("New news", "2026-12-01")
    add_announcement("Middle news", "2026-11-01")
    announcements = client.get("/api/announcements").get_json()
    titles = [item["title"] for item in announcements]
    assert titles == ["New news", "Middle news", "Old news"]
    assert announcements[0]["date"] == "2026-12-01"  # dates are sent as text


# ---------- GET /api/uod with the uod_live setting ----------


def test_uod_default_while_live_data_is_off(client):
    """With uod_live off, the API sends the default uniform, marked as not live."""
    save_setting("uod_live", "false")
    save_setting("uod_default", "LSAF")
    uod = client.get("/api/uod").get_json()
    assert uod["uniform"] == "LSAF"
    assert uod["live"] is False


# ---------- GET /api/health ----------


def test_health_check_reaches_the_database(client):
    """The health check says the database is connected."""
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.get_json() == {"status": "ok", "database": "connected"}
