"""Exercise production APKs through Android UI automation without WebView debugging."""
import re
import subprocess
import sys
import time
from pathlib import Path
from xml.etree import ElementTree

PACKAGE = "org.zaad.app"


def adb(*args):
    return subprocess.check_output(["adb", *args], text=True, timeout=60).strip()


def launch():
    adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")


def find_label(label):
    remote_path = "/sdcard/zaad-upgrade.xml"
    for _ in range(12):
        try:
            adb("shell", "uiautomator", "dump", remote_path)
            tree = ElementTree.fromstring(adb("shell", "cat", remote_path))
            for node in tree.iter("node"):
                labels = (node.get("text", ""), node.get("content-desc", ""))
                if any(value.strip().lstrip("☆ ").strip() == label for value in labels):
                    return node
        except (subprocess.CalledProcessError, ElementTree.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError(f"Android UI label did not appear: {label}")


def tap(label):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", find_label(label).attrib["bounds"]))
    adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


def check_upgrade(previous, candidate):
    assert "Success" in adb("install", str(previous))
    launch()
    tap("القرآن الكريم")
    tap("إضافة إلى المفضلة")
    find_label("إزالة من المفضلة")
    time.sleep(8)  # Allow WebView's batched Local Storage write before replacement.
    previous_info = adb("shell", "dumpsys", "package", PACKAGE)
    assert "Success" in adb("install", "-r", str(candidate))
    current_info = adb("shell", "dumpsys", "package", PACKAGE)
    assert re.search(r"\bversionCode=1000003\b", current_info)
    for name in ("firstInstallTime", "dataDir"):
        pattern = rf"(?m)^\s*{name}=(.+)$"
        assert re.search(pattern, previous_info)[1] == re.search(pattern, current_info)[1]
    launch()
    tap("المفضلة")
    find_label("إزالة من المفضلة")


baseline_dir, candidate_dir = map(Path, sys.argv[1:])
for flavor in ("tv", "phone"):
    if flavor == "phone":
        # Reset only between independent test cases on the fresh emulator.
        adb("uninstall", PACKAGE)
    name = f"app-{flavor}-release.apk"
    check_upgrade(next(baseline_dir.rglob(name)), next(candidate_dir.rglob(name)))
    print(f"PASS signed {flavor}: updated in place, preserved favorites", flush=True)
