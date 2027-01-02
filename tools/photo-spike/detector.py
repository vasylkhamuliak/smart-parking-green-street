import subprocess

import cv2
import numpy as np

from storage import digest, require, save

REV = "48b10fa505aeb51fbd127fc60a5c660040e823b7"
SHA = "c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063"
URL = (
    f"https://media.githubusercontent.com/media/opencv/opencv_zoo/{REV}/"
    "models/object_detection_yolox/object_detection_yolox_2022nov.onnx"
)


def download(path):
    raw = subprocess.check_output(["/usr/bin/curl", "-qfsS", "--max-time", "180", URL])
    require(digest(raw) == SHA)
    save(path, raw)


def load(path):
    raw = path.read_bytes()
    require(digest(raw) == SHA)
    return cv2.dnn.readNetFromONNX(np.frombuffer(raw, np.uint8))


def detect(net, image, confidence):
    height, width = image.shape[:2]
    scale = 640 / max(height, width)
    resized = cv2.resize(image, (int(width * scale), int(height * scale)))
    padded = np.full((640, 640, 3), 114, np.uint8)
    padded[: resized.shape[0], : resized.shape[1]] = resized
    net.setInput(cv2.dnn.blobFromImage(padded, swapRB=True))
    rows = net.forward()[0]
    require(rows.shape == (8400, 85))
    anchors = np.array(
        [
            (x, y, stride)
            for stride in (8, 16, 32)
            for y in range(640 // stride)
            for x in range(640 // stride)
        ]
    )
    # COCO car (2) and truck (7) share one target and suppression pass.
    scores = rows[:, 4] * np.maximum(rows[:, 7], rows[:, 12])
    cars = np.isin(rows[:, 5:].argmax(axis=1), [2, 7]) & (scores >= confidence)
    grid = anchors[cars]
    size = np.exp(rows[cars, 2:4]) * grid[:, 2:] / scale
    origin = (rows[cars, :2] + grid[:, :2]) * grid[:, 2:] / scale - size / 2
    lo = origin.clip(0, [width, height])
    hi = (origin + size).clip(0, [width, height])
    valid = (hi > lo).all(axis=1)
    boxes = np.hstack((lo, hi - lo))[valid].tolist()
    keep = cv2.dnn.NMSBoxes(boxes, scores[cars][valid].tolist(), confidence, 0.5)
    return [boxes[i] for i in keep]
