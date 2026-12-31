from datetime import date, datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo

import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field, model_validator

KYIV = ZoneInfo("Europe/Kyiv")
FRESH = timedelta(hours=12)


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Interval(StrictModel):
    space_id: str | None = Field(max_length=100)
    start: datetime
    end: datetime
    confirmed_at: datetime
    completed: bool

    @model_validator(mode="after")
    def valid(self):
        if any(value.tzinfo is None or value.utcoffset() != timedelta(0) for value in (self.start, self.end, self.confirmed_at)):
            raise ValueError("timestamps must be UTC")
        if not self.start < self.end or self.confirmed_at < self.start or self.confirmed_at > self.end:
            raise ValueError("invalid interval")
        return self


class SummaryRequest(StrictModel):
    day: date
    timezone: Literal["Europe/Kyiv"]
    spaces: list[str] = Field(max_length=200)
    intervals: list[Interval] = Field(max_length=10000)

    @model_validator(mode="after")
    def unique_spaces(self):
        if len(set(self.spaces)) != len(self.spaces) or any(not item or len(item) > 100 for item in self.spaces):
            raise ValueError("invalid spaces")
        if any(item.space_id is not None and item.space_id not in self.spaces for item in self.intervals):
            raise ValueError("unknown space")
        return self


def merged_minutes(parts: list[tuple[datetime, datetime]]) -> float:
    total = 0.0
    last: datetime | None = None
    for start, end in sorted(parts):
        if last is None or start >= last:
            total += (end - start).total_seconds() / 60
            last = end
        elif end > last:
            total += (end - last).total_seconds() / 60
            last = end
    return total


def summary(request: SummaryRequest) -> dict:
    day_start = datetime.combine(request.day, datetime.min.time(), KYIV).astimezone(timezone.utc)
    day_end = datetime.combine(request.day + timedelta(days=1), datetime.min.time(), KYIV).astimezone(timezone.utc)
    rows = []
    for item in request.intervals:
        first_end = min(item.end, item.start + FRESH)
        if item.confirmed_at <= first_end:
            first_end = min(item.end, item.confirmed_at + FRESH)
        windows = [(item.start, first_end)]
        if item.confirmed_at > first_end:
            windows.append((item.confirmed_at, min(item.end, item.confirmed_at + FRESH)))
        for start, end in windows:
            if max(start, day_start) < min(end, day_end):
                rows.append({"space": item.space_id, "start": max(start, day_start), "end": min(end, day_end)})
    frame = pd.DataFrame(rows, columns=["space", "start", "end"])
    if not frame.empty:
        # Parsed input and the bounds of the day name UTC differently; pandas needs one type per column.
        frame = frame.assign(start=pd.to_datetime(frame.start, utc=True), end=pd.to_datetime(frame.end, utc=True))
        frame = frame.loc[frame.end > frame.start]
    completed = [
        (item.end - item.start).total_seconds() / 60
        for item in request.intervals
        if item.completed and day_start <= item.end < day_end
    ]

    def metrics(selected: pd.DataFrame, start: datetime, end: datetime) -> dict:
        duration = (end - start).total_seconds() / 60
        if selected.empty:
            return {"occupiedMinutes": 0, "unknownMinutes": duration, "coverage": 0, "averageOccupied": 0}
        begins = selected.start.clip(lower=start)
        ends = selected.end.clip(upper=end)
        valid = ends > begins
        spans = list(zip(begins[valid], ends[valid]))
        occupied = merged_minutes(spans)
        counted = ((ends[valid] - begins[valid]).dt.total_seconds() / 60).sum()
        return {
            "occupiedMinutes": occupied,
            "unknownMinutes": duration - occupied,
            "coverage": occupied / duration,
            "averageOccupied": float(counted / duration),
        }

    hours = []
    points = pd.date_range(day_start, day_end, freq="h", inclusive="both").to_pydatetime()
    for start, end in zip(points, points[1:]):
        local = start.astimezone(KYIV)
        bucket = frame.loc[(frame.start < end) & (frame.end > start)] if not frame.empty else frame
        hours.append({
            "start": start.isoformat().replace("+00:00", "Z"),
            "localHour": local.strftime("%H:%M"),
            "offsetMinutes": int(local.utcoffset().total_seconds() / 60),
            "durationMinutes": (end - start).total_seconds() / 60,
            "yard": metrics(bucket, start, end),
            "spaces": {space: metrics(bucket.loc[bucket.space == space], start, end) for space in request.spaces},
        })
    return {
        "status": "ok",
        "day": request.day.isoformat(),
        "timezone": request.timezone,
        "hours": hours,
        "meanSessionMinutes": float(pd.Series(completed).mean()) if completed else None,
    }


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/summaries")
def summaries(request: SummaryRequest):
    return summary(request)
