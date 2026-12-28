'use strict';
// node browser-tests.js          — full suite, including 2.2
// node browser-tests.js --base   — pre-2.2 controls only
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {randomBytes} = require('node:crypto');
const {spawnSync} = require('node:child_process');

// This function runs inside Chrome. Only the Obsidian boundary is simulated.
async function exercise(loadModule, demo, graphText, base, report) {
  const stage = document.querySelector('#stage');
  const graph = graphText === null ? null : JSON.parse(graphText);
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const all = (parent, selector) => [...parent.querySelectorAll(selector)];
  const visible = el => el && el.getClientRects().length && el.getBoundingClientRect().width > 0;
  let context;
  function check(condition, message) {
    if (!condition) throw Error(`${context}: ${message}`);
  }
  function button(parent, label) {
    const el = all(parent, 'button').find(b => visible(b) &&
      (b.textContent.trim() === label || b.getAttribute('aria-label') === label));
    check(el && !el.disabled, `missing or disabled button: ${label}`);
    return el;
  }
  function click(parent, label) {
    const el = button(parent, label);
    el.scrollIntoView({block:'center', inline:'nearest'});
    const r = el.getBoundingClientRect();
    check(el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)), `unreachable: ${label}`);
    el.click();
  }
  function type(input, text) {
    check(visible(input) && !input.disabled && !input.readOnly, `cannot edit: ${text}`);
    input.focus();
    input.select();
    let edited = false;
    input.addEventListener('input', () => { edited = true; }, {once:true});
    // Use the browser's editing engine, including number parsing and input events.
    for (const char of text) check(document.execCommand('insertText', false, char), `insertText: ${char}`);
    input.blur();
    check(edited && input.value === text, `expected ${text}, got ${input.value}`);
  }
  function fit() {
    const bounds = stage.getBoundingClientRect();
    const selectors = '.los,.lo-wrap,header,nav,main,section,article,.lo-card,.lo-dashboard,[role=dialog],button,' +
      '.lo-themes,.lo-morning,.lo-map-body,.lo-map-plot,.lo-map-side,.lo-map-pairs,'+
      '.lo-today,.lo-day-facts,.lo-day-form,.lo-day-grid,.lo-day-form fieldset,.lo-day-form label';
    for (const el of [stage, ...all(stage, selectors)]) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      check(el.scrollWidth <= el.clientWidth + 1 && r.left >= bounds.left - 1 && r.right <= bounds.right + 1,
        `horizontal overflow: ${el.className || el.tagName} (${el.scrollWidth}/${el.clientWidth}, x=${r.left}..${r.right})`);
    }
  }

  for (const [width, height] of [[360, 800], [1280, 850]]) {
    const mobile = width === 360;
    const step = name => { context = `${width}px ${name}`; };
    step('load');
    stage.style.width = `${width}px`;
    stage.style.height = `${height}px`;
    const seed = structuredClone(demo);
    const quest = seed.entries.find(e => e.type === 'quest' && !e.completed);
    const now = new Date();
    quest.day = new Date(+now - now.getTimezoneOffset()*60000).toISOString().slice(0, 10);
    const book = seed.entries.find(e => e.type === 'book' && e.status === 'reading' && e.pages);
    let stored = JSON.stringify(seed), writes = 0, failPublish=false, failDay=false;
    const saved = () => JSON.parse(stored);
    const opened = [], notices = [], timers = [];
    const bytes = text => new TextEncoder().encode(text).length;
    class TFile {
      constructor(path, text = '') {
        this.path = path;
        this.extension = path.split('.').pop();
        this.stat = {size:bytes(text), mtime:Date.now()};
      }
    }
    class TFolder {
      constructor(path) { this.path = path; this.children = []; }
    }
    const graphPath = '07 Thought Graph/Life OS graph.json';
    const weightPath = 'Life OS Weight.json';
    const paths = seed.entries.flatMap(e => [e.sourceNote, e.bookNote]).filter(Boolean);
    const graphPaths = (graph?.nodes || []).map(n => n.note);
    const files = new Map([...paths, ...graphPaths].map(p => [p, new TFile(p)]));
    const inbox = new TFolder('07 Thought Graph/Life OS Inbox');
    files.set(inbox.path, inbox);
    const created = new Map(), seeded = new Map();
    const canonicalWeight='00 Dashboard/Вес.md', journalPath='03 Conversations/Live Inbox', journalDay=journalPath+'/2026-12-28.md';
    const fixtureWeight='---\ndate: 2026-12-28\nweight_kg: 72.4\ntarget_kg: 82\n---\n';
    const fixtureInbox='<!-- sever-msg:Sentinel_abc123 -->\n## 02:12:01 · Владелец\n~~~~text\nСинтетический поиск\n<!-- sever-msg:Sentinel_fake123 -->\n~~~~\n<!-- sever-msg:Sentinel_abc123 -->\n## 02:12:01 · Владелец\n~~~~text\nдубликат\n~~~~\n';
    const jf=new TFolder(journalPath), dayFile=new TFile(journalDay,fixtureInbox);
    jf.children.push(dayFile);files.set(journalPath,jf);files.set(journalDay,dayFile);seeded.set(journalDay,fixtureInbox);
    files.set(canonicalWeight,new TFile(canonicalWeight,fixtureWeight));seeded.set(canonicalWeight,fixtureWeight);
    const ji='00 Dashboard/Входящие.md';files.set(ji,new TFile(ji,'Index'));seeded.set(ji,'Index');
    const readers=[
      ['Система дня','08 Intellectual Atlas/Три лекции 2027/00 Система дня - синтез.md'],
      ['Итог и применение','08 Intellectual Atlas/Workshop/00 Итог и применение.md'],
      ['Реалистичная неделя','05 Decisions/Реалистичная неделя 2027 - режим v2.md'],
      ['Черновик целей','05 Decisions/Цели 2027 - на сверку.md'],
      ['Недельный лист','08 Intellectual Atlas/10 Лист недели.md'],
      ['Встречи и сообщества','05 Decisions/Встречи и сообщества - январь 2027.md']
    ];
    for(const [,p] of readers)files.set(p,new TFile(p));

    let draftAtCreate;
    const app = {
      vault: {
        getAbstractFileByPath: p => files.get(p) || null,
        async create(p, text) {
          if (p === weightPath) {
            check(!files.has(p), 'duplicate weight file');
          } else {
            draftAtCreate = saved().draft;
            check(draftAtCreate && p === `${inbox.path}/${draftAtCreate.id}.md` && !files.has(p),
              'unexpected Inbox path or missing draft');
          }
          const file = new TFile(p, text);
          if (p !== weightPath) inbox.children.push(file);
          files.set(p, file);
          created.set(p, text);
          return file;
        },
        async read(file) {
          check(files.get(file.path) === file && (created.has(file.path)||seeded.has(file.path)), 'unexpected note read');
          return created.get(file.path)??seeded.get(file.path);
        },
        adapter: {
          async stat(p) {
            if (p === graphPath && graphText)
              return {type:'file', size:bytes(graphText), mtime:Date.now()};
            if (created.has(p)) return {type:'file', ...files.get(p).stat};
            return null;
          },
          async read(p) {
            check(p === graphPath && graphText, 'unexpected adapter read');
            return graphText;
          }
        }
      },
      workspace: {getLeaf: () => ({
        async openFile(file) {
          check(file instanceof TFile && files.get(file.path) === file, 'unexpected file');
          opened.push(file.path);
        }
      })}
    };
    class Plugin {
      constructor() { this.app = app; }
      async loadData() { return saved(); }
      async saveData(data) {
        if(failDay)throw Error('Synthetic day failure');
        if(failPublish && !data.draft && data.thoughts?.length===2)throw Error('Synthetic failed final save');
        stored = JSON.stringify(data); writes++;
      }
      registerView(id, create) { this.createView = create; }
      registerInterval(id) { timers.push(id); }
      addCommand() {}
      addRibbonIcon() {}
    }
    class ItemView {
      constructor(leaf) {
        this.app = leaf.app;
        this.contentEl = document.createElement('div');
        stage.append(this.contentEl);
      }
    }
    class Modal {
      constructor(app) {
        this.app = app;
        this.contentEl = document.createElement('div');
        this.contentEl.setAttribute('role', 'dialog');
      }
      open() { stage.append(this.contentEl); this.onOpen(); }
      close() { this.onClose(); this.contentEl.remove(); }
    }
    class Notice { constructor(message) { notices.push(message); } }
    const module = {};
    loadModule(name => {
      check(name === 'obsidian', `unexpected dependency ${name}`);
      return {Plugin, ItemView, Modal, Notice, TFile, TFolder};
    }, module);
    let view, pane;
    async function mount(legacy=true) {
      const plugin = new module.exports();
      await plugin.onload();
      view = plugin.createView({app});
      await view.onOpen();
      await tick();
      pane = stage.querySelector('main');
      check(pane && view.contentEl.clientWidth === width && view.contentEl.clientHeight === height, 'wrong pane dimensions');
      check(pane.querySelector('.lo-day-form') && !pane.innerText.includes('XP') &&
        pane.getAttribute('aria-label')==='Сегодня','today unavailable');
      fit();
      if(!legacy)return;
      click(pane,'Прежний обзор');
      check(pane.querySelector('.lo-dashboard') && pane.clientHeight > 0, 'overview unavailable');
      fit();
    }
    async function unmount() {
      await view.onClose();
      view.plugin.onunload?.();
      for (const timer of timers.splice(0)) clearInterval(timer);
      stage.replaceChildren();
    }
    function follow(parent, label, path) {
      const n = opened.length;
      click(parent, label);
      check(opened.length === n + 1 && opened[n] === path, `wrong source for ${label}`);
    }
    function open(label, parent = pane) {
      step(label);
      click(parent, label);
      const modal = stage.querySelector('[role=dialog]');
      check(visible(modal), 'modal did not open');
      fit();
      return modal;
    }
    async function save(modal) {
      const before = writes;
      click(modal, 'Сохранить');
      await tick();
      check(!modal.isConnected && writes === before + 1,
        `expected one save and close. ${modal.querySelector('[role=alert]')?.textContent || ''}`);
      fit();
    }
    const tabs = ['Сегодня','Финансы','Связи','Состояние','Навыки','Цели','Квесты','Дневник','Знания','Книги'];
    if (!base) tabs.push('Карта жизни');
    function navigate(index) {
      const label = tabs[index];
      step(label);
      const nav = stage.querySelector('nav'), select = nav.querySelector('select');
      check(!!visible(select) === mobile, 'wrong navigation layout');
      if (mobile) {
        select.value = String(index);
        select.dispatchEvent(new Event('change', {bubbles:true}));
      } else click(nav, label);
      check(select.value === String(index) && nav.querySelector('[aria-current=page]')?.textContent === label &&
        pane.getAttribute('aria-label') === label && pane.children.length && document.activeElement === pane,
        `navigation or focus failed for tab ${index}`);
      fit();
    }

    await mount();
    const balance = open('Обновить баланс');
    const [amount, currency, time, note] = all(balance, 'input');
    check(amount.value === '' && time.type === 'datetime-local' && time.value, 'unexpected defaults');
    type(amount, '301.25');
    type(currency, 'rub');
    type(note, 'Проверка кошелька');
    await save(balance);
    const snapshot = saved().entries.at(-1);
    check(snapshot.kind === 'balance' && snapshot.amount === 301.25 && snapshot.currency === 'RUB' &&
      snapshot.title === 'Проверка кошелька' && snapshot.at === new Date(time.value).toISOString(), 'wrong snapshot');

    const checkin = open('Отметить состояние');
    const scores = all(checkin, 'input[type=number]');
    check(scores.length === 6 && scores.every(i => !i.value), 'ratings should start blank');
    type(scores[0], '0');
    type(scores[1], '11');
    const before = stored;
    click(checkin, 'Сохранить');
    await tick();
    check(stored === before && writes === 1 && checkin.querySelector('[role=alert]')?.textContent, 'accepted bad rating');
    type(scores[1], '10');
    await save(checkin);
    const {entries, history} = saved();
    const ratings = entries.slice(seed.entries.length + 1);
    check(ratings.length === 2 && ratings[0].title === 'Энергия' && ratings[0].score === 0 &&
      ratings[1].title === 'Сон' && ratings[1].score === 10 &&
      ratings.every((e, i) => history.slice(-2)[i].entry.id === e.id), 'incorrect check-in or history');

    const progress = open('Обновить прогресс');
    const page = progress.querySelector('input[type=number]');
    check(page.value === String(book.page), 'wrong book selected');
    type(page, '105');
    await save(progress);
    const updated = saved().entries.find(e => e.id === book.id);
    check(updated.page === 105 && updated.status === book.status && updated.sourceNote === book.sourceNote &&
      updated.progressAt === updated.at, 'incorrect book update');

    const pending = open('Отметить выполнение');
    const prior = stored;
    check(document.activeElement === button(pending, 'Отмена') && pending.textContent.includes(quest.title), 'unsafe default');
    click(pending, 'Отмена');
    await tick();
    check(!pending.isConnected && stored === prior && writes === 3, 'cancel changed saved data');
    report.push(`${width}px: balance, check-in + validation, reading progress, quest cancellation`);

    const thought = 'Попробовать новый оттенок на пленэре';
    const topic = graph?.nodes[0];
    let published;
    if (!base) {
      const priorWrites = writes;
      const modal = open('Записать мысль', stage.querySelector('header'));
      type(modal.querySelector('textarea'), thought);
      if (graph) {
        const choice = all(modal, 'label').find(l => l.textContent === topic?.label)?.querySelector('[type=checkbox]');
        check(visible(choice), 'missing graph topic');
        choice.click();
      }
      click(modal, 'Сохранить мысль');
      await tick();
      check(!modal.isConnected, modal.querySelector('[role=status]')?.textContent || 'thought modal still open');
      const data = saved();
      published = data.thoughts?.find(t => t.text === thought);
      check(writes >= priorWrites + 2 && draftAtCreate?.text === thought && published?.id === draftAtCreate.id,
        'expected a saved draft before file creation, followed by a published thought');
      check(!data.draft && data.thoughts.length === (seed.thoughts?.length ?? 0) + 1 &&
        created.size === 1 && created.get(published.path)?.includes(thought),
        'expected one published Inbox note and a cleared draft');
      if (graph) check(published.themes.length === 1 && published.themes[0].id === topic.id &&
        published.themes[0].note === topic.note && created.get(published.path).includes(`[[${topic.note}|`),
        'wrong saved topic or note link');
      check(notices.pop()?.includes('Мысль сохранена'), 'missing save confirmation');
      fit();
      report.push(`${width}px: thought draft, Inbox creation, publication${graph ? ' + theme link' : ''}`);
    }

    step('reload');
    const finalWrites = writes;
    await unmount();
    await mount();
    const latest = all(pane, '.lo-mini-needs strong').map(el => el.textContent);
    check(pane.querySelector('.lo-money')?.textContent === '301,25 ₽' &&
      pane.querySelector('.lo-reading')?.textContent.includes('105 из') &&
      pane.querySelector('.lo-next')?.textContent.includes(quest.title) &&
      latest[0] === '0/10' && latest[1] === '10/10', 'saved changes missing on reload');
    if (!base) check(pane.querySelector('.lo-thought-list')?.textContent.includes(thought), 'missing thought on reload');
    if (!mobile) {
      const items = all(stage, 'nav button');
      items[0].focus();
      items[0].dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowDown', bubbles:true, cancelable:true}));
      check(document.activeElement === items[1], 'keyboard navigation failed');
    }
    for (let i = 1; i < tabs.length; i++) {
      navigate(i);
      if (i === 8 && !base) {
        const list = pane.querySelector('.lo-thought-list');
        check(list?.textContent.includes(thought), 'thought missing from knowledge tab');
        follow(list, 'Открыть мысль', published.path);
        const search=pane.querySelector('.lo-library-tools input');
        type(search,'xyz-not-in-library');
        check(!list.children.length,'search ignored an unmatched query');
        type(search,'Telegram');
        check(list.textContent.includes('Указатель Telegram'),'missing source search result');
        fit();
        click(pane.querySelector('.lo-library-tools'),'Сбросить');
        check(list.textContent.includes(thought),'reset did not restore recent thoughts');
        if (graph) {
          const summary = all(pane, 'summary').find(s => s.textContent === 'Заметки тем');
          check(visible(summary), 'missing graph note list');
          summary.click();
          for (const node of graph.nodes) follow(summary.parentElement, node.label, node.note);
          fit();
        }
      }
      if (i === 9) {
        const card = all(pane, 'article').find(c => c.querySelector('h3')?.textContent === book.title);
        follow(card, 'Источник', book.sourceNote);
      }
      if (i === 10) {
        if (!graph) {
          check(pane.textContent.includes('Файл карты не найден'), 'missing graph fallback');
          continue;
        }
        const plot = pane.querySelector('.lo-map-plot');
        check(visible(plot) && !!visible(plot.querySelector('svg')) === !mobile &&
          all(plot, '.lo-map-node').length === graph.nodes.length &&
          all(plot, 'svg path').length === Math.min(55, graph.edges.length), 'wrong map overview');
        type(pane.querySelector('.lo-map-search'), topic.label);
        check(all(plot, 'button:enabled').length === 1, 'topic search did not narrow the map');
        click(plot, topic.label);
        const direct = graph.edges.filter(e => e.a === topic.id || e.b === topic.id);
        check(plot.querySelector('[aria-pressed=true]')?.textContent === topic.label &&
          all(plot, 'svg path').length === direct.length && all(pane, '.lo-map-note button').length === direct.length,
          'wrong map selection or direct links');
        check(pane.querySelector('.lo-map-thoughts')?.textContent.includes(thought), 'thought missing from its topic');
        follow(pane, 'Заметка темы', topic.note);
        fit();

        // A host lookup returning a different TFile must invalidate the map.
        const source = files.get(topic.note);
        files.set(topic.note, new TFile('Demo/Other.md'));
        click(stage.querySelector('header'), 'Обновить');
        await tick();
        check(!pane.querySelector('.lo-map-plot') && pane.textContent.includes('точному пути'),
          'accepted a mismatched source note or left a stale map');
        files.set(topic.note, source);
        click(stage.querySelector('header'), 'Обновить');
        await tick();
        check(visible(pane.querySelector('.lo-map-plot')), 'map did not recover after restoring the source');
        fit();
      }
    }
    navigate(0);
    check(!notices.length && writes === finalWrites, `unexpected save or notice: ${notices.join(', ')}`);
    if(!base) {
      step('morning filter');
      click(pane,'На сегодня: 1');
      check(pane.querySelector('select')?.value==='pending' && pane.textContent.includes(quest.title),'wrong pending filter');
      const confirm=open('Отметить выполнение');
      click(confirm,'Да, выполнено');
      await tick();
      check(saved().history.filter(h=>h.action==='complete' && h.entry.id===quest.id).length===1,
        'quest completion not uniquely recorded');
      navigate(0);
      check(button(pane,'На сегодня: 0') && button(pane,'Выполнено сегодня: 1'),'counters did not update');
      const editor=open('Записать мысль',stage.querySelector('header'));
      const retryText='Вторая мысль после сбоя';
      type(editor.querySelector('textarea'),retryText);
      await new Promise(resolve=>setTimeout(resolve,550));
      check(saved().draft?.text===retryText && created.size===1,'draft debounce did not save independently');
      failPublish=true;
      click(editor,'Сохранить мысль');
      await tick();
      const draft=saved().draft;
      check(editor.isConnected && editor.querySelector('textarea').readOnly &&
        editor.querySelector('.lo-save-status.lo-warn') && draft?.text===retryText && created.size===2 &&
        saved().thoughts.length===1,'failed publication lost draft or created a duplicate');
      failPublish=false;
      await unmount();await tick();await mount();
      const retry=open('Продолжить черновик',stage.querySelector('header'));
      check(retry.querySelector('textarea').value===retryText,'wrong recovered text');
      click(retry,'Сохранить мысль');await tick();
      check(!retry.isConnected && created.size===2 && saved().thoughts.length===2 &&
        saved().thoughts[1].id===draft.id && !saved().draft,'retry duplicated or lost the note');
      fit();
      report.push(`${width}px: morning counters, confirmed quest, debounce, failed final save + restart + exact retry`);


      const beforeWeight=stored, weightWrites=writes;
      navigate(3); await tick();
      check(pane.innerText.includes('Вес: 72,40 кг') && pane.innerText.includes('Цель: 82,00 кг'), 'canonical weight/target absent');
      click(pane,'Открыть журнал веса'); await tick();
      check(opened.at(-1)===canonicalWeight,'wrong weight source');
      navigate(8);await tick();
      check(pane.innerText.includes('Синтетический поиск') && pane.innerText.includes('1 сообщ.'),'live message or dedup failure');
      const search=pane.querySelector('.lo-sever-inbox input[type=search]');
      type(search,'не найдено');await tick();
      check(pane.innerText.includes('Сообщения не найдены'),'search not filtering');
      search.value='';search.dispatchEvent(new Event('input'));type(search,'Синтетический');await tick();
      check(pane.innerText.includes('Синтетический поиск'),'search result missing');
      click(pane,'Дневная заметка');await tick();
      check(opened.at(-1)===journalDay,'wrong journal note');
      check(writes===weightWrites&&stored===beforeWeight,'reader wrote plugin data');
      fit();
      report.push(`${width}px: canonical weight, source, real journal fixture, dedup, search, no data writes`);
      navigate(0);
      click(pane,'Вернуться к сегодняшнему дню');
      step('Today');
      follow(pane,'Входящие · журнал',ji);
      for(const [label,path] of readers)follow(pane,label,path);
      const field=name=>pane.querySelector(`.lo-day-form [name="${name}"]`);
      const facts=()=>all(pane,'.lo-day-facts strong').map(e=>e.textContent);
      const initial=facts();
      check(initial.length===4&&initial[1]==='Нет данных'&&initial[3]==='Неизвестно','invented day facts');
      const controls=all(pane,'.lo-day-grid :is(input,select,textarea)');
      check(controls.length===16&&controls.every(c=>c.labels.length===1&&c.labels[0].innerText.trim()&&
        c.tabIndex===0&&c.clientWidth>0&&c.getBoundingClientRect().right<=stage.getBoundingClientRect().right),
        'unlabelled or inaccessible day controls');
      const columns=width===360?1:2;
      check(getComputedStyle(pane.querySelector('.lo-day-grid')).gridTemplateColumns.split(' ').length===columns,
        'wrong day form layout');
      const result='Сдать макет',proof='Подтверждение в письме';
      type(field('result'),result);type(field('proof'),proof);
      type(field('sleep'),'0');type(field('reading'),'1441');
      for(const [key,value] of [['type','remote'],['stage','paid']]) {
        field(key).value=value;
        field(key).dispatchEvent(new Event('change',{bubbles:true}));
      }
      click(pane,'Сохранить день');await tick();
      check(!field('reading').checkValidity()&&stored===beforeWeight,'invalid minutes saved');
      type(field('reading'),'15');
      navigate(7);navigate(0);
      check(field('result').value===result&&field('stage').value==='paid'&&stored===beforeWeight,
        'navigation lost draft or saved without confirmation');
      failDay=true;
      click(pane,'Сохранить день');await tick();
      check(stored===beforeWeight&&field('proof').value===proof&&pane.innerText.includes('Не сохранено'),
        'save error lost edits');
      failDay=false;
      click(pane,'Сохранить день');await tick();
      const {dailyPlans,...untouched}=saved(), day=dailyPlans?.[quest.day];
      check(writes===weightWrites+1&&JSON.stringify(untouched)===beforeWeight&&day?.stage==='paid'&&
        day.type==='remote'&&day.reading===15&&day.sleep===0&&day.result===result&&day.proof===proof,
        'wrong plan or unrelated writes');
      await unmount();await mount(false);
      check(field('result').value===result&&facts()[0]===initial[0]&&facts()[1]==='0 ч'&&
        facts()[3]==='Оплачено'&&pane.querySelector('.lo-day-summary').innerText.includes(proof),
        'reload lost evidence or inferred income');
      type(field('next'),'Мой шаг');
      await view.plugin.commit(data=>{data.dailyPlans[quest.day].next='Другой шаг';});
      const concurrent=stored;
      click(pane,'Сохранить день');await tick();
      check(stored===concurrent&&field('next').value==='Мой шаг'&&pane.innerText.includes('Не сохранено'),
        'concurrent edit overwritten');
      click(pane,'Отменить правки');
      check(field('next').value==='Другой шаг'&&stored===concurrent,'reset did not reload current record');
      type(field('fact'),'Вчерашняя запись');
      const Clock=window.Date, tomorrow=new Clock();
      tomorrow.setDate(tomorrow.getDate()+1);
      try {
        window.Date=class extends Clock {
          constructor(...args){super(...(args.length?args:[+tomorrow]));}
          static now(){return +tomorrow;}
        };
        view.render();
        click(pane,'Сохранить день');await tick();
        check(stored===concurrent&&field('fact').value==='Вчерашняя запись'&&
          pane.innerText.includes('Не сохранено')&&pane.innerText.includes('День сменился'),
          'date rollover wrote or discarded pending edits');
        click(pane,'Отменить правки');
        check(!field('fact').value&&!field('result').value&&facts()[1]==='Нет данных'&&stored===concurrent,
          'new day not isolated');
        const history=pane.querySelector('.lo-day-history');history.open=true;
        check(history.innerText.includes('Сдать макет')&&history.innerText.includes('Оплачено')&&stored===concurrent,'previous-day history unavailable or altered data');
      } finally {window.Date=Clock;}
      await unmount();
      const financeSeed=saved();
      financeSeed.entries=financeSeed.entries.filter(e=>e.type!=='money');
      for(const [kind,currency,amount] of [
        ['income','USD',19],['income','EUR',27],['expense','USD',5],['planned','EUR',888]
      ])financeSeed.entries.push({type:'money',id:`day-${kind}-${currency}`,kind,currency,amount,
        lower:false,title:'Fixture',source:'Fixture',at:new Clock().toISOString()});
      stored=JSON.stringify(financeSeed);
      const untouchedFinance=stored;
      await mount(false);
      const receipts=pane.querySelector('.lo-day-facts > div').innerText;
      check(/19.*USD/.test(facts()[0])&&/27.*EUR/.test(facts()[0])&&!receipts.includes('888')&&
        /Расходы: 5.*USD/.test(receipts)&&stored===untouchedFinance,'wrong daily currency facts');
      fit();
      report.push(`${width}px: Today, readers, explicit save, retry, reload, zero, paid isolation, conflict`);
    }
    await unmount();
    report.push(`${width}px: reload, ${tabs.length} tabs, book source, no horizontal overflow` +
      (base ? '' : graph ? `, life map, ${graph.nodes.length} topic sources + path mismatch` : ', map fallback (no demo-graph.json)'));
  }
}

