"""Make a new local copy. Install dependencies in the printed directory."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--with-regressions", action="store_true",
                    help="Include reviewed project checks for new Deliberator runs")
args = parser.parse_args()
here = Path(__file__).resolve().parent
base = Path(tempfile.mkdtemp(prefix="del-journeys-"))
project = base / "web"
fixture = json.loads((here / "fixture.json").read_text())
for path, text in fixture["files"].items():
    target = project / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text)
for name in ["requirements.txt", "package.json", "package-lock.json",
             "extra.mjs", "extra.py", "preview.py"]:
    shutil.copyfile(here / name, base / name)
(base / "prompt.txt").write_text(fixture["prompt"] + "\n")
subprocess.run(["git", "init", "-q", str(project)], check=True)
subprocess.run(["git", "-C", str(project), "add", "."], check=True)
subprocess.run(["git", "-C", str(project), "-c", "user.name=Benchmark",
                "-c", "user.email=bench@example.invalid", "commit", "-qm",
                "[test][fixture] Start existing lending application"], check=True)
if args.with_regressions:
    checks = project / ".deliberator"
    checks.mkdir()
    shutil.copyfile(here / "regressions.json", checks / "regressions.json")
print(base)
