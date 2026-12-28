'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
// Reuse the baseline's shipping-module loader and scoped capture host, not its runner.
const source=fs.readFileSync('tests.js','utf8');
function section(start,end){
  const i=source.indexOf(start),j=source.indexOf(end,i);
  assert.ok(i>=0&&j>i,`baseline helper moved: ${start}`);
  return source.slice(i,j);
}
const {api,host,Plugin,vault,mount,csvPath,header,reply,fixture,loadApi}=
  new Function('require',section("'use strict';",'function writePreview')
    .replace('return {Life:', 'return {severRead,Life:')+
    section('async function mount(seed=',"test('Agents entry:")+
    section("const inbox='07 Thought Graph/Life OS Inbox';", "test('capture schema:")+
    'return {api,host,Plugin,vault,mount,csvPath,header,reply,fixture,loadApi};')(require);
const {severRead}=api,graphFixture=require('./demo-graph.json');
const tests=[],test=(name,run)=>tests.push([name,run]);
const at='2026-12-28T12:00:00.000Z',day=at.slice(0,10);
const entry=(id,type='journal')=>({id,type,title:id,source:'synthetic',at});
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const empty=()=>({version:1,entries:[],history:[],opaque:{retain:['yes']}});
const ids=data=>data.entries.map(e=>e.id);
const add=(store,id)=>store.change(d=>api.update(d,null,entry(id)));
const storeFor=async plugin=>{const store=new api.LifeStore(plugin);await store.init();return store;};
test('lost save acknowledgment followed by queued write',async()=>{
  const p=new Plugin(),s=await storeFor(p);
  let n=0;
  p.saveData=async d=>{p.saved=structuredClone(d);if(++n===1)throw Error('lost ack');};
  const results=await Promise.allSettled([add(s,'first'),add(s,'second')]);
  assert.deepEqual(ids(p.saved),['first','second']);
  assert.deepEqual(results.map(r=>r.status),['fulfilled','fulfilled']);
  assert.deepEqual((await storeFor(p)).data,s.data);
});
const message=(i,time='12:13:14')=>`<!-- sever-msg:Sentinel_${i} -->\n## ${time} · Владелец\n~~~~text\nbody${i}\n~~~~\n`;
test('invalid journal clock',()=>assert.equal(api.parseSeverMessages(message(1,'25:61:61'),day).length,0));
test('invalid weight date',()=>assert.equal(api.parseSeverWeight('---\nweight_kg: 80\ntarget_kg: 75\ndate: 2026-02-30\n---'),null));
test('journal UTF-8 expansion after stat',async()=>{
  const v=vault();v.getAbstractFileByPath=()=>Object.assign(vault().getAbstractFileByPath('Notes/Test.md'),{stat:{size:1}});
  v.read=async()=>'я'.repeat(524289);
  assert.ok(await severRead(v,'Notes/Test.md',1048576)===null);
});
test('seed 0x12face: 1200 serialized CRUD calls vs independent map',async()=>{
  let seed=0x12face;
  const rand=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const p=new Plugin(),model=new Map();
  p.saved=empty();
  const s=await storeFor(p);
  let active=0,peak=0,writes=0;
  p.saveData=async d=>{
    peak=Math.max(++active,peak);await Promise.resolve();
    p.saved=structuredClone(d);writes++;active--;
  };
  for(let batch=0;batch<40;batch++){
    const jobs=list(30,i=>{
      const id='j'+rand()%240,old=model.get(id);
      const next=old&&rand()%3===0?null:{...entry(id),title:`${batch}:${i}`};
      if(next)model.set(id,next);else model.delete(id);
      return s.change(d=>api.update(d,old,next));
    });
    const reload=s.init();
    await assert.rejects(add(s,'blocked'));
    await Promise.all([...jobs,reload]);
    assert.deepEqual(s.data,{...empty(),entries:[...model.values()]});
    assert.deepEqual(p.saved,s.data);
  }
  assert.equal(peak,1);assert.equal(writes,1200);
  const old=s.data.entries[0];
  const race=await Promise.allSettled(list(64,i=>s.change(d=>api.update(d,old,{...old,title:'winner'+i}))));
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(p.saved.entries[0].title,'winner0');assert.equal(writes,1201);
});
test('queued failures at first, middle and last; validation and reload',async()=>{
  const p=new Plugin(),s=await storeFor(p),bad=[0,31,63];
  let n=0;
  p.saveData=async d=>{if(bad.includes(n++))throw Error('disk');p.saved=structuredClone(d);};
  const results=await Promise.allSettled(list(64,i=>add(s,'x'+i)));
  assert.deepEqual(results.map(r=>r.status),list(64,i=>bad.includes(i)?'rejected':'fulfilled'));
  const expected=list(64,i=>i).filter(i=>!bad.includes(i)).map(i=>'x'+i);
  assert.deepEqual(ids(p.saved),expected);
  await assert.rejects(s.change(d=>{d.entries=[];throw Error('mutator');}));
  await assert.rejects(s.change(async d=>{d.entries=[];}));
  await assert.rejects(add(s,'x1'));assert.equal(n,64);
  await add(s,'retry');await s.init();assert.deepEqual(ids(s.data),[...expected,'retry']);
});
test('unknown or unreadable save result locks queued edits until recovery',async()=>{
  for(const mode of ['different','corrupt','offline']){
    const p=new Plugin();p.saved=empty();
    const s=await storeFor(p);let calls=0;
    p.saveData=async()=>{calls++;throw Error('disk');};
    if(mode==='offline')p.loadData=async()=>{throw Error('offline');};
    else p.saved=mode==='different'?{...empty(),entries:[entry('foreign')]}:{version:2};
    const r=await Promise.allSettled([add(s,'a'),add(s,'b')]);
    assert.ok(r.every(x=>x.status==='rejected'));assert.equal(calls,1);
    if(mode!=='different'){
      await assert.rejects(s.init());await assert.rejects(add(s,'blocked'));
      delete p.loadData;p.saved=empty();
    }
    delete p.saveData;await s.init();await add(s,'safe');
    assert.deepEqual(ids(p.saved),mode==='different'?['foreign','safe']:['safe']);
  }
});
test('quest retries, deletion, history and journal deduplication',async()=>{
  const p=new Plugin(),s=await storeFor(p);
  await s.change(d=>list(100,i=>api.update(d,null,{...entry('q'+i,'quest'),day,completed:null})));
  await Promise.all(list(300,i=>s.change(d=>api.complete(d,'q'+i%100))));
  await s.change(d=>{for(const e of [...d.entries])api.update(d,e,null);});
  await s.init();assert.equal(api.xp(s.data),1000);assert.equal(s.data.history.length,300);
  assert.equal(s.data.history.filter(h=>h.action==='complete').length,100);
  const raw=list(5000,i=>message(i)).join('');
  const text=raw+raw+message('cut').slice(0,-5);
  assert.ok(Buffer.byteLength(text)<1048576);
  const rows=api.parseSeverMessages(text,day);
  assert.deepEqual(rows.map(r=>r.body),list(5000,i=>'body'+i));
  assert.deepEqual(api.parseSeverMessages(text,day),rows);
});
test('capture: draft/create/final failures before and after effect, restart and race',async()=>{
  for(const mode of ['draft','create','ambiguous','final','ack']){
    const h=await host(empty()),d={id:'a'.repeat(32),at,updated:at,text:'界'.repeat(4000),
      themes:list(32,i=>({id:'t'+i,label:'x'.repeat(256),note:'Notes/Test.md'}))};
    const create=h.vault.create;
    h.vault.create=async(...args)=>{
      if(mode!=='create')await create(...args);
      throw Error('disk');
    };
    if(!['create','ambiguous'].includes(mode))h.vault.create=create;
    h.plugin.saveData=async data=>{
      if(mode==='draft'||(mode==='final'&&data.thoughts))throw Error('disk');
      h.plugin.saved=structuredClone(data);
      if(mode==='ack'&&data.thoughts)throw Error('lost');
    };
    if(mode==='ack')await h.engine.publish(d);else await assert.rejects(h.engine.publish(d));
    assert.equal(h.creates.length,['draft','create'].includes(mode)?0:1);
    assert.deepEqual(h.plugin.saved.draft,mode==='draft'?undefined:mode==='ack'?null:d);
    const r=await host(h.plugin.saved,h.files);
    const result=await Promise.all(list(16,()=>new api.CaptureEngine(r.plugin).publish(d)));
    assert.ok(result.every(x=>x.path===result[0].path));
    assert.deepEqual(r.plugin.saved.thoughts,[result[0]]);
    assert.equal(r.plugin.saved.draft,null);assert.equal(h.creates.length+r.creates.length,1);
    assert.equal(r.files.size,2);assert.ok(r.files.get(result[0].path).raw.includes(d.text));
    assert.deepEqual(r.plugin.saved.opaque,empty().opaque);
  }
});
const book=fixture.entries.find(e=>e.type==='book');
const money=(i,currency,kind,amount)=>({...entry('m'+i,'money'),currency,kind,amount,lower:kind==='debt'});
test('boundaries, malformed settings and duplicate storage never auto-repaired',async()=>{
  const goal={...entry('goal','goal'),current:0,target:1e12,steps:list(200,i=>({title:'s'+i,done:false}))};
  const valid={...empty(),entries:[goal,{...book,notes:'x'.repeat(4000)},money(0,'USD','income',1e12)],
    profile:{name:'a'.repeat(80)},dailyPlans:{[day]:{hours:24,reading:1440}}};
  api.validate(valid);
  const c={...entry('c','contact'),key:'abc',note:'',hidden:false,favorite:false,score:null};
  for(const patch of [{profile:{name:'x'.repeat(81)}},{profile:{name:'a\nb'}},{profile:null},
    {dailyPlans:{[day]:{hours:25}}},{dailyPlans:{[day]:{stage:'invalid'}}},{history:[null]},
    ...[[book,book],[c,{...c,id:'z'}],[{...book,notes:'x'.repeat(4001)}],[{...book,page:211}],
      [{...goal,steps:[...goal.steps,goal.steps[0]]}],[money(1,'usd','expense',1)],
      [money(1,'EUR','income',1e12+1)],[money(1,'EUR','income',0.001)]].map(entries=>({entries}))]){
    const p=new Plugin(),s=new api.LifeStore(p);p.saved={...valid,...patch};
    const before=structuredClone(p.saved);let writes=0;p.saveData=()=>writes++;
    await assert.rejects(s.init());await assert.rejects(add(s,'bad'));
    assert.equal(writes,0);assert.deepEqual(p.saved,before);
  }
});
test('30k money entries: independent cents, no FX, plans or inferred balance',()=>{
  const rows=[];
  for(const [c,n] of [['USD',1],['RUB',2],['EUR',3]]){
    for(let i=0;i<2500;i++)for(const [k,v] of [['income',17],['expense',8],['planned',90],['debt',11]])
      rows.push(money(rows.length,c,k,n*v/100));
  }
  api.validate({...empty(),entries:rows});
  const totals=api.finances(rows);assert.equal(totals.size,3);
  for(const [i,t] of [...totals.values()].entries()){
    const scale=25*(i+1);
    assert.deepEqual([t.income,t.expense,t.net,t.planned,t.target,t.balance,t.lower],
      [17*scale,8*scale,9*scale,90*scale,11*scale,null,true]);
  }
});
const pad=(s,size)=>s+' '.repeat(size-Buffer.byteLength(s));
const row=i=>`Contact${i},k${i},10,3,7,0,2025-01-01,2026-12-27,,`;
const contacts=()=>[header,...list(10000,row)].join('\n');
test('10k contacts and CSV boundaries',async()=>{
  const read=async raw=>api.loadReports(vault({[csvPath]:raw}));
  const raw=contacts(),max=2097152;
  // Distribute padding over fields, not one oversized cell.
  const base=raw.replaceAll('Contact',' '.repeat(Math.floor((max-Buffer.byteLength(raw))/10000))+'Contact');
  const full=pad(base,max);
  assert.equal(Buffer.byteLength(full),max);
  const good=await read(full);
  assert.equal(good.contacts.length,10000);assert.equal(good.contacts.at(-1).chat_key,'k9999');
  for(const text of [full+' ',raw+'\n'+row(10000),raw+'\n"broken',header+',name\n'+row(0)]){
    const bad=await read(text);assert.notEqual(bad.reports[0].status,'ok');assert.equal(bad.contacts.length,0);
  }
  const race=vault();let reads=0;
  race.adapter.stat=async path=>path===csvPath?{size:1}:null;
  race.adapter.read=async()=>{reads++;return full+'界';};
  assert.match((await api.loadReports(race)).reports[0].status,/лимит/);assert.equal(reads,1);
  const partial=await read([header,row(1),row(1),row(2),'bad',row(3).replace('k3','__proto__')].join('\n'));
  assert.deepEqual(partial.contacts.map(c=>c.chat_key),['k1','k2']);
  const cells=('x,'.repeat(9)+'x\n').repeat(50000);
  for(const [ok,bad] of [['x'.repeat(65536),'x'.repeat(65537)],[','.repeat(63),','.repeat(64)],
    ['x\n'.repeat(50001),'x\n'.repeat(50002)],[cells,cells+'x']]){
    api.parseCSV(ok);assert.throws(()=>api.parseCSV(bad));
  }
});
function dense(){
  const nodes=list(128,i=>({...graphFixture.nodes[i%28],id:'n'+i,label:'Topic '+i,note:'Notes/Test.md'}));
  const edges=[];
  for(const [i,a] of nodes.entries())for(const b of nodes.slice(i+1))
    edges.push({a:a.id,b:b.id,links:edges.length,coMentions:1});
  return {...graphFixture,nodes,edges};
}
const graphText=g=>pad(JSON.stringify(g),524288);
test('512 KiB graph, 8128 pairs, duplicate, corruption and stat race',async()=>{
  const g=dense(),raw=graphText(g);
  assert.equal(Buffer.byteLength(raw),524288);
  const parsed=api.parseGraph(raw,vault());
  assert.equal(parsed.edges.length,8128);
  assert.deepEqual(api.graphEdges(parsed).map(e=>e.links),list(55,i=>8127-i));
  for(const node of parsed.nodes)assert.equal(api.graphEdges(parsed,node.id).length,127);
  const edge=g.edges[0];
  for(const text of [raw+' ',raw.slice(0,-1)+'界','{',JSON.stringify({...g,nodes:[...g.nodes,g.nodes[0]]}),
    JSON.stringify({...g,edges:[...g.edges,{...edge,a:edge.b,b:edge.a}]}),
    JSON.stringify({...g,edges:[{...edge,a:'missing'}]})])assert.throws(()=>api.parseGraph(text,vault()));
  const v=vault();let reads=0;
  v.adapter.read=async()=>{reads++;return raw+' ';};
  for(const size of [524289,1]){
    v.adapter.stat=async()=>({size});
    assert.match((await api.loadGraph(v)).status,/лимит/);
    assert.equal(reads,size===1?1:0);
  }
});
const books=n=>list(n,i=>({...book,id:'b'+i,title:'Книга '+i,author:'Автор '+(i%20),
  page:i%211,notes:i===n-1?'x'.repeat(4000):''}));
