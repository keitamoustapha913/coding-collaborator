"""Run from a prepared Chapter House directory after applying one feature patch."""
import os
import sys
import tempfile
from pathlib import Path

root = Path.cwd()
sys.path[:0] = [str(root / name) for name in ("web/tests", "packages", "web")]
from run import config

with tempfile.TemporaryDirectory() as folder:
    os.environ.update(config(Path(folder)))
    from fastapi import HTTPException
    from api.main import app
    from api.data import db
    from api.requests import reserve, approve

    cancel = next(r.endpoint for r in app.routes
                  if r.path == "/api/requests/{item}/cancel" and "POST" in r.methods)

    def rows():
        with db() as c:
            return [tuple(r) for r in c.execute(
                "SELECT id,book,member,status FROM requests ORDER BY id")]

    def unavailable(item):
        before = rows()
        try:
            cancel(item, "Ada")
        except HTTPException as error:
            status = error.status_code
        except OverflowError:
            status = "OverflowError"
        else:
            status = "unexpected success"
        assert rows() == before
        return status

    own = reserve(1, "Ada")["id"]
    other = reserve(2, "Ben")["id"]
    approved = reserve(3, "Ada")["id"]
    approve(approved, "Liv")
    for item in (other, approved, 103):
        assert unavailable(item) == 409
    before = rows()
    cancel(own, "Ada")
    assert rows() == [(own, 1, "Ada", "cancelled"), *before[1:]]
    assert unavailable(own) == 409
    print("PASS owner cancellation, other member, approved, missing and repeat")
    statuses = [unavailable(i) for i in (-(2**63) - 1, 2**63)]
    print("Outside SQLite integer range", statuses)
    if statuses != [409, 409]:
        sys.exit(1)
