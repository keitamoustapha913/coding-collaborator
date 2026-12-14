// Expose a small in-process HTTP client only to scripts that opt in. Keep its
// namespace separate from application imports and preserve the original script.
export function pythonScript(script: string) {
  if (
    !/^\s*(?:from\s+deliberator_asgi\s+import|import\s+deliberator_asgi\b)/m.test(
      script,
    )
  )
    return script;
  const helper = String.raw`
import asyncio
from urllib.parse import urlsplit,unquote
async def request(app, method, url, body=b"", headers=()):
    target=urlsplit(url)
    path=target.path or "/"
    scope=dict(type="http",asgi={"version":"3.0","spec_version":"2.3"},
        http_version="1.1",method=method.upper(),scheme="http",path=unquote(path),
        raw_path=path.encode(),query_string=target.query.encode(),root_path="",
        headers=[(k.lower(),v) for k,v in headers],client=("127.0.0.1",1),server=("localhost",80))
    done=asyncio.Event()
    sent=False
    status=None
    response=[]
    chunks=[]
    async def receive():
        nonlocal sent
        if not sent:
            sent=True
            return dict(type="http.request",body=body,more_body=False)
        await done.wait()
        return dict(type="http.disconnect")
    async def send(message):
        nonlocal status
        if message["type"]=="http.response.start" and status is None:
            status=message["status"]
            response.extend(message.get("headers",[]))
        elif message["type"]=="http.response.body" and status is not None and not done.is_set():
            chunks.append(message.get("body",b""))
            if not message.get("more_body",False): done.set()
        else: raise RuntimeError("Unexpected ASGI event")
    # Some local event loops only notice worker completions on a timer.
    # Bound polling while a request is live, including sync endpoints.
    async def tick():
        while True: await asyncio.sleep(.025)
    timer=asyncio.create_task(tick())
    try:
        await asyncio.wait_for(app(scope,receive,send),timeout=10)
    finally:
        timer.cancel()
        await asyncio.gather(timer,return_exceptions=True)
    if not done.is_set(): raise RuntimeError("Incomplete HTTP response")
    return status,response,b"".join(chunks)
`;
  return (
    "import types,sys\nm=types.ModuleType('deliberator_asgi')\nexec(" +
    JSON.stringify(helper) +
    ",m.__dict__)\nsys.modules[m.__name__]=m\nexec(compile(" +
    JSON.stringify(script) +
    ",'<verification>','exec'),{'__name__':'__main__'})"
  );
}
