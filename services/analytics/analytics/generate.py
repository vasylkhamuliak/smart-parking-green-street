"""Deterministic fictional history for local tests and demonstrations."""

from datetime import date, datetime, timedelta, timezone


def history() -> list[dict]:
    first = datetime.combine(date(2026, 1, 1), datetime.min.time(), timezone.utc)
    result = []
    for day in range(30):
        for space in range(6):
            start = first + timedelta(days=day, hours=6 + space)
            end = start + timedelta(hours=2 + (day + space) % 3)
            result.append({
                "space_id": f"fictional-space-{space + 1}",
                "start": start.isoformat(),
                "end": end.isoformat(),
                "confirmed_at": start.isoformat(),
                "completed": True,
            })
    return result
