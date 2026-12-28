'use strict';
// Local synthetic fixtures only. Exercise the shipping module with an in-memory host.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const fixture=require('./demo-data.json');
const code=fs.readFileSync('./main.js','utf8');
const csvPath='09 Contacts/Current contact chronology/contacts.csv';
const header='name,chat_key,count,outgoing,incoming,unknown,first,last,note,person_note';
const csv=[header,...Array.from({length:480},(_,i)=>
  `"Тест, ${i}",key${i},10,3,7,0,2026-01-01,2026-12-10,Notes/Test.md,`)].join('\r\n');
class TFile {constructor(path){this.path=path;this.extension='md';}}
function vault(files={}) {
  return {
    getAbstractFileByPath:path=>['Notes/Test.md','Книги/Том.1.md'].includes(path)?new TFile(path):null,
    adapter:{
      async stat(path){
        const value=files[path];
        return value==null?null:{type:'file',size:Buffer.byteLength(value),mtime:Date.now()};
      },
      async read(path){assert.ok(Object.hasOwn(files,path));return files[path];}
    }
  };
}
class Node {
  set value(v){this._value=String(v);}
  get value(){return this._value??'';}
  get valueAsNumber(){return this.value.trim()?Number(this.value):NaN;}
  get firstChild(){return this.children[0]??null;}
  get elements(){return ['fieldset','input','select','textarea','button'].flatMap(tag=>this.find(tag));}
  constructor(tag){this.tag=tag;this.children=[];this.ownerDocument=doc;this.style={setProperty(k,v){this[k]=v;}};this.classList={add(){}};}
  appendChild(n){
    if(n.parentNode)n.parentNode.children=n.parentNode.children.filter(c=>c!==n);
    n.parentNode=this;this.children.push(n);
    return n;
  }
  replaceChildren(){for(const child of this.children)child.parentNode=null;this.children=[];}
  setAttribute(k,v){this[k]=v;}
  scrollIntoView(){throw Error('Unexpected scrollIntoView');}
  focus(options){doc.activeElement=this;this.focusOptions=options;}
  contains(n){return n===this||this.children.some(c=>c.contains(n));}
  querySelector(selector){return selector.split(' ').reduce((n,part)=>n?.find(part)[0],this);}
  find(selector){
    const attr=selector.match(/^\[([\w-]+)=([\w-]+)\]$/);
    const matches=attr?this[attr[1]]===attr[2]:selector.startsWith('.')?
      this.className?.split(' ').includes(selector.slice(1)):this.tag===selector;
    return [...(matches?[this]:[]),...this.children.flatMap(n=>n.find(selector))];
  }
  btn(label){const b=this.find('button').find(n=>n.textContent===label);assert.ok(b,label);return b;}
}
const doc={createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t)};
let modal;
class Modal {
  constructor(){this.contentEl=new Node('modal');}
  open(){modal=this;this.onOpen();}
  close(){this.onClose();modal=null;}
}
class Plugin {
  registerView(id,fn){this.factory=fn;}
  addCommand(c){if(c.id==='open-dashboard')this.command=c;else this.captureCommand=c;}
  addRibbonIcon(i,t,fn){this.ribbon=fn;}
  registerInterval(){}
  registerEvent(){}
  async loadData(){return this.saved??null;}
  async saveData(d){this.saved=structuredClone(d);}
}
class ItemView {
  constructor(leaf){this.app=leaf.app;this.contentEl=new Node('root');}
}
const loadApi=(Clock=Date,SecretComponent,send)=>new Function('require','module','window','Date','globalThis',code+`
return {Life:module.exports,finances,validate,stale,complete,xp,character,update,activity,goalRatio,today,
 bookProgress,selectBooks,cash,morning,morningContacts,newId,now,
 agentHarness,demoAdapter,responsesAdapter,CaptureEngine,validateCapture,GRAPH_PATH,parseGraph,loadGraph,graphEdges,
 safePath,noteFile,parseCSV,loadReports,LifeStore,LINKS,parseSeverMessages,parseSeverWeight};`)(name=>{
  assert.equal(name,'obsidian');
  return {Plugin,ItemView,Modal,TFile,SecretComponent,Notice:class{}};
},{},{setInterval(){}},Clock,{fetch:send,AbortSignal});
const api=loadApi();
function writePreview(root,section) {
  const agents=section==='agents';
  if(!process.argv.includes(agents?'--agents-preview':'--preview'))return;
  if(!['overview','books','map','agents'].includes(section))throw Error('Unexpected preview section');
  const title=section==='books'?'Книги':section==='map'?'Карта жизни':'Обзор';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
  const tags=new Set(('div header footer nav main section article aside time details summary h1 h2 h3 h4 '+
    'p small strong b em i span progress meter button label input select option textarea ul ol li dl dt dd br hr svg path').split(' '));
  const attrs=('type min max step placeholder role aria-label aria-current aria-live aria-hidden aria-pressed '+
    'aria-valuenow aria-valuemin aria-valuemax aria-valuetext aria-expanded data-group viewBox preserveAspectRatio d stroke-width').split(' ');
  function render(n,parent) {
    if(!tags.has(n.tag))throw Error(`Unexpected preview tag: ${n.tag}`);
    // The scrollable viewport already supplies the page's main landmark.
    const t=n.tag==='main'?'div':n.tag;
    const cls=n.className||n.class;
    let a=cls?` class="${esc(cls)}"`:'';
    if(n.tag==='main')a+=' tabindex="0"';
    if(['button','select','input','textarea'].includes(t))a+=' inert';
    for(const k of attrs)if(n[k]!=null)a+=` ${k}="${esc(n[k])}"`;
    if(t==='time'&&(n.dateTime??n.datetime)!=null)a+=` datetime="${esc(n.dateTime??n.datetime)}"`;
    if(['progress','meter','input','option'].includes(t))a+=` value="${esc(n.value)}"`;
    if(t==='option'&&(n.selected||n.value===parent.value))a+=' selected';
    if(t==='details'&&n.open)a+=' open';
    if(t==='input'&&n.checked)a+=' checked';
    const styles=[],fill=n.style['--fill'];
    if(/^(?:100|\d{1,2}(?:\.\d+)?)%$/.test(fill))styles.push(`--fill:${fill}`);
    if(n.style.whiteSpace==='pre-wrap')styles.push('white-space:pre-wrap');
    for(const name of ['--map-x','--map-y','--map-h','--map-dot']) {
      if(/^\d+(?:\.\d+)?(?:px|%)$/.test(n.style[name]))styles.push(`${name}:${n.style[name]}`);
    }
    if(styles.length)a+=` style="${esc(styles.join(';'))}"`;
    if(['input','br','hr'].includes(t))return `<${t}${a}>`;
    return `<${t}${a}>${esc(t==='textarea'?n.value:n.textContent)}${n.children.map(c=>render(c,n)).join('')}</${t}>`;
  }
  const html=root.children.map(c=>render(c,root)).join('');
  if(agents) {
    fs.writeFileSync('agents-preview.html',`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>12WX | Life OS — Agents</title><link rel="stylesheet" href="styles.css">
<style>
body{margin:0;background:#090f11;color:#e5faf3;font:16px/1.5 system-ui,sans-serif}
main{max-width:1140px;margin:auto;padding:clamp(12px,4vw,58px)}
header{color:#70ebbc;letter-spacing:.14em;font:bold 13px monospace}
h1{font-size:clamp(30px,5vw,64px);line-height:1.1;letter-spacing:-.045em;margin:24px 0 12px}
main>p{color:#b0c1c6;margin:0 0 28px}
main>.los.los{height:auto;padding:clamp(8px,2vw,24px);border:1px solid #354045;border-radius:16px}
</style><main><header>12WX &nbsp; / &nbsp; LIFE OS &nbsp; + &nbsp; AGENTS</header>
<h1>One brief. A plan for the next 30 minutes.</h1>
<p>Start offline. Review every request before it leaves your device. &nbsp; · &nbsp; Static demo with a sample brief.</p>
<div class="los">${html}</div></main></html>`);
    return;
  }
  for(const [device,width,height] of [['desktop',1280,850],['mobile',360,800]]) {
    fs.writeFileSync(`preview-${section}-${device}.html`,`<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>12 Weeks | Life OS — ${title} · Демо ${width}×${height}</title>
<link rel="stylesheet" href="./styles.css">
<style>
body { margin:0; background:#090e11; color:#c5d3da; color-scheme:dark; font:14px/1.5 system-ui,sans-serif }
#demo { margin:0 auto; width:${width}px; box-sizing:border-box; padding:8px 12px }
#viewport { margin:auto; width:${width}px; height:${height}px; overflow:hidden; background:#0c1115 }
#viewport > .los { width:${width}px; max-width:100%; height:${height}px; container:life-os / inline-size; overflow:hidden }
</style></head>
<body><p id="demo">${title} · ${width}×${height} · Демо на вымышленных данных. Доступна только прокрутка.</p>
<main id="viewport" aria-labelledby="demo"><div class="los">${html}</div></main>
</body></html>`,'utf8');
  }
}

