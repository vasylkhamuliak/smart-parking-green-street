from datetime import date

from fastapi.testclient import TestClient

from analytics.generate import history
from analytics.main import SummaryRequest, app, summary


def request(day="2026-01-01", intervals=None, spaces=None):
    return SummaryRequest(day=date.fromisoformat(day), timezone="Europe/Kyiv", spaces=spaces or [], intervals=intervals or [])


def interval(start, end, space=None):
    return {"space_id": space, "start": start, "end": end, "confirmed_at": start, "completed": True}


def test_manual_count_and_gap():
    result = summary(request(intervals=[interval("2025-12-31T23:30:00Z", "2026-01-01T00:30:00Z", "a")], spaces=["a"]))
    hour = next(item for item in result["hours"] if item["localHour"] == "01:00")
    assert hour["yard"] == {"occupiedMinutes": 30, "unknownMinutes": 30, "coverage": 0.5, "averageOccupied": 0.5}
    assert hour["spaces"]["a"] == hour["yard"]
    assert result["hours"][5]["yard"]["unknownMinutes"] == 60


def test_overnight_and_clock_changes():
    overnight = summary(request(intervals=[interval("2025-12-31T21:30:00Z", "2026-01-01T00:30:00Z")]))
    assert overnight["hours"][0]["yard"]["occupiedMinutes"] == 60
    assert len(summary(request("2026-03-29"))["hours"]) == 23
    repeated = summary(request("2026-10-25"))["hours"]
    assert len(repeated) == 25
    assert len([item for item in repeated if item["localHour"] == "03:00"]) == 2


def test_zero_and_generator():
    empty = summary(request())
    assert empty["meanSessionMinutes"] is None
    assert all(item["yard"]["coverage"] == 0 for item in empty["hours"])
    assert history() == history() and len(history()) == 180


def test_expired_gap_and_open_session():
    session = interval("2025-12-31T20:00:00Z", "2026-01-02T00:00:00Z")
    session["confirmed_at"] = "2026-01-01T18:00:00Z"
    session["completed"] = False
    result = summary(request(intervals=[session]))
    assert result["hours"][12]["yard"]["unknownMinutes"] == 60
    assert result["hours"][20]["yard"]["occupiedMinutes"] == 60
    assert result["meanSessionMinutes"] is None


def test_sessions_that_reach_past_an_hour_on_both_sides():
    rows = [
        interval(f"2026-01-01T0{index}:10:00Z", f"2026-01-01T0{index + 3}:00:00Z", str(index))
        for index in range(5)
    ]
    response = TestClient(app).post(
        "/summaries",
        json={"day": "2026-01-01", "timezone": "Europe/Kyiv", "spaces": [str(i) for i in range(5)], "intervals": rows},
    )
    assert response.status_code == 200
    assert response.json()["hours"][4]["yard"]["occupiedMinutes"] == 60


def test_reject_identity_fields():
    payload = {"day": "2026-01-01", "timezone": "Europe/Kyiv", "spaces": [], "intervals": [{**interval("2026-01-01T00:00:00Z", "2026-01-01T01:00:00Z"), "plate": "FICTIONAL"}]}
    assert TestClient(app).post("/summaries", json=payload).status_code == 422
