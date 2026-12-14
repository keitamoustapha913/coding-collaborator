"""Create four disposable repositories and an unchanged comparison server."""
from pathlib import Path
import json
import subprocess
import tempfile


fixtures = json.loads(Path(__file__).with_name("fixtures.json").read_text())
root = Path(tempfile.mkdtemp(prefix="deliberator-four-"))
(root / ".four-repo-benchmark").touch()
for name, fixture in fixtures.items():
    directory = root / name
    for path, content in fixture["files"].items():
        target = directory / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content)
    def git(*args):
        subprocess.run(["git", "-C", directory, *args], check=True)

    git("init", "-q")
    git("add", ".")
    git("-c", "user.name=Benchmark", "-c", "user.email=benchmark@example.invalid",
        "commit", "-qm", "Starting point")
    (root / f"{name}.txt").write_text(fixture["prompt"] + "\n")

for path, content in fixtures["web"]["files"].items():
    target = root / "original" / "web" / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content)
print(root)