const tests=[];
const test=(label,fn)=>tests.push([label,fn]);
test('manifest, CSS scope and runtime dependencies',()=>{
  const m=require('./manifest.json');
  assert.equal(m.id,'life-os-12weeks');assert.equal(m.isDesktopOnly,false);
  assert.equal(m.version,'2.4.0');
  assert.doesNotMatch(code,/innerHTML|fetch\(|XMLHttpRequest|child_process|require\(['"](fs|electron)/);
  const css=fs.readFileSync('styles.css','utf8');
  assert.equal(css.split('{').length,css.split('}').length);
  assert.match(css,/@container life-os/);assert.doesNotMatch(css,/@import|url\(/);
  for(const cls of ['lo-character','lo-identity','lo-avatar','lo-person','lo-stats','lo-plan'])
    assert.ok(css.includes('.'+cls),cls);
});
test('synthetic seed, empty scores, invalid values and dates',()=>{
  api.validate(fixture);
  const contact=fixture.entries.find(e=>e.type==='contact'&&e.score===null);
  assert.ok(contact);
  for(const patch of [{score:0},{score:11},{score:undefined},{source:''},{at:'invalid'}])
    assert.throws(()=>api.validate({...fixture,entries:[{...contact,...patch}]}));
  assert.throws(()=>api.validate({...fixture,entries:[{...fixture.entries[0],amount:Infinity}]}));
  assert.throws(()=>api.validate({...fixture,entries:[{...fixture.entries[0],kind:'unknown'}]}));
});
test('separate currencies, lower bounds, plans excluded, no balance inference',()=>{
  const t=api.finances(fixture.entries);
  assert.equal(t.get('RUB').balance.amount,42500);
  assert.equal(t.get('RUB').net,11800);
  assert.equal(t.get('RUB').debt,18000);assert.equal(t.get('RUB').lower,true);
  assert.equal(t.get('USD').net,35);assert.equal(t.get('USD').balance,null);
  assert.equal(t.get('INR').confirmed,false);
  const row=fixture.entries[0];
  const extra=['planned','receivable','obligation'].map(kind=>({...row,kind,amount:999}));
  const rub=api.finances([row,...extra,{...row,amount:1,at:'2020-01-01T00:00:00.000Z'}]).get('RUB');
  assert.equal(rub.balance.amount,42500);assert.equal(rub.net,0);
});
test('per-currency forecasts, minimum coverage and previous snapshots',()=>{
  const base=fixture.entries[0];
  const rows=['planned','receivable','obligation','debt'].flatMap(kind=>
    [0.12,0.21].map(amount=>({...base,kind,amount})));
  const old={...base,at:'2020-01-01T00:00:00.000Z',amount:1};
  const prev={...old,at:'2021-01-01T00:00:00.000Z',amount:2};
  for(const snapshots of [[old,base,prev],[prev,old,base],[base,prev,old]]) {
    const totals=api.finances([...fixture.entries.slice(1),...snapshots,...rows]);
    const rub=totals.get('RUB');
    assert.equal(rub.balance,base);assert.equal(rub.previous,prev);assert.ok(api.stale(prev.at));
    assert.equal(rub.planned,0.33);assert.equal(rub.receivable,0.33);
    assert.equal(rub.obligation,12000.33);assert.equal(rub.debt,18000.33);
    assert.equal(rub.target,30000.66);assert.ok(rub.lower);assert.equal(rub.net,11800);
    assert.equal(totals.get('USD').planned,250);assert.equal(totals.get('USD').target,0);
    assert.equal(totals.get('INR').receivable,8500);assert.equal(totals.get('INR').previous,null);
  }
});
test('profile validation and levels only from distinct completed quests',()=>{
  const empty={version:1,entries:[],history:[]};
  assert.deepEqual(api.character(empty),{name:'Моя жизнь',initials:'МЖ',points:0,level:1,progress:0});
  for(const profile of [null,{}, {name:' '},{name:'a\nb'},{name:'a'.repeat(81)}])
    assert.throws(()=>api.validate({...empty,profile}));
  const data=structuredClone(fixture);
  const q=data.entries.find(e=>e.type==='quest'&&e.completed);
  assert.equal(api.character(data).points,10);
  data.entries.push({...q,id:'later',completed:'2999-01-01T00:00:00.000Z'});
  for(let i=0;i<9;i++) data.entries.push({...q,id:`done${i}`});
  data.history.push({entry:q,action:'complete',at:q.completed});
  api.validate(data);
  assert.deepEqual(api.character(data),{name:'Ася Кедрова',initials:'АК',points:100,level:2,progress:0});
});
test('optional sourceNote validation for every entry type, null skill separate from zero',()=>{
  for(const e of fixture.entries) {
    api.validate({...fixture,entries:[{...e,sourceNote:'Notes/A.B.md'}]});
    for(const sourceNote of [null,'','Notes/Test','../oops.md','https://outside.invalid/a.md','/a.md','a/%2e%2e/b.md'])
      assert.throws(()=>api.validate({...fixture,entries:[{...e,sourceNote}]}));
  }
  const skill=fixture.entries.find(e=>e.type==='skill'&&e.verified);
  assert.equal(skill.score,null);
  for(const score of [null,0,10]) api.validate({...fixture,entries:[{...skill,score}]});
  for(const score of [undefined,-1,11,1.5]) assert.throws(()=>api.validate({...fixture,entries:[{...skill,score}]}));
});
test('24 hour threshold, index limits and goal modes',()=>{
  assert.equal(api.stale(0,86400000),false);assert.equal(api.stale(0,86400001),true);
  assert.equal(api.activity({last:'?',count:10}),null);
  assert.equal(api.activity({last:'2026-01-01',count:501},Date.parse('2026-01-01')),10);
  assert.equal(api.goalRatio({steps:[],current:50,target:100}),0.5);
  assert.equal(api.goalRatio({steps:[{done:true}],current:0,target:100}),1);
});
test('completion is idempotent and survives deletion',()=>{
  const data=structuredClone(fixture),q=data.entries.find(e=>e.type==='quest'&&!e.completed);
  const before=api.xp(data);
  api.complete(data,q.id);api.complete(data,q.id);
  api.update(data,data.entries.find(e=>e.id===q.id),null);
  assert.equal(api.xp(data),before+10);api.validate(data);
});
test('quoted commas, doubled quotes, multiline CRLF',()=>{
  const rows=api.parseCSV('a,b\r\n"x, y","he said ""yes""\nnext"\r\n');
  assert.deepEqual(rows[1],['x, y','he said "yes"\nnext']);
  assert.throws(()=>api.parseCSV('"unclosed'));
});
test('vault path, missing and non-file sources',()=>{
  for(const path of ['../bad.md','/a.md','C:/a.md','a\\..\\b.md','.obsidian/x.md','https://x.md','a.js','a/../b.md','a\0.md'])
    assert.equal(api.safePath(path),false,path);
  assert.equal(api.noteFile(vault(),'Missing.md'),null);
  assert.equal(api.noteFile({getAbstractFileByPath:()=>({path:'a.md'})},'a.md'),null);
  assert.ok(api.noteFile(vault(),'Notes/Test.md') instanceof TFile);
  assert.equal(api.LINKS.length,14);
  for(const name of ['Финансовая стратегия и касса','Профессиональный профиль','Тело ресурс и независимость','Стратегия выхода на международный рынок'])
    assert.ok(api.LINKS.some(([,path])=>path===`05 Decisions/${name}.md`));
  for(const [,path] of api.LINKS)assert.ok(api.safePath(path));
});
test('contact CSV: dotted names, exact Markdown lookup, rejected traversal and URLs',async()=>{
  const unsafe=['../Escape','Notes/../Escape','Notes/..','Notes/.hidden','Notes/','Notes/Test.',
    '/absolute','C:/Windows/Test','Notes\\..\\Test','%2e%2e/Escape','//host/X','https://host/X',
    'obsidian://open?vault=X','file:///X','javascript:alert(1)','Notes/'+ 'a'.repeat(253)];
  const pairs=[['Notes/Test','People/A.B.C'],['Notes/Test.md','People/A.B.C.md'],
    ...unsafe.map(path=>[path,path])];
  const raw=[header,...pairs.map(([a,b],i)=>`Demo,id${i},1,1,0,0,,,${a},${b}`)].join('\r\n');
  const {contacts}=await api.loadReports(vault({[csvPath]:raw}));
  assert.equal(contacts.length,pairs.length);
  const lookups=[];
  const host={getAbstractFileByPath(path){lookups.push(path);return new TFile(path);}};
  for(const c of contacts.slice(0,2)) {
    assert.equal(api.noteFile(host,c.note)?.path,'Notes/Test.md');
    assert.equal(api.noteFile(host,c.person_note)?.path,'People/A.B.C.md');
  }
  for(const c of contacts.slice(2)) {
    assert.equal(c.note,'');assert.equal(c.person_note,'');
    assert.equal(api.noteFile(host,c.note),null);
  }
  assert.deepEqual(lookups,['Notes/Test.md','People/A.B.C.md','Notes/Test.md','People/A.B.C.md']);
  assert.equal(api.noteFile({getAbstractFileByPath:()=>new TFile('Other/A.B.C.md')},contacts[0].person_note),null);
  assert.equal(api.safePath('Notes/Test'),false);
});
test('six bounded inputs, 480 contacts, bad and oversized reports isolated',async()=>{
  const bad='07 Thought Graph/Cross-source search/search_report.json';
  const result=await api.loadReports(vault({[csvPath]:csv,[bad]:'{"rows":-1}'}));
  assert.equal(result.contacts.length,480);assert.equal(result.reports.length,6);
  assert.equal(result.reports.filter(r=>r.status==='ok').length,1);
  let reads=0;
  const huge=vault();
  huge.adapter.stat=async()=>({size:1e9,type:'file',mtime:1});
  huge.adapter.read=async()=>{reads++;};
  await api.loadReports(huge);assert.equal(reads,0);
});
test('summary only: no external URLs, message fields or extra report keys',async()=>{
  const files={
    '10 Work and Web/Orders and leads/References.csv':'platform,external_id,url,date,channel,message_id,note,source\nLab,1,https://forbidden.invalid/,,,,,private_extra\nLab,2,,,,,,',
    '07 Thought Graph/Telegram bridges/report.json':JSON.stringify({telegram_indexed:400,eligible_voice_unverified:0,extra:'private_extra'}),
    '07 Thought Graph/Telegram owner days/report.json':'{invalid',
    [csvPath]:`${header}\nExample,id,0,0,0,0,,,../bad.md,\nDuplicate,id,0,0,0,0,,,,`
  };
  const data=await api.loadReports(vault(files));
  assert.doesNotMatch(JSON.stringify(data),/private_extra|forbidden|bad\.md|Duplicate/);
  assert.equal(data.contacts.length,1);
  assert.ok(data.reports.some(r=>r.items.some(([label,v])=>label.includes('Lab')&&v==='2')));
  assert.ok(data.reports.some(r=>r.items.some(([label,v])=>label.includes('Голосовые')&&v==='0')));
  assert.ok(data.reports.some(r=>r.status.includes('Некорректный JSON')));
});
test('save queue, rejection recovery, invalid storage lock and round trip',async()=>{
  const host=new Plugin(), store=new api.LifeStore(host);
  await store.init();
  let active=0,peak=0,fail=true;
  host.saveData=async d=>{
    active++;peak=Math.max(active,peak);await Promise.resolve();active--;
    if(fail){fail=false;throw Error('disk');}
    host.saved=structuredClone(d);
  };
  const add=i=>store.change(d=>d.entries.push(fixture.entries[i]));
  const results=await Promise.allSettled([add(0),add(1),add(2)]);
  assert.deepEqual(results.map(r=>r.status),['rejected','fulfilled','fulfilled']);
  assert.equal(peak,1);assert.deepEqual(store.data.entries,fixture.entries.slice(1,3));
  const copy=new api.LifeStore(host);await copy.init();assert.deepEqual(copy.data,store.data);
  host.saved={version:2};await assert.rejects(copy.init());await assert.rejects(copy.change(()=>{}));
});
test('synthetic HUD, profile editor, check-in, skill clearing and exact evidence links',async()=>{
  const plugin=new api.Life();
  let opened=null;
  plugin.app={vault:vault(),workspace:{getLeaf:()=>({openFile:async file=>{opened=file;}})}};
  await plugin.onload();await plugin.refresh();
  const view=plugin.factory({app:plugin.app}),root=view.contentEl;
  view.legacyOverview=true;
  await view.onOpen();
  const has=(tag,text)=>root.find(tag).some(n=>n.textContent===text);
  assert.ok(has('h2','Моя жизнь'));assert.ok(has('strong','Нет оценки'));
  root.btn('Отметить состояние').onclick();
  assert.equal(modal.contentEl.find('input').find(n=>n.type==='number').value,'');
  modal.close();
  root.btn('Изменить имя').onclick();
  const name=modal.contentEl.find('input')[0];
  name.value=' ';await modal.contentEl.btn('Сохранить').onclick();assert.ok(modal);
  name.value='  Ива Поле  ';await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(plugin.saved.profile.name,'Ива Поле');assert.ok(has('div','ИП'));
  await plugin.commit(d=>{
    Object.assign(d,structuredClone(fixture));
    d.entries.push({...d.entries[0],id:'older',amount:100,at:'2020-01-01T00:00:00.000Z'});
    d.entries.find(e=>e.type==='quest'&&!e.completed).day=api.today();
  });
  assert.ok(has('small','Навыки с документом'));
  assert.ok(has('h2','Личные средства'));assert.ok(has('h2','Следующий квест'));
  assert.ok(has('strong','Свет на мокром асфальте'));assert.ok(has('p','84 из 210 стр. · 40%'));
  assert.ok(has('small','Минимум к покрытию'));assert.ok(has('span','Старше 24 ч'));
  view.openTab(1);
  assert.ok(has('small','Предыдущий снимок · 100 ₽'));
  assert.ok(root.find('p').some(n=>n.textContent.includes('старше 24 ч')));
  assert.ok(root.find('p').some(n=>/долг \+ обязательства: ≥ 30\s000 ₽/.test(n.textContent)));
  assert.ok(has('strong','250 USD'));
  view.openTab(4);
  assert.ok(has('p','Уровень не оценён'));assert.equal(root.find('progress').length,1);
  await root.btn('Заметка-источник').onclick();
  assert.ok(opened instanceof TFile);assert.equal(opened.path,'Notes/Test.md');
  const skill=()=>plugin.store.data.entries.find(e=>e.id==='s2');
  view.edit('skill',skill());
  const path=modal.contentEl.find('input').find(n=>n.placeholder==='Папка/Заметка.md');
  assert.equal(path.value,'Notes/Test.md');
  path.value='https://outside.invalid/test.md';await modal.contentEl.btn('Сохранить').onclick();assert.ok(modal);
  path.value='Notes/Missing.md';
  modal.contentEl.find('input').find(n=>n.type==='number').value='0';
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(skill().score,0);assert.equal(root.find('progress').length,2);
  assert.ok(has('small','Заметка-источник · недоступно'));
  view.edit('skill',skill());
  modal.contentEl.find('input').find(n=>n.type==='number').value='';
  await modal.contentEl.btn('Сохранить').onclick();
  const restored=new api.LifeStore(plugin);await restored.init();
  const saved=restored.data.entries.find(e=>e.id==='s2');
  assert.equal(saved.score,null);assert.equal(saved.verified,true);
  assert.equal(saved.sourceNote,'Notes/Missing.md');assert.equal(saved.source,fixture.entries.find(e=>e.id==='s2').source);
  assert.equal(root.find('progress').length,1);assert.ok(has('p','Уровень не оценён'));
  await view.onClose();
});
test('plugin command, ribbon, all tabs, pagination, search and modal CRUD',async()=>{
  const plugin=new api.Life();
  let leaf,view;
  plugin.app={vault:vault({[csvPath]:csv}),workspace:{
    getLeavesOfType:()=>leaf?[leaf]:[],
    getLeaf:()=>leaf={app:plugin.app,async setViewState(){view=plugin.factory(this);await view.onOpen();}},
    revealLeaf:l=>assert.equal(l,leaf)
  }};
  await plugin.onload();await plugin.refresh();
  assert.equal(plugin.command.name,'Life OS: открыть панель');
  await plugin.command.callback();await plugin.ribbon();
  assert.equal(plugin.store.data.entries.length,0);
  const root=view.contentEl;
  root.btn('Прежний обзор').onclick();
  root.btn('Новый квест').onclick();
  modal.contentEl.find('input')[0].value='Тестовый квест';
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(plugin.saved.entries.length,1);
  view.openTab(6);root.btn('Изменить').onclick();
  modal.contentEl.find('input')[0].value='Правка';
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(plugin.saved.entries[0].title,'Правка');
  root.btn('Удалить').onclick();await modal.contentEl.btn('Удалить').onclick();
  assert.equal(plugin.saved.entries.length,0);
  await plugin.commit(d=>Object.assign(d,structuredClone(fixture)));
  for(let i=0;i<12;i++){view.openTab(i);assert.ok(root.querySelector('main'));}
  view.openTab(2);root.btn('Далее').onclick();assert.equal(view.page,1);
  const search=root.find('input').find(n=>n.type==='search');
  search.value='Тест, 479';search.oninput();assert.equal(root.find('h3').length,1);
  root.btn('Оценка и избранное').onclick();
  const boxes=modal.contentEl.find('input').filter(n=>n.type==='checkbox');
  boxes[0].checked=true;boxes[1].checked=true;
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(plugin.saved.entries.at(-1).score,null);
  view.openTab(0);assert.ok(!root.find('button').some(b=>b.textContent==='Тест, 479'));
  for(const e of fixture.entries) {
    view.edit(e.type,e);
    await modal.contentEl.btn('Сохранить').onclick();
    assert.ok(!modal,`modal roundtrip: ${e.id} ${modal?.contentEl.find('p').at(-1)?.textContent}`);
  }
  await view.onClose();assert.equal(plugin.views.size,0);
});
async function mount(seed=null,files={},host=vault(files),runtime=api) {
  const plugin=new runtime.Life();
  plugin.saved=structuredClone(seed);
  plugin.app={vault:host,workspace:{}};
  await plugin.onload();await plugin.refresh();
  const view=plugin.factory({app:plugin.app});
  await view.onOpen();
  return {plugin,view,root:view.contentEl};
}
const agentText=n=>[n.textContent,...n.children.map(agentText)].join(' ');
const reply=(...texts)=>({ok:true,json:async()=>({status:'completed',output:[
  {type:'message',role:'assistant',content:texts.map(text=>({type:'output_text',text}))}
]})});
test('Agents entry: four offline templates, preview and run, no vault, storage, writes or spend',async()=>{
  let accesses=0;
  const runtime=loadApi(Date,undefined,()=>accesses++);
  const {plugin,root,view}=await mount(null,{},vault(),runtime);
  Object.defineProperty(plugin.app,'secretStorage',{get(){accesses++;}});
  plugin.app.vault=new Proxy({},{get(){accesses++;}});
  plugin.saveData=()=>accesses++;
  root.btn('Agents').onclick();
  const pane=view.pane;
  const cards=pane.find('.lo-agent-card');
  assert.deepEqual(cards.map(b=>b['aria-label']),['Daily planner','Decision reviewer','Learning coach','Custom']);
  assert.equal(pane.find('select')[0].value,'demo');
  const input=pane.find('textarea')[0];
  input.value='I have 30 minutes to outline a workshop for first-time illustrators.';
  input.oninput();
  const results=new Set();
  for(const card of cards) {
    card.onclick();
    pane.btn('Preview request').onclick();
    assert.equal(pane.querySelector('.lo-agent-text').textContent,input.value);
    await pane.btn('Run local demo').onclick();
    const result=pane.querySelector('.lo-agent-text').textContent;
    assert.ok(result.includes(input.value));results.add(result);
    if(results.size===1)writePreview(pane,'agents');
  }
  assert.equal(results.size,4);
  assert.equal(accesses,0);
  assert.equal(plugin.saved,null);
  const mode=pane.find('select')[0];
  mode.value='openai';mode.onchange();
  assert.match(agentText(pane),/Live mode disabled/);
  pane.btn('Preview request').onclick();
  assert.doesNotMatch(agentText(pane),/Confirm cost/);
});
test('Agents UI: exact preview, changed drafts revoke consent, single paid action, plain text and no persistence',async()=>{
  const key='mock-only-value';
  let pick,reads=0;
  const calls=[];
  class Picker {onChange(fn){pick=fn;}}
  const runtime=loadApi(Date,Picker,async(...args)=>{calls.push(args);return reply('<b>First</b>','Second');});
  const {plugin,root,view}=await mount(fixture,{},vault(),runtime);
  plugin.app.secretStorage={getSecret(name){reads++;return name==='workshop'?key:null;}};
  root.btn('Agents').onclick();
  const p=view.pane,input=p.find('textarea')[0],mode=p.find('select')[0];
  mode.value='openai';mode.onchange();
  const model=p.find('select')[1];
  model.value='gpt-4.1';model.onchange();
  input.value='  line one\nline two  ';input.oninput();
  p.btn('Preview request').onclick();
  assert.doesNotMatch(agentText(p),/Confirm cost/);
  pick('workshop');
  const preview=()=>{p.btn('Preview request').onclick();return p.btn('Confirm cost & send once');};
  const old=preview();
  input.value+='!';input.oninput();await old.onclick();
  const run=preview();
  assert.match(agentText(p),/billable/);
  assert.equal(p.querySelector('.lo-agent-text').textContent,input.value);
  assert.equal(reads,0);assert.equal(calls.length,0);
  await Promise.all([run.onclick(),run.onclick()]);
  await run.onclick();
  assert.equal(reads,1);assert.equal(calls.length,1);
  const [url,opts]=calls[0];
  assert.equal(url,'https://api.openai.com/v1/responses');
  assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
  assert.equal(opts.headers.Authorization,`Bearer ${key}`);
  assert.deepEqual(JSON.parse(opts.body),{input:input.value,model:'gpt-4.1',store:false,max_output_tokens:500,
    instructions:'Daily planner: Turn one priority into a timed plan.'});
  assert.equal(p.querySelector('.lo-agent-text').textContent,'<b>First</b>\nSecond');
  assert.equal(p.find('b').length,0);
  assert.ok(!agentText(root).includes(key));
  assert.deepEqual(plugin.saved,fixture);
  p.btn('Clear session').onclick();
  assert.equal(p.find('select')[0].value,'demo');
  assert.equal(p.find('textarea')[0].value,'');
  assert.doesNotMatch(agentText(p),/First|Second/);
  assert.equal(calls.length,1);
});
test('Agents harness: rejects default spend, forged or expired approvals, unsafe input and unknown options',async()=>{
  let runs=0;
  const h=api.agentHarness({demo:api.demoAdapter,openai:{run(){runs++;return 'ok';}}});
  const draft={profile:'daily',prompt:'Help',provider:'openai',model:'gpt-4.1',secretName:'example'};
  for(const patch of [{prompt:' '},{prompt:'x'.repeat(4001)},{prompt:'Bearer mock'},{secretName:'Bad name'},
    {profile:'constructor'},{model:'other'},{provider:'other'}])assert.equal(h.preview({...draft,...patch}),null);
  const r=h.preview(draft);
  assert.ok(Object.isFrozen(r));
  await h.run({...r},true);await h.run(r);h.cancel();await h.run(r,true);
  assert.equal(runs,0);
  const local={profile:'custom',prompt:'Example'};
  assert.equal(await h.run(h.preview(local)),await h.run(h.preview(local)));
});
test('OpenAI mock: missing storage, transport errors, malformed, incomplete and sensitive output fail closed without retry',async()=>{
  const key='mock-only-value';
  const valid={getSecret:()=>key};
  for(const storage of [null,{}, {getSecret(){throw Error(key);}}, {getSecret:()=>''}, valid]) {
    for(const response of [null,{ok:false},{ok:true,json(){throw Error(key);}},
      {ok:true,json:()=>({status:'incomplete',output:[]})},reply(''),reply(key),
      reply('mock-only-','value'),reply('Bearer fake'),reply('x'.repeat(8001))]) {
      let calls=0;
      const adapter=api.responsesAdapter(storage,async()=>{calls++;if(!response)throw Error(key);return response;});
      const h=api.agentHarness({openai:adapter});
      const r=h.preview({profile:'learning',provider:'openai',model:'gpt-4.1-mini',prompt:'Task',secretName:'example'});
      assert.equal(await h.run(r,true),undefined);
      assert.equal(await h.run(r,true),undefined);
      assert.equal(calls,storage===valid?1:0);
    }
  }
});
async function mountOverview(...args) {
  const app=await mount(...args);
  app.root.btn('Прежний обзор').onclick();
  return app;
}
{
  const day='2024-02-29',empty={version:1,entries:[],history:[]};
  const plan={type:'field',stage:'paid',result:'Передать макет',proof:'Письмо\nс подтверждением',
    next:'Отправить файлы',meetings:'В 14:00',sleep:7.5,hours:8.25,recovery:'Прогулка',reading:0,
    fact:'Есть ответ',interpretation:'Нужна правка',alternative:'Есть вопрос',control:'Уточнить',
    personal:'Рисование',circle:'Встреча с друзьями'};
  // UTC+04:00, independent of the machine's time zone. Only the tested module sees this clock.
  function localClock(iso='2024-02-29T10:00:00.000Z') {
    let time=Date.parse(iso);
    const runtime=loadApi(class extends Date {
      constructor(...args){super(...(args.length?args:[time]));}
      static now(){return time;}
      getTimezoneOffset(){return -240;}
    });
    return {runtime,advance:ms=>{time+=ms;}};
  }
  test('daily plans: optional v1 map, real dates, exact fields, scalar types and inclusive limits',async()=>{
    const check=dailyPlans=>api.validate({...empty,dailyPlans});
    api.validate(empty);check({});check({[day]:plan});
    for(const type of ['field','remote','light','rest'])check({[day]:{type}});
    for(const stage of ['planned','delivered','accepted','paid'])check({[day]:{stage}});
    check({[day]:{sleep:0,hours:24,reading:1440},'2024-03-01':{sleep:24,hours:0,result:'я'.repeat(4000)}});
    for(const bad of [null,undefined,[],false,'',new Date(),new Map()])assert.throws(()=>check(bad));
    for(const date of ['2025-02-29','2024-02-30','2024-13-01','2024-2-01','today','__proto__','constructor'])
      assert.throws(()=>check({[date]:plan}));
    for(const record of [null,[],{},true,'note',{type:'home'},{type:['rest']},{stage:'constructor'},
      {stage:'received'},{reading:0.5},{received:1},{...plan,extra:'x'},{['__proto__']:'x'}])
      assert.throws(()=>check({[day]:record}));
    for(const key of Object.keys(plan)) {
      const bad=typeof plan[key]==='number'?[NaN,Infinity,-1,key==='reading'?1441:24.01,'0']:[1,'я'.repeat(4001)];
      for(const value of [...bad,'',' \n',false,null,undefined,[],{}])
        assert.throws(()=>check({[day]:{...plan,[key]:value}}),key);
    }
    const host=new Plugin(),store=new api.LifeStore(host);
    const invalid={...empty,dailyPlans:{[day]:{reading:-1}}};
    host.saved=invalid;
    await assert.rejects(store.init());await assert.rejects(store.change(()=>{}));
    assert.equal(host.saved,invalid);
  });
  test('daily plan edits snapshot both inputs, omit blanks, retain zero and clear only the selected day',()=>{
    const {runtime:{Life:{dailyPlanChange}}}=localClock();
    const seed={...fixture,extra:{keep:true},dailyPlans:{'2024-02-28':{type:'rest'}}};
    const data=structuredClone(seed);
    assert.equal(dailyPlanChange(day,undefined,{...plan})(data),undefined);
    assert.deepEqual(data.dailyPlans[day],plan);
    const before=Object.fromEntries(Object.entries(plan).reverse());
    const fields={sleep:0,hours:0,reading:0,type:'',stage:null,result:'   ',proof:undefined};
    const edit=dailyPlanChange(day,before,fields);
    before.result='Поздняя правка';fields.hours=12;
    edit(data);
    const zeroes={sleep:0,hours:0,reading:0};
    assert.deepEqual(data.dailyPlans[day],zeroes);
    for(const record of [[],null,{reading:-1},{stage:'bad'},{unknown:''}])
      assert.throws(()=>dailyPlanChange(day,zeroes,record)(data));
    dailyPlanChange(day,zeroes,{})(data);
    assert.deepEqual(data,seed);
    const fresh=structuredClone(empty);
    dailyPlanChange(day,undefined,{})(fresh);
    assert.deepEqual(fresh,empty);
    dailyPlanChange(day,undefined,plan)(fresh);
    dailyPlanChange(day,plan,{next:'\t'})(fresh);
    assert.deepEqual(fresh,empty);
  });
  test('daily store queue rejects stale creates, edits and clears; unrelated writes and retries survive',async()=>{
    const {runtime:{LifeStore,Life:{dailyPlanChange}}}=localClock();
    const host=new Plugin(),store=new LifeStore(host);
    await store.init();
    const save=(before,next)=>store.change(dailyPlanChange(day,before,next));
    const first={result:'Первый вариант'},second={...first,stage:'delivered'};
    const results=await Promise.allSettled([save(undefined,first),save(undefined,plan)]);
    assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected']);
    assert.deepEqual(host.saved.dailyPlans[day],first);
    await store.change(d=>{d.entries.push(fixture.entries[0]);d.dailyPlans['2024-02-28']={sleep:6};});
    await save(first,second);
    await assert.rejects(save(first,{}),/изменился/);
    await assert.rejects(save({...second,stage:'paid'},plan),/изменился/);
    const copy=new LifeStore(host);await copy.init();
    assert.deepEqual(copy.data,{...empty,entries:[fixture.entries[0]],dailyPlans:{[day]:second,'2024-02-28':{sleep:6}}});
    const write=host.saveData;
    host.saveData=async()=>{throw Error('disk');};
    await assert.rejects(save(second,plan));
    assert.deepEqual(store.data,copy.data);assert.deepEqual(host.saved,copy.data);
    host.saveData=write;
    await save(second,{});
    await assert.rejects(save(second,plan),/изменился/);
    assert.deepEqual(host.saved.dailyPlans,{'2024-02-28':{sleep:6}});
  });
  test('queued daily write crossing local midnight is rejected before persistence; new day stays independent',async()=>{
    const {runtime,advance}=localClock('2024-02-29T19:59:59.999Z');
    const host=new Plugin(),store=new runtime.LifeStore(host);
    host.saved={...empty,dailyPlans:{[day]:plan}};
    await store.init();
    assert.equal(runtime.today(),day);
    const queued=store.change(runtime.Life.dailyPlanChange(day,plan,{}));
    advance(1);
    assert.equal(runtime.today(),'2024-03-01');
    await assert.rejects(queued,/Дата изменилась/);
    assert.equal(host.saved.dailyPlans[day],plan);
    await store.change(runtime.Life.dailyPlanChange(runtime.today(),undefined,{reading:15}));
    assert.deepEqual(host.saved.dailyPlans,{[day]:plan,'2024-03-01':{reading:15}});
  });
  test('daily facts: local boundaries, actual operations only, independent unknowns, cents and currencies',()=>{
    const {runtime:{Life:{dailyFacts}}}=localClock();
    const data={...empty,entries:[],dailyPlans:{[day]:plan}};
    function add(kind,amount,at='2024-02-29T10:00:00.000Z',currency='RUB') {
      data.entries.push({...fixture.entries[0],id:`op${data.entries.length}`,kind,amount,at,currency});
    }
    for(const kind of ['balance','planned','receivable','obligation','debt'])add(kind,100);
    add('expense',2,'2024-02-28T19:59:59.999Z');
    add('income',100,'2024-02-29T10:00:00.001Z');
    data.entries.push({...data.entries.at(-1),id:'other',type:'journal',at:'2024-02-29T09:00:00.000Z'});
    assert.deepEqual(dailyFacts(data,day),{received:null,spent:null});
    assert.deepEqual(dailyFacts(data,'2024-02-28'),{received:null,spent:'2 ₽'});
    add('income',0.1,'2024-02-28T20:00:00.000Z');
    add('income',0.2);
    add('income',7,undefined,'USD');
    assert.deepEqual(dailyFacts(data,day),{received:'0,3 ₽ · 7 USD',spent:null});
    add('expense',5.75,undefined,'EUR');
    api.validate(data);
    const original=structuredClone(data);
    assert.deepEqual(dailyFacts(data,day),{received:'0,3 ₽ · 7 USD',spent:'5,75 EUR'});
    assert.deepEqual(data,original);
  });
  const submit=form=>form.onsubmit({preventDefault(){}});
  test('Today form: draft and focus survive redraw, sparse save and concurrent edit recovery',async()=>{
    const {runtime}=localClock();
    const {plugin,view,root}=await mount(null,{},vault(),runtime);
    const form=()=>root.querySelector('form'),field=key=>form().querySelector(`[name=${key}]`);
    assert.ok(root.find('h1').some(n=>n.textContent==='Сегодня'));
    for(const [key,value] of Object.entries(plan)) {
      assert.equal(field(key).value,'');field(key).value=value;
    }
    const draft=form();
    draft.oninput();field('proof').focus();view.render();
    assert.equal(doc.activeElement,field('proof'));assert.equal(doc.activeElement.focusOptions.preventScroll,true);
    view.openTab(6);view.openTab(0);
    assert.equal(form(),draft);assert.equal(plugin.saved,null);
    await submit(draft);
    assert.deepEqual(plugin.saved,{...empty,dailyPlans:{[day]:plan}});
    assert.equal(doc.activeElement,form().querySelector('[role=status]'));
    assert.equal(field('reading').value,'0');assert.equal(field('hours').value,'8.25');
    field('proof').value='Моя правка';form().oninput();
    await plugin.commit(runtime.Life.dailyPlanChange(day,plan,{result:'Из другого окна'}));
    await submit(form());
    assert.match(form().querySelector('[role=status]').textContent,/изменился/);
    assert.ok(form().elements.every(n=>!n.disabled));assert.equal(field('proof').value,'Моя правка');
    assert.equal(doc.activeElement,form().btn('Сохранить день'));
    form().btn('Отменить правки').onclick();
    assert.equal(doc.activeElement,field('type'));assert.equal(field('result').value,'Из другого окна');
    field('result').value=' ';form().oninput();await submit(form());
    assert.deepEqual(plugin.saved,empty);
    await view.onClose();
  });
  test('Today form: an overnight draft remains recoverable and cannot overwrite either day',async()=>{
    const {runtime,advance}=localClock('2024-02-29T19:59:59.999Z');
    const seed={...empty,dailyPlans:{[day]:plan,'2024-03-01':{type:'rest'}}};
    const {plugin,view,root}=await mount(seed,{},vault(),runtime);
    const form=root.querySelector('form'),result=form.querySelector('[name=result]');
    result.value='Вчерашний черновик';form.oninput();
    advance(1);view.render();
    assert.ok(root.find('p').some(n=>n.textContent.includes(day)));
    await submit(form);
    assert.equal(root.querySelector('form'),form);assert.equal(result.value,'Вчерашний черновик');
    assert.match(form.querySelector('[role=status]').textContent,/Дата изменилась/);
    form.btn('Отменить правки').onclick();
    assert.equal(root.querySelector('[name=type]').value,'rest');
    assert.equal(root.querySelector('[name=result]').value,'');
    assert.deepEqual(plugin.saved,seed);
    await view.onClose();
  });
}
const books=fixture.entries.filter(e=>e.type==='book');
test('v1 load without migration, old history and unknown metadata retained on book writes',async()=>{
  const old={version:1,entries:structuredClone(fixture.entries.filter(e=>e.type!=='book')),history:[],extra:{keep:'v1'}};
  const quest=old.entries.find(e=>e.type==='quest'&&!e.completed);
  api.complete(old,quest.id);
  const {plugin,view}=await mount(old);
  assert.deepEqual(plugin.store.data,old);
  assert.deepEqual(plugin.saved,old);
  const points=api.xp(old);
  await plugin.commit(d=>api.update(d,null,books[0]));
  assert.deepEqual(plugin.saved.history,old.history);
  assert.deepEqual(plugin.saved.entries.slice(0,-1),old.entries);
  assert.equal(api.xp(plugin.saved),points);
  await plugin.commit(d=>api.update(d,books[0],null));
  assert.deepEqual(plugin.saved,old);
  await view.onClose();
});
test('book schema: invalid types, status, unsafe link, page bounds and rating rejected',async()=>{
  for(const patch of [{title:' '},{author:' '},{author:null},{status:''},{status:'done'},{status:'constructor'},
    {status:undefined},{page:211},{page:1.5},{page:-1},{page:'0'},{pages:0},{pages:-10},{pages:Infinity},
    {pages:2**53},{page:undefined},{rating:0},{rating:11},{rating:'8'},{rating:3.5},{notes:null},
    {notes:'a'.repeat(4001)},{sourceNote:'https://invalid.invalid/page.md'}]) {
    assert.throws(()=>api.validate({version:1,entries:[{...books[0],...patch}],history:[]}));
  }
  const invalid={version:1,entries:[{...books[0],status:null}],history:[]};
  const {plugin,view}=await mount(invalid);
  assert.equal(plugin.invalid,true);
  await assert.rejects(plugin.commit(d=>{d.entries=[];}));
  assert.deepEqual(plugin.saved,invalid);await view.onClose();
});
test('book progress, status counts, Russian title/author/notes search, filters and all sorts',()=>{
  const result=(q,filter,sort)=>api.selectBooks(fixture.entries,q,filter,sort).map(e=>e.id);
  assert.equal(api.bookProgress(books[0]),0.4);
  assert.equal(api.bookProgress({...books[0],page:0}),0);
  assert.equal(api.bookProgress(books[3]),null);
  assert.equal(api.bookProgress(books[4]),null);
  assert.equal(api.bookProgress(books[2]),1);
  assert.deepEqual(result('  ВЕТРОВА  '),['b1','b5']);
  assert.deepEqual(result('Ветрова','finished'),['b5']);
  assert.deepEqual(result('асфальте'),['b1']);
  assert.deepEqual(result('ПЛЕНЭРОМ','want'),['b2']);
  assert.deepEqual(result('','reading'),['b1','b4']);
  assert.deepEqual(result('','','title'),['b2','b5','b3','b4','b1']);
  assert.equal(result('','','author')[0],'b3');
  assert.deepEqual(result('','','rating').slice(0,2),['b3','b5']);
  assert.deepEqual(result('','','progress').slice(0,2),['b3','b1']);
  assert.deepEqual(result('','','recent'),['b1','b2','b4','b3','b5']);
});
test('book editor: explicit status, add, change, clear progress, persist and confirmed delete',async()=>{
  const {plugin,view,root}=await mount();
  view.openTab(9);
  root.btn('Добавить книгу').onclick();
  const form=modal.contentEl;
  const fields=form.find('input');
  fields[0].value='Чистый лист';fields[1].value='Ася Кедрова';
  const status=form.querySelector('select');
  assert.equal(status.value,'');
  await form.btn('Сохранить').onclick();
  assert.ok(modal);assert.equal(plugin.store.data.entries.length,0);
  status.value='reading';
  fields.find(n=>n.placeholder==='Папка/Заметка.md').value='Notes/Test.md';
  const [page,pages,rating]=fields.filter(n=>n.type==='number');
  page.value=20;pages.value=10;rating.value=8;
  form.querySelector('textarea').value='Личная запись';
  await form.btn('Сохранить').onclick();assert.ok(modal);
  pages.value=100;await form.btn('Сохранить').onclick();
  assert.ok(!modal);assert.equal(plugin.saved.entries.length,1);
  const created=plugin.saved.entries[0];
  assert.equal(created.rating,8);assert.equal(created.sourceNote,'Notes/Test.md');
  assert.equal(created.notes,'Личная запись');assert.equal(api.bookProgress(created),0.2);
  root.btn('Изменить').onclick();
  modal.contentEl.btn('Очистить прогресс').onclick();
  modal.contentEl.querySelector('select').value='finished';
  modal.contentEl.find('input').filter(n=>n.type==='number')[2].value='';
  await modal.contentEl.btn('Сохранить').onclick();
  const copy=new api.LifeStore(plugin);await copy.init();
  const item=copy.data.entries[0];
  assert.equal(item.id,created.id);assert.equal(item.status,'finished');
  assert.equal(item.page,null);assert.equal(item.pages,null);assert.equal(item.rating,null);
  assert.equal(item.sourceNote,created.sourceNote);assert.equal(root.find('progress').length,0);
  root.btn('Удалить').onclick();modal.contentEl.btn('Отмена').onclick();
  assert.equal(plugin.saved.entries.length,1);
  root.btn('Удалить').onclick();await modal.contentEl.btn('Удалить').onclick();
  assert.deepEqual(plugin.saved,{version:1,entries:[],history:[]});
  await view.onClose();
});
test('persistent keyboard navigation, pane scroll memory and mobile selector',async()=>{
  const {root,view}=await mount(fixture);
  const nav=root.querySelector('nav'),pane=root.querySelector('main');
  const select=nav.querySelector('select');
  assert.equal(nav.find('button').length,12);assert.equal(select.find('option').length,12);
  let prevented=false;
  nav.btn('Сегодня').onkeydown({key:'ArrowDown',preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(doc.activeElement,nav.btn('Квесты'));
  root.scrollTop=13;pane.scrollTop=158;nav.btn('Книги').onclick();
  assert.equal(doc.activeElement,pane);assert.equal(pane.focusOptions.preventScroll,true);
  assert.equal(root.querySelector('nav'),nav);assert.equal(root.querySelector('main'),pane);
  assert.equal(nav.btn('Книги')['aria-current'],'page');assert.equal(select.value,'9');
  pane.scrollTop=75;select.value='0';select.onchange();
  assert.equal(view.tab,0);assert.equal(pane.scrollTop,158);assert.equal(root.scrollTop,13);
  select.value='9';select.onchange();assert.equal(pane.scrollTop,75);
  assert.equal(pane['aria-label'],'Книги');assert.equal(doc.activeElement,pane);
  const [filter,sort]=pane.find('select'),query=pane.querySelector('input');
  query.focus();query.value='Ветрова';query.oninput();
  assert.equal(doc.activeElement,query);assert.equal(pane.find('article').length,2);
  filter.value='reading';filter.onchange();assert.equal(pane.find('article').length,1);
  assert.ok(pane.find('span').some(n=>n.textContent==='В процессе: 2'));
  pane.btn('Сбросить поиск и фильтр').onclick();assert.equal(pane.find('article').length,5);
  sort.value='rating';sort.onchange();assert.equal(pane.find('h3')[0].textContent,books[2].title);
  await view.onClose();
});
test('contact activity sorting stays separate from self-rating and opens exact note',async()=>{
  const {plugin,view,root}=await mount(null,{[csvPath]:csv});
  let path;
  plugin.app.workspace.getLeaf=()=>({openFile:async f=>{path=f.path;}});
  view.openTab(2);
  const sort=view.pane.querySelector('select');
  sort.value='activity';sort.onchange();
  assert.ok(root.find('small').some(n=>n.textContent.startsWith('Активность переписки:')));
  assert.ok(root.find('p').some(n=>n.textContent==='Отношения не оценены'));
  await root.btn('Хронология').onclick();assert.equal(path,'Notes/Test.md');
  assert.deepEqual(plugin.store.data.entries,[]);await view.onClose();
});
const archivedBooks=[
  {...books[0],page:null,pages:null,percent:20.8,sourceDate:'2025-11-15',bookNote:'Книги/Том.1.md',source:'Архив чтения'},
  {...books[2],page:null,pages:null,percent:98.3,sourceDate:'2025-11-15',finishedDate:'2025-11-12'},
  {...books[1],status:'unknown',author:'Автор неизвестен',percent:0,sourceDate:null}
];
test('archive percentages: nullable decimals, page precedence, unknown status and strict optional fields',()=>{
  const [reading,finished,unknown]=archivedBooks;
  api.validate({version:1,entries:archivedBooks,history:[]});
  assert.equal(api.bookProgress(reading),20.8/100);
  assert.equal(api.bookProgress(finished),98.3/100);
  assert.equal(api.bookProgress(unknown),0);
  assert.equal(api.bookProgress({...reading,percent:null}),null);
  assert.equal(api.bookProgress({...reading,page:10,percent:100}),1);
  assert.equal(api.bookProgress({...reading,pages:100}),20.8/100);
  assert.equal(api.bookProgress({...reading,page:0,pages:30}),0);
  assert.equal(api.bookProgress({...reading,page:12,pages:30}),0.4);
  assert.deepEqual(api.selectBooks(archivedBooks,'','unknown'),[unknown]);
  assert.deepEqual(api.selectBooks(archivedBooks,'','','progress'),[finished,reading,unknown]);
  for(const patch of [
    ...[-0.1,100.01,NaN,Infinity,'20.8',false,[],{}].map(percent=>({percent})),
    ...['../bad.md','https://outside.invalid/x.md','/bad.md','Книги/Том.1','a/%2e%2e/b.md',null].map(bookNote=>({bookNote})),
    {sourceDate:'2025-02-29'},{finishedDate:'12.12.2025'}
  ])assert.throws(()=>api.validate({version:1,entries:[{...reading,...patch}],history:[]}));
});
test('archive UI: source and book links, dated percentages, independent editing and unknown filter',async()=>{
  const seed=structuredClone(fixture);
  seed.entries=seed.entries.filter(e=>!archivedBooks.some(b=>b.id===e.id)).concat(archivedBooks);
  seed.entries.find(e=>e.type==='quest'&&!e.completed).day=api.today();
  const {host}=inboxHost();
  const archived=await host.create('07 Thought Graph/Life OS Inbox/0123456789abcdef0123456789abcdef.md','Демо');
  seed.thoughts=[{id:'0123456789abcdef0123456789abcdef',text:'Собрать палитру для нового набора открыток.',
    at:'2025-12-28T10:00:00.000Z',updated:'2025-12-28T10:00:00.000Z',saved:'2025-12-28T10:00:00.000Z',
    path:archived.path,themes:graphFixture.nodes.slice(0,1).map(({id,label,note})=>({id,label,note}))}];
  const {plugin,view,root}=await mountOverview(seed,{},host);
  const opened=[];
  plugin.app.workspace.getLeaf=()=>({openFile:async file=>opened.push(file.path)});
  assert.ok(root.find('p').some(n=>n.textContent==='20,8%'));
  assert.ok(root.find('small').some(n=>n.textContent.includes('Дата источника: 2025-11-15')));
  await root.btn('Источник').onclick();await root.btn('Документ').onclick();
  assert.deepEqual(opened,['Notes/Test.md','Книги/Том.1.md']);
  writePreview(root,'overview');
  view.openTab(9);writePreview(root,'books');
  view.openTab(10);writePreview(root,'map');view.openTab(9);
  assert.ok(root.find('span').some(n=>n.textContent==='Статус неизвестен: 1'));
  const card=root.find('article').find(c=>c.querySelector('h3').textContent===books[2].title);
  assert.ok(card.find('small').some(n=>n.textContent.startsWith('98,3%')));
  assert.ok(card.find('small').some(n=>n.textContent.includes('Дата завершения: 2025-11-12')));
  const filter=view.pane.querySelector('select');
  filter.value='unknown';filter.onchange();
  assert.equal(root.find('article').length,1);
  assert.ok(root.find('p').some(n=>n.textContent==='Автор неизвестен'));
  filter.value='';filter.onchange();
  const reading=()=>plugin.store.data.entries.find(e=>e.id===books[0].id);
  view.edit('book',reading());
  const form=modal.contentEl,inputs=form.find('input');
  const percent=inputs.find(n=>n.step==='any');
  assert.equal(percent.value,'20.8');
  percent.value=101;await form.btn('Сохранить').onclick();assert.ok(modal);
  percent.value=31.75;
  const path=inputs.find(n=>n.placeholder==='Книги/Документ.md');
  assert.equal(path.value,'Книги/Том.1.md');
  path.value='../escape.md';await form.btn('Сохранить').onclick();assert.ok(modal);
  path.value='Книги/Том.1.md';
  const [page,pages]=inputs.filter(n=>n.type==='number');
  page.value=2;pages.value=4;
  await form.btn('Сохранить').onclick();
  assert.equal(api.bookProgress(reading()),0.5);assert.equal(reading().percent,31.75);
  for(const key of ['sourceNote','bookNote','sourceDate','author','notes','status','rating'])
    assert.equal(reading()[key],archivedBooks[0][key]);
  view.edit('book',reading());modal.contentEl.btn('Очистить прогресс').onclick();
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(api.bookProgress(reading()),0.3175);
  view.edit('book',reading());modal.contentEl.btn('Очистить процент').onclick();
  modal.contentEl.btn('Автор неизвестен').onclick();
  modal.contentEl.find('input').find(n=>n.placeholder==='Книги/Документ.md').value='';
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(reading().percent,null);assert.equal(reading().author,'Автор неизвестен');
  assert.equal(reading().bookNote,undefined);assert.equal(reading().sourceNote,'Notes/Test.md');
  await view.onClose();
});
test('responsive shell, focus outlines, touch sizes and synthetic preview markup',()=>{
  const css=fs.readFileSync('styles.css','utf8');
  assert.match(css,/\.lo-main\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(css,/\.los\.los\s*\{[^}]*overflow:\s*hidden/);
  assert.match(css,/\.lo-navgroup\s*\{\s*display:\s*none/);
  assert.match(css,/\.lo-switch\s*\{\s*display:\s*block/);
  assert.match(css,/max-width: 700px[^@]*\.lo-dashboard\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\)/);
  assert.match(css,/min-height:\s*44px/);assert.match(css,/:focus-visible/);
  if(process.argv.includes('--preview'))for(const section of ['overview','books'])for(const device of ['desktop','mobile']){
    const html=fs.readFileSync(`preview-${section}-${device}.html`,'utf8');
    assert.doesNotMatch(html,/<script|https?:|on(click|load)=/i);
    assert.ok(html.includes(device==='mobile'?'width:360px; height:800px':'width:1280px; height:850px'));
    assert.ok(html.includes(section==='books'?'lo-shelf':'lo-dashboard'));
    assert.ok(html.includes('Свет на мокром асфальте'));assert.ok(html.includes('lo-switch'));
  }
  if(process.argv.includes('--preview'))for(const device of ['desktop','mobile']) {
    const html=fs.readFileSync(`preview-map-${device}.html`,'utf8');
    assert.equal(html.match(/<path /g).length,55);assert.equal(html.match(/--map-x:/g).length,28);
    assert.ok(html.includes('lo-map-plot'));assert.doesNotMatch(html,/<script|https?:|on(click|load)=/i);
  }
});
test('quick balance: blank amount, date, currency, optional note and previous snapshot retained',async()=>{
  const {plugin,root,view}=await mountOverview(fixture);
  const old=api.finances(fixture.entries).get('RUB');
  root.btn('Обновить баланс').onclick();
  const form=modal.contentEl,[amount,currency,time,note]=form.find('input');
  assert.equal(form.find('input').length,4);assert.equal(amount.value,'');
  assert.ok(Math.abs(Date.now()-Date.parse(time.value))<5000);
  await form.btn('Сохранить').onclick();assert.ok(modal);assert.deepEqual(plugin.saved,fixture);
  amount.value='301.25';currency.value='rub';note.value='Кошелёк';
  await form.btn('Сохранить').onclick();assert.ok(!modal);
  const totals=api.finances(plugin.saved.entries).get('RUB');
  assert.equal(totals.balance.amount,301.25);assert.equal(totals.balance.title,'Кошелёк');
  assert.deepEqual(totals.previous,old.balance);assert.equal(totals.net,old.net);
  assert.deepEqual(plugin.saved.history,fixture.history);
  root.btn('Обновить баланс').onclick();
  const inputs=modal.contentEl.find('input');
  assert.equal(inputs[0].value,'');inputs[0].value=0;inputs[1].value='EUR';
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(api.finances(plugin.saved.entries).get('EUR').balance.amount,0);
  await view.onClose();
});
test('batch check-in: six blank inputs, invalid or failed batch rolls back, one atomic retry, no XP',async()=>{
  const {plugin,root,view}=await mountOverview(fixture);
  let writes=0;
  plugin.saveData=async d=>{if(++writes===1)throw Error('simulated failure');plugin.saved=structuredClone(d);};
  root.btn('Отметить состояние').onclick();
  const form=modal.contentEl,ratings=form.find('input');
  assert.equal(ratings.length,6);assert.ok(ratings.every(f=>f.value===''));
  assert.ok(form.find('small').some(n=>n.textContent.startsWith('Было:')));
  const save=()=>form.btn('Сохранить').onclick();
  await save();assert.equal(writes,0);
  ratings[0].value=0;ratings[2].value=11;
  await save();assert.equal(writes,0);
  ratings[2].value=5.5;await save();assert.equal(writes,0);
  ratings[2].value=10;await save();assert.equal(writes,1);
  assert.deepEqual(plugin.store.data,fixture);assert.deepEqual(plugin.saved,fixture);
  await save();assert.ok(!modal);assert.equal(writes,2);
  const obs=plugin.saved.entries.slice(fixture.entries.length);
  assert.deepEqual(obs.map(n=>[n.title,n.score]),[['Энергия',0],['Движение',10]]);
  assert.equal(obs[0].at,obs[1].at);assert.notEqual(obs[0].id,obs[1].id);
  assert.deepEqual(plugin.saved.entries.slice(0,-2),fixture.entries);
  assert.deepEqual(plugin.saved.history.map(h=>h.entry),obs);
  assert.equal(api.xp(plugin.saved),api.xp(fixture));
  view.openTab(3);root.btn('Отметить состояние').onclick();
  assert.ok(modal.contentEl.find('small').some(n=>n.textContent.startsWith('Было: 0/10')));
  modal.close();await view.onClose();
});
test('compact books: archived vs current, one-field page and percent updates preserve evidence',async()=>{
  const seed={version:1,entries:[archivedBooks[0],{...books[0],id:'current',currentReading:true,at:'2020-02-03T00:00:00.000Z'}],history:[]};
  const {plugin,root,view}=await mountOverview(seed);
  assert.ok(root.find('span').some(n=>n.textContent==='Читаю сейчас'));
  root.btn('Обновить прогресс').onclick();
  const form=modal.contentEl;
  assert.equal(form.find('input').length,1);assert.equal(form.querySelector('input').value,'84');
  form.querySelector('input').value=211;await form.btn('Сохранить').onclick();
  assert.ok(modal);assert.deepEqual(plugin.saved,seed);
  form.querySelector('input').value=120;await form.btn('Сохранить').onclick();
  assert.equal(plugin.saved.entries[1].page,120);
  view.openTab(9);
  const card=root.find('article').find(c=>c.find('span').some(n=>n.textContent==='Архив · чтение'));
  assert.ok(card);assert.ok(!card.querySelector('details').open);
  assert.ok(card.querySelector('details').find('p').some(n=>n.textContent===archivedBooks[0].notes));
  assert.ok(!root.find('small').some(n=>n.textContent.includes('старше 24 ч')));
  card.btn('Обновить прогресс').onclick();
  const edit=modal.contentEl;
  assert.equal(edit.find('input').length,1);assert.equal(edit.querySelector('input').value,'20.8');
  edit.querySelector('input').value='39.4';await edit.btn('Сохранить').onclick();
  const {at,progressAt,...saved}=plugin.saved.entries[0];
  const {at:before,...original}=seed.entries[0];
  assert.deepEqual(saved,{...original,percent:39.4});assert.equal(progressAt,at);
  assert.notEqual(at,before);assert.equal(saved.currentReading,undefined);
  assert.equal(api.xp(plugin.saved),0);
  view.edit('book',plugin.store.data.entries[0]);
  modal.contentEl.find('input').find(n=>n.type==='checkbox').checked=true;
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(plugin.saved.entries[0].currentReading,true);
  assert.equal(plugin.saved.entries[0].progressAt,progressAt);
  await plugin.commit(d=>api.update(d,null,books[3]));
  view.quick('progress',books[3]);
  assert.equal(modal.contentEl.querySelector('input').value,String(books[3].page));
  modal.contentEl.querySelector('input').value=42;
  await modal.contentEl.btn('Сохранить').onclick();
  assert.equal(plugin.saved.entries.at(-1).page,42);assert.equal(plugin.saved.entries.at(-1).pages,null);
  await view.onClose();
});
test('quest confirmation: cancel, stale confirmation rejected, explicit completion awards once',async()=>{
  const seed=structuredClone(fixture),q=seed.entries.find(e=>e.type==='quest'&&!e.completed);
  q.day=api.today();
  const {plugin,view,root}=await mountOverview(seed);
  const start=api.xp(seed);
  root.btn('Отметить выполнение').onclick();
  assert.equal(doc.activeElement,modal.contentEl.btn('Отмена'));
  modal.contentEl.btn('Отмена').onclick();assert.deepEqual(plugin.saved,seed);
  view.openTab(6);root.btn('Отметить выполнение').onclick();
  await plugin.commit(d=>api.update(d,q,{...q,title:'Изменённое задание'}));
  await modal.contentEl.btn('Да, выполнено').onclick();
  assert.ok(modal);assert.equal(api.xp(plugin.saved),start);modal.close();
  root.btn('Отметить выполнение').onclick();
  const yes=modal.contentEl.btn('Да, выполнено');
  await Promise.all([yes.onclick(),yes.onclick()]);
  assert.equal(api.xp(plugin.saved),start+10);
  assert.equal(plugin.saved.history.filter(h=>h.action==='complete').length,1);
  await view.onClose();
});
test('repeated navigation keeps one frame and book filters without writing data',async()=>{
  const {plugin,view,root}=await mount(fixture);
  const pane=view.pane;view.openTab(9);
  const query=pane.querySelector('input');query.value='Ветрова';query.oninput();
  for(let round=0;round<5;round++) {
    for(const tab of [0,1,3,6,9])view.openTab(tab);
    assert.equal(view.pane,pane);assert.equal(root.find('nav').length,1);
    assert.equal(pane.querySelector('input').value,'Ветрова');assert.equal(pane.find('article').length,2);
    assert.equal(pane.find('details').length,2);assert.equal(root.find('main').length,1);
  }
  assert.deepEqual(plugin.saved,fixture);await view.onClose();
});
test('morning boundaries: today, completed today, overdue, next seven calendar days and filter navigation',async()=>{
  const shift=n=>{
    const day=new Date(`${api.today()}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate()+n);
    return day.toISOString().slice(0,10);
  };
  const template=fixture.entries.find(e=>e.type==='quest'&&!e.completed);
  const entries=[-1,0,1,7,8,-2].map((d,i)=>({...template,id:`q${i}`,day:shift(d),title:`День ${d}`,
    completed:i===5?api.now():null}));
  const groups=api.morning(entries);
  assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.map(e=>e.id)])),
    {pending:['q1'],done:['q5'],late:['q0'],soon:['q2','q3']});
  const {view,root}=await mountOverview({version:1,entries,history:[]});
  for(const [label,count] of [['На сегодня',1],['Выполнено сегодня',1],['Просрочено',1],['Следующие 7 дней',2]]) {
    const btn=root.find('button').find(n=>n['aria-label']===`${label}: ${count}`);
    assert.ok(btn,label);btn.onclick();assert.equal(view.tab,6);
    assert.equal(view.pane.find('strong').length,count);
    view.openTab(0);
  }
  assert.ok(root.find('small').some(n=>n.textContent.includes('календарь не подключён')));
  await view.onClose();
});
test('recent contacts: date order, hidden exclusion, favorite deduplication and no inferred ratings',async()=>{
  const contacts=[1,2,3,4,5,6].map(i=>({name:`Тест ${i}`,chat_key:`k${i}`,last:`2024-11-0${i}`,count:i}));
  const manual=[{key:'k6',hidden:true,favorite:true},{key:'k5',hidden:false,favorite:true,score:7},
    {key:'k1',favorite:true},{key:'missing',title:'Без выгрузки',favorite:true}];
  const rows=api.morningContacts(contacts,manual);
  assert.deepEqual(rows.map(r=>r.contact.chat_key),['k5','k4','k3','k1','missing']);
  assert.equal(rows.filter(r=>r.recent).length,3);
  assert.equal(rows[0].manual.score,7);assert.equal(rows[1].manual,undefined);
  const {root,view}=await mountOverview(null,{[csvPath]:csv});
  assert.equal(root.find('small').filter(n=>n.textContent==='Нет моей оценки').length,3);
  await view.onClose();
});
test('invalid dates, numbers and structured fields are rejected; unreadable data never writes',async()=>{
  for(const [type,patch] of [
    ['quest',{day:'2025-02-29'}],['quest',{day:'2025-09-31'}],['quest',{completed:'not-a-date'}],
    ['money',{currency:'rub'}],['money',{amount:1.001}],['money',{amount:0.000000001}],
    ['need',{score:'7'}],['need',{score:NaN}],['goal',{target:0}],['goal',{steps:[{title:'Шаг',done:1}]}],
    ['skill',{verified:'yes'}],['journal',{at:'2025-02-29T00:00:00.000Z'}],['contact',{note:{}}]
  ])assert.throws(()=>api.validate({version:1,history:[],entries:[{...fixture.entries.find(e=>e.type===type),...patch}]}));
  const plugin=new api.Life();let writes=0;
  plugin.app={vault:vault(),workspace:{}};
  plugin.loadData=async()=>{throw Error('truncated');};plugin.saveData=async()=>{writes++;};
  await plugin.onload();
  assert.equal(plugin.invalid,true);
  await plugin.captureCommand.callback();
  await assert.rejects(plugin.commit(()=>{}));
  assert.equal(writes,0);assert.ok(!plugin.thoughtModal);
});
test('scenario: create, edit, complete, re-open view and reload plugin with derived metrics intact',async()=>{
  const {plugin,view,root}=await mountOverview();
  const save=async()=>{await modal.contentEl.btn('Сохранить').onclick();assert.ok(!modal);};
  root.btn('Добавить снимок').onclick();modal.contentEl.querySelector('input').value='200';await save();
  root.btn('Отметить состояние').onclick();modal.contentEl.querySelector('input').value='6';await save();
  root.btn('Новый квест').onclick();modal.contentEl.querySelector('input').value='Сделать эскиз';await save();
  root.btn('Отметить выполнение').onclick();await modal.contentEl.btn('Да, выполнено').onclick();
  for(const kind of ['income','expense','obligation','debt','planned']) {
    view.edit('money',null,{kind,title:'Проверка',currency:'RUB',amount:10,lower:kind==='debt'});
    await save();
  }
  const rub=()=>api.finances(plugin.store.data.entries).get('RUB');
  assert.equal(rub().net,0);assert.equal(rub().target,20);
  view.edit('money',view.list('money').find(e=>e.kind==='income'));
  modal.contentEl.find('input').find(n=>n.type==='number').value=31;
  await save();assert.equal(rub().net,21);
  view.edit('goal',null,{title:'Этапы',steps:[{title:'Первый',done:false},{title:'Второй',done:false}]});
  await save();view.openTab(5);
  const first=view.pane.querySelector('input');first.checked=true;first.onchange();
  await plugin.store.queue;assert.equal(api.goalRatio(view.list('goal')[0]),0.5);
  view.edit('skill',null,{title:'Эскиз',source:'Сертификат',verified:true,score:null});await save();
  view.edit('book',null,{...books[0],currentReading:true});await save();
  view.quick('progress',view.list('book')[0]);modal.contentEl.querySelector('input').value=105;await save();
  view.edit('journal',null,{title:'Заметка дня'});await save();
  await view.onClose();
  const reopened=plugin.factory({app:plugin.app});await reopened.onOpen();
  assert.equal(reopened.list('journal')[0].title,'Заметка дня');await reopened.onClose();
  const again=await mount(JSON.parse(JSON.stringify(plugin.saved)));
  const d=again.plugin.store.data,totals=api.finances(d.entries).get('RUB');
  assert.equal(totals.balance.amount,200);assert.equal(totals.net,21);assert.equal(totals.planned,10);
  assert.equal(totals.target,20);assert.ok(totals.lower);
  assert.equal(api.xp(d),10);assert.equal(api.morning(d.entries).done.length,1);
  assert.equal(api.goalRatio(again.view.list('goal')[0]),0.5);
  assert.equal(api.bookProgress(again.view.list('book')[0]),0.5);
  assert.equal(again.view.list('need')[0].score,6);assert.equal(again.view.list('skill')[0].verified,true);
  assert.equal(d.history.filter(h=>h.action==='complete').length,1);
  assert.deepEqual(d,plugin.saved);await again.view.onClose();
});
const graphFixture=require('./demo-graph.json');
function graphHost(graph=graphFixture) {
  const files={[api.GRAPH_PATH]:typeof graph==='string'?graph:JSON.stringify(graph)};
  const host=vault(files);
  const notes=new Set(graphFixture.nodes.map(n=>n.note));
  const base=host.getAbstractFileByPath;
  host.getAbstractFileByPath=path=>notes.has(path)?new TFile(path):base(path);
  return host;
}
test('graph: only the allowlisted file, 28 topics, 269 unique pairs, strongest 55 and one-hop evidence',async()=>{
  const host=graphHost();
  assert.equal(api.GRAPH_PATH,'07 Thought Graph/Life OS graph.json');
  const calls=[];
  for(const op of ['stat','read']){
    const original=host.adapter[op];
    host.adapter[op]=async path=>{calls.push([op,path]);return original(path);};
  }
  const g=await api.loadGraph(host);
  assert.equal(g.status,'ok');assert.equal(g.nodes.length,28);assert.equal(g.edges.length,269);
  assert.deepEqual(calls,[['stat',api.GRAPH_PATH],['read',api.GRAPH_PATH]]);
  const edges=api.graphEdges(g);
  assert.equal(edges.length,55);
  const weight=e=>e.links+e.coMentions;
  assert.deepEqual(edges.map(weight),g.edges.map(weight).sort((a,b)=>b-a).slice(0,55));
  assert.deepEqual(edges,api.graphEdges({...g,edges:g.edges.slice().reverse()}));
  for(const node of g.nodes) {
    const hop=api.graphEdges(g,node.id);
    assert.equal(hop.length,g.edges.filter(e=>[e.a,e.b].includes(node.id)).length);
    assert.ok(hop.every(e=>e.a===node.id||e.b===node.id));
  }
});
test('graph rejects truncation, duplicate or dangling edges, invalid dates/counts/groups, traversal and missing notes',async()=>{
  const g=graphFixture, n=g.nodes[0], e=g.edges[0];
  const bad=['{"version":1,"nodes":[','null','[]',JSON.stringify({...g,version:2}),
    ...['2025-02-30T12:00:00Z','yesterday','2026-13-01T00:00:00Z'].map(generated=>JSON.stringify({...g,generated})),
    JSON.stringify({...g,nodes:[...g.nodes,n]}),JSON.stringify({...g,method:'https://example.invalid'}),
    ...[{id:''},{label:''},{group:'Other'},{count:-1},{count:0.5},{count:'1'},
      {note:'../escape.md'},{note:'https://example.invalid/a.md'},{note:'Missing.md'}]
      .map(patch=>JSON.stringify({...g,nodes:[{...n,...patch},...g.nodes.slice(1)]})),
    ...[{a:e.b,b:e.a},{b:e.a},{a:'missing-endpoint'},{coMentions:-1},{links:2**53},{links:0.2}]
      .map(patch=>JSON.stringify({...g,edges:[...g.edges,{...e,...patch}]}))];
  for(const raw of bad) {
    const report=await api.loadGraph(graphHost(raw));
    assert.notEqual(report.status,'ok');assert.equal(report.nodes.length,0);assert.equal(report.edges.length,0);
  }
  const host=graphHost();
  host.adapter.stat=async()=>({size:512*1024+1,type:'file'});
  let reads=0;host.adapter.read=async()=>{reads++;return 'ы'.repeat(300000);};
  assert.notEqual((await api.loadGraph(host)).status,'ok');assert.equal(reads,0);
  host.adapter.stat=async()=>({size:1,type:'file'});
  assert.notEqual((await api.loadGraph(host)).status,'ok');assert.equal(reads,1);
  const broken=await mount(fixture,{},graphHost('{'));
  assert.equal(broken.plugin.invalid,undefined);assert.deepEqual(broken.plugin.saved,fixture);
  broken.view.openTab(10);assert.ok(broken.view.pane.children.length);
  await broken.view.onClose();
});
function inboxHost() {
  const host=graphHost(), bodies=new Map(),files=new Map();
  const lookup=host.getAbstractFileByPath;
  const folder={path:'07 Thought Graph/Life OS Inbox',children:[]};
  host.getAbstractFileByPath=path=>path===folder.path?folder:files.get(path)||lookup(path);
  host.create=async(path,text)=>{
    assert.match(path,/^07 Thought Graph\/Life OS Inbox\/[a-f0-9]{32}\.md$/);
    assert.ok(!files.has(path),'cannot overwrite');
    const file=new TFile(path);
    file.stat={size:Buffer.byteLength(text)};
    files.set(path,file);bodies.set(path,text);
    return file;
  };
  const stat=host.adapter.stat;
  host.adapter.stat=async path=>files.has(path)?{type:'file',...files.get(path).stat}:stat(path);
  host.read=async file=>{
    assert.equal(file,files.get(file.path));
    return bodies.get(file.path);
  };
  return {host,bodies};
}
test('Live Inbox lists direct local notes without reading bodies or changing data.json',async()=>{
  const host=vault(),folder={path:'07 Thought Graph/Life OS Inbox',children:[]},events={};
  host.on=(name,fn)=>{events[name]=fn;return {name};};
  const add=name=>{
    const file=new TFile(`${folder.path}/${name}.md`);
    Object.assign(file,{basename:name,name:`${name}.md`,parent:folder,stat:{mtime:Date.now(),size:15}});
    folder.children.push(file);return file;
  };
  const note=add('Ручная заметка');
  add('Вложенная/Не включать');add('../Не включать');
  host.getAbstractFileByPath=p=>p===folder.path?folder:folder.children.find(f=>f.path===p)??null;
  let reads=0;host.read=async()=>{reads++;return '';};
  const {root,view,plugin}=await mountOverview(null,{},host);
  const opened=[];
  plugin.app.workspace.getLeaf=()=>({openFile:f=>opened.push(f.path)});
  const labels=()=>root.find('button').map(n=>n.textContent);
  for(const tab of [0,8]) {
    view.openTab(tab);
    assert.ok(root.find('h2').some(n=>n.textContent.includes('Записанные мысли')));
    assert.ok(!labels().some(s=>s.includes('Не включать')));
    await root.btn('Ручная заметка').onclick();
    assert.equal(opened.at(-1),note.path);
  }
  for(const name of ['create','modify','rename','delete'])assert.equal(typeof events[name],'function');
  const search=view.inboxPanel.search;
  search.value='свежая';search.oninput();
  const fresh=add('Свежая мысль');
  events.create(fresh);await Promise.resolve();
  assert.ok(labels().includes('Свежая мысль'));
  assert.equal(view.inboxPanel.search,search);
  assert.equal(search.value,'свежая');
  const oldPath=fresh.path;
  fresh.path='Elsewhere/Свежая мысль.md';
  events.rename(fresh,oldPath);await Promise.resolve();
  assert.ok(!labels().includes('Свежая мысль'));
  search.value='';search.oninput();
  folder.children.splice(folder.children.indexOf(note),1);
  events.delete(note);await Promise.resolve();
  assert.ok(!labels().includes('Ручная заметка'));
  assert.equal(reads,0);assert.equal(plugin.saved,null);
  await view.onClose();
});
test('interactive map: stable positions, keyboard search and reset, theme-linked capture and exact note navigation',async()=>{
  const {host}=inboxHost(),{view,plugin,root}=await mount(null,{},host);
  const opened=[];
  plugin.app.workspace.getLeaf=()=>({openFile:f=>opened.push(f.path)});
  view.openTab(10);
  const buttons=()=>root.find('button').filter(n=>n.className?.includes('lo-map-node'));
  const positions=()=>buttons().map(b=>[b.textContent,b.style['--map-x'],b.style['--map-y']]);
  const layout=positions();
  assert.equal(layout.length,28);assert.equal(new Set(layout.map(t=>t.slice(1).join(':'))).size,28);
  assert.equal(root.find('path').length,55);
  const first=buttons()[0],second=buttons()[1];
  const key=key=>({key,preventDefault(){}});
  first.onkeydown(key('ArrowRight'));assert.equal(doc.activeElement,second);
  const topic=graphFixture.nodes[0];
  const query=root.find('input').find(n=>n.type==='search');
  query.value=topic.label;query.oninput();
  assert.equal(buttons().filter(n=>!n.disabled).length,1);
  query.onkeydown(key('Enter'));
  assert.equal(view.mapSelectedId,topic.id);assert.equal(doc.activeElement.textContent,topic.label);
  const direct=api.graphEdges(plugin.graph,topic.id);
  assert.equal(root.find('path').length,direct.length);
  assert.equal(root.find('li').length,direct.length);
  await root.btn('Заметка темы').onclick();assert.deepEqual(opened,[topic.note]);
  await view.pane.btn('Записать мысль').onclick();
  assert.equal(modal.choices.filter(c=>c.f.checked).length,1);
  assert.equal(modal.choices.find(c=>c.f.checked).theme.id,topic.id);
  modal.input.value='Новая связь с мастерской';modal.input.oninput();
  await modal.contentEl.btn('Сохранить мысль').onclick();
  await root.btn('Открыть мысль').onclick();assert.equal(opened[1],plugin.saved.thoughts[0].path);
  assert.equal(view.mapSelectedId,topic.id);
  buttons().find(n=>n.textContent===topic.label).onkeydown(key('Escape'));
  assert.equal(view.mapSelectedId,null);assert.equal(root.find('path').length,55);
  await plugin.refresh();assert.deepEqual(positions(),layout);
  await view.onClose();
});
test('theme selection bounds and closing during publish preserve a single thought',async()=>{
  const {host,bodies}=inboxHost(),{plugin,view}=await mount(null,{},host);
  plugin.graph.nodes=Array.from({length:34},(_,i)=>({...graphFixture.nodes[0],id:`t${i}`,
    label:i===33?'x'.repeat(257):`Тема ${i}`}));
  await plugin.captureThought();
  const editor=modal;
  editor.input.value='Проверка';editor.input.oninput();
  for(const {f} of editor.choices.slice(0,33)){f.checked=true;f.onchange();}
  assert.equal(editor.choices[33].f.disabled,true);
  assert.equal(editor.choices[32].f.checked,false);
  assert.equal(editor.draft.themes.length,32);
  const publishing=editor.publish();
  editor.close();await plugin.captureThought();
  assert.ok(!plugin.thoughtModal);
  await publishing;
  assert.equal(plugin.saved.thoughts.length,1);assert.equal(bodies.size,1);
  assert.equal(plugin.saved.thoughts[0].themes.length,32);
  assert.ok(!plugin.saved.draft&&!plugin.pendingThought);
  await view.onClose();
});

test('canonical weight frontmatter validates and rejects malformed records',()=>{
  const raw='---\ndate: 2026-12-28\nweight_kg: 72.4\ntarget_kg: 82\n---\n';
  assert.deepEqual(api.parseSeverWeight(raw),{date:'2026-12-28',weight:72.4,target:82});
  assert.equal(api.parseSeverWeight(raw.replace('72.4','NaN')),null);
  assert.equal(api.parseSeverWeight(raw.replace('82','0')),null);
  assert.equal(api.parseSeverWeight('weight_kg: 72.4'),null);
});
test('actual daily journal schema: markers in fenced body, duplicates and incomplete records',()=>{
  const note='<!-- sever-msg:Sentinel_a -->\n## 01:02:03 · Владелец\n~~~~text\nhello\n<!-- sever-msg:Sentinel_fake -->\n~~~~\n<!-- sever-msg:Sentinel_a -->\n## 01:02:03 · Владелец\n~~~~text\nduplicate\n~~~~\n<!-- sever-msg:Sentinel_b -->\n## 01:03:03 · Владелец\n~~~~text\ntruncated';
  const rows=api.parseSeverMessages(note,'2026-12-28');
  assert.equal(rows.length,1);assert.equal(rows[0].id,'Sentinel_a');assert.match(rows[0].body,/Sentinel_fake/);
  assert.equal(rows[0].time,'01:02:03');
});
test('legacy journal weight remains searchable; library filters, pages and resets without writes',async()=>{
  const entry={id:api.newId(),type:'journal',title:'Вес: 72,40 кг',at:api.now(),source:'Вручную'};
  const {root,view,plugin}=await mount({version:1,entries:[entry],history:[]});
  const saved=plugin.saved;
  view.openTab(3);
  root.btn('Старые записи веса в дневнике').onclick();
  assert.equal(view.tab,8);
  const query=view.libraryInput;
  query.value='72.40 ВЕС';query.oninput();
  assert.ok(root.btn('Изменить запись'));
  query.value='нет совпадений';query.oninput();
  assert.ok(root.find('p').some(n=>n.textContent.startsWith('Ничего не найдено')));
  root.btn('Сбросить').onclick();
  const filter=view.pane.querySelector('select');
  filter.value='link';filter.onchange();
  root.btn('Далее').onclick();
  assert.equal(view.library.page,1);
  query.value='ТЕЛЕГРАМ';query.oninput();
  assert.equal(view.library.page,0);
  assert.equal(plugin.saved,saved);
  await view.onClose();
});
test('thought command, close to cache, reload, select themes, publish and reopen from dashboard and knowledge',async()=>{
  const {host,bodies}=inboxHost();
  const app=await mount(fixture,{},host);
  await app.plugin.captureCommand.callback();
  const initial=modal,form=modal.contentEl,input=form.querySelector('textarea');
  await app.plugin.captureCommand.callback();assert.equal(modal,initial);
  input.value='Цвет бумаги и фактура';input.oninput();
  const boxes=form.find('input').filter(n=>n.type==='checkbox');
  assert.equal(boxes.length,28);boxes[0].checked=true;boxes[0].onchange();
  boxes[2].checked=true;boxes[2].onchange();
  modal.close();await app.plugin.lastDraftSave;
  const draft=app.plugin.saved.draft;
  assert.equal(draft.text,input.value);assert.equal(draft.themes.length,2);assert.equal(bodies.size,0);
  await app.view.onClose();
  const {plugin,view,root}=await mountOverview(app.plugin.saved,{},host);
  await root.btn('Продолжить черновик').onclick();
  assert.equal(modal.contentEl.querySelector('textarea').value,draft.text);
  assert.equal(modal.contentEl.find('input').filter(n=>n.checked).length,2);
  await modal.contentEl.btn('Сохранить мысль').onclick();
  assert.ok(!modal,modal?.message.textContent);
  assert.equal(bodies.size,1);assert.equal(plugin.saved.thoughts.length,1);assert.ok(!plugin.saved.draft);
  const thought=plugin.saved.thoughts[0];
  assert.equal(thought.id,draft.id);assert.equal(thought.text,draft.text);assert.ok(bodies.has(thought.path));
  assert.deepEqual(plugin.saved.entries,fixture.entries);assert.deepEqual(plugin.saved.history,fixture.history);
  const opened=[];
  plugin.app.workspace.getLeaf=()=>({openFile:f=>opened.push(f.path)});
  await root.btn('Открыть мысль').onclick();
  view.openTab(8);await root.btn('Открыть мысль').onclick();
  await root.btn(draft.themes[0].label).onclick();
  assert.deepEqual(opened,[thought.path,thought.path,draft.themes[0].note]);
  await view.onClose();
});
test('failed draft save retains text in the UI, retry succeeds; failed create recovers after restart',async()=>{
  const {host,bodies}=inboxHost();
  const {plugin,view,root}=await mount(null,{},host);
  await root.btn('Записать мысль').onclick();
  const input=modal.contentEl.querySelector('textarea');
  input.value='Повтор после ошибки';input.oninput();
  const save=plugin.saveData.bind(plugin),create=host.create;
  plugin.saveData=async()=>{throw Error('disk');};
  await modal.contentEl.btn('В черновики').onclick();
  assert.equal(modal.input.value,input.value);assert.ok(modal.message.className.includes('lo-warn'));
  assert.equal(bodies.size,0);assert.equal(plugin.store.data.draft,undefined);
  plugin.saveData=save;
  await modal.contentEl.btn('В черновики').onclick();
  const id=plugin.saved.draft.id;
  host.create=async()=>{throw Error('read-only');};
  await root.btn('Продолжить черновик').onclick();await modal.contentEl.btn('Сохранить мысль').onclick();
  assert.ok(modal.message.className.includes('lo-warn'));assert.equal(plugin.saved.draft.id,id);
  assert.equal(bodies.size,0);modal.close();await plugin.lastDraftSave;await view.onClose();
  host.create=create;
  const retry=await mount(plugin.saved,{},host);
  await retry.root.btn('Продолжить черновик').onclick();await modal.contentEl.btn('Сохранить мысль').onclick();
  assert.equal(retry.plugin.saved.thoughts[0].id,id);assert.equal(bodies.size,1);assert.ok(!retry.plugin.saved.draft);
  await retry.view.onClose();
});
test('capture final save failure leaves one dated note and a retryable, frozen draft across reload',async()=>{
  const {host,bodies}=inboxHost();
  const {plugin,view,root}=await mount(fixture,{},host);
  const original=plugin.saveData.bind(plugin);
  plugin.saveData=async data=>{
    if(data.thoughts?.length)throw Error('synthetic final commit failure');
    return original(data);
  };
  await root.btn('Записать мысль').onclick();
  modal.input.value='Наблюдение для повторного сохранения';modal.input.oninput();
  await modal.contentEl.btn('Сохранить мысль').onclick();
  assert.ok(modal);assert.equal(bodies.size,1);assert.ok(modal.input.readOnly);
  const draft=plugin.saved.draft;
  assert.ok(draft);assert.ok(!plugin.saved.thoughts);assert.ok(!plugin.store.data.thoughts);
  assert.ok([...bodies.values()][0].includes(draft.at));
  modal.close();await plugin.lastDraftSave;
  await view.onClose();
  const again=await mount(plugin.saved,{},host);
  await again.root.btn('Продолжить черновик').onclick();
  assert.ok(modal.input.readOnly);
  await modal.contentEl.btn('Сохранить мысль').onclick();
  assert.ok(!modal);assert.equal(bodies.size,1);
  assert.equal(again.plugin.saved.thoughts.length,1);assert.equal(again.plugin.saved.thoughts[0].id,draft.id);
  assert.ok(!again.plugin.saved.draft);
  await again.view.onClose();
});
test('capture collision requires explicit new ID and preserves unrelated note',async()=>{
  const {host,bodies}=inboxHost();
  const {plugin,view,root}=await mount(null,{},host);
  await root.btn('Записать мысль').onclick();
  modal.input.value='Не перезаписывать';modal.input.oninput();
  const path=`07 Thought Graph/Life OS Inbox/${modal.draft.id}.md`;
  await host.create(path,'Чужой текст');
  await modal.contentEl.btn('Сохранить мысль').onclick();
  assert.equal(bodies.size,1);assert.ok(modal);assert.ok(!modal.rekeyButton.hidden);
  await modal.rekeyButton.onclick();
  assert.ok(modal.rekeyButton.hidden);
  await modal.publishButton.onclick();
  assert.equal(bodies.size,2);assert.equal(bodies.get(path),'Чужой текст');
  assert.notEqual(plugin.saved.thoughts[0].path,path);await view.onClose();
});
{
  const inbox='07 Thought Graph/Life OS Inbox';
  const pathOf=d=>`${inbox}/${d.id}.md`;
  const theme={id:'design',label:'Дизайн',note:'07 Thought Graph/Темы/Дизайн.md'};
  function draft(patch={}) {
    const at=api.now();
    return {id:api.newId(),text:'Новая мысль',at,updated:at,themes:[{...theme}],...patch};
  }
  async function host(saved=null,files=new Map([[inbox,{path:inbox,children:[]}]])) {
    const plugin=new api.Life(),lookups=[],creates=[],reads=[];
    const put=(path,raw)=>{
      const file=Object.assign(new TFile(path),{raw,stat:{size:Buffer.byteLength(raw),mtime:1}});
      files.set(path,file);
      return file;
    };
    const vault={
      getAbstractFileByPath(path){lookups.push(path);return files.get(path)??null;},
      async create(path,raw) {
        creates.push({path,raw,durable:structuredClone(plugin.saved?.draft)});
        if(files.has(path))throw Error('occupied');
        return put(path,raw);
      },
      async read(file){reads.push(file.path);return file.raw;}
    };
    plugin.saved=structuredClone(saved);
    plugin.app={vault,workspace:{}};
    await plugin.onload();
    return {plugin,files,vault,put,lookups,creates,reads,engine:new api.CaptureEngine(plugin)};
  }
  test('capture schema: optional v1 fields, unique IDs, exact paths, bounded plain text and safe themes',()=>{
    const d=draft(),thought={...d,path:pathOf(d),saved:api.now()};
    const check=api.validateCapture;
    check({});check({draft:null,thoughts:[]});check({draft:d});
    check({draft:draft({text:'я'.repeat(4000),themes:[]}),thoughts:[thought]});
    for(const patch of [{id:'A'.repeat(32)},{id:d.id+'0'},{id:[d.id]},{id:'../x'},{text:''},
      {text:'  '},{text:'x'.repeat(4001)},{text:1},{at:'2025-02-29T00:00:00.000Z'},
      {updated:'today'},{themes:null},{themes:[null]},{themes:[theme,theme]},
      {themes:Array.from({length:33},(_,i)=>({...theme,id:String(i)}))},{path:pathOf(d)}])
      assert.throws(()=>check({draft:{...d,...patch}}));
    for(const patch of [{id:''},{id:2},{label:'a\nb'},{label:'x'.repeat(257)},
      ...['../x.md','/file.md','X','a%2fb.md','a|b.md','https://x.md','a#b.md','x\ud800.md'].map(note=>({note}))])
      assert.throws(()=>check({draft:{...d,themes:[{...theme,...patch}]}}));
    for(const data of [{draft:thought},{draft:d,thoughts:[thought]},{thoughts:null},{thoughts:[d]},
      {thoughts:[thought,thought]},{thoughts:[{...thought,saved:'yesterday'}]},
      {thoughts:[{...thought,path:pathOf(draft())}]},{thoughts:[{...thought,path:'Other/'+d.id+'.md'}]}])
      assert.throws(()=>check(data));
  });
  test('capture: draft snapshots, durable publish, escaped body and only intentional internal links',async()=>{
    const seed={...fixture,unrelated:{keep:true}},h=await host(seed);
    const d=draft(),expected=structuredClone(d),saving=h.engine.save(d);
    d.text='Changed';d.themes[0].label='Changed';
    const result=await saving;
    assert.deepEqual(result,expected);result.themes.length=0;
    assert.deepEqual(h.plugin.store.data.draft,expected);assert.deepEqual(h.lookups,[]);
    const special="Темы/R&D [A] (1)!' 50%.md";
    const edit={...expected,updated:api.now(),
      text:'Привет 😃\n![[Hidden]] ![x](https://outside.invalid/) <img src=x> ``` #tag %% **x** &lt;',
      themes:[theme,{id:'other',label:'Тема ]] ![[evil]] <script>',note:special}]};
    const thought=await h.engine.publish(edit);
    assert.equal(h.creates.length,1);
    const {raw,path,durable}=h.creates[0];
    assert.deepEqual(durable,edit);assert.equal(path,pathOf(edit));
    assert.ok(h.lookups.every(p=>p===inbox||p===path));assert.deepEqual(h.reads,[]);
    assert.ok(raw.includes(edit.id)&&raw.includes(edit.at)&&raw.includes('Привет 😃'));
    assert.ok(raw.includes(`[[${theme.note}|${theme.label}]]`));
    assert.equal(raw.match(/\[\[/g).length,1);assert.equal(raw.match(/\]\]/g).length,1);
    const targets=[...raw.matchAll(/\]\(\.\.\/\.\.\/([\w.%~/-]+)\)/g)].map(m=>m[1]);
    assert.deepEqual(targets.map(decodeURIComponent),[special]);assert.match(targets[0],/R%26D/);
    assert.doesNotMatch(raw,/!\[|<|>|https:|```|#tag|\*\*|&lt;|\[\[evil/);
    assert.deepEqual(thought,{...edit,path,saved:thought.saved});
    assert.deepEqual(h.plugin.saved,{...seed,draft:null,thoughts:[thought]});
    thought.themes.length=0;
    assert.deepEqual(h.plugin.store.data,h.plugin.saved);
  });
  test('capture: 28 selected themes and a maximum-size 32-theme note fit the retry read limit',async()=>{
    const prefix=('界'.repeat(255)+'/').repeat(3)+'界'.repeat(249)+'/';
    const themes=Array.from({length:32},(_,i)=>({
      id:`t${i}`,label:'\ud800'.repeat(256),note:`${prefix}&${i+10}.md`
    }));
    assert.equal(themes[0].note.length,1024);
    api.validateCapture({draft:draft({themes:themes.slice(0,28)})});
    const h=await host(),d=draft({text:'\ud800'.repeat(4000),themes}),create=h.vault.create;
    h.vault.create=async(...args)=>{await create(...args);throw Error('after write');};
    await assert.rejects(h.engine.publish(d));
    const {raw}=h.creates[0];
    assert.ok(Buffer.byteLength(raw)>350*1024 && Buffer.byteLength(raw)<=512*1024);
    assert.equal((raw.match(/\]\(\.\.\/\.\.\//g)||[]).length,32);
    const saved=await h.engine.publish(d);
    assert.deepEqual(saved.themes,themes);assert.deepEqual(h.reads,[pathOf(d)]);assert.equal(h.creates.length,1);
  });
  test('capture: failed draft write and unavailable or invalid data block all vault operations',async()=>{
    const d=draft(),h=await host();
    h.plugin.saveData=async()=>{throw Error('disk');};
    await assert.rejects(h.engine.publish(d));
    assert.equal(h.plugin.store.data.draft,undefined);
    for(const prop of [{loading:Promise.resolve()},{loading:null,data:null}]) {
      Object.assign(h.plugin.store,prop);
      await assert.rejects(h.engine.save(d));await assert.rejects(h.engine.publish(d));
    }
    assert.deepEqual(h.lookups,[]);
    const bad={...fixture,draft:{...d,id:'../x'}},locked=await host(bad);
    assert.equal(locked.plugin.invalid,true);
    await assert.rejects(locked.engine.publish(d));assert.deepEqual(locked.plugin.saved,bad);
    assert.deepEqual(locked.lookups,[]);
  });
  test('capture: exact existing folder, target and create result required; no fallback or overwrite',async()=>{
    const d=draft(),path=pathOf(d);
    for(const [key,value] of [[inbox,null],[inbox,{path:inbox.toLowerCase(),children:[]}],
      [inbox,new TFile(inbox)],[inbox,{path:inbox}],[path,new TFile('Other.md')],[path,{path}]]) {
      const h=await host();h.files.set(key,value);
      await assert.rejects(h.engine.publish(d));assert.deepEqual(h.plugin.saved.draft,d);
      assert.deepEqual(h.creates,[]);assert.deepEqual(h.reads,[]);
    }
    for(const result of [null,{path},new TFile('Other.md'),new TFile(path)]) {
      const h=await host();
      h.vault.create=async()=>result;
      await assert.rejects(h.engine.publish(d));assert.deepEqual(h.plugin.saved.draft,d);
      assert.equal(h.plugin.saved.thoughts,undefined);
    }
  });
  test('capture: restart after ambiguous create or failed final commit recovers only the exact note',async()=>{
    for(const fail of ['create','commit']) {
      const h=await host(),d=draft(),create=h.vault.create;
      if(fail==='create')h.vault.create=async(...args)=>{await create(...args);throw Error('private error');};
      else h.plugin.saveData=async data=>{
        if(data.thoughts?.length)throw Error('private error');
        h.plugin.saved=structuredClone(data);
      };
      await assert.rejects(h.engine.publish(d),e=>!e.message.includes('private error'));
      assert.equal(h.creates.length,1);assert.deepEqual(h.plugin.saved.draft,d);
      assert.deepEqual(h.plugin.store.data,h.plugin.saved);assert.equal(h.plugin.saved.thoughts,undefined);
      const retry=await host(h.plugin.saved,h.files),again={...d,updated:api.now()};
      const thought=await retry.engine.publish(again);
      assert.deepEqual(await retry.engine.publish(again),thought);
      assert.deepEqual(retry.creates,[]);assert.deepEqual(retry.reads,[pathOf(d)]);
      assert.equal(retry.plugin.saved.draft,null);assert.deepEqual(retry.plugin.saved.thoughts,[thought]);
    }
  });
  test('capture: bounded retry, modified own note and read races fail closed with the draft intact',async()=>{
    const d=draft(),path=pathOf(d);
    for(const failure of ['unknown','large','negative','grew','changed','replaced','read']) {
      const h=await host({...fixture,draft:d}),file=h.put(path,`%% Life OS Inbox: ${d.id} %%\nEdit`);
      if(failure==='unknown')delete file.stat;
      if(failure==='large')file.stat.size=512*1024+1;
      if(failure==='negative')file.stat.size=-1;
      if(failure==='grew')file.raw='ё'.repeat(270000);
      if(failure==='replaced')h.vault.read=async()=>{h.put(path,'different');return 'old';};
      if(failure==='read')h.vault.read=async()=>{throw Error('private error');};
      await assert.rejects(h.engine.publish(d),e=>!e.code&&!e.message.includes('private error'));
      await assert.rejects(h.engine.rekey(d));
      if(['unknown','large','negative'].includes(failure))assert.deepEqual(h.reads,[]);
      assert.deepEqual(h.creates,[]);assert.deepEqual(h.plugin.saved.draft,d);
      assert.equal(h.plugin.saved.thoughts,undefined);
    }
  });
  test('capture: a new ID requires a confirmed, still-current unrelated collision and its own commit',async()=>{
    const d=draft(),path=pathOf(d),h=await host();
    await h.engine.save(d);h.put(path,'User text');
    await assert.rejects(h.engine.rekey(d));
    const collision=()=>assert.rejects(h.engine.publish(d),{code:'CAPTURE_COLLISION'});
    await collision();assert.deepEqual(h.reads,[]);assert.deepEqual(h.creates,[]);
    await assert.rejects(h.engine.rekey({...d,text:'changed'}));
    h.put(path,'Replacement');await assert.rejects(h.engine.rekey(d));
    await collision();
    const save=h.plugin.saveData;
    h.plugin.saveData=async()=>{throw Error('disk');};
    await assert.rejects(h.engine.rekey(d));assert.deepEqual(h.plugin.saved.draft,d);
    h.plugin.saveData=save;
    const next=await h.engine.rekey(d);
    assert.notEqual(next.id,d.id);assert.deepEqual(next,{...d,id:next.id});
    assert.deepEqual(h.plugin.saved.draft,next);
    await h.engine.publish(next);await assert.rejects(h.engine.save(d));
    assert.equal(h.files.get(path).raw,'Replacement');assert.equal(h.creates.length,1);
    assert.equal(h.creates[0].path,pathOf(next));assert.equal(h.plugin.saved.draft,null);
    const retry=await host({...fixture,draft:d},h.files);
    await assert.rejects(retry.engine.publish(d),{code:'CAPTURE_COLLISION'});
    assert.deepEqual(retry.reads,[path]);assert.deepEqual(retry.creates,[]);
  });
  test('capture: simultaneous publishes and stale saves serialize while ordinary commits survive',async()=>{
    const h=await host(),other=new api.CaptureEngine(h.plugin),d=draft(),create=h.vault.create;
    h.vault.create=async(...args)=>{
      await h.plugin.commit(data=>{data.entries.push(fixture.entries[0]);});
      return create(...args);
    };
    const [one,two,late]=await Promise.allSettled([h.engine.publish(d),other.publish(d),h.engine.save(d)]);
    assert.deepEqual([one.status,two.status,late.status],['fulfilled','fulfilled','rejected']);
    assert.deepEqual(one.value,two.value);assert.equal(h.creates.length,1);
    assert.deepEqual(h.plugin.saved.entries,[fixture.entries[0]]);
    assert.deepEqual(h.plugin.saved.thoughts,[one.value]);assert.equal(h.plugin.saved.draft,null);
    const copy=await host(h.plugin.saved,h.files);
    await assert.rejects(copy.engine.save(d));assert.equal(copy.plugin.saved.draft,null);
  });
  test('capture: stale draft or concurrent replacement cannot be cleared by a pending publish',async()=>{
    const h=await host(),d=draft(),create=h.vault.create;
    await h.engine.save(d);
    await assert.rejects(h.engine.save(draft()));
    await assert.rejects(h.engine.save({...d,updated:'2000-01-01T00:00:00.000Z'}));
    const edit={...d,text:'Newer draft',updated:api.now()};
    h.vault.create=async(...args)=>{
      await h.plugin.commit(data=>{data.draft=edit;});
      return create(...args);
    };
    await assert.rejects(h.engine.publish(d));assert.deepEqual(h.plugin.saved.draft,edit);
    assert.equal(h.plugin.saved.thoughts,undefined);
  });
}


(async()=>{
  for(const [name,run] of tests) {
    try {await run();console.log('PASS',name);}
    catch(err){console.error('FAIL',name,err);process.exitCode=1;}
  }
  if(!process.exitCode) console.log(`${tests.length}/${tests.length} passed`);
})();
