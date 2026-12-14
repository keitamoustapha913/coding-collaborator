"""Make a new local copy. Install dependencies in the printed directory."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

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
print(base)
