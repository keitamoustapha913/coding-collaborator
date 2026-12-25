// Literal JavaScript for the approved Python runner's Node child. No
// navigation, application selectors, expected values or credentials.
export const requestGate = String.raw`
async function armRequest(page, method, path, mode='before') {
  if(mode==='request') mode='before';
  const initial=new URL(page.url());
  const pending=initial.href==='about:blank';
  if(pending && (typeof path!=='string' || !/^\/(?![\/\\])/.test(path) || /[\r\n\t]/.test(path)))
    throw Error('Before navigation use a same-origin root-relative path');
  let target=pending?null:new URL(path,initial);
  if((target && target.origin!==initial.origin) || !['before','response'].includes(mode))
    throw Error('Expected same-origin request and before (request) or response mode');
  let hit,fail,send,finish,consumed=false,released=false;
  const seen=new Promise((ok,no)=>{hit=ok;fail=no});
  const action=new Promise(ok=>send=ok);
  const completed=new Promise(ok=>finish=ok);
  seen.catch(()=>{});
  // Pin pre-navigation gates to the first committed main document only.
  const bind=frame=>{
    if(frame!==page.mainFrame() || frame.url()==='about:blank') return;
    page.off('framenavigated',bind);
    const base=new URL(frame.url());
    if(!['http:','https:'].includes(base.protocol)) return;
    const candidate=new URL(path,base);
    if(candidate.origin===base.origin) target=candidate;
  };
  const match=url=>!!target && url.origin===target.origin && url.pathname===target.pathname && url.search===target.search;
  const handler=async route=>{
    const request=route.request();
    if(consumed || request.method()!==method.toUpperCase()) return route.fallback();
    consumed=true;
    try{
      const response=mode==='response'?await route.fetch({maxRedirects:0,timeout:12000}):null;
      hit({request,response});
      const result=await action;
      if(response) await route.fulfill({response});
      else if(result==='abort') await route.abort();
      else if(result) await route.fulfill(result);
      else await route.fallback();
      finish(null);
    }catch(error){fail(error);finish(error);await route.abort().catch(()=>{});}
  };
  if(pending) page.on('framenavigated',bind);
  try{await page.route(match,handler)}
  catch(e){if(pending) page.off('framenavigated',bind);throw e}
  return {
    async wait(ms=15000){
      let timer;
      try{
        return await Promise.race([seen,new Promise((_,no)=>{timer=setTimeout(()=>no(Error('Expected route did not arrive')),ms)})]);
      }finally{clearTimeout(timer)}
    },
    async release(result){
      if(!consumed || released || (result!==undefined && (mode==='response'||(result!=='abort' && !Number.isInteger(result?.status)))))
        throw Error('Wait for a hit and release once. Real responses must be delivered unchanged.');
      released=true;
      send(result);
      const error=await completed;
      await page.unroute(match,handler);
      if(error) throw error;
    }
  };
}
`;
