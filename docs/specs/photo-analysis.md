# Photo analysis

Status: draft · 2027-01-02 · R3

## Problem

Can an existing detector locate visible cars on a flat yard plan? Five evening frames cannot support training or a reliability claim. **Unseen is unknown, never free.**

[Owner commands, model pin and checks](../../tools/photo-spike/README.md)

## Behavior and screen brief

1. Only the owner exports one current plan by yard UUID and downloads verified weights separately. Stop on missing geometry or hash mismatch.
2. In a trusted local browser the owner pairs four clockwise ground corners around the cars and a fifth interior check point away from diagonals, alternating photo and plan. Use the same order each time. Avoid roofs, slopes and collinear points. Measure 1–2 along a long curb between fixed corners, 1–4 across the yard to a gatepost base and optionally 1–3 diagonally. Enter straight tape lengths in metres.
3. For each recognizable car, SUV or van outline the visible extent and click its ground contact midpoint independently on the plan. On laptop or phone use ten clicks for five pairs, switch mode once, four vertices and one plan click per rectangular outline, then save. Stacked views need scrolling. Zoom and drag either view. Check the displayed fifth-point residual before Save. Retry a rejected pair immediately or replace any numbered pair while keeping cars. Reload warns on unsaved work. No automatic truth or occupancy changes.
4. Tune only on evening photos. Freeze before opening the January 3 day set. One final attempt consumes the holdout even after interruption. Keep the receipt. No retuning.

## Data and access

Obtain site permission and consent from affected people before capture or use. Exclude bystanders and identifying detail at capture. Stop on withdrawal. Owner only, offline local storage outside Git and cloud sync. No OCR, sharing, backups or external browser extensions. Close the page and server after use. Delete frames including originals, labels, geometry and temporary browser data immediately on withdrawal or after the single evaluation, with a proposed deadline of January 4. Empty trash. Retain only aggregate scores and a non-identifying freeze receipt. Inputs remain read-only to this tool.

[OpenCV Zoo YOLOX-S code and ONNX weights](https://github.com/opencv/opencv_zoo/tree/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/object_detection_yolox) explicitly cover all directory files under Apache-2.0. [Upstream YOLOX](https://github.com/Megvii-BaseDetection/YOLOX) is Apache-2.0. The COCO detector uses [COCO terms](https://cocodataset.org/#termsofuse), annotations CC BY 4.0, individual images subject to their authors' rights and Flickr terms. The weight license grants no image rights. No training data distributed. [OpenCV wheels](https://github.com/opencv/opencv-python) use MIT packaging, Apache-2.0 core and bundled third-party notices. [NumPy](https://github.com/numpy/numpy) uses BSD-3-Clause. No Ultralytics dependency.

## Decisions and open questions

**NOT agreed. Owner must decide before any measurement.** Proposed visible precision ≥0.90 to limit false cars, recall ≥0.85 to expose missed cars and median matched position error ≤1 m (roughly half a car width, inadequate for clearance). Report counts and worst error too. Undefined denominators stay unknown. Pool frames, greedily match confidence-ordered car boxes once to visible outline bounds at IoU ≥0.50. Project box bottom centre via per-frame least-squares homography and compare with independent plan clicks in metres. This includes calibration and annotation uncertainty. Report absolute tape versus plan discrepancies separately, never subtract them from method error.

Pool COCO car (2) and truck (7) before suppression since vans and SUVs can receive either class. Freight trucks remain outside the labelled target. Any defined score below its acceptance target fails even if no position is available.

Calibration safeguards are proposed separately from the owner’s accuracy targets. Require clockwise convex corners, consistent orientation and minimum triangle altitude above 2% of its longest side in each view to avoid unstable fits. Fit only the first four and reject a fifth-point discrepancy above 1 m. Before inference reject a tape discrepancy above max(0.5 m, 10% of the tape length) to flag wrong endpoints or scale. These checks cannot prove correspondence. The owner checks the same fixed landmarks visually across frames.

## Data format

Private JSON only. The plan is an array of metre polylines. Labels keyed by split and plan and frame hashes contain pairs of pixel and metre points plus cars as pixel polygons with an independent metre point. A replaced frame needs new labels. No changes to saved yards. A loopback-only sandbox, token and origin checks protect local labelling. Unsupported visible files stop the batch. Re-encoded images stay in memory.

## Acceptance table

| Line | Check                                                     | Result  |
| ---- | --------------------------------------------------------- | ------- |
| 1    | Fictional geometry allowlist, checksum and offline denial | Pass · test_export, test_metrics, test_offline |
| 2–3  | Artificial frame, label and reload, invalid input         | Pass · test_browser, five pairs and one car restored, invalid write rejected |
| 4    | Known metrics, altered freeze and repeat refusal          | Pass · test_metrics, test_workflow including missing truth before final |

The fictional loopback page showed numbered pairs and matching A1 markers side by side at 1440 × 900 and stacked at 390 × 844 in both themes. No horizontal overflow at 320 px. Local evidence under `~/spgs-private/photo-spike/artificial.C4KpNY/` uses 390light.png, 390dark.png, 1440light.png and 1440dark.png. Repository `make check` passed, as did the ten spike tests and a standalone export from another directory with mocked Docker. Independent review belongs to the coordinator.

## Left out

No live database or real-photo testing by developers, training, virtual markings, app integration, automatic deletion or parking advice.
