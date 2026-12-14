from pathlib import Path
import sys,time,signal
sys.path.insert(0,str(Path("web/tests").resolve()))
from run import start,build,config
env=config(Path.cwd())
def stop(*args): raise KeyboardInterrupt
signal.signal(signal.SIGTERM,stop)
server=None
try:
 previous=None
 while True:
    state=[(p,p.stat().st_mtime_ns) for p in sorted(Path('web/ui').rglob('*'))+sorted(Path('web/api').glob('*')) if p.is_file()]
    if state!=previous:
        previous=state
        try: build(env)
        except Exception:continue
        if server: server.terminate();server.wait()
        server=start(env,39321)
    time.sleep(.4)
except KeyboardInterrupt:pass
finally:
 if server: server.terminate();server.wait()
