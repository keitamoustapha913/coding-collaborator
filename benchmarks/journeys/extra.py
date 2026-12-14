from pathlib import Path
import tempfile,sys,subprocess,time
from urllib.request import urlopen
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root/'web/tests'))
from run import start,build,config
import socket
with tempfile.TemporaryDirectory() as temp:
    env=config(Path(temp))
    build(env)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    env['TEST_SITE']=f'http://127.0.0.1:{port}'
    proc=start(env,port)
    try:
        for i in range(100):
            if proc.poll() is not None: raise RuntimeError('Preview exited')
            try:
                with urlopen(env['TEST_SITE'],timeout=1):break
            except OSError: time.sleep(.05)
        subprocess.run(['node',root/'extra.mjs'],env=env,check=True,timeout=45)
    finally:
        proc.terminate()
        proc.wait()
