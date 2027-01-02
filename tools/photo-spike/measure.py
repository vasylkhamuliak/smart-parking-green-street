import math
from statistics import median

import cv2
import numpy as np

from storage import number, require


def validate(labels, image, plan):
    points = np.array([p for line in plan for p in line])
    low, high = points.min(axis=0), points.max(axis=0)

    def point(p, photo):
        require(isinstance(p, list) and len(p) == 2 and all(map(number, p)))
        if photo:
            require(0 <= p[0] <= image.shape[1] and 0 <= p[1] <= image.shape[0])
        else:
            require((low <= p).all() and (high >= p).all())

    require(set(labels) == {"pairs", "cars"})
    pairs = labels["pairs"]
    require(4 <= len(pairs) <= 100 and len(labels["cars"]) <= 500)
    for pixel, ground in pairs:
        point(pixel, True)
        point(ground, False)
    for polygon, ground in labels["cars"]:
        require(3 <= len(polygon) <= 500)
        for p in polygon:
            point(p, True)
        require(cv2.contourArea(np.float32(polygon)) > 0)
        point(ground, False)
    src, dst = np.float64(pairs).transpose(1, 0, 2)
    for plane in (src, dst):
        require(len(np.unique(plane, axis=0)) == len(pairs))
        require(np.linalg.matrix_rank(plane - plane.mean(axis=0)) == 2)
    matrix, _ = cv2.findHomography(src, dst, 0)
    require(matrix is not None and np.linalg.matrix_rank(matrix) == 3)
    return matrix


def iou(box, polygon):
    x, y, w, h = box
    a, b = np.min(polygon, axis=0)
    c, d = np.max(polygon, axis=0)
    overlap = max(0, min(x + w, c) - max(x, a)) * max(0, min(y + h, d) - max(y, b))
    return overlap / (w * h + (c - a) * (d - b) - overlap)


def evaluate(frames, tape, targets):
    cars = detections = photos = 0
    errors = []
    discrepancies = [[] for _ in tape]
    for labels, matrix, boxes in frames:
        photos += 1
        remaining = labels["cars"].copy()
        cars += len(remaining)
        detections += len(boxes)
        points = [p for _, p in labels["pairs"]]
        for idx, length in enumerate(tape):
            discrepancies[idx].append(
                abs(math.dist(points[0], points[(1, 3, 2)[idx]]) - length)
            )
        for box in boxes:
            if not remaining:
                break
            score, index = max(
                (iou(box, poly), i) for i, (poly, _) in enumerate(remaining)
            )
            if score < 0.5:
                continue
            _, ground = remaining.pop(index)
            x, y, w, h = box
            projected = matrix @ [x + w / 2, y + h, 1]
            require(abs(projected[2]) > 1e-9)
            errors.append(math.dist(projected[:2] / projected[2], ground))
    hits = len(errors)
    precision = hits / detections if detections else None
    recall = hits / cars if cars else None
    position = median(errors) if hits else None
    passed = (
        None
        if not hits
        else int(
            precision >= targets[0] and recall >= targets[1] and position <= targets[2]
        )
    )
    return dict(
        photos=photos,
        cars=cars,
        detections=detections,
        matched=hits,
        precision=precision,
        recall=recall,
        method_median_m=position,
        method_max_m=max(errors, default=None),
        plan_mean_absolute_m=[sum(group) / photos for group in discrepancies],
        meets_targets=passed,
    )
