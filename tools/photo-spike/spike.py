import argparse
import errno
import json
import os
from pathlib import Path
import socket
import sys

from storage import digest, export, number, private, require, save

HERE = Path(__file__).resolve().parent
DAY = "2027-01-03"


def isolate(loopback):
    profile = "(version 1)(allow default)(deny network*)"
    if loopback:
        profile += (
            '(allow network-bind network-inbound (local ip "localhost:*"))'
            '(allow network-outbound (remote ip "localhost:*"))'
        )
    if os.getenv("SPIKE_SANDBOX") != "1":
        os.environ.update(
            SPIKE_SANDBOX="1",
            HF_HUB_OFFLINE="1",
            TRANSFORMERS_OFFLINE="1",
            UV_OFFLINE="1",
            OPENCV_OPENCL_RUNTIME="disabled",
            OPENCV_LOG_LEVEL="OFF",
        )
        os.execv(
            "/usr/bin/sandbox-exec",
            [
                "sandbox-exec",
                "-p",
                profile,
                sys.executable,
                "-B",
                *sys.argv,
            ],
        )
    # A marker alone cannot bypass enforcement. A TCP refusal is not a sandbox denial.
    with socket.socket() as probe:
        probe.setblocking(False)
        require(probe.connect_ex(("192.0.2.1", 9)) == errno.EPERM)
    with socket.socket() as probe:
        if loopback:
            with socket.socket() as listener:
                listener.bind(("127.0.0.1", 0))
                listener.listen()
                require(probe.connect_ex(listener.getsockname()) == 0)
        else:
            require(probe.connect_ex(("127.0.0.1", 9)) == errno.EPERM)


def read(path):
    require(not path.is_symlink())
    return json.loads(path.read_bytes())


def frames(folder, root, day, plan_hash):
    import cv2
    import numpy as np

    folder = folder.resolve(strict=True)
    require((folder.name == DAY) if day else DAY not in folder.parts)
    seen = set()
    for file in sorted(folder.iterdir()):
        if file.name.startswith("."):
            continue
        if file.suffix.lower() not in (".jpg", ".jpeg", ".png"):
            sys.exit(
                "Unsupported input. Use a folder containing only JPEG or PNG files."
            )
        require(
            not file.is_symlink()
            and file.is_file()
            and file.stat().st_size <= 50_000_000
        )
        raw = file.read_bytes()
        key = digest(raw)
        require(key not in seen)
        seen.add(key)
        image = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
        require(image is not None)
        yield image, root / f"{'day' if day else 'evening'}-{plan_hash}-{key}.json"
    require(seen)


def fingerprint(config):
    files = [
        "spike.py",
        "storage.py",
        "measure.py",
        "detector.py",
        "label.py",
        "page.html",
        "uv.lock",
    ]
    return digest(
        json.dumps(config, sort_keys=True).encode()
        + b"".join((HERE / f).read_bytes() for f in files)
    )


def run(args):
    os.umask(0o077)
    os.environ.update(OPENCV_IO_MAX_IMAGE_PIXELS="50000000", OPENCV_LOG_LEVEL="OFF")
    action = args.action
    loopback = action.startswith("label-") or action == "probe-loopback"
    if loopback or action in ("tune", "final", "probe"):
        isolate(loopback)
        if action == "probe-loopback":
            print('{"network_denied":1,"loopback":1}')
            return
        if action == "probe":
            print('{"network_denied": 1}')
            return
    root = private(args.dir)
    if action == "export":
        return export(root, args.yard)
    import detector
    from measure import evaluate, validate, tape_errors, TapeMismatch

    model = root / "model.onnx"
    if action == "download":
        return detector.download(model)
    receipt = root / "final-started.json"
    if receipt.exists():
        sys.exit("Final run already consumed.")
    frozen = root / "frozen.json"
    plan = read(root / "plan.json")
    plan_hash = digest(json.dumps(plan).encode())
    day = action in ("label-day", "final")
    if day or action == "freeze":
        record = read(frozen if day else root / "tuned.json")
        config = record["config"]
        require(record["hash"] == fingerprint(config) and config["plan"] == plan_hash)
        if action == "freeze":
            save(frozen, record, once=True)
            return
    else:
        require(not frozen.exists())
    stream = frames(args.photos, root, day, plan_hash)
    if action.startswith("label"):
        from label import serve

        return serve(list(stream), plan, args.port)
    if action == "tune":
        require(
            len(args.tape) in (2, 3) and all(number(v) and v > 0 for v in args.tape)
        )
        require(
            0 < args.confidence < 1
            and all(0 < n <= 1 for n in args.targets[:2])
            and number(args.targets[2])
            and args.targets[2] > 0
        )
        config = dict(
            confidence=args.confidence,
            targets=args.targets,
            tape=args.tape,
            plan=plan_hash,
            model=detector.SHA,
        )
        record = dict(config=config, hash=fingerprint(config))
    net = detector.load(model)

    def validated():
        for image, path in stream:
            labels = read(path)
            matrix = validate(labels, image, plan)
            try:
                tape_errors(labels["pairs"], config["tape"])
            except TapeMismatch as error:
                sys.exit(str(error))
            yield image, labels, matrix

    # Check the complete batch before consuming the single inference attempt.
    batch = list(validated())
    if day:
        save(receipt, {"hash": record["hash"]}, once=True)

    def predictions():
        for image, labels, matrix in batch:
            yield labels, matrix, detector.detect(net, image, config["confidence"])

    summary = evaluate(predictions(), config["tape"], config["targets"])
    save(root / f"{action}.json", summary)
    if not day:
        save(root / "tuned.json", record)
    print(json.dumps(summary, allow_nan=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", required=True, type=Path)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("export").add_argument("--yard", required=True)
    for name in ("probe", "probe-loopback", "download", "freeze"):
        commands.add_parser(name)
    for name in ("label-evening", "label-day", "tune", "final"):
        cmd = commands.add_parser(name)
        cmd.add_argument("--photos", type=Path, required=True)
        if name.startswith("label"):
            cmd.add_argument("--port", type=int, default=8765)
        if name == "tune":
            cmd.add_argument("--targets", nargs=3, type=float, required=True)
            cmd.add_argument("--confidence", type=float, required=True)
            cmd.add_argument("--tape", nargs="+", type=float, required=True)
    try:
        run(parser.parse_args())
    except KeyboardInterrupt:
        pass
    except Exception:
        sys.exit("Stopped. Check inputs, labels, model, sandbox and freeze state.")