function page(base) {
  const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
  const inline = value => JSON.stringify(value).replace(/</g, '\\u003c');
  const demo = JSON.parse(read('demo-data.json'));
  const graph = fs.existsSync(path.join(__dirname, 'demo-graph.json')) ? read('demo-graph.json') : null;
  const code = read('main.js'), css = read('styles.css');
  if (/<\/script\b/i.test(code) || /<\/style\b/i.test(css)) throw Error('Unsafe inline source');
  const nonce = randomBytes(16).toString('base64');
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'">
<style nonce="${nonce}">
body { margin:0 }
#stage { position:relative }
#stage > [role=dialog] { position:absolute; inset:0; margin:auto; width:min(540px, 95%); height:fit-content; max-height:95% }
#results { display:none }
${css}
</style></head><body><div id="stage"></div><pre id="results"></pre>
<script nonce="${nonce}">
const passed = [], errors = [];
function result(error) {
  if (error) errors.push(String(error.message || error));
  document.querySelector('#results').textContent = encodeURIComponent(JSON.stringify({passed,errors}));
}
addEventListener('error', e => result(e.message || 'window error'));
addEventListener('unhandledrejection', e => result(e.reason || 'unhandled rejection'));
addEventListener('securitypolicyviolation', e => result('CSP: ' + e.violatedDirective));
(${exercise})(function(require,module) {
${code}
}, ${inline(demo)}, ${inline(graph)}, ${base}, passed).then(() => result(), result);
</script></body></html>`;
}

function installedBrowser() {
  if (process.platform !== 'win32') return;
  for (const app of ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']) {
    for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]) {
      if (root && fs.existsSync(path.join(root, app))) return path.join(root, app);
    }
  }
}

function run() {
  const browser = installedBrowser();
  if (!browser) {
    console.log('SKIP: Chrome/Edge not found in standard Windows installation locations. Browser tests did not run.');
    return;
  }
  const base = process.argv.includes('--base');
  const html = page(base);
  const dir = fs.mkdtempSync(path.join(__dirname, '.browser-test-'));
  try {
    const input = path.join(dir, 'test.html');
    fs.writeFileSync(input, html);
    const child = spawnSync(browser, [
      '--headless=new', '--dump-dom', '--virtual-time-budget=6500', '--window-size=1360,980',
      `--user-data-dir=${path.join(dir, 'profile')}`, `--disk-cache-dir=${path.join(dir, 'cache')}`,
      `--crash-dumps-dir=${dir}`, '--disable-breakpad', '--disable-crash-reporter',
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-default-apps',
      '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server',
      '--disable-component-update', '--disable-sync', '--disable-domain-reliability', '--no-pings',
      '--disable-features=MediaRouter,OptimizationHints,AutofillServerCommunication,Translate',
      pathToFileURL(input).href
    ], {
      cwd:dir, windowsHide:true, timeout:45000, encoding:'utf8', maxBuffer:4*1024*1024,
      env:{SystemRoot:process.env.SystemRoot, WINDIR:process.env.WINDIR,
        TEMP:dir, TMP:dir, HOME:dir, USERPROFILE:dir, LOCALAPPDATA:dir, APPDATA:dir}
    });
    if (child.error) throw child.error;
    const match = child.stdout.match(/<pre id="results">([^<]+)<\/pre>/);
    if (child.status !== 0 || !match) throw Error(`Browser exited ${child.status}, no usable result. ${child.stderr.slice(-800)}`);
    const {passed, errors} = JSON.parse(decodeURIComponent(match[1]));
    console.log(`${path.basename(browser)} · ${base ? 'base suite only (2.2 excluded)' : 'full suite'}`);
    for (const item of passed) console.log('PASS', item);
    if (errors.length || passed.length !== (base ? 4 : 12)) throw Error(errors.join('\n') || 'Incomplete browser suite');
  } finally {
    fs.rmSync(dir, {recursive:true, force:true, maxRetries:10, retryDelay:100});
  }
}

try { run(); }
catch (error) { console.error('FAIL', error.message); process.exitCode = 1; }
