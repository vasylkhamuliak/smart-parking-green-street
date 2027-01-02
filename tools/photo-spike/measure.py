from itertools import combinations
import math
from statistics import median

import cv2
import numpy as np

from storage import number, require


def check_pairs(pairs, image, plan):
    """Fit four clockwise corners. Keep the interior fifth point independent."""
    require(1 <= len(pairs) <= 5)
    for pixel, ground in pairs:
        check_point(pixel, image, plan, True)
        check_point(ground, image, plan, False)
    src, dst = np.float64(pairs).transpose(1, 0, 2)
    for plane in (src, dst):
        require(len(np.unique(plane, axis=0)) == len(pairs))
    for i, j, k in combinations(range(len(pairs)), 3):
        signs = []
        for plane in (src, dst):
            a, b, c = plane[[i, j, k]]
            u, v = b - a, c - a
            area = u[0] * v[1] - u[1] * v[0]
            # Altitude divided by longest side, invariant under changes of units.
            longest = max(math.dist(a, b), math.dist(a, c), math.dist(b, c))
            require(abs(area) > 0.02 * longest**2)
            signs.append(area > 0)
        require(signs[0] == signs[1])
        if k < 4 or j == i + 1:
            require(signs[0])
        elif (i, j) == (0, 3):
            require(not signs[0])
    if len(pairs) < 5:
        return None, None
    matrix, _ = cv2.findHomography(src[:4], dst[:4], 0)
    require(matrix is not None and np.linalg.matrix_rank(matrix) == 3)
    weights = src @ matrix[2, :2] + matrix[2, 2]
    require(np.all(weights > 1e-9) or np.all(weights < -1e-9))
    projected = matrix @ [*src[4], 1]
    residual = math.dist(projected[:2] / projected[2], dst[4])
    require(math.isfinite(residual))
    return matrix, residual


def tape_errors(pairs, tape):
    errors = []
    for idx, length in zip((1, 3, 2), tape):
        error = abs(math.dist(pairs[0][1], pairs[idx][1]) - length)
        if error > max(0.5, 0.10 * length):
            raise TapeMismatch(f"Check tape and plan pair 1-{idx + 1}.")
        errors.append(error)
    return errors


class TapeMismatch(ValueError):
    pass


def check_point(p, image, plan, photo):
    points = np.array([p for line in plan for p in line])
    low, high = points.min(axis=0), points.max(axis=0)

    require(isinstance(p, list) and len(p) == 2 and all(map(number, p)))
    if photo:
        require(0 <= p[0] <= image.shape[1] and 0 <= p[1] <= image.shape[0])
    else:
        require((low <= p).all() and (high >= p).all())


def validate(labels, image, plan):
    require(set(labels) == {"pairs", "cars"})
    pairs = labels["pairs"]
    require(len(labels["cars"]) <= 500)
    matrix, residual = check_pairs(pairs, image, plan)
    require(residual is not None and residual <= 1)
    for polygon, ground in labels["cars"]:
        require(3 <= len(polygon) <= 500)
        for p in polygon:
            check_point(p, image, plan, True)
        require(cv2.contourArea(np.float32(polygon)) > 0)
        check_point(ground, image, plan, False)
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
        for group, error in zip(discrepancies, tape_errors(labels["pairs"], tape)):
            group.append(error)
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
    if (precision is not None and precision < targets[0]) or (
        recall is not None and recall < targets[1]
    ):
        passed = 0
    else:
        passed = None if position is None else int(position <= targets[2])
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
