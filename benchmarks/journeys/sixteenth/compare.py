from pathlib import Path
import tempfile,sys,json,socket,time
from urllib.request import Request,build_opener, HTTPCookieProcessor
from urllib.error import HTTPError,URLError
sys.path.insert(0,str(Path.cwd()/'web/tests'))
from run import config,start
with tempfile.TemporaryDirectory() as tmp:
    env=config(Path(tmp))
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    server=start(env,port)
    try:
        base=f'http://127.0.0.1:{port}/api/'
        users={k:build_opener(HTTPCookieProcessor()) for k in ('Ada','Liv','guest')}
        for op in users.values(): op.addheaders=[('Content-Type','application/json')]
        def check(actor,path,code=200,body=None):
            try:r=users[actor].open(Request(base+path,headers={'Content-Type':'application/json'}),None if body is None else json.dumps(body).encode(),timeout=3)
            except HTTPError as e:r=e
            with r:
                assert r.code==code,(path,r.code)
                print(actor,path,code)
                return json.load(r)
        for _ in range(100):
            try:check('guest','mine',401);break
            except URLError:time.sleep(.05)
        else:raise RuntimeError('server unavailable')
        for k in ('Ada','Liv'):check(k,'login',200,dict(name=k,password=env['DEMO_'+k]))
        check('Ada','queue',403);check('Liv','mine',403)
        book='books/1/request'
        item=check('Ada',book,200,{})
        assert item['status']=='pending'
        check('Ada',book,409,{})
        approve=f"requests/{item['id']}/approve"
        assert check('Liv',approve,200,{})['status']=='approved'
        check('Liv',approve,409,{})
        assert check('Liv','queue')==[]
        history=check('Ada','mine')
        assert len(history)==1 and history[0]['status']=='approved'
    finally:server.terminate();server.wait()