test('10k books search, sort, edit, reload and metadata retention',async()=>{
  const p=new Plugin();p.saved={...empty(),entries:books(10000)};
  const s=await storeFor(p),all=s.data.entries;
  assert.deepEqual(api.selectBooks(all,'КНИГА 9999').map(e=>e.id),['b9999']);
  assert.equal(api.selectBooks(all,'Автор 19','reading').length,500);
  assert.equal(api.selectBooks(all,'','', 'progress')[0].page,210);
  assert.deepEqual(api.selectBooks(all,'','','title').map(e=>e.id),ids(s.data));
  await s.change(d=>api.update(d,all[9999],{...all[9999],page:210}));
  await s.init();const expected=books(10000);expected[9999].page=210;
  assert.deepEqual(s.data,{...empty(),entries:expected});
});
const mib=n=>+(n/1048576).toFixed(1);
function sample(){
  global.gc();
  return mib(process.memoryUsage().heapUsed);
}
test('mock UI: 12 cycles on one plugin, large inputs, zero writes',async()=>{
  const seed={...empty(),entries:books(1000)};
  const v=vault({[csvPath]:contacts(),[api.GRAPH_PATH]:graphText(dense())});
  const reads=[],read=v.adapter.read;
  v.adapter.read=async path=>{reads.push(path);return read(path);};
  let writes=0;
  const plugin=new api.Life();plugin.saved=structuredClone(seed);
  plugin.app={vault:v,workspace:{}};plugin.saveData=()=>writes++;
  await plugin.onload();await Promise.all(list(20,()=>plugin.refresh()));
  assert.equal(plugin.graph.status,'ok');assert.equal(plugin.local.contacts.length,10000);
  const heaps=[];
  async function cycle(){
    const view=plugin.factory({app:plugin.app});await view.onOpen();
    assert.equal(plugin.views.size,1);
    view.openTab(2);const p=view.pane;
    p.btn('Далее').onclick();assert.equal(view.page,1);
    const search=p.find('input')[0];search.value='Contact9999';search.oninput();
    assert.equal(view.page,0);assert.ok(p.find('small').some(n=>n.textContent?.includes('найдено: 1')));
    view.openTab(9);assert.equal(p.find('.lo-book').length,1000);
    const q=p.find('input')[0];q.value='x'.repeat(4000);q.oninput();
    assert.equal(p.find('.lo-book').length,1);
    view.openTab(10);assert.equal(p.find('.lo-map-node').length,128);
    assert.equal(p.find('path').length,55);
    view.openTab(11);assert.ok(view.agentRoot);
    await view.onClose();assert.equal(plugin.views.size,0);assert.equal(view.agentRoot,null);
  }
  for(let i=1;i<=12;i++){await cycle();if(i%4===0)heaps.push(sample());}
  plugin.onunload();assert.equal(writes,0);assert.deepEqual(plugin.saved,seed);
  assert.deepEqual(plugin.store.data,seed);assert.deepEqual(reads.sort(),[csvPath,api.GRAPH_PATH].sort());
  console.log('UI post-GC heap MiB (4/8/12)',heaps);
});
test('Agents: cost gates, stale and concurrent consent, failures, detached pane and no vault',async()=>{
  let pick,access=0,gets=0,calls=[];
  class Picker{onChange(fn){pick=fn;}}
  const runtime=loadApi(Date,Picker,async(_,opts)=>{
    calls.push(JSON.parse(opts.body));
    switch(calls.length){
      case 1:throw Error('synthetic failure');
      case 2:return {ok:false,status:429};
      case 3:return {ok:true,json:()=>({status:'incomplete'})};
      case 4:return reply('x'.repeat(8001));
      default:return reply('done');
    }
  });
  const {view,plugin}=await mount(empty(),{},vault(),runtime);
  plugin.app.vault=new Proxy({},{get(){access++;}});
  plugin.saveData=()=>access++;
  plugin.app.secretStorage={getSecret(){gets++;return 'mock-only';}};
  view.openTab(11);
  const p=view.pane,input=p.find('textarea')[0],mode=p.find('select')[0];
  const type=text=>{input.value=text;input.oninput();};
  const preview=()=>p.btn('Preview request').onclick();
  const text=n=>[n.textContent,...n.children.map(text)].join(' ');
  type('x'.repeat(4000));preview();await p.btn('Run local demo').onclick();
  mode.value='openai';mode.onchange();pick('mock');
  for(const invalid of ['', 'Bearer mock','x'.repeat(4001)]){
    type(invalid);preview();assert.doesNotMatch(text(p),/Confirm cost/);
  }
  const confirm=()=>{preview();return p.btn('Confirm cost & send once');};
  type('task');const stale=confirm();type('changed');await stale.onclick();
  assert.equal(gets,0);assert.equal(calls.length,0);
  for(let i=1;i<=5;i++){
    const button=confirm();
    assert.match(text(p),/billable.*Total unknown.*No retries/);
    await Promise.all(list(50,()=>button.onclick()));await button.onclick();
    assert.equal(calls.length,i);assert.equal(gets,i);
    assert.equal(calls.at(-1).input,'changed');assert.equal(calls.at(-1).store,false);
    assert.equal(calls.at(-1).max_output_tokens,500);
    assert.match(text(p),i<5?/may still incur charges/:/done/);
  }
  const detached=confirm();await view.onClose();await detached.onclick();
  assert.equal(calls.length,5);assert.equal(gets,5);assert.equal(access,0);
  assert.deepEqual(plugin.saved,empty());
});
async function run(){
  assert.equal(typeof global.gc,'function','use node --expose-gc --max-old-space-size=256 stress.js');
  const start=performance.now();
  console.log(process.version,process.platform,process.arch);
  const before=sample();let passed=0;
  for(const [name,fn] of tests){
    const t=performance.now();
    try{await fn();passed++;console.log('PASS',name,Math.round(performance.now()-t)+'ms');}
    catch(e){console.error('FAIL',name,e);process.exitCode=1;}
  }
  const after=sample();
  console.log(`${passed}/${tests.length} passed`,'elapsed ms',Math.round(performance.now()-start),
    'maxRSS KiB',process.resourceUsage().maxRSS,'post-GC heap MiB start/end',before,after);
}
run();
