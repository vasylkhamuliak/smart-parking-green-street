import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

import cv2
import numpy as np

import detector
from label import server
from measure import evaluate, validate
from storage import export, save

HERE = Path(__file__).resolve().parent
PLAN = [[[0, 0], [12, 0], [12, 9], [0, 9], [0, 0]]]
TRUTH = dict(
    pairs=[[[x * 50, y * 50], [x, y]] for x, y in PLAN[0][:-1]],
    cars=[[[[200, 150], [400, 150], [400, 250], [200, 250]], [6, 5]]],
)


class Spike(unittest.TestCase):
    def setUp(self):
        parent = Path.home() / "spgs-private/photo-spike"
        parent.mkdir(parents=True, exist_ok=True)
        temp = tempfile.TemporaryDirectory(dir=parent)
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.root = self.home / "spgs-private/photo-spike"
        self.root.mkdir(parents=True)
        self.image = np.full((450, 600, 3), 200, np.uint8)
        cv2.rectangle(self.image, (200, 150), (400, 250), (125, 85, 45), -1)

    def test_export(self):
        vertices = [dict(x=x, y=y, label="fiction") for x, y in PLAN[0][:-1]]
        layout = dict(
            schemaVersion=1,
            boundary=dict(vertices=vertices),
            obstacles=[],
            parkingZones=[],
            barriers=[],
            entrances=[],
            cars=["fiction"],
            name="fiction",
        )
        with patch("storage.subprocess.run") as db:
            db.return_value.stdout = json.dumps(layout)
            export(self.root, "00000000-0000-0000-0000-000000000001")
            query = db.call_args.kwargs["input"]
            self.assertIn(b"BEGIN READ ONLY", query)
            self.assertIn(b"y.revision=l.revision", query)
            self.assertIn(b"000000000001", query)
            with self.assertRaises(ValueError):
                export(self.root, "';DROP TABLE fictional;")
            db.assert_called_once()
        file = self.root / "plan.json"
        self.assertEqual(file.stat().st_mode & 0o777, 0o600)
        self.assertEqual(json.loads(file.read_bytes()), PLAN)

    def test_metrics(self):
        matrix = validate(TRUTH, self.image, PLAN)
        report = evaluate(
            [(TRUTH, matrix, [[200, 150, 200, 100]] * 2)], [11, 9], [0.9, 0.85, 1]
        )
        self.assertEqual(report["precision"], 0.5)
        self.assertEqual(report["recall"], 1)
        self.assertAlmostEqual(report["method_median_m"], 0)
        self.assertEqual(report["plan_mean_absolute_m"], [1, 0])
        with self.assertRaises(ValueError):
            validate(
                dict(cars=[], pairs=[[[i, i], [i, i]] for i in range(4)]),
                self.image,
                PLAN,
            )
        model = self.root / "model.onnx"
        save(model, b"bad")
        with self.assertRaises(ValueError):
            detector.load(model)

    def cli(self, *args, fail=False):
        result = subprocess.run(
            [sys.executable, HERE / "spike.py", "--dir", self.root, *args],
            capture_output=True,
            env=dict(os.environ, HOME=str(self.home)),
        )
        self.assertEqual(result.returncode != 0, fail, result.stderr)
        if not fail and result.stdout:
            return json.loads(result.stdout)

    def test_offline(self):
        self.assertEqual(self.cli("probe"), dict(network_denied=1))

    @unittest.skipUnless(os.getenv("TEST_MODEL"), "explicit downloaded model required")
    def test_workflow(self):
        from spike import frames
        from storage import digest

        save(self.root / "model.onnx", Path(os.environ["TEST_MODEL"]).read_bytes())
        save(self.root / "plan.json", PLAN)
        evening = self.home / "evening"
        day = self.home / "2027-01-03"
        for folder in (evening, day):
            folder.mkdir()
            cv2.imwrite(str(folder / "fiction.png"), self.image)
            image, path = next(
                frames(
                    folder, self.root, folder == day, digest(json.dumps(PLAN).encode())
                )
            )
            save(path, TRUTH)
        args = [
            "--targets",
            ".9",
            ".85",
            "1",
            "--confidence",
            ".35",
            "--tape",
            "12",
            "9",
        ]
        self.cli("tune", "--photos", day, *args, fail=True)
        self.assertEqual(self.cli("tune", "--photos", evening, *args)["cars"], 1)
        self.cli("freeze")
        self.cli("tune", "--photos", evening, *args, fail=True)
        frozen = self.root / "frozen.json"
        raw = frozen.read_bytes()
        save(frozen, raw.replace(b"0.35", b"0.36"))
        self.cli("final", "--photos", day, fail=True)
        save(frozen, raw)
        path.unlink()
        self.cli("final", "--photos", day, fail=True)
        self.assertFalse((self.root / "final-started.json").exists())
        save(path, TRUTH)
        self.assertEqual(self.cli("final", "--photos", day)["photos"], 1)
        self.cli("final", "--photos", day, fail=True)

    @unittest.skipUnless(os.getenv("BROWSER_CHECK"), "explicit browser test required")
    def test_browser(self):
        path = self.root / "labels.json"
        http, url = server([(self.image, path)], PLAN, 18765)
        with http:
            threading.Thread(target=http.serve_forever, daemon=True).start()
            try:
                subprocess.run(["node", HERE / "browser.cjs", url], check=True)
                validate(json.loads(path.read_bytes()), self.image, PLAN)
            finally:
                http.shutdown()
