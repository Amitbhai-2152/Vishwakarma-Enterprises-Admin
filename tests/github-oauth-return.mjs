import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const setup=source('setup.html'),callback=source('oauth-callback.html');
const script=html=>html.match(/<script>([\s\S]*?)<\/script><\/body>/)[1];
const origin='https://leafy-panda-558fad.netlify.app';
function storage(initial={}){
  const map=new Map(Object.entries(initial));
  return {setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k)};
}
function doc(){
  const nodes=new Map();
  return {title:'Mock page',getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',disabled:false});return nodes.get(id);}};
}
async function start(search){
  const sessionStorage=storage(),document=doc(),location={search,href:origin+'/setup.html'+search};
  vm.runInNewContext(script(setup),{URL,URLSearchParams,TextEncoder,crypto:webcrypto,btoa,document,location,sessionStorage,window:{ADMIN_CONFIG:{githubClientId:'mock-id'}}});
  await document.getElementById('start').onclick();
  const url=new URL(location.href);
  assert.equal(url.origin,'https://github.com');
  assert.equal(url.searchParams.get('redirect_uri'),origin+'/oauth-callback.html');
  assert.equal(url.searchParams.get('code_challenge_method'),'S256');
  assert.equal(url.searchParams.get('state'),sessionStorage.getItem('ve-oauth-state'));
  assert.ok(sessionStorage.getItem('ve-oauth-verifier'));
  return sessionStorage.getItem('ve-oauth-return');
}
async function finish(returnTo, {badState=false,ok=true}={}){
  const sessionStorage=storage({'ve-oauth-state':'expected','ve-oauth-verifier':'mock-verifier',...(returnTo===null?{}:{'ve-oauth-return':returnTo})});
  const localStorage=storage(),document=doc();
  let redirected=null,requests=0;
  const location={origin,search:'?code=mock-code&state='+(badState?'wrong':'expected'),replace:v=>{redirected=v;}};
  await vm.runInNewContext(script(callback),{URL,URLSearchParams,document,location,sessionStorage,localStorage,history:{replaceState(){}},window:{ADMIN_CONFIG:{githubExchangeUrl:'/api/github-exchange'}},fetch:async(url,opts)=>{
    requests++;
    assert.equal(url,'/api/github-exchange');
    assert.equal(opts.credentials,'same-origin');
    assert.equal(JSON.parse(opts.body).code_verifier,'mock-verifier');
    return {ok,json:async()=>({ok})};
  }});
  assert.equal(sessionStorage.getItem('ve-oauth-state'),null);
  assert.equal(sessionStorage.getItem('ve-oauth-verifier'),null);
  assert.equal(sessionStorage.getItem('ve-oauth-return'),null);
  assert.equal(requests,badState?0:1);
  assert.equal(sessionStorage.getItem('ve-github-connected'),badState||!ok?null:'true');
  return redirected;
}
assert.equal(await start(''),'index.html');
assert.equal(await start('?return=products'),'products.html');
assert.equal(await start('?return=https%3A%2F%2Fexample.invalid'),'index.html');
assert.equal(await finish('index.html'),'index.html');
assert.equal(await finish('products.html'),'products.html');
assert.equal(await finish(null),'index.html');
assert.equal(await finish('https://example.invalid'),'index.html');
assert.equal(await finish('index.html',{badState:true}),null);
assert.equal(await finish('index.html',{ok:false}),null);
assert.match(setup,/href="index.html"[^>]*>Back to Workspace/);
console.log('PASS: normal OAuth returns to workspace, explicit product reauthorization resumes products, unsafe/missing return defaults to workspace, state and exchange failure remain fail-closed (mocked, no network).');
