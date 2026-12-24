// Inspect only likely hand-written HTTP dispatchers. Confirm the call
// shape with the Python parser before offering a repair.
export function customAsgi(script: string) {
  return (
    /http\.(request|response)/.test(script) &&
    /(?:\bwait_for\s*\(|\bawait\s+\w+(?:\s*\.\s*\w+)*\s*\(\s*scope\s*,\s*receive\s*,\s*send\s*\))/.test(
      script,
    )
  );
}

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
import asyncio,weakref,json
_recent=[]
from urllib.parse import urlsplit,unquote
def decode_body(headers,body):
    media=next((v.split(b";",1)[0].strip().lower() for k,v in headers if k.lower()==b"content-type"),b"")
    if body and (media==b"application/json" or media.endswith(b"+json")):
        return json.loads(body)
    return body

async def request(app, method, url, body=b"", headers=(), *, fault_response=None):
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
    if fault_response is not None and (type(fault_response) is not list or fault_response):
        raise ValueError("Supply a fresh empty fault_response list per request")
    try:
        await invoke(app,scope,receive,send)
    except Exception:
        # Some middleware emits a complete 5xx before re-raising.
        # Preserve the exception, including unexpected protocol errors.
        if fault_response is not None and done.is_set() and type(status) is int and 500<=status<=599:
            fault_response.append((status,response,b"".join(chunks)))
        raise
    if not done.is_set(): raise RuntimeError("Incomplete HTTP response")
    if type(status) is int and 100<=status<=599:
        verb=scope["method"]
        _recent.append((verb if verb in ("GET","POST","PUT","PATCH","DELETE","HEAD","OPTIONS") else "OTHER")+" "+str(status))
        del _recent[:-12]
    return status,response,b"".join(chunks)

class Session:
    """One local HTTP actor. The URL is only used for cookie policy, never opened."""
    def __init__(self, app):
        from http.cookiejar import CookieJar
        self._app=app
        self._cookies=CookieJar()

    async def request(self, method, url, body=b"", headers=(), *, fault_response=None):
        from urllib.request import Request
        from email.message import Message
        from types import SimpleNamespace
        if not url.startswith("/") or url.startswith("//") or urlsplit(url).fragment:
            raise ValueError("Use a local absolute path without a fragment")
        pairs=list(headers)
        if any(k.lower() in (b"cookie",b"host") for k,v in pairs):
            raise ValueError("Use the stateless request helper for explicit Cookie or Host headers")
        target=Request("http://localhost"+url,method=method.upper())
        self._cookies.add_cookie_header(target)
        cookie=target.get_header("Cookie")
        if cookie:
            pairs.append((b"cookie",cookie.encode("latin-1")))
        pairs.append((b"host",b"localhost"))
        result=await request(self._app,method,url,body,pairs,fault_response=fault_response)
        info=Message()
        for name,value in result[1]:
            if name.lower()==b"set-cookie":
                info["Set-Cookie"]=value.decode("latin-1")
        self._cookies.extract_cookies(SimpleNamespace(info=lambda:info),target)
        return result

_polling=weakref.WeakSet()
def _poll():
    # A Task would be cancelled before asyncio.run joins executor workers.
    # A single loop-owned timer survives that join and dies on loop.close.
    loop=asyncio.get_running_loop()
    if loop in _polling: return
    _polling.add(loop)
    end=loop.time()+60
    def tick():
        if loop.time()<end: loop.call_later(.025,tick)
        else: _polling.discard(loop)
    tick()

async def invoke(app,scope,receive,send,timeout=10):
    if not 0 < timeout <= 30:
        raise ValueError("ASGI deadline must be between zero and 30 seconds")
    _poll()
    return await asyncio.wait_for(app(scope,receive,send),timeout=timeout)
`;
  return (
    "import types,sys\nm=types.ModuleType('deliberator_asgi')\nexec(" +
    JSON.stringify(helper) +
    ",m.__dict__)\nsys.modules[m.__name__]=m\ntry:\n exec(compile(" +
    JSON.stringify(script) +
    ",'<verification>','exec'),{'__name__':'__main__'})\nexcept AssertionError:\n if m._recent: print('Recent ASGI statuses: '+', '.join(m._recent),file=sys.stderr,flush=True)\n raise"
  );
}

// Source hints only. A prefix can belong to a different router, so leave
// composition and dynamic mounts to the verifier inspecting the application.
export function routeDeclarations(sources: { content: string | null }[]) {
  const result = new Set<string>();
  for (const { content } of sources) {
    if (!content) continue;
    for (const line of content.split("\n")) {
      const route =
        /^\s*@[\w.]+\.(get|post|patch|put|delete|head|options)\(\s*["'](\/[\w/{}:.-]{0,88})["']/.exec(
          line,
        );
      const prefix =
        /^\s*[\w.]+\.include_router\([^#]*?\bprefix\s*=\s*["'](\/[\w/.-]{0,48})["']/.exec(
          line,
        );
      const hint = route
        ? route[1].toUpperCase() + " " + route[2]
        : prefix
          ? "mount " + prefix[1]
          : undefined;
      if (
        hint &&
        !/secret|password|credential|token|\d{5}|[\w-]{30}/i.test(hint)
      )
        result.add(hint);
      if (result.size > 24) return;
    }
  }
  if (result.size) return [...result];
}
