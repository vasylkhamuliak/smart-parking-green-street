# Owner runbook · macOS

Read the [draft and consent rules](../../docs/specs/photo-analysis.md) first. Decide precision, recall and median error targets **before measuring anything**. The suggested 0.90, 0.85 and 1.0 m are unapproved. Never send inputs or identifiers to another person, including in chat. Use a trusted local Mac, unsynced browser with extensions off, Docker Desktop's local socket and the existing main Compose project named `spgs`. No app stack is needed here.

## Export only the current plan

From any directory, replace `<YARD_UUID>` with the UUID after `/yards/` in the application URL `/yards/<id>`. This selects exactly one yard, even when several exist.

```sh
uv run --locked --no-build --project /Users/vasyl/orca/workspaces/spgs/photo-spike/tools/photo-spike --directory /Users/vasyl/orca/workspaces/spgs/photo-spike/tools/photo-spike python -B spike.py --dir "$HOME/spgs-private/photo-spike" export --yard '<YARD_UUID>'
```

Stop on any error. The read-only export writes only numeric metre polylines for the boundary, obstacles, zones, gates and barriers to `~/spgs-private/photo-spike/plan.json` (0600). Names, IDs, snapshots, history, spaces, photos and other records are excluded. Avoid changing the plan during the experiment.

## Remaining owner commands in order

Start in the **main checkout** containing the photo directory. Use a single zsh session. Enter paths without extra quotes at the prompts.

```sh
MAIN="$PWD"
cd /Users/vasyl/orca/workspaces/spgs/photo-spike/tools/photo-spike
PRIVATE="$HOME/spgs-private/photo-spike"
spike() { .venv/bin/python -B spike.py --dir "$PRIVATE" "$@"; }
spike download
spike probe
```

The explicit download fetches [YOLOX-S 2022nov ONNX](https://github.com/opencv/opencv_zoo/blob/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/object_detection_yolox/object_detection_yolox_2022nov.onnx) from OpenCV Zoo.
SHA-256 `c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063` is checked at download and again over the exact bytes passed to OpenCV DNN. No pickle or training. Python 3.13, opencv-python-headless 4.12.0.88 and NumPy 2.2.6 provide image decoding, homography and CPU inference without a framework or model cache. Only these two wheels appear in the lock. Probe must report network_denied 1. Disconnect the Mac now. Both detection commands also enforce sandbox-exec deny network and offline flags.

```sh
read -r 'EVENING?Absolute evening directory: '
spike label-evening --photos "$EVENING"
```

The browser opens automatically on 127.0.0.1:8765. Use one tab. Use a small directory of original JPEG or PNG files only, up to 50 MB and 50 megapixels each. Other extensions and hidden files are skipped. Verify the photo count. Input order is filename order. No EXIF is served. Never move day frames into the evening set.

1. For every frame click the same four ground features in order, first photo then plan for each pair. Spread them around the cars. Use a curb corner (1), far corner along that curb (2), diagonally opposite pavement joint (3) and opposite gatepost foot (4). Add extra pairs if useful.
2. Select Авто. Outline one visible car at a time with at least three photo clicks and finish it with one independent plan click at the midpoint of the visible wheel contact line. Include partial cars if recognizable. Do not infer hidden cars. Use Скасувати крок to undo.
3. Зберегти saves one frame, including frames with zero cars. Далі advances. Check every frame, close the tab and press Ctrl+C in the terminal. No overlays or crops are written. The label filenames use content hashes. Reopening the command restores saved labels.

Measure straight segments 1–2, 1–4 and optionally 1–3. Enter metres using decimal points. The first two lengths are required. Use your agreed targets. Confidence 0.35 is an initial detection setting. Tune only on evening frames.

```sh
read -r 'P?Minimum precision: '
read -r 'R?Minimum recall: '
read -r 'M?Maximum median error in metres: '
read -r 'LONG?1-2 metres: '
read -r 'CROSS?1-4 metres: '
read -r 'DIAG?1-3 metres or empty: '
spike tune --photos "$EVENING" --targets "$P" "$R" "$M" --confidence 0.35 --tape "$LONG" "$CROSS" ${DIAG:+"$DIAG"}
```

Review tune.json. Plan errors are mean absolute discrepancies across frames in tape input order. Method errors are in metres for matched cars only. Null means unavailable. No observations establish free space. When satisfied, lock the last successful run before opening the day set.

```sh
spike freeze
DAY="$MAIN/private-yard/photos/2027-01-03"
spike label-day --photos "$DAY"
```

Repeat the same manual labelling protocol without looking at predictions. Close the tab and press Ctrl+C. Confirm all day photos are present and labelled, then run once.

```sh
spike final --photos "$DAY"
```

The frozen hash covers code, page, dependency lock, model checksum, plan hash, targets, confidence and tape inputs. An exclusive final-started.json receipt precedes inference after batch validation. Interruption consumes the attempt. Keep that receipt. This local guard assumes an honest operator. It cannot detect deliberate file deletion or copied and renamed holdouts. After recording aggregate final.json, follow the deletion rules, including removing tuned.json and frozen.json with tape values. Never publish private files.

## Fictional checks only

From this directory with dependencies installed, run `.venv/bin/python -m unittest -v`. For all five checks set TEST_MODEL to the verified ONNX path and BROWSER_CHECK to a directory for fictional screenshots under the private root. Use the repository Playwright installation or set NODE_PATH to its node_modules directory and CHROME to its Chromium executable. The tests create a separate temporary home under the private root, mock Docker with fictional records and never connect to PostgreSQL. They exercise synthetic frames only. Known boxes test matching independently of detector accuracy.
