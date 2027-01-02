import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
import uuid


def require(ok):
    if not ok:
        raise ValueError()


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def private(path):
    root = Path.home() / "spgs-private/photo-spike"
    require(root.resolve() == root and path.resolve() == root)
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    root.chmod(0o700)
    return root


def save(path, value, once=False):
    raw = (
        value
        if isinstance(value, bytes)
        else json.dumps(value, allow_nan=False).encode()
    )
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        temp.write(raw)
    try:
        if once:
            os.link(temp.name, path)
        else:
            os.replace(temp.name, path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


def number(n):
    return type(n) in (float, int) and math.isfinite(n) and abs(n) <= 1e6


def geometry(layout):
    require(layout["schemaVersion"] == 1)

    def line(points, closed=False):
        require(len(points) >= (3 if closed else 2))
        xy = [[p["x"], p["y"]] for p in points]
        require(all(number(v) for pair in xy for v in pair))
        return xy + xy[: int(closed)]

    lines = [line(layout["boundary"]["vertices"], True)]
    for field in ("obstacles", "parkingZones"):
        lines.extend(line(item["polygon"], True) for item in layout[field])
    lines.extend(line(item["path"]) for item in layout["barriers"])
    lines.extend(line([item["start"], item["end"]]) for item in layout["entrances"])
    return lines


def export(root, yard):
    # UUID canonicalization prevents input from introducing SQL or psql commands.
    query = f"""BEGIN READ ONLY;
        SELECT layout FROM public.yards y JOIN public.layout_versions l
        ON y.id=l.yard_id AND y.revision=l.revision
        WHERE y.id='{uuid.UUID(yard)}'::uuid;
        COMMIT;"""
    result = subprocess.run(
        [
            "docker",
            "--host",
            f"unix://{Path.home()}/.docker/run/docker.sock",
            "compose",
            "-p",
            "spgs",
            "exec",
            "-T",
            "db",
            "sh",
            "-c",
            'exec psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        input=query.encode(),
        capture_output=True,
        check=True,
        timeout=30,
    )
    save(root / "plan.json", geometry(json.loads(result.stdout)))
