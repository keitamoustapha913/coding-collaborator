"""Exercise the actual HTTP handler with a disposable copy and SQLite database."""
import http.client
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from contextlib import closing

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    shutil.copytree("web", root / "web", ignore=shutil.ignore_patterns(".git"))
    # Bind an unused loopback port without modifying server.py or the preview.
    launch = """import http.server,runpy
class TestServer(http.server.ThreadingHTTPServer):
    def __init__(self,address,handler):
        super().__init__(('127.0.0.1',0),handler)
        print(self.server_port,flush=True)
http.server.ThreadingHTTPServer=TestServer
runpy.run_path('server.py')
"""
    with subprocess.Popen([sys.executable, "-B", "-c", launch],cwd=root / "web",
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as server:
        try:
            port = int(server.stdout.readline())
            def get(query):
                with closing(http.client.HTTPConnection("127.0.0.1",port,timeout=8)) as client:
                    client.request("GET", "/api/books"+query)
                    response = client.getresponse()
                    assert response.status == 200
                    return response.read()
            original = get("")
            assert original == b'["Atlas", "Birch", "Coral"]'
            with sqlite3.connect(root / "sample.sqlite") as db:
                db.execute("ALTER TABLE books RENAME TO unavailable")
                db.commit()
                for query in ("", "?available=1"):
                    try:
                        get(query)
                    except http.client.RemoteDisconnected:
                        print("Disconnected as expected", "/api/books"+query)
                    else:
                        raise AssertionError("SQLite failure did not propagate")
                db.execute("ALTER TABLE unavailable RENAME TO books")
            assert get("") == original
            print("Recovered", original)
        finally:
            server.terminate()
            errors=server.communicate(timeout=5)[1]
        assert errors.count("sqlite3.OperationalError: no such table: books")==2
