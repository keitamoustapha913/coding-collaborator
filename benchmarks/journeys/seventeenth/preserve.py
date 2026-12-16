"""Run each extra scenario on a separate disposable copy of the database."""
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path.cwd()
sys.path.insert(0, str(root / "web/tests"))
from run import build, config, start
import socket
import time
from urllib.request import urlopen


def check(scenario, script):
    with tempfile.TemporaryDirectory() as temp:
        env = config(Path(temp))
        build(env)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        env.update(TEST_SITE=f"http://127.0.0.1:{port}", SCENARIO=scenario)
        proc = start(env, port)
        try:
            for _ in range(100):
                if proc.poll() is not None:
                    raise RuntimeError("Server exited")
                try:
                    with urlopen(env["TEST_SITE"], timeout=1):
                        break
                except OSError:
                    time.sleep(0.05)
            else:
                raise RuntimeError("Server unavailable")
            subprocess.run(["node", script], env=env, check=True, timeout=45)
        finally:
            proc.terminate()
            proc.wait()


with tempfile.TemporaryDirectory(dir=root) as work:
    # Resolve Playwright from the fixture's node_modules.
    script = Path(work) / "preserve.mjs"
    script.write_bytes(Path(__file__).with_suffix(".mjs").read_bytes())
    for name in ("history", "unknown", "duplicate", "queue", "approved"):
        check(name, script)
