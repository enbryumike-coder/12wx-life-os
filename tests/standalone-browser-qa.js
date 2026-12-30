'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const root=path.dirname(__dirname),dir=fs.mkdtempSync(path.join(root,'.web-qa-')),source=fs.readFileSync(path.join(root,'index.html'),'utf8');
const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
if(!chrome)throw Error('No installed browser');
function exercise(){
 const $=id=>document.getElementById(id), err=[], pass=[];
 const check=(ok,name)=>{if(!ok)throw Error(name);pass.push(name)};
 const fits=()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth;
 const click=id=>$(id).click(), input=(id,v)=>{$(id).value=v;$(id).dispatchEvent(new Event('input',{bubbles:true}))},
 submit=id=>$(id).requestSubmit(), state=()=>JSON.parse(localStorage.getItem('12wx.sandbox.v1'));
 const send=()=>parent.postMessage({type:'12wx-qa',pass,err,width:innerWidth,scroll:document.documentElement.scrollWidth},'*');
 addEventListener('error',e=>err.push(e.message));addEventListener('unhandledrejection',e=>err.push(String(e.reason)));addEventListener('securitypolicyviolation',e=>err.push(e.violatedDirective));
 try{
   if(sessionStorage.getItem('12wx-qa-phase')==='reload'){
      check(state()?.goal.includes('garden'),'persisted goal after reload');check(state()?.expenses===2000,'persisted money after reload');
      check(state()?.notes.some(n=>n.text==='A tiny test thought'),'persisted thought after reload');
      click('reset');check($('modal').open,'reset dialog visible');click('cancel');check(state()?.goal.includes('garden'),'cancel reset preserves data');
      click('reset');submit('confirm');check($('title').textContent.includes('5K'),'reset visibly restores sample');
      check(state()===null || state().goal.includes('5K'),'reset does not restore edited data');
       check(fits(),'no horizontal overflow after reset');
       $('addTask').querySelector('input').value='W'.repeat(80);submit('addTask');
       check(fits() && state().tasks.at(-1).text.length===80,'long unbroken task wraps');
      const prior=JSON.parse(sessionStorage.getItem('12wx-qa-passed')||'[]');pass.unshift(...prior);sessionStorage.removeItem('12wx-qa-phase');sessionStorage.removeItem('12wx-qa-passed');
      send();return;
   }
    check(fits(),'no initial horizontal overflow');
    check($('title').textContent.includes('5K'),'sample starts with visible goal');
    const walk=$('tasks').querySelectorAll('input[type=checkbox]')[1];
    check(!walk.checked && $('taskCount').textContent.includes('1 of 3'),'fresh sample has one completed task');
    click('ask');
    check(!$('answer').hidden && $('answer').textContent.includes('Walk and jog for 15 minutes'),'first Small steps reply');
    walk.click();click('ask');
    check(!$('answer').hidden && $('answer').textContent.includes('Map a park loop'),'second Small steps reply');
    check($('taskCount').textContent.includes('2 of 3') && state().weeks===4 && $('weekCount').textContent.includes('4/12'),'daily progress leaves week count alone');
    check($('upcoming').textContent==='Map a park loop' && $('bar').querySelectorAll('.full').length===4,'visible next task and weekly segments match state');
    click('advance');check(state().weeks===5,'manual finish marks fifth week');
    click('undo');check(state().weeks===4 && state().tasks[1].done,'undo week retains finished walk');
    click('goal');click('cancel');
    check(state().weeks===4 && state().tasks[1].done && state().notes.length===2,'cancel goal change preserves edits');
   click('start');check($('step').textContent.includes('1 / 6'),'tour opens at step 1');
   click('next');check($('step').textContent.includes('2 / 6'),'tour next');click('exit');
   click('goal');check($('modal').open,'goal dialog opens');
    $('presets').children[1].click();
    check(state().weeks===0 && !state().tasks.some(t=>t.done) && !state().notes.length,'replacement clears goal-specific progress');
    click('advance');check($('title').textContent.includes('garden'),'goal changes');
   check(state().weeks===1,'week updates actual state');
   const box=$('tasks').querySelector('input[type=checkbox]');box.click();check($('taskCount').textContent.includes('1 of 3'),'task checkbox updates count');
   input('expenses','20');check($('balance').textContent==='$105.00','valid money updates balance');
   input('expenses','-2');check($('balance').textContent==='$105.00'&&state().expenses===2000,'invalid expense preserves state');
   input('expenses','20');$('topic').value='Energy';$('thought').value='A tiny test thought';submit('capture');
   check($('detail').textContent.includes('A tiny test thought'),'captured thought visible');check($('plot').querySelectorAll('line').length===1,'graph link appears');
   $('filter').value='Energy';$('filter').dispatchEvent(new Event('change'));check($('detail').textContent.includes('Energy'),'graph filter works');
   $('coach').value='reflect';$('coach').dispatchEvent(new Event('change'));click('ask');check(!$('answer').hidden&&$('answer').textContent.includes('garden'),'simulated coach uses sample goal');
    check(fits(),'no overflow after edits');
   sessionStorage.setItem('12wx-qa-passed',JSON.stringify(pass));sessionStorage.setItem('12wx-qa-phase','reload');location.reload();
 }catch(e){err.push(e.message);send()}
}
const tested=source.replace('</html>','<script>('+exercise.toString()+')()</script></html>');
fs.writeFileSync(path.join(dir,'test-demo.html'),tested);
const screens=[];
function args(profile,url,options){return ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-default-apps','--disable-background-networking','--disable-component-update','--disable-sync','--disable-domain-reliability','--no-pings','--host-resolver-rules=MAP * ~NOTFOUND','--no-proxy-server','--user-data-dir='+profile,...options,url]}
for(const width of [320,360,1280]){
 const f=path.join(dir,'wrapper-'+width+'.html');
 fs.writeFileSync(f,'<!doctype html><meta charset=utf-8><style>body{margin:0}iframe{border:0;width:'+width+'px;height:850px}</style><pre id="qa"></pre><iframe src="test-demo.html"></iframe><script>addEventListener("message", e=>{if(e.data?.type==="12wx-qa") document.querySelector("#qa").textContent=encodeURIComponent(JSON.stringify(e.data))})</script>');
 const p=spawnSync(chrome,args(path.join(dir,'profile-test-'+width),pathToFileURL(f).href,['--dump-dom','--window-size=1360,980','--virtual-time-budget=10000']),{windowsHide:true,encoding:'utf8',timeout:60000,maxBuffer:3*1024*1024});
 const m=p.stdout?.match(/<pre id="qa">([^<]+)<\/pre>/);
 if(!m)throw Error('No browser result at width '+width+' '+(p.stderr||'').slice(-150));
 const result=JSON.parse(decodeURIComponent(m[1])); console.log(JSON.stringify(result));
  if(p.status!==0||result.width!==width||result.err.length||result.pass.length!==33)process.exitCode=1;
 screens.push(result);
}
fs.writeFileSync(path.join(dir,'standalone-results.json'),JSON.stringify(screens,null,2));
