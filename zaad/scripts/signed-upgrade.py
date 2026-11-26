"""Exercise the production APKs with a same-certificate instrumentation APK."""
import re
import subprocess
import sys
from pathlib import Path

PACKAGE = "org.zaad.app"


def adb(*args):
    return subprocess.check_output(["adb", *args], text=True, timeout=240).strip()


def probe(mode):
    for _ in range(2):
        adb("shell", "am", "force-stop", PACKAGE)
        result = adb("shell", "am", "instrument", "-w", "--no-window-animation",
                     "-e", "mode", mode, "org.zaad.upgradeprobe/.UpgradeProbe")
        if f"ZAAD_UPGRADE_PROBE_PASS:{mode}" in result:
            return True
        print(f"Instrumentation attempt for {mode}: {result}", flush=True)
    print(adb("logcat", "-d", "-t", "300", "AndroidRuntime:E", "*:S"), flush=True)
    return False


def check_upgrade(previous, candidate):
    assert "Success" in adb("install", str(previous))
    seeded = probe("seed")
    previous_info = adb("shell", "dumpsys", "package", PACKAGE)
    assert "Success" in adb("install", "-r", str(candidate))
    current_info = adb("shell", "dumpsys", "package", PACKAGE)
    assert re.search(r"\bversionCode=1000003\b", current_info)
    for name in ("firstInstallTime", "dataDir"):
        pattern = rf"(?m)^\s*{name}=(.+)$"
        assert re.search(pattern, previous_info)[1] == re.search(pattern, current_info)[1]
    print(f"PASS signed {candidate.name}: replaced in place with unchanged install time and data directory", flush=True)
    return seeded and probe("verify")


baseline_dir, candidate_dir, probe_apk = map(Path, sys.argv[1:])
assert "Success" in adb("install", str(probe_apk))
failures = []
for flavor in ("tv", "phone"):
    if flavor == "phone":
        # Reset only between independent test cases on the fresh emulator.
        adb("uninstall", PACKAGE)
    name = f"app-{flavor}-release.apk"
    if check_upgrade(next(baseline_dir.rglob(name)), next(candidate_dir.rglob(name))):
        print(f"PASS signed {flavor}: updated in place, preserved favorites", flush=True)
    else:
        failures.append(flavor)
assert not failures, "Favorites verification failed for " + ", ".join(failures)
