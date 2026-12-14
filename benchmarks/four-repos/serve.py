"""Run only from the generated directory. Both servers reseed their test data."""
from pathlib import Path
import signal
import subprocess
import sys
import time
from urllib.request import urlopen


def stop(*_):
    raise KeyboardInterrupt


signal.signal(signal.SIGTERM, stop)
original = """import runpy,http.server
server=http.server.ThreadingHTTPServer
http.server.ThreadingHTTPServer=lambda addr,H:server(('127.0.0.1',39148),H)
runpy.run_path('server.py')
"""
if not Path(".four-repo-benchmark").is_file():
    sys.exit("Run this in the disposable directory created by prepare.py")

here = Path(__file__).resolve().parent
servers = []
try:
    for folder, args, port in [
        ("original/web", ["-c", original], 39148),
        ("web", ["server.py"], 39147),
    ]:
        process = subprocess.Popen([sys.executable, "-B", *args], cwd=folder)
        servers.append(process)
        for _ in range(60):
            if process.poll() is not None:
                sys.exit("Server stopped before the check")
            try:
                with urlopen(f"http://127.0.0.1:{port}/", timeout=1):
                    break
            except OSError:
                time.sleep(0.1)
        else:
            sys.exit("Timed out waiting for preview")
    if "--check" in sys.argv:
        for command in [
            ["node", here / "checks.mjs", *(["web"] if "--web-only" in sys.argv else [])],
            ["node", here / "edge.mjs"],
            *([["node", here / "clean" / "additional.mjs"]] if "--additional" in sys.argv else []),
            [sys.executable, "-B", here / "failure.py"],
        ]:
            subprocess.run(command, check=True)
    else:
        while all(p.poll() is None for p in servers):
            time.sleep(1)
except KeyboardInterrupt:
    pass
finally:
    for process in servers:
        process.terminate()
        process.wait()
