'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const source=id=>html.split(`<script id="${id}">`)[1].split('</script>')[0];
const run=(s,ctx={})=>vm.runInNewContext(source('core')+'\n'+s,ctx);
const api=run('({seed,load,encode,write,key,cents,changeGoal,move,stats,graph,advice,valid})');
function memory(){
  const data=new Map([['other','keep']]);
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
test('load never repairs by writing; malformed and oversized input fails closed',()=>{
  const m=memory();
  for(const raw of ['{','null','[]','true',' '.repeat(33000)+api.encode(api.seed()),'{"__proto__":{}}']){
    m.data.set(api.key,raw);
    const {state,message}=api.load(()=>m);
    assert.deepEqual(state,api.seed());assert.match(message,/ignored/);
    assert.equal(m.data.get(api.key),raw);
  }
});
test('strict schema rejects unknown fields, wrong types and limits including nested rows',()=>{
  const s=api.seed();
  for(const change of [{version:2},{unexpected:true},{goal:' '},{goal:'x'.repeat(81)},
    {income:-1},{income:1e8},{expenses:Infinity},{expenses:'50'},{income:0.01},
    {weeks:13},{weeks:-1},{weeks:1.5},{coach:'constructor'},{tasks:[null]},
    {tasks:Array(13).fill(s.tasks[0])},{habits:[{text:'a',done:1}]},
    {notes:[{text:'x',topic:'Energy',extra:1}]},{notes:[{text:'x',topic:'Other'}]},
    {notes:Array(10).fill(s.notes[0])}]){
    const bad={...s,...change};
    assert.throws(()=>api.encode(bad));
    assert.match(api.load(()=>({getItem:()=>JSON.stringify(bad)})).message,/ignored/);
  }
});
test('only validated sandbox edits round trip; reset removes exactly one key',()=>{
  const m=memory(),s=api.seed();s.tasks[1].done=true;s.coach='routine';
  api.write(()=>m,s);
  assert.deepEqual(api.load(()=>m).state,s);
  assert.equal(m.data.get(api.key),api.encode(s));
  api.write(()=>m,api.seed(),true);
  assert.deepEqual([...m.data],[['other','keep']]);
  assert.deepEqual(api.load(()=>m).state,api.seed());
});
test('blocked access, quota and failed reset leave an exportable view and warn',()=>{
  const blocked=()=>{throw Error('blocked')};
  const {state,message}=api.load(blocked);
  assert.match(message,/unavailable/);
  assert.match(api.write(()=>({setItem:blocked}),state),/unavailable/);
  assert.match(api.write(blocked,state,true),/remain/);
  assert.ok(api.valid(JSON.parse(api.encode(state))));
});
test('decimal input is bounded before conversion and balances use integer cents',()=>{
  for(const v of ['','1e3','1.123','-0','-1','.','Infinity','NaN','9'.repeat(500),'1000000','1,000',null,1])
    assert.equal(api.cents(v),null);
  assert.equal(api.cents('999999.99'),99999999);
  assert.equal(api.cents('0'),0);
  assert.equal(api.stats({...api.seed(),income:api.cents('0.1'),expenses:api.cents('0.29')}).balance,-19);
});
test('goal replacement and completion are independent from daily counts',()=>{
  let s=api.changeGoal(api.seed(),['Build a shelf','Choose wood']);
  assert.equal(s.weeks,0);assert.equal(s.notes.length,0);
  s.tasks[0].done=true;
  assert.equal(api.stats(s).tasks,1);assert.equal(api.stats(s).habits,1);
  assert.equal(api.stats(api.move(s,-1)).percent,0);
  for(let i=0;i<20;i++) s=api.move(s,1);
  assert.equal(s.weeks,12);assert.equal(api.stats(s).percent,100);
  assert.match(api.advice(s),/complete/);assert.equal(api.move(s,-1).weeks,11);
});
test('graph preserves original numbering while exploring a topic',()=>{
  const s=api.seed();s.notes.push({text:'Review',topic:'Energy'});
  const links=api.graph(s,'Energy');
  assert.equal(links.length,2);assert.equal(links[1].id,3);assert.equal(links[1].column,1);
  s.notes.pop();assert.equal(api.graph(s).length,2);
});
test('coach uses current sample only and is deterministic',()=>{
  const s=api.seed(),first=api.advice(s);
  assert.equal(first,api.advice(s));assert.ok(first.includes(s.tasks[1].text));
  s.tasks[1].done=true;assert.notEqual(api.advice(s),first);
  s.coach='routine';assert.ok(api.advice(s).includes(s.habits[1].text));
  s.coach='reflect';assert.ok(api.advice(s).includes(s.goal));
});
test('self contained offline policy, no remote assets, unsafe HTML sinks or network APIs',()=>{
  assert.match(html,/default-src 'none'.*connect-src 'none'.*form-action 'none'/);
  const approvedLink = '<a href="https://alphashot.com/products/12wx" target="_blank" rel="noopener noreferrer" aria-label="Find 12WX on AlphaShot">';
  const instagramLink = '<a href="https://www.instagram.com/the12weekx/" target="_blank" rel="noopener noreferrer" aria-label="Follow 12WX on Instagram">';
  for(const link of [approvedLink,instagramLink]) {
    assert.equal(html.split(link).length,2,"exactly one instance of each explicit outbound link");
    assert.ok(html.includes('<footer>') && html.indexOf(link)>html.indexOf('<footer>') && html.indexOf(link)<html.indexOf('</footer>'));
  }
  assert.doesNotMatch(html.replace(approvedLink,"<a>").replace(instagramLink,"<a>"),/\b(src|href|action)\s*=\s*["']|@import|https?:|fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|document\.write|eval\(/i);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,id] of source('ui').matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id),id);
});

// Exercise the actual page handlers, not layout or native browser controls.
function page(){
  class Element {
    children=[];classList={toggle(){}};value='';
    append(...els){this.children.push(...els)}
    replaceChildren(){this.children=[]}
    setAttribute(k,v){this[k]=v}
    removeAttribute(k){delete this[k]}
    get firstElementChild(){return this.children[0]}
    querySelector(type){return this.children.find(e=>e.tag===type)}
    focus(){} close(){} showModal(){} reset(){} scrollIntoView(){} before(){}
    click(){if(this.tag==='a') download.name=this.download;else this.onclick()}
    remove(){}
  }
  const elements={},m=memory();
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)) elements[id]=new Element();
  const createElement=tag=>Object.assign(new Element(),{tag});
  for(const name of ['addTask','addHabit']) elements[name].append(createElement('input'));
  const document={body:new Element(),forms:[],getElementById:id=>elements[id],createElement,createElementNS:(_,tag)=>createElement(tag)};
  const download={},URL={
    createObjectURL(blob){download.blob=blob;return 'blob:sample'},
    revokeObjectURL(url){download.revoked=url}
  };
  run(source('ui'),{document,window:{localStorage:m,scrollTo(){}},Blob,URL,setTimeout:fn=>fn()});
  return {el:elements,m,download,read:()=>api.load(()=>m).state};
}
const submit=form=>form.onsubmit({preventDefault(){}});
test('README starts with the live demo and demonstrates the real 5K transition',()=>{
  const readme=fs.readFileSync('README.md','utf8');
  assert.equal(readme.match(/\]\(([^)]+)\)/)[1],'https://enbryumike-coder.github.io/12wx-life-os/');
  const s=api.seed();
  assert.equal(s.goal,'Run my first 5K');
  assert.equal(s.weeks,4);
  assert.equal(api.key,'12wx.sandbox.v1');
  const example=readme.split('## Try it offline')[0];
  for(const text of ['Walk and jog for 15 minutes','Map a park loop']){
    assert.ok(example.includes(text));
    assert.ok(api.advice(s).includes(text));
    s.tasks.find(t=>!t.done).done=true;
  }
  assert.match(api.advice(s),/No open tasks/);
});
test('goal replacement preserves habits, coach and money but never carries the old suggestion',()=>{
  const {el,read}=page();
  el.income.value='52.73';el.income.oninput();
  el.coach.value='routine';el.coach.onchange();
  const before=read();
  el.ask.click();assert.equal(el.answer.hidden,false);
  el.goal.click();el.presets.children[2].click();
  assert.equal(el.answer.hidden,true);
  const after=read();
  for(const key of ['habits','coach','income','expenses']) assert.deepEqual(after[key],before[key]);
  assert.equal(after.weeks,0);assert.equal(after.notes.length,0);
  assert.equal(after.tasks[0].text,'Pick a setting');
  el.coach.value='step';el.coach.onchange();el.ask.click();
  assert.match(el.answer.textContent,/Pick a setting/);
});
test('download handler prepares only validated JSON, ignores invalid drafts and releases URL',async()=>{
  const {el,download,read}=page();
  el.income.value='1.02';el.income.oninput();
  el.income.value='-2';el.income.oninput();el.thought.value='Unsubmitted';
  el.export.click();
  assert.equal(download.name,'12wx-sample.json');assert.equal(download.blob.type,'application/json');
  assert.equal(await download.blob.text(),api.encode(read()));assert.equal(read().income,102);
  assert.equal(download.revoked,'blob:sample');
});
test('page events: start, goal, check, edit, add, money, capture, graph, coaching, reset',()=>{
  const {el,m,read}=page();
  assert.equal(m.data.size,1);
  el.start.click();assert.match(el.step.textContent,/1 \/ 6/);
  el.goal.click();el.presets.children[1].click();el.advance.click();
  assert.match(el.title.textContent,/garden/);assert.equal(read().weeks,1);
  const box=el.tasks.children[0].children[0].children[0];
  box.checked=true;box.onchange();assert.match(el.taskCount.textContent,/1 of 3/);
  el.tasks.children[0].children[1].click();el.draft.value='Test';submit(el.confirm);
  assert.equal(read().tasks[0].text,'Test');assert.ok(read().tasks[0].done);
  el.addHabit.children[0].value='Pause';submit(el.addHabit);assert.equal(read().habits.length,3);
  el.expenses.value='-10';el.expenses.oninput();assert.equal(read().expenses,3675);
  el.expenses.value='130';el.expenses.oninput();assert.equal(el.balance.textContent,'-$5.00');
  el.topic.value='Learning';el.thought.value='<example>';submit(el.capture);
  assert.equal(el.plot.children.filter(c=>c.tag==='line').length,1);
  assert.match(el.detail.textContent,/<example>/);
  el.coach.value='reflect';el.coach.onchange();el.ask.click();assert.match(el.answer.textContent,/garden/);
  el.reset.click();submit(el.confirm);assert.equal(m.data.size,1);assert.equal(el.title.textContent,api.seed().goal);
});
