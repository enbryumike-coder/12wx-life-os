'use strict';
const {Plugin, ItemView, Modal, Notice, TFile, SecretComponent} = require('obsidian');
const VIEW = 'life-os-12weeks';
const TABS = ['Сегодня','Финансы','Связи','Состояние','Навыки','Цели','Квесты','Дневник','Знания','Книги','Карта жизни'];
TABS.push('Agents');
const NAV_GROUPS = [['Мой день',[0,6,3,7,11]],['Ресурсы',[1,2]],['Развитие',[5,4,9,10,8]]];
const KINDS = {
  balance:'Снимок баланса', income:'Получено', expense:'Потрачено',
  planned:'План поступлений', receivable:'Мне должны', obligation:'Обязательства', debt:'Мой долг'
};
const TYPES = {money:'Финансы',contact:'Связь',need:'Состояние',skill:'Навык',goal:'Цель',quest:'Квест',journal:'Дневник',book:'Книга'};
const NEEDS = ['Энергия','Сон','Движение','Отдых','Питание','Общение'];
const DEFAULT_NAME='Моя жизнь';
const PLAN_KINDS=['planned','receivable','obligation','debt'];
const now = () => new Date().toISOString();
function localTime(date = new Date()) {
  return new Date(+date - date.getTimezoneOffset()*60000).toISOString().slice(0,19);
}
const today = () => localTime().slice(0,10);
const stamp = value => new Date(value).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
const stale = (value, clock=Date.now()) => clock - new Date(value).getTime() > 86400000;
const freshness = value => value!=null ? `${stamp(value)}${stale(value)?' · старше 24 ч':''}` : 'Дата неизвестна';
function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
}
const textOK = v => typeof v==='string' && v.length<=4000;
const filled = v => textOK(v) && !!v.trim();
const instant = v => filled(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v;
const scoreOK = (v,min=0) => Number.isInteger(v) && v>=min && v<=10;
const quantity = v => Number.isFinite(v) && v>=0 && v<=1e12;
const BOOK_STATUS={want:'Хочу прочитать',reading:'В процессе',finished:'Прочитано',unknown:'Статус неизвестен'};
const validPercent=v=>Number.isFinite(v) && v>=0 && v<=100;
const validDay=v=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && instant(v+'T00:00:00.000Z');
const optionalBookDay=v=>v==null || validDay(v);
function validBook(e) {
  return filled(e?.author) && typeof e.status==='string' && Object.hasOwn(BOOK_STATUS,e.status) &&
    (e.currentReading===undefined || typeof e.currentReading==='boolean') &&
    (e.progressAt===undefined || instant(e.progressAt)) &&
    (e.percent==null || validPercent(e.percent)) && (e.bookNote===undefined || safePath(e.bookNote)) &&
    optionalBookDay(e.sourceDate) && optionalBookDay(e.finishedDate) &&
    (e.page===null || (Number.isSafeInteger(e.page) && e.page>=0)) &&
    (e.pages===null || (Number.isSafeInteger(e.pages) && e.pages>0)) &&
    (e.page===null || e.pages===null || e.page<=e.pages) &&
    (e.rating===null || scoreOK(e.rating,1)) && textOK(e.notes);
}
function bookProgress(e) {
  if(e?.page!=null && e.pages!=null)
    return Number.isSafeInteger(e.page) && Number.isSafeInteger(e.pages) &&
      e.page>=0 && e.pages>0 && e.page<=e.pages ? e.page/e.pages : null;
  return validPercent(e?.percent)?e.percent/100:null;
}
function bookProgressText(e) {
  if(e.page!=null && e.pages!=null)
    return `${e.page} из ${e.pages} стр. · ${Math.floor(bookProgress(e)*100)}%`;
  const parts=[];
  if(validPercent(e.percent))parts.push(`${e.percent.toLocaleString('ru-RU',{maximumSignificantDigits:17})}%`);
  if(e.page!=null)parts.push(`Страница ${e.page}`);
  if(e.pages!=null)parts.push(`Всего страниц: ${e.pages}`);
  return parts.join(' · ')||'Прогресс не указан';
}
function selectBooks(entries,query='',status='',sort='recent') {
  const key=query.trim().toLocaleLowerCase('ru');
  const books=entries.filter(e=>e.type==='book' && (status==='' || e.status===status) &&
    (!key || [e.title,e.author,e.notes].some(text=>text.toLocaleLowerCase('ru').includes(key))));
  const compare=new Intl.Collator('ru',{numeric:true,sensitivity:'base'}).compare;
  return books.sort((a,b)=>{
    let order=0;
    if(sort==='author') order=compare(a.author,b.author);
    else if(sort==='rating') order=(b.rating??-1)-(a.rating??-1);
    else if(sort==='progress') order=(bookProgress(b)??-1)-(bookProgress(a)??-1);
    else if(sort!=='title') order=byDate(a,b);
    return order || compare(a.title,b.title) || compare(a.author,b.author);
  });
}
function bookEditor(p,e) {
  const author=field(p,'Автор',e.author);
  button(p,'Автор неизвестен',()=>{author.value='Автор неизвестен';});
  const status=field(p,'Статус',e.status??'','',{'':'Выберите статус',...BOOK_STATUS});
  const current=check(p,'Читаю сейчас · показывать как текущую книгу',e.currentReading===true);
  status.onchange=()=>{current.disabled=status.value!=='reading';};
  status.onchange();
  author.required=status.required=true;
  const page=field(p,'Текущая страница · от 0 или пусто',e.page,'number');
  const pages=field(p,'Всего страниц · от 1 или пусто',e.pages,'number');
  button(p,'Очистить прогресс',()=>{
    page.value=pages.value='';
    page.focus();
  });
  const rating=field(p,'Моя оценка · 1–10 или пусто',e.rating,'number');
  const percent=field(p,'Прочитано · 0–100% или пусто',e.percent,'number');
  percent.min='0';percent.max='100';percent.step='any';percent.inputMode='decimal';
  hint(p,'Если обе страницы указаны, прогресс считается по ним. «Очистить прогресс» убирает только страницы.');
  button(p,'Очистить процент',()=>{percent.value='';percent.focus();});
  const sourceDate=field(p,'Дата источника · если известна',e.sourceDate,'date');
  const finishedDate=field(p,'Дата завершения · если известна',e.finishedDate,'date');
  const bookNote=field(p,'Документ книги · путь от корня, необязательно',e.bookNote);
  bookNote.placeholder='Книги/Документ.md';
  const notes=field(p,'Заметки',e.notes,'textarea');
  page.min='0'; pages.min=rating.min='1'; rating.max='10';
  for(const input of [page,pages,rating]) {
    input.step='1';
    input.inputMode='numeric';
  }
  const integer=input=>{
    if(input.validity?.badInput) return NaN;
    if(input.value==='') return null;
    return /^\d+$/.test(input.value)?num(input):NaN;
  };
  return ()=>{
    const item={author:author.value.trim(),status:status.value,page:integer(page),
      pages:integer(pages),rating:integer(rating),notes:notes.value};
    if(current.checked || e.currentReading!==undefined)item.currentReading=!current.disabled && current.checked;
    if(percent.validity?.badInput || (percent.value!=='' && !validPercent(num(percent))))
      throw Error('Процент должен быть от 0 до 100');
    if(percent.value!=='' || e.percent!==undefined)item.percent=percent.value===''?null:num(percent);
    if(sourceDate.value || e.sourceDate!==undefined)item.sourceDate=sourceDate.value||null;
    if(finishedDate.value || e.finishedDate!==undefined)item.finishedDate=finishedDate.value||null;
    if(!optionalBookDay(item.sourceDate)||!optionalBookDay(item.finishedDate))
      throw Error('Проверьте даты книги');
    if(bookNote.value.trim()) {
      item.bookNote=bookNote.value.trim();
      if(!safePath(item.bookNote))throw Error('Укажите безопасный путь к документу книги .md');
    }
    if(!filled(item.author)) throw Error('Укажите автора');
    if(!Object.hasOwn(BOOK_STATUS,item.status)) throw Error('Выберите статус');
    if(item.rating!==null && !scoreOK(item.rating,1)) throw Error('Оценка — целое число от 1 до 10 или пустое поле');
    if(!textOK(item.notes)) throw Error('Заметки не должны превышать 4000 символов');
    if(item.page!==null && item.pages!==null && item.page>item.pages)
      throw Error('Текущая страница не может превышать общее число страниц');
    if(!validBook(item)) throw Error('Укажите целые числа: текущая страница от 0, всего страниц от 1. Неизвестные значения оставьте пустыми.');
    if(e.id && ['page','pages','percent'].some(k=>(item[k]??null)!==(e[k]??null)))item.progressAt=now();
    return item;
  };
}

function validEntry(e) {
  if (!e || !filled(e.id) || !filled(e.title) || !filled(e.source) || !instant(e.at)) return false;
  if (e.sourceNote!==undefined && !safePath(e.sourceNote)) return false;
  switch(e.type) {
    case 'book': return validBook(e);
    case 'money': return Object.hasOwn(KINDS,e.kind) && typeof e.kind==='string' &&
      typeof e.currency==='string' && /^[A-Z]{3}$/.test(e.currency) &&
      quantity(e.amount) && (e.kind==='balance' || e.amount>0) &&
      Math.round(e.amount*100)/100===e.amount &&
      (e.lower===false || (e.lower===true && e.kind==='debt'));
    case 'contact': return filled(e.key) && (e.score===null || scoreOK(e.score,1)) &&
      textOK(e.note) && typeof e.favorite==='boolean' && typeof e.hidden==='boolean';
    case 'need': return scoreOK(e.score);
    case 'skill': return (e.score===null || scoreOK(e.score)) && typeof e.verified==='boolean' &&
      (!e.verified || e.source.trim()!=='Вручную' || !!e.sourceNote);
    case 'goal': return quantity(e.current) && quantity(e.target) && e.target>0 &&
      Array.isArray(e.steps) && e.steps.length<=200 && e.steps.every(s=>s && filled(s.title) && typeof s.done==='boolean');
    case 'quest': return filled(e.day) && /^\d{4}-\d{2}-\d{2}$/.test(e.day) &&
      instant(e.day+'T00:00:00.000Z') && (e.completed===null || instant(e.completed));
    case 'journal': return true;
    default: return false;
  }
}
const dailyHours=v=>Number.isFinite(v) && v>=0 && v<=24;
const dailyFields={
  type:v=>['field','remote','light','rest'].includes(v),
  stage:v=>['planned','delivered','accepted','paid'].includes(v),
  result:filled,proof:filled,next:filled,meetings:filled,sleep:dailyHours,hours:dailyHours,
  recovery:filled,reading:v=>Number.isInteger(v) && v>=0 && v<=1440,
  fact:filled,interpretation:filled,alternative:filled,control:filled,personal:filled,circle:filled
};
function dailyObject(value) {
  return value!==null && typeof value==='object' &&
    (Object.getPrototypeOf(value)===Object.prototype || Object.getPrototypeOf(value)===null);
}
function dailyPlanRecord(input,omitEmpty=false) {
  if(!dailyObject(input))throw Error('Неверная структура плана дня.');
  const record={};
  for(const [key,value] of Object.entries(input)) {
    if(!Object.hasOwn(dailyFields,key))throw Error('Неизвестное поле плана дня.');
    if(omitEmpty && (value==null || (typeof value==='string' && !value.trim())))continue;
    if(!dailyFields[key](value)) {
      if(key==='sleep' || key==='hours')throw Error('Сон и время от двери до двери — от 0 до 24 часов.');
      if(key==='reading')throw Error('Чтение — целое число от 0 до 1440 минут.');
      if(key==='type' || key==='stage')throw Error('Проверьте тип дня и этап работы.');
      throw Error('Текст в каждом поле плана дня — от 1 до 4000 символов.');
    }
    record[key]=value;
  }
  if(Object.keys(record).length)return record;
  if(!omitEmpty)throw Error('Пустой план дня.');
}
function dailyPlanChange(date,baseline,record) {
  // All fields are scalar. Freeze the caller's inputs in time while the store queue drains.
  const snapshot=value=>dailyObject(value)?{...value}:value;
  const before=snapshot(baseline),input=snapshot(record);
  return data=>{
    if(date!==today())throw Error('Дата изменилась. Откройте план сегодняшнего дня заново.');
    const current=data.dailyPlans?.[date];
    const unchanged=before===undefined ? current===undefined :
      dailyObject(before) && dailyObject(current) && Object.keys(before).length===Object.keys(current).length &&
      Object.keys(before).every(key=>Object.hasOwn(current,key) && current[key]===before[key]);
    if(!unchanged)throw Error('План дня изменился. Откройте его заново.');
    const next=dailyPlanRecord(input,true);
    if(next) (data.dailyPlans??={})[date]=next;
    else if(current!==undefined) {
      delete data.dailyPlans[date];
      if(!Object.keys(data.dailyPlans).length)delete data.dailyPlans;
    }
  };
}
function validate(data) {
  const ids = new Set(), keys = new Set();
  if (data?.version!==1 || !Array.isArray(data.entries) || !Array.isArray(data.history))
    throw Error('Неверная структура data.json');
  validateCapture(data);
  if(Object.hasOwn(data,'dailyPlans')) {
    if(!dailyObject(data.dailyPlans))throw Error('Неверная структура планов по дням.');
    for(const [date,record] of Object.entries(data.dailyPlans)) {
      if(!validDay(date))throw Error('Проверьте дату плана дня.');
      dailyPlanRecord(record);
    }
  }
  if(data.profile!==undefined) {
    const name=data.profile?.name;
    if(!filled(name) || name.length>80 || /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(name))
      throw Error('Введите имя в одну строку, от 1 до 80 символов');
  }
  for (const e of data.entries) {
    if (!validEntry(e) || ids.has(e.id) || (e.type==='contact' && keys.has(e.key)))
      throw Error('Проверьте поля записи, даты и диапазоны значений');
    ids.add(e.id);
    if(e.type==='contact') keys.add(e.key);
  }
  for (const h of data.history) {
    if (!instant(h?.at) || !validEntry(h.entry) || !['add','edit','delete','complete'].includes(h.action))
      throw Error('Неверная история');
  }
}
function update(data, previous, next, action) {
  const index = previous ? data.entries.findIndex(e=>e.id===previous.id) : -1;
  if (previous && JSON.stringify(previous)!==JSON.stringify(data.entries[index]))
    throw Error('Запись изменилась. Откройте её заново.');
  if (!next) data.entries.splice(index,1);
  else if (previous) data.entries[index]=next;
  else data.entries.push(next);
  const item = next || previous;
  if (['quest','need'].includes(item.type)) {
    if(previous && !data.history.some(h=>h.entry.id===previous.id))
      data.history.push({entry:previous,at:previous.at,action:'add'});
    data.history.push({entry:item,at:now(),action:action || (!next?'delete':previous?'edit':'add')});
  }
}
function completedQuest(e) {
  return e.type==='quest' && instant(e.completed) && Date.parse(e.completed)<=Date.now();
}
const PERIODS={pending:'На сегодня',done:'Выполнено сегодня',late:'Просрочено',soon:'Следующие 7 дней'};
function morning(entries,day=today()) {
  const start=Date.parse(day+'T00:00:00Z');
  const end=new Date(start+7*86400000).toISOString().slice(0,10);
  const groups={pending:[],done:[],late:[],soon:[]};
  for(const e of entries) {
    if(e.type!=='quest')continue;
    if(completedQuest(e)) {
      if(localTime(new Date(e.completed)).slice(0,10)===day)groups.done.push(e);
    } else if(e.day===day)groups.pending.push(e);
    else if(e.day<day)groups.late.push(e);
    else if(e.day<=end)groups.soon.push(e);
  }
  groups.soon.sort((a,b)=>a.day.localeCompare(b.day));
  groups.late.sort((a,b)=>a.day.localeCompare(b.day));
  return groups;
}
function morningContacts(contacts,ratings) {
  const own=new Map(ratings.map(e=>[e.key,e]));
  const recent=contacts.filter(c=>!own.get(c.chat_key)?.hidden && Number.isFinite(Date.parse(c.last)) && Date.parse(c.last)<=Date.now())
    .sort((a,b)=>Date.parse(b.last)-Date.parse(a.last)||a.name.localeCompare(b.name,'ru')).slice(0,3);
  const byKey=new Map(contacts.map(c=>[c.chat_key,c]));
  const seen=new Set(recent.map(c=>c.chat_key));
  const favorites=ratings.filter(e=>e.favorite && !e.hidden && !seen.has(e.key))
    .map(e=>byKey.get(e.key)||{name:e.title,chat_key:e.key});
  return [...recent,...favorites].map(c=>({contact:c,manual:own.get(c.chat_key),recent:seen.has(c.chat_key)}));
}
function complete(data,id) {
  const e=data.entries.find(x=>x.type==='quest' && x.id===id);
  if(e && !completedQuest(e)) update(data,e,{...e,completed:now()},'complete');
}
function xp(data) {
  return 10*new Set([...data.entries,...data.history.map(h=>h.entry)]
    .filter(completedQuest).map(e=>e.id)).size;
}
function character(data) {
  const name=data.profile?.name.trim()||DEFAULT_NAME;
  const initials=name.split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase('ru');
  const points=xp(data);
  return {name,initials,points,level:1+Math.floor(points/100),progress:(points%100)/100};
}
function finances(entries) {
  const totals=new Map();
  for (const e of entries) {
    if(e.type!=='money') continue;
    if(!totals.has(e.currency)) totals.set(e.currency,{
      balance:null,previous:null,income:0,expense:0,debt:0,planned:0,receivable:0,obligation:0,
      lower:false,net:0,confirmed:false,lastActual:null
    });
    const t=totals.get(e.currency);
    if(e.kind==='balance') {
      if(!t.balance || e.at>=t.balance.at) {
        t.previous=t.balance;
        t.balance=e;
      } else if(!t.previous || e.at>=t.previous.at) t.previous=e;
    } else if(PLAN_KINDS.includes(e.kind)) {
      t[e.kind]+=Math.round(e.amount*100);
      if(e.kind==='debt') t.lower ||= e.lower;
    } else if(['income','expense'].includes(e.kind)) {
      if(!t.lastActual || e.at>t.lastActual) t.lastActual=e.at;
      t[e.kind]+=Math.round(e.amount*100); t.confirmed=true;
    }
  }
  for(const t of totals.values()) {
    t.net=(t.income-t.expense)/100;
    t.target=(t.debt+t.obligation)/100;
    for(const k of ['income','expense',...PLAN_KINDS]) t[k]/=100;
  }
  return totals;
}
function dailyFacts(data,date) {
  const clock=Date.now();
  const totals=finances(data.entries.filter(e=>{
    if(e.type!=='money' || (e.kind!=='income' && e.kind!=='expense'))return false;
    const time=new Date(e.at);
    return +time<=clock && localTime(time).slice(0,10)===date;
  }));
  const format=kind=>[...totals].filter(([,t])=>t[kind]>0)
    .map(([currency,t])=>cash(t[kind],currency)).join(' · ')||null;
  return {received:format('income'),spent:format('expense')};
}
function goalRatio(e) {
  return e.steps.length ? e.steps.filter(s=>s.done).length/e.steps.length : Math.min(1,e.current/e.target);
}
function activity(c,clock=Date.now()) {
  const time=Date.parse(c.last);
  if(!Number.isFinite(time) || time>clock || !Number.isSafeInteger(c.count) || c.count<0) return null;
  return Math.round(50*(Math.max(0,1-(clock-time)/8640000000)+Math.min(1,c.count/500)))/10;
}

// Local report readers and storage

const LINKS = [
  ["Начало", "00 Dashboard/Начало.md"],
  ["Навигатор по графу мыслей", "07 Thought Graph/Срез/Навигатор.md"],
  ["Интеллектуальный атлас", "08 Intellectual Atlas/00 Атлас.md"],
  ["Хронология контактов", "09 Contacts/Current contact chronology/Index.md"],
  ["Заказы и заявки", "10 Work and Web/Orders and leads/Index.md"],
  ["Поиск по источникам", "07 Thought Graph/Cross-source search/Index.md"],
  ["Указатель Telegram", "11 Telegram/Index.md"],
  ["Итог официальной выгрузки", "11 Telegram/Итог официальной выгрузки.md"],
  ["Цели и решения · Лучший Я 2027", "05 Decisions/Лучший Я 2027.md"],
  ["Финансовая стратегия и касса", "05 Decisions/Финансовая стратегия и касса.md"],
  ["Профессиональный профиль", "05 Decisions/Профессиональный профиль.md"],
  ["Тело, ресурс и независимость", "05 Decisions/Тело ресурс и независимость.md"],
  ["Стратегия выхода на международный рынок", "05 Decisions/Стратегия выхода на международный рынок.md"],
  ["Хронология 2026", "06 Timeline/Хронология 2026.md"]
];

function safeRelativePath(path) {
  if (typeof path !== "string" || path.length > 1024) return false;
  if (/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\\:<>*?"|#]|%[0-9a-f]{2}/i.test(path)) return false;
  return path.split("/").every(part =>
    part.length > 0 && part.length <= 255 && part === part.trim() &&
    !part.startsWith(".") && !part.endsWith(".") &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)
  );
}

function safePath(path) {
  return safeRelativePath(path) && /\.md$/i.test(path);
}

// Contact exports omit only the Markdown suffix. Other dots belong to the name.
function contactNotePath(raw) {
  if (!safeRelativePath(raw)) return "";
  const path = /\.md$/i.test(raw) ? raw : raw + ".md";
  return safePath(path) ? path : "";
}

function noteFile(vault, path) {
  if (!safePath(path)) return null;
  try {
    const file = vault.getAbstractFileByPath(path);
    return file instanceof TFile && file.path === path ? file : null;
  } catch {
    return null;
  }
}

// Keep embedded line breaks and empty fields, including the last one before EOF.
function parseCSV(text) {
  if (typeof text !== "string" || text.length > 8 * 1024 * 1024 || text.includes("\0")) {
    throw new Error("Недопустимый текст CSV");
  }
  const rows = [];
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let cells = 0;
  while (i < text.length) {
    if (rows.length >= 50001) throw new Error("Слишком много строк CSV");
    const row = [];
    for (;;) {
      if (row.length >= 64 || ++cells > 500000) throw new Error("Слишком много полей CSV");
      const quoted = text[i] === '"';
      if (quoted) i++;
      const start = i;
      if (quoted) {
        for (;;) {
          i = text.indexOf('"', i);
          if (i < 0) throw new Error("Незакрытая кавычка CSV");
          if (text[i + 1] !== '"') break;
          i += 2;
        }
      } else {
        while (i < text.length && text[i] !== "," && text[i] !== "\r" && text[i] !== "\n") {
          if (text[i] === '"') throw new Error("Лишняя кавычка CSV");
          i++;
        }
      }
      if (i - start > 65536) throw new Error("Слишком длинное поле CSV");
      const field = text.slice(start, i);
      row.push(quoted ? field.replace(/""/g, '"') : field);
      if (quoted) {
        i++;
        while (text[i] === " " || text[i] === "\t") i++;
      }
      if (text[i] !== ",") break;
      i++;
    }
    if (i < text.length && text[i] !== "\r" && text[i] !== "\n") {
      throw new Error("Лишний текст после кавычки CSV");
    }
    rows.push(row);
    if (text[i] === "\r") i++;
    if (text[i] === "\n") i++;
  }
  return rows;
}

async function loadReports(vault) {
  const MiB = 1024 * 1024;
  // Only these literal paths reach the adapter. The default JSON field type is a count.
  const sources = [
    ["Хронология контактов", "09 Contacts/Current contact chronology/contacts.csv", 2 * MiB, "contacts"],
    ["Сигналы переписки", "09 Contacts/Current contact chronology/Signals/report.json", MiB / 2, [
      ["personal_chats", "Личные чаты"],
      ["records", "Записи"],
      ["marker_matches", "Совпадения маркеров"],
      ["partial_export", "Частичная выгрузка", "flag"]
    ]],
    ["Заказы и заявки", "10 Work and Web/Orders and leads/References.csv", 8 * MiB, "platforms"],
    ["Поиск по источникам", "07 Thought Graph/Cross-source search/search_report.json", MiB / 2, [
      ["generated", "Отчёт сформирован", "date"],
      ["rows", "Строк в индексе"],
      ["sources", "Источники", "summary"],
      ["word_forms", "Словоформы", "summary"],
      ["integrity", "Целостность индекса", "integrity"],
      ["test_matches", "Тестовые совпадения", "summary"],
      ["limit", "Ограничение поиска", "limit"]
    ]],
    ["Связи Telegram", "07 Thought Graph/Telegram bridges/report.json", MiB / 2, [
      ["as_of", "Данные на", "date"],
      ["telegram_indexed", "Проиндексировано записей Telegram"],
      ["telegram_owner_metadata", "Метаданные автора"],
      ["eligible_text", "Текстовые записи для анализа"],
      ["eligible_voice_unverified", "Голосовые фрагменты без проверки"],
      ["strict_dated_nodes_eligible", "Узлы с точной датой"],
      ["lexical_candidate_edges", "Возможные связи по лексике"],
      ["matched_telegram_nodes", "Сопоставленные узлы Telegram"],
      ["months", "Месяцы", "summary"],
      ["endpoint_errors", "Ошибки конечных узлов", "summary"],
      ["threshold", "Порог совпадения", "decimal"],
      ["minimum_shared_wordforms", "Минимум общих словоформ"],
      ["limitation", "Ограничение анализа", "text"]
    ]],
    ["Активность автора в Telegram", "07 Thought Graph/Telegram owner days/report.json", MiB / 2, [
      ["dated_owner_records", "Записи автора с датой"],
      ["active_days", "Дни с записями"],
      ["months", "Месяцы", "summary"],
      ["partial_export", "Частичная выгрузка", "flag"]
    ]]
  ];
  const reports = [];
  let contacts = [];
  const format = new Intl.NumberFormat("ru-RU", { maximumSignificantDigits: 17 }).format;
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const short = (s, max) => typeof s === "string" && s.length > 0 && s.length <= max && !/[\x00-\x1f\x7f]/.test(s);
  function date(s) {
    if (!short(s, 64) || !/^\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z| UTC|[+-]\d\d:?\d\d)?)?$/.test(s)) return "";
    // Check the calendar day separately: Date.parse can roll February 30 into March.
    const day = s.slice(0, 10);
    const stamp = Date.parse(day);
    if (!Number.isFinite(stamp) || !new Date(stamp).toISOString().startsWith(day)) return "";
    return Number.isFinite(Date.parse(s.replace(" UTC", "Z").replace(" ", "T"))) ? s : "";
  }

  function display(value, kind) {
    if (kind === "date") return date(value);
    if (kind === "flag" || (kind === "integrity" && typeof value === "boolean")) {
      return typeof value === "boolean" ? (value ? "Да" : "Нет") : "";
    }
    if (kind === "text" || kind === "integrity" || (kind === "limit" && typeof value === "string")) {
      if (typeof value !== "string") return "";
      const text = value.replace(/\s+/g, " ").trim();
      return short(text, kind === "integrity" ? 80 : 512) ? text : "";
    }
    // Some exports group these metrics. Never expose keys, search queries or examples.
    if (kind === "summary" && value !== null && typeof value === "object") {
      return Array.isArray(value) ? `Элементов: ${format(value.length)}` : `Групп: ${format(Object.keys(value).length)}`;
    }
    if (kind === "decimal") return Number.isFinite(value) && value >= 0 ? format(value) : "";
    return count(value) ? format(value) : "";
  }

  function jsonItems(report, fields, raw) {
    const data = JSON.parse(raw.replace(/^\uFEFF/, ""));
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      report.status = "Ожидался объект JSON";
      return;
    }
    let invalid = 0;
    for (const [key, label, kind] of fields) {
      if (!Object.prototype.hasOwnProperty.call(data, key) || data[key] === null) continue;
      const value = display(data[key], kind);
      if (value) report.items.push([label, value]);
      else invalid++;
    }
    if (invalid) report.status = `Некорректных показателей: ${invalid}`;
    else if (!report.items.length) report.status = "Нет известных показателей";
  }

  function csvItems(report, kind, raw) {
    const rows = parseCSV(raw).filter(row => row.length !== 1 || row[0].trim());
    const header = (rows[0] || []).map(s => s.trim());
    const people = kind === "contacts";
    const required = people
      ? ["name", "chat_key", "count", "outgoing", "incoming", "unknown", "first", "last", "note", "person_note"]
      : ["platform"];
    if (new Set(header).size !== header.length || !required.every(key => header.includes(key))) {
      report.status = "Неверные заголовки CSV";
      return;
    }
    if (people && rows.length > 10001) {
      report.status = "Более 10 000 строк контактов";
      return;
    }
    const index = new Map(header.map((key, i) => [key, i]));
    const keys = new Set();
    const list = [];
    const platforms = new Map();
    let skipped = 0;
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (row.length !== header.length) { skipped++; continue; }
      const get = key => row[index.get(key)].trim();
      if (!people) {
        const platform = get("platform");
        if (!short(platform, 80) || platform.includes("://")) { skipped++; continue; }
        platforms.set(platform, (platforms.get(platform) || 0) + 1);
        if (platforms.size > 128) {
          report.status = "Более 128 площадок";
          return;
        }
        continue;
      }
      const name = get("name").replace(/\s+/g, " ");
      const chat_key = get("chat_key");
      const numbers = ["count", "outgoing", "incoming", "unknown"].map(key => {
        const n = get(key);
        return /^\d+$/.test(n) ? Number(n) : NaN;
      });
      if (!short(name, 256) || !short(chat_key, 256) || keys.has(chat_key) ||
          ["__proto__", "constructor", "prototype"].includes(chat_key) || !numbers.every(count)) {
        skipped++;
        continue;
      }
      keys.add(chat_key);
      const note = get("note");
      const person_note = get("person_note");
      list.push({
        name, chat_key, count: numbers[0], outgoing: numbers[1], incoming: numbers[2], unknown: numbers[3],
        first: date(get("first")), last: date(get("last")),
        note: contactNotePath(note), person_note: contactNotePath(person_note)
      });
    }
    if (people) {
      contacts = list;
      report.items.push(["Контакты", format(list.length)]);
    } else {
      report.items.push(["Ссылки в каталоге", format(rows.length - 1 - skipped)]);
      for (const [platform, n] of [...platforms].sort((a, b) => b[1] - a[1])) {
        report.items.push([`Площадка: ${platform}`, format(n)]);
      }
    }
    if (skipped) report.status = `Пропущено некорректных или повторных строк: ${format(skipped)}`;
  }

  // Read sequentially to limit peak memory. Never put raw adapter/parse errors into the UI.
  for (const [title, path, limit, schema] of sources) {
    const report = { title, path, status: "ok", mtime: null, size: null, items: [] };
    reports.push(report);
    let failure = "Не удалось проверить файл";
    try {
      const stat = await vault.adapter.stat(path);
      if (!stat) { report.status = "Файл не найден"; continue; }
      if (stat.type !== undefined && stat.type !== "file") { report.status = "Ожидался файл"; continue; }
      if (Number.isFinite(stat.mtime) && stat.mtime >= 0 && stat.mtime <= 8640000000000000) {
        report.mtime = Math.trunc(stat.mtime);
      }
      if (!count(stat.size)) { report.status = "Размер файла неизвестен"; continue; }
      report.size = stat.size;
      const oversized = `Файл превышает лимит ${format(limit / 1024)} КиБ`;
      if (stat.size > limit) { report.status = oversized; continue; }
      failure = "Не удалось прочитать файл";
      const raw = await vault.adapter.read(path);
      if (typeof raw !== "string") { report.status = failure; continue; }
      // The file may have changed after stat. UTF-8 takes at most three bytes per UTF-16 unit.
      if (raw.length > limit || (raw.length > limit / 3 && new TextEncoder().encode(raw).length > limit)) {
        report.status = oversized;
        continue;
      }
      if (Array.isArray(schema)) {
        failure = "Некорректный JSON";
        jsonItems(report, schema, raw);
      } else {
        failure = "Некорректный CSV или превышен лимит таблицы";
        csvItems(report, schema, raw);
      }
    } catch {
      report.status = failure;
    }
  }
  return { contacts, reports };
}

class LifeStore {
  constructor(plugin) {
    this.plugin = plugin;
    this.data = null;
    this.loading = null;
    this.queue = Promise.resolve();
  }

  async init() {
    if (this.loading) return this.loading;
    // A reload must wait for writes already accepted by change().
    this.loading = this.queue.then(async () => {
      this.data = null;
      const saved = await this.plugin.loadData();
      const data = saved === null ? { version: 1, entries: [], history: [] } : saved;
      validate(data);
      this.data = data;
      this.unwritten = saved === null;
      this.uncertain = false;
    });
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  async change(mutator) {
    if (this.loading || this.data === null) {
      throw new Error("Данные Life OS ещё не загружены. Изменения заблокированы.");
    }
    const write = this.queue.then(async () => {
      if(this.uncertain)throw Error('Состояние data.json неизвестно. Перезагрузите Life OS.');
      const draft = JSON.parse(JSON.stringify(this.data));
      const result = mutator(draft);
      if (result && typeof result.then === "function") {
        Promise.resolve(result).catch(() => {});
        throw new TypeError("Изменения Life OS должны выполняться синхронно.");
      }
      validate(draft);
      try { await this.plugin.saveData(draft); }
      catch {
        // A rejected save can still have replaced the file. Never overwrite an unknown result.
        this.uncertain=true;
        let stored;
        try { stored=JSON.stringify(await this.plugin.loadData()); } catch {}
        if(stored!==JSON.stringify(draft)) {
          this.uncertain=stored!==JSON.stringify(this.unwritten?null:this.data);
          if(this.uncertain)throw Error('Состояние data.json неизвестно. Перезагрузите Life OS.');
          throw new Error("Не удалось сохранить data.json. Проверьте доступ и повторите попытку.");
        }
        this.uncertain=false;
      }
      this.unwritten=false;
      this.data = draft;
    });
    // Report the error to this caller, but let the next edit use the last saved data.
    this.queue = write.catch(() => {});
    return write;
  }
}



function el(parent,tag,text,cls) {
  const node=parent.ownerDocument.createElement(tag);
  if(cls) node.className=cls;
  if(text!=null) node.textContent=String(text);
  parent.appendChild(node);
  return node;
}
const box=(p,cls)=>el(p,'div',null,cls);
const hint=(p,t)=>el(p,'p',t,'lo-muted');
function button(p,title,fn,cls,label=title) {
  const b=el(p,'button',title,cls);
  b.type='button';
  b.setAttribute('aria-label',label);
  b.onclick=fn;
  return b;
}
function field(p,title,value='',type='text',choices) {
  const label=el(p,'label',null,'lo-field');
  el(label,'span',title);
  const f=el(label,choices?'select':type==='textarea'?'textarea':'input');
  if(choices) {
    for(const [key,name] of Object.entries(choices)) el(f,'option',name).value=key;
  } else if(type!=='textarea') f.type=type;
  f.value=value??'';
  f.maxLength=4000;
  return f;
}
function check(p,title,value=false) {
  const label=el(p,'label',null,'lo-check');
  const f=el(label,'input');
  f.type='checkbox'; f.checked=value;
  el(label,'span',title);
  return f;
}
function panel(p,title,cls='') {
  const s=el(p,'section',null,`lo-panel ${cls}`);
  if(title) el(s,'h2',title);
  return s;
}
function meter(p,title,fraction) {
  const bar=el(p,'progress');
  bar.max=1; bar.value=fraction;
  bar.setAttribute('aria-label',title);
}
const num=f=>f.value.trim()===''?NaN:Number(f.value);
const moneyFormat=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const cash=(value,currency)=>`${moneyFormat.format(value)} ${currency==='RUB'?'₽':currency}`;
const shortDay=value=>{
  if(!value || !Number.isFinite(Date.parse(value))) return '—';
  return new Date(value).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'2-digit',
    ...(value.length===10?{timeZone:'UTC'}:{})});
};

const WEIGHT_PATH='Life OS Weight.json', WEIGHT_LIMIT=512*1024;
const weightQueues=new WeakMap();
class WeightError extends Error {}

function checkWeightRecord(row) {
  const kg=row?.weight_kg;
  if(!Number.isFinite(kg) || kg<0.01 || kg>9999.99 || Math.round(kg*100)/100!==kg)
    throw new WeightError('Введите вес от 0,01 до 9999,99 кг, до двух знаков после запятой.');
  if(!filled(row.id) || !instant(row.at) || !filled(row.source))
    throw new WeightError('Проверьте идентификатор, дату и источник измерения веса.');
  if(row.sourceNote!==undefined && !safePath(row.sourceNote))
    throw new WeightError('Укажите безопасный относительный путь к заметке-источнику .md.');
}

function weightFile(vault) {
  const file=vault.getAbstractFileByPath(WEIGHT_PATH);
  if(file===null)return null;
  if(!(file instanceof TFile) || file.path!==WEIGHT_PATH)
    throw new WeightError(`Проверьте путь к файлу «${WEIGHT_PATH}» в корне хранилища.`);
  const size=file.stat?.size;
  if(!Number.isSafeInteger(size) || size<0 || size>WEIGHT_LIMIT)
    throw new WeightError(`Размер «${WEIGHT_PATH}» неизвестен или превышает 512 КиБ.`);
  return file;
}

function weightText(raw) {
  if(typeof raw!=='string' || raw.length>WEIGHT_LIMIT || new TextEncoder().encode(raw).length>WEIGHT_LIMIT)
    throw new WeightError(`Для «${WEIGHT_PATH}» нужен текст размером до 512 КиБ.`);
  return raw;
}

function parseWeights(raw) {
  const text=weightText(raw);
  let data;
  try {data=JSON.parse(text.replace(/^\uFEFF/,''));}
  catch {throw new WeightError(`Некорректный JSON в «${WEIGHT_PATH}».`);}
  if(data?.version!==1 || !Array.isArray(data.measurements))
    throw new WeightError(`Неверная структура или версия «${WEIGHT_PATH}».`);
  const ids=new Set();
  for(const row of data.measurements) {
    checkWeightRecord(row);
    if(ids.has(row.id))throw new WeightError('Повторяется идентификатор измерения веса.');
    ids.add(row.id);
  }
  return data;
}

// Compare the entire snapshot, including extension fields, independently of JSON key order.
function sameWeightValue(a,b) {
  if(a===b)return true;
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && sameWeightValue(a[k],b[k]));
}

async function weightRecords(vault,item=null,previous=null) {
  const writing=item!==null || previous!==null;
  try {
    if(!vault || typeof vault.getAbstractFileByPath!=='function')throw new WeightError('Хранилище недоступно.');
    // Snapshot caller input before waiting for other operations on this vault.
    if(previous!==null) {
      checkWeightRecord(previous);
      previous=JSON.parse(JSON.stringify(previous));
    }
    if(item!==null) {
      const {id=previous?.id??newId(),at=previous?.at??now(),weight_kg,source,sourceNote}=item;
      item={id,at,weight_kg,source};
      if(sourceNote!==undefined)item.sourceNote=sourceNote;
      checkWeightRecord(item);
      if(previous && id!==previous.id)throw new WeightError('Нельзя изменить идентификатор измерения веса.');
    }
    const job=(weightQueues.get(vault)??Promise.resolve()).then(async()=>{
      const file=weightFile(vault);
      const stale=()=>new WeightError('Измерение веса изменилось или удалено. Обновите данные и откройте запись заново.');
      const current=()=>{
        if(weightFile(vault)!==file)throw new WeightError('Файл веса изменился. Обновите данные.');
      };
      let data;
      if(!file) {
        if(previous)throw stale();
        if(!item)return [];
        data={version:1,measurements:[item]};
        const created=await vault.create(WEIGHT_PATH,weightText(JSON.stringify(data)));
        if(!(created instanceof TFile) || created!==weightFile(vault))
          throw new WeightError(`Не удалось подтвердить создание «${WEIGHT_PATH}». Обновите данные.`);
      } else if(!writing) {
        const raw=await vault.read(file);
        current();
        data=parseWeights(raw);
      } else {
        // Validate and change the latest contents inside the atomic operation.
        await vault.process(file,raw=>{
          current();
          data=parseWeights(raw);
          const rows=data.measurements;
          const i=rows.findIndex(row=>row.id===(previous||item).id);
          if(previous) {
            if(i<0 || !sameWeightValue(rows[i],previous))throw stale();
            if(!item)rows.splice(i,1);
            else {
              rows[i]={...rows[i],...item};
              if(item.sourceNote===undefined)delete rows[i].sourceNote;
            }
          } else {
            if(i>=0)throw new WeightError('Измерение веса с таким идентификатором уже существует.');
            rows.push(item);
          }
          return weightText(JSON.stringify(data));
        });
      }
      return data.measurements.reverse().sort(byDate);
    });
    weightQueues.set(vault,job.then(()=>{},()=>{}));
    return await job;
  } catch(err) {
    if(err instanceof WeightError)throw err;
    throw new WeightError(`Не удалось ${writing?'сохранить':'прочитать'} «${WEIGHT_PATH}». Проверьте доступ и обновите данные.`);
  }
}

const byDate=(a,b)=>b.at.localeCompare(a.at);

const kgLabel=e=>`${e.weight_kg.toFixed(2).replace('.',',')} кг`;
class Editor extends Modal {
  constructor(view,type,old,seed={},remove=false) {
    super(view.app);
    Object.assign(this,{view,type,old,seed,remove});
  }
  onOpen() {
    const {type,old,seed,remove}=this, e=old||seed;
    const p=this.contentEl;
    p.classList.add('los-modal');
    const weigh=type==='weight';
    el(p,'h2',remove?'Удалить запись?':weigh?'Записать вес':type==='profile'?'Профиль':TYPES[type]);
    if(remove) {
      el(p,'p',weigh?`${kgLabel(e)} · ${stamp(e.at)}`:e.title);
      hint(p,'Будет удалена только запись плагина. Файлы хранилища, история квестов и состояния сохранятся.');
    }
    let read;
    if(type==='profile') {
      const name=field(p,'Имя персонажа',e.name);
      name.maxLength=80;
      read=()=>({name:name.value.trim()});
    } else if(!remove) {
      const title=weigh?field(p,'Вес, кг',e.weight_kg??''):field(p,type==='journal'?'Текст':type==='book'?'Название книги':'Название',e.title,type==='journal'?'textarea':'text');
      if(weigh) {
        title.inputMode='decimal';
        hint(p,'Измерение хранится отдельно от дневника в Life OS Weight.json.');
      }
      title.readOnly=type==='contact';
      const bookFields=type==='book'?bookEditor(p,e):null;
      const source=field(p,'Источник',e.source??'Вручную');
      const sourceNote=field(p,'Заметка-источник · путь от корня, необязательно',e.sourceNote);
      sourceNote.placeholder='Папка/Заметка.md';
      const time=type==='money'?field(p,'Дата и время · местные',localTime(e.at?new Date(e.at):new Date()),'datetime-local'):null;
      if(time) time.step='1';
      let extra=bookFields||(()=>({}));
      if(type==='money') {
        const kind=field(p,'Тип',e.kind||'balance','',KINDS);
        const amount=field(p,'Сумма · до двух знаков',e.amount,'number');
        amount.step='0.01'; amount.min='0';
        const currency=field(p,'Валюта · три латинские буквы',e.currency||'RUB');
        const lower=check(p,'Известна только нижняя граница долга',e.lower);
        kind.onchange=()=>{lower.disabled=kind.value!=='debt';};
        kind.onchange();
        hint(p,'«Получено» и «Потрачено» — только подтверждённые операции. Для баланса укажите общий остаток в одной валюте.');
        extra=()=>({kind:kind.value,amount:num(amount),currency:currency.value.trim().toUpperCase(),lower:!lower.disabled && lower.checked});
      } else if(['contact','skill','need'].includes(type)) {
        const contact=type==='contact';
        const score=field(p,contact?'Моя оценка · 1–10 или пусто':type==='skill'?'Уровень · 0–10 или пусто':'Уровень · 0–10',e.score,'number');
        score.min=contact?'1':'0'; score.max='10';
        if(contact) {
          const note=field(p,'Личная заметка',e.note,'textarea');
          const favorite=check(p,'В избранном',e.favorite);
          const hidden=check(p,'Скрыть из обзора',e.hidden);
          extra=()=>({key:e.key,score:score.value===''?null:num(score),note:note.value,favorite:favorite.checked,hidden:hidden.checked});
        } else if(type==='skill') {
          const verified=check(p,'Есть документ · укажите его в источнике',e.verified);
          extra=()=>{
            if(verified.checked && source.value.trim()==='Вручную' && !sourceNote.value.trim())
              throw Error('Укажите документ в поле источника или заметку');
            return {score:score.value===''?null:num(score),verified:verified.checked};
          };
        } else extra=()=>({score:num(score)});
      } else if(type==='quest') {
        const day=field(p,'День',e.day||today(),'date');
        extra=()=>({day:day.value,completed:e.completed||null});
      } else if(type==='goal') {
        const steps=field(p,'Этапы · по одному в строке, + перед выполненными',
          (e.steps||[]).map(s=>(s.done?'+ ':'')+s.title).join('\n'),'textarea');
        hint(p,'Без этапов прогресс считается по двум числам ниже.');
        const current=field(p,'Сейчас',e.current??0,'number');
        const target=field(p,'Целевое значение',e.target??100,'number');
        extra=()=>({current:num(current),target:num(target),steps:steps.value.split('\n')
          .map(s=>s.trim()).filter(Boolean).map(s=>({done:s.startsWith('+ '),title:s.replace(/^\+ /,'').trim()}))});
      }
      read=()=>{
        if(time && !Number.isFinite(Date.parse(time.value))) throw Error('Укажите дату и время');
        if(weigh) {
          const kg=title.value.trim().replace(',','.'),path=sourceNote.value.trim();
          if(!/^\d{1,4}(?:\.\d{1,2})?$/.test(kg)||Number(kg)<=0)
            throw Error('Введите положительный вес в кг, до двух знаков после запятой.');
          if(!filled(source.value.trim()))throw Error('Укажите источник');
          if(path&&!safePath(path))throw Error('Укажите безопасный относительный путь к файлу .md');
          const record={...old,id:old?.id||newId(),at:old?.at||now(),weight_kg:Number(kg),source:source.value.trim()};
          if(path)record.sourceNote=path;
          else delete record.sourceNote;
          return record;
        }
        const fields=extra();
        const item={...(type==='book'?old:null),id:old?.id||newId(),type,title:title.value.trim(),source:source.value.trim(),
          at:time?new Date(time.value).toISOString():now(),...fields};
        const path=sourceNote.value.trim();
        if(path && !safePath(path)) throw Error('Укажите безопасный относительный путь к файлу .md');
        if(path) item.sourceNote=path;
        else delete item.sourceNote;
        if(type==='book' && !fields.bookNote) delete item.bookNote;
        if(time && Date.parse(item.at)>Date.now() && ['balance','income','expense'].includes(item.kind))
          throw Error('Подтверждённые данные не могут быть из будущего');
        if(!validEntry(item)) throw Error('Проверьте название, источник, дату и числовые значения');
        return item;
      };
    }
    const error=el(p,'p','','lo-warn');
    error.setAttribute('role','alert');
    const row=box(p,'lo-actions');
    const save=button(row,remove?'Удалить':'Сохранить',async()=>{
      if(save.disabled)return;
      save.disabled=true;
      try {
        const item=remove?null:read();
        if(weigh)await this.view.plugin.updateWeights(item,old);
        else await this.view.plugin.commit(data=>{
          if(type==='profile') {
            if((data.profile?.name??DEFAULT_NAME)!==e.name) throw Error('Профиль изменился. Откройте его заново.');
            data.profile=item;
          } else update(data,old,item);
        });
        this.close();
      } catch(err) {
        error.textContent=err.message;
        save.disabled=false;
      }
    },remove?'lo-danger':'lo-primary');
    button(row,'Отмена',()=>this.close());
  }
  onClose() { this.contentEl.replaceChildren(); }
}

// Collect and validate the entire action before handing a single change to the store.
class QuickAction extends Modal {
  constructor(view,kind,entry) {
    super(view.app);
    Object.assign(this,{view,kind,entry});
  }
  onOpen() {
    const {contentEl:p,kind,entry:e,view}=this;
    p.classList.add('los-modal');
    el(p,'h2',{balance:'Новый снимок баланса',checkin:'Состояние сегодня',progress:'Обновить прогресс',quest:'Завершить квест?'}[kind]);
    let read;
    if(kind==='balance') {
      hint(p,'Запишите фактический остаток в одной валюте. Это не доход и не расчёт по операциям. Предыдущий снимок сохранится.');
      const amount=field(p,'Остаток','','number');
      amount.min='0';amount.step='0.01';amount.inputMode='decimal';
      const currency=field(p,'Валюта',e?.currency||'RUB');
      const time=field(p,'Дата и время · местные',localTime(),'datetime-local');
      time.step='1';
      const note=field(p,'Примечание · необязательно');
      read=()=>{
        const date=new Date(time.value);
        if(!Number.isFinite(+date)||+date>Date.now())throw Error('Укажите дату и время не позже текущих.');
        const item={id:newId(),type:'money',kind:'balance',title:note.value.trim()||'Снимок баланса',
          source:'Вручную',at:date.toISOString(),currency:currency.value.trim().toUpperCase(),amount:num(amount),lower:false};
        if(amount.validity?.badInput||!validEntry(item))throw Error('Укажите неотрицательную сумму до копеек и код валюты из трёх латинских букв.');
        return data=>update(data,null,item);
      };
    } else if(kind==='checkin') {
      hint(p,'От 0 до 10. Оставьте поле пустым, чтобы пропустить шкалу.');
      const grid=box(p,'lo-checkin'), entries=view.list('need');
      const inputs=NEEDS.map(title=>{
        const cell=box(grid),last=entries.find(n=>n.title===title);
        const f=field(cell,title,'','number');
        f.min='0';f.max='10';f.step='1';f.inputMode='numeric';
        el(cell,'small',last?`Было: ${last.score}/10 · ${shortDay(last.at)}`:'Ещё нет оценки');
        return [title,f];
      });
      read=()=>{
        const at=now(),items=[];
        for(const [title,f] of inputs) {
          if(f.value==='' && !f.validity?.badInput)continue;
          const score=num(f);
          if(f.validity?.badInput||!scoreOK(score))throw Error(`${title}: введите целое число от 0 до 10.`);
          items.push({id:newId(),type:'need',title,at,score,source:'Самооценка'});
        }
        if(!items.length)throw Error('Заполните хотя бы одну шкалу.');
        return data=>{for(const item of items)update(data,null,item);};
      };
    } else if(kind==='progress') {
      const byPage=(e.page!=null && e.pages!=null) || (e.percent==null && (e.page!=null||e.pages!=null));
      el(p,'strong',e.title);
      hint(p,`Было: ${bookProgressText(e)}. Статус и источник не изменятся.`);
      const pageLabel=e.pages==null?'Текущая страница':`Текущая страница · из ${e.pages}`;
      const input=field(p,byPage?pageLabel:'Прочитано · %',byPage?e.page:e.percent,'number');
      input.min='0';input.max=String(byPage?(e.pages??Number.MAX_SAFE_INTEGER):100);input.step=byPage?'1':'any';
      input.inputMode=byPage?'numeric':'decimal';
      read=()=>{
        const value=num(input);
        if(input.validity?.badInput || (byPage?(!Number.isSafeInteger(value)||value<0||value>Number(input.max)):!validPercent(value)))
          throw Error(byPage?'Проверьте номер страницы и объём книги.':'Введите процент от 0 до 100.');
        const at=now(),item={...e,[byPage?'page':'percent']:value,at,progressAt:at};
        return data=>update(data,e,item);
      };
    } else if(kind==='quest') {
      el(p,'strong',e.title);
      hint(p,`${shortDay(e.day)} · Подтвердите только выполненное задание. В историю запишется завершение и начислятся 10 XP.`);
      read=()=>data=>{
        const current=data.entries.find(x=>x.id===e.id);
        if(!current||completedQuest(current)||JSON.stringify(current)!==JSON.stringify(e))
          throw Error('Квест уже завершён или изменился. Проверьте список.');
        complete(data,e.id);
      };
    }
    const error=el(p,'p','','lo-warn');
    error.setAttribute('role','alert');
    const row=box(p,'lo-actions');
    const cancel=button(row,'Отмена',()=>this.close());
    const save=button(row,kind==='quest'?'Да, выполнено':'Сохранить',async()=>{
      if(save.disabled)return;
      save.disabled=cancel.disabled=true;
      try {
        await view.plugin.commit(read());
        this.close();
      } catch(err) {
        error.textContent=err.message;
        save.disabled=cancel.disabled=false;
      }
    },'lo-primary');
    if(kind==='quest')cancel.focus();
  }
  onClose(){this.contentEl.replaceChildren();}
}

const CAPTURE_INBOX='07 Thought Graph/Life OS Inbox';
// At most 8 bytes per escaped text/label unit and 9 per encoded path unit:
// 4000*8 + 32*(256*8 + 1024*9 + 32) plus headings fits in 512 KiB.
const CAPTURE_LIMIT=512*1024;
const capturePath=id=>`${CAPTURE_INBOX}/${id}.md`;

function validateCapture(data) {
  const ids=new Set();
  const fields=(obj,keys)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).length===keys.length && keys.every(key=>Object.hasOwn(obj,key));
  const line=s=>filled(s) && s.length<=256 && !/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/.test(s);
  const check=(item,published)=>{
    const keys=['id','text','at','updated','themes'];
    if(published)keys.push('saved','path');
    if(!fields(item,keys) || typeof item.id!=='string' || !/^[a-f0-9]{32}$/.test(item.id) ||
        ids.has(item.id) || !filled(item.text) || !instant(item.at) || !instant(item.updated) ||
        !Array.isArray(item.themes) || item.themes.length>32 ||
        (published && (!instant(item.saved) || item.path!==capturePath(item.id))))
      throw Error('Проверьте текст мысли (1–4000 символов), даты и идентификатор.');
    ids.add(item.id);
    const themes=new Set();
    for(const theme of item.themes) {
      if(!fields(theme,['id','label','note']) || !line(theme.id) || !line(theme.label) ||
          themes.has(theme.id) || !safePath(theme.note) ||
          /[\u2028\u2029\ud800-\udfff]/u.test(theme.note))
        throw Error('Проверьте название темы и путь к её заметке .md.');
      themes.add(theme.id);
    }
  };
  if(!data || typeof data!=='object' || Array.isArray(data) ||
      (Object.hasOwn(data,'thoughts') && !Array.isArray(data.thoughts)))
    throw Error('Неверная структура списка мыслей.');
  if(Object.hasOwn(data,'draft') && data.draft!==null)check(data.draft,false);
  for(const item of data.thoughts??[])check(item,true);
}

// The note depends only on the captured content, never on the time of a retry.
function captureMarkdown(draft) {
  const entity=c=>`&#${c.charCodeAt(0)};`;
  const plain=s=>s.replace(/[\x00-\x09\x0b-\x1f\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x9f\u2028-\u202e\u2066-\u2069\ud800-\udfff]/gu,entity)
    .replace(/^ /gm,entity);
  const lines=[`%% Life OS Inbox: ${draft.id} %%`,'',`# Мысль · ${draft.at}`,'',plain(draft.text)];
  if(draft.themes.length) {
    lines.push('','## Темы','');
    const simple=/^[\p{L}\p{M}\p{N} ._/–—-]+$/u;
    for(const {note,label} of draft.themes) {
      if(simple.test(note) && simple.test(label))lines.push(`- [[${note}|${label}]]`);
      else {
        // From the two-level inbox to the vault root. Only generated separators stay literal.
        const target=note.split('/').map(encodeURIComponent).join('/')
          .replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
        lines.push(`- [${plain(label)}](../../${target})`);
      }
    }
  }
  return lines.join('\n')+'\n';
}

function captureTarget(vault,path) {
  let folder,file;
  try {
    folder=vault.getAbstractFileByPath(CAPTURE_INBOX);
    if(folder?.path===CAPTURE_INBOX && !(folder instanceof TFile) && Array.isArray(folder.children))
      file=vault.getAbstractFileByPath(path);
    else throw Error();
  } catch {
    throw Error(`Проверьте доступ к папке «${CAPTURE_INBOX}». Черновик сохранён.`);
  }
  if(file!==null && (!(file instanceof TFile) || file.path!==path))
    throw Error('Не удалось подтвердить точный путь заметки. Черновик сохранён.');
  return file;
}

function captureFile(file) {
  return {file,size:file.stat?.size,mtime:file.stat?.mtime};
}
function checkCaptureFile(vault,path,{file,size,mtime}) {
  if(captureTarget(vault,path)!==file || file.stat?.size!==size || file.stat?.mtime!==mtime)
    throw Error('Заметка изменилась. Проверьте её перед повторной отправкой.');
}

function sameCapture(a,b) {
  return a?.id===b.id && a.at===b.at && a.text===b.text && a.updated===b.updated &&
    a.themes.length===b.themes.length && a.themes.every(({id,label,note},i)=>
      id===b.themes[i].id && label===b.themes[i].label && note===b.themes[i].note);
}

// Serialize capture calls per plugin, including the gap between the two store commits.
const captureQueues=new WeakMap();
class CaptureEngine {
  constructor(plugin) {
    this.plugin=plugin;
    if(!captureQueues.has(plugin))captureQueues.set(plugin,{queue:Promise.resolve(),retired:new Set()});
    this.state=captureQueues.get(plugin);
  }
  save(draft){return this.enqueue(draft,'save');}
  publish(draft){return this.enqueue(draft,'publish');}
  rekey(draft){return this.enqueue(draft,'rekey');}
  data() {
    const {store,invalid}=this.plugin;
    if(invalid || store?.loading || !store?.data)
      throw Error('Данные Life OS недоступны. Запись заблокирована.');
    return store.data;
  }
  async enqueue(draft,action) {
    this.data();
    if(!draft)throw Error('Введите текст мысли.');
    validateCapture({draft});
    const copy=JSON.parse(JSON.stringify(draft));
    const job=this.state.queue.then(()=>action==='rekey'?this.replaceId(copy):this.persist(copy,action));
    this.state.queue=job.catch(()=>{});
    return JSON.parse(JSON.stringify(await job));
  }
  current(data,draft) {
    this.data();
    if(!sameCapture(data.draft,draft) || data.thoughts?.some(t=>t.id===draft.id))
      throw Error('Черновик изменился. Откройте его заново.');
  }
  async persist(draft,action) {
    const {plugin,state}=this, data=this.data(), previous=data.draft;
    const done=data.thoughts?.find(t=>t.id===draft.id);
    if(done && action==='publish' && sameCapture(done,draft))return done;
    if(done || state.retired.has(draft.id))throw Error('Этот черновик уже закрыт.');
    await plugin.commit(latest=>{
      this.data();
      if((previous?!sameCapture(latest.draft,previous):latest.draft!=null) ||
          (previous && (previous.id!==draft.id || previous.at!==draft.at ||
            Date.parse(previous.updated)>Date.parse(draft.updated))) ||
          latest.thoughts?.some(t=>t.id===draft.id))
        throw Error('Черновик изменился. Откройте его заново.');
      latest.draft=draft;
    });
    if(!previous)state.fresh=draft.id;
    if(action==='save')return draft;
    state.collision=null;
    this.current(this.data(),draft);
    const vault=plugin.app.vault,path=capturePath(draft.id),body=captureMarkdown(draft);
    let file=captureTarget(vault,path),checked;
    if(file) {
      checked=captureFile(file);
      // A newly allocated ID cannot have a previous create to recover.
      if(state.fresh===draft.id)this.collision(draft,checked);
      let raw;
      try {
        if(!Number.isSafeInteger(checked.size) || checked.size<0 || checked.size>CAPTURE_LIMIT)throw Error();
        raw=await vault.read(file);
        if(typeof raw!=='string' || raw.length>CAPTURE_LIMIT ||
            new TextEncoder().encode(raw).length>CAPTURE_LIMIT)throw Error();
      } catch {
        throw Error('Не удалось проверить существующую заметку. Черновик сохранён.');
      }
      this.current(this.data(),draft);
      checkCaptureFile(vault,path,checked);
      if(raw!==body) {
        if(raw.includes(draft.id) || (raw && body.startsWith(raw)))
          throw Error('Заметка с этой мыслью изменилась. Проверьте её. Черновик сохранён.');
        this.collision(draft,checked);
      }
    } else {
      state.fresh=null;
      try {file=await vault.create(path,body);}
      catch {throw Error('Не удалось создать заметку. Черновик сохранён. Повторите попытку.');}
      if(!(file instanceof TFile) || file.path!==path)
        throw Error('Не удалось подтвердить создание заметки. Черновик сохранён.');
      checked=captureFile(file);
    }
    const thought={...draft,path,saved:now()};
    await plugin.commit(latest=>{
      this.current(latest,draft);
      checkCaptureFile(vault,path,checked);
      (latest.thoughts??=[]).push(thought);
      latest.draft=null;
    });
    return thought;
  }
  collision(draft,checked) {
    this.state.collision={draft,checked};
    const error=Error('Имя файла занято. Можно сохранить мысль под новым именем.');
    error.code='CAPTURE_COLLISION';
    throw error;
  }
  async replaceId(draft) {
    const {plugin,state}=this, conflict=state.collision;
    if(!conflict || !sameCapture(conflict.draft,draft))
      throw Error('Сначала проверьте сохранение текущей мысли.');
    const next={...draft,id:newId()};
    await plugin.commit(latest=>{
      this.current(latest,draft);
      checkCaptureFile(plugin.app.vault,capturePath(draft.id),conflict.checked);
      latest.draft=next;
    });
    state.retired.add(draft.id);
    state.fresh=next.id;
    state.collision=null;
    return next;
  }
}


class ThoughtModal extends Modal {
  constructor(plugin,theme) {
    super(plugin.app);
    this.plugin=plugin;
    this.theme=theme;
    this.original=plugin.pendingThought||plugin.store.data.draft;
    this.draft=this.original||{id:newId(),text:'',at:now(),updated:now(),themes:[]};
  }
  onOpen() {
    const {plugin,contentEl:p,draft}=this;
    p.classList.add('los-modal');
    const retry=this.original&&noteFile(plugin.app.vault,capturePath(draft.id));
    if(retry || draft.themes.length>=32)this.theme=null;
    el(p,'h2',this.original?'Продолжить черновик':'Записать мысль');
    const input=this.input=field(p,'Мысль',draft.text,'textarea');
    input.className='lo-thought';
    input.placeholder='Что стоит запомнить?';
    const actions=box(p,'lo-actions');
    const publish=this.publishButton=button(actions,'Сохранить мысль',()=>this.publish(),'lo-primary');
    this.cacheButton=button(actions,'В черновики',()=>this.cache(true));
    this.message=el(p,'p',plugin.pendingThought?'Изменения ещё не записаны на диск.':
      this.original?`Черновик · ${stamp(draft.updated)}`:'Черновик сохраняется локально. После подтверждения появится заметка в Life OS Inbox.','lo-save-status');
    this.message.setAttribute('role','status');
    this.rekeyButton=button(p,'Выбрать новое имя файла',()=>this.rekey());
    this.rekeyButton.hidden=true;
    const themes=new Map(draft.themes.map(t=>[t.id,t]));
    for(const node of plugin.graph?.nodes||[])if(!themes.has(node.id))themes.set(node.id,node);
    this.choices=[];
    if(themes.size) {
      el(p,'h3','Темы · необязательно');
      const grid=box(p,'lo-themes');
      for(const {id,label,note} of themes.values()) {
        const selected=draft.themes.some(t=>t.id===id)||this.theme?.id===id;
        const theme={id,label,note};
        let unavailable=false;
        try {validateCapture({draft:{...draft,text:'Проверка',themes:[theme]}});}
        catch {unavailable=true;}
        const f=check(grid,unavailable?`${label} · недоступно для записи`:label,selected&&!unavailable);
        f.disabled=unavailable;
        this.choices.push({f,theme,unavailable});
        f.onchange=()=>{
          if(f.checked && this.choices.filter(c=>c.f.checked).length>32) {
            f.checked=false;
            this.feedback('Для одной мысли можно выбрать до 32 тем.',true);
          } else this.changed();
        };
      }
    } else hint(p,'Нет доступных тем. Мысль можно сохранить без привязки.');
    input.oninput=()=>this.changed();
    input.onkeydown=ev=>{
      if((ev.ctrlKey||ev.metaKey) && ev.key==='Enter' && !ev.isComposing) {
        ev.preventDefault();
        if(!publish.disabled)void this.publish();
      }
    };
    if(this.theme && draft.text && !draft.themes.some(t=>t.id===this.theme.id))this.changed();
    if(retry) {
      this.lock(false);
      this.feedback('По этому пути уже есть заметка. Повторите сохранение для проверки без перезаписи.');
      publish.focus();
    } else input.focus();
  }
  feedback(text,error=false) {
    if(this.closed){if(error)new Notice(text);return;}
    this.message.textContent=text;
    this.message.className=`lo-save-status ${error?'lo-warn':'lo-muted'}`;
  }
  changed() {
    clearTimeout(this.timer);
    if(this.busy)return;
    const text=this.input.value;
    if(!filled(text)) {
      this.feedback('Введите мысль. Пустой текст не заменит сохранённый черновик.');
      return;
    }
    const themes=this.choices.filter(c=>c.f.checked).map(c=>c.theme);
    this.draft={...this.draft,text,themes,updated:now()};
    this.plugin.pendingThought=this.draft;
    this.feedback('Изменения в памяти…');
    this.timer=setTimeout(()=>this.cache(false),450);
  }
  async cache(close) {
    clearTimeout(this.timer);
    if(!this.closed&&!filled(this.input.value)) {
      this.feedback('Введите текст мысли.',true);
      return;
    }
    if(!this.closed && this.input.value!==this.draft.text) {
      this.changed();clearTimeout(this.timer);
    }
    const snapshot=this.draft;
    if(close)this.lock(true);
    try {
      if(this.saving!==snapshot) {
        this.saving=snapshot;
        this.saveTask=this.plugin.capture.save(snapshot);
      }
      await this.saveTask;
      if(this.plugin.pendingThought===snapshot)this.plugin.pendingThought=null;
      if(this.draft===snapshot)this.feedback(`Черновик сохранён · ${stamp(snapshot.updated)}`);
      if(close&&!this.closed)this.close();
    } catch {
      if(this.saving===snapshot)this.saving=null;
      this.feedback('Черновик не записан на диск. Текст остался в памяти Life OS. Повторите сохранение до выхода.',true);
      if(this.closed)this.plugin.redraw();
    } finally {
      if(close)this.lock(false);
    }
  }
  lock(value) {
    const frozen=!!noteFile(this.plugin.app.vault,capturePath(this.draft.id));
    this.busy=this.publishButton.disabled=this.rekeyButton.disabled=value;
    this.input.readOnly=this.cacheButton.disabled=value||frozen;
    for(const c of this.choices)c.f.disabled=value||frozen||c.unavailable;
  }
  async rekey() {
    if(this.busy||this.rekeyButton.hidden)return;
    this.plugin.publishing=true;
    this.lock(true);
    try {
      this.draft=await this.plugin.capture.rekey(this.draft);
      this.plugin.pendingThought=null;
      this.rekeyButton.hidden=true;
      this.feedback('Старый файл не изменён. Для новой заметки подтвердите сохранение.');
    } catch(err) {this.feedback(err.message,true);}
    finally {this.plugin.publishing=false;this.lock(false);}
  }
  async publish() {
    if(this.busy)return;
    if(!filled(this.input.value)){this.feedback('Введите текст мысли.',true);return;}
    if(this.input.value!==this.draft.text)this.changed();
    clearTimeout(this.timer);
    const plugin=this.plugin;
    this.lock(true);
    plugin.publishing=true;
    this.feedback('Сохраняем черновик и заметку…');
    try {
      await plugin.capture.publish(this.draft);
      this.published=true;
      plugin.pendingThought=null;
      if(!this.closed)this.close();
      new Notice('Мысль сохранена в Life OS Inbox.');
    } catch(err) {
      this.feedback(`${err.message} Текст сохранён в памяти. Повторите попытку.`,true);
      this.rekeyButton.hidden=err.code!=='CAPTURE_COLLISION';
      this.publishButton.textContent='Повторить сохранение';
    } finally {
      plugin.publishing=false;
      this.lock(false);
      plugin.redraw();
    }
  }
  onClose() {
    if(this.closed)return;
    this.closed=true;
    clearTimeout(this.timer);
    if(!this.published&&!this.busy&&this.plugin.pendingThought===this.draft)
      this.plugin.lastDraftSave=this.cache(false);
    if(this.plugin.thoughtModal===this)this.plugin.thoughtModal=null;
    this.contentEl.replaceChildren();
  }
}

const GRAPH_PATH='07 Thought Graph/Life OS graph.json';
const GRAPH_LIMIT=512*1024;
const GRAPH_GROUPS={Work:'Работа',Creative:'Творчество',Resources:'Ресурсы',Life:'Жизнь',Growth:'Развитие'};

// Only these fixed diagnostics may reach the view. Adapter and JSON errors can contain private text.
class GraphProblem extends Error {}
function graphPair({a,b}) {
  // IDs cannot contain NUL. A pair has the same key in either direction.
  return a<b?a+'\0'+b:b+'\0'+a;
}
function parseGraph(raw,vault) {
  if(typeof raw!=='string')throw new GraphProblem('Ожидался текст JSON');
  if(raw.length>GRAPH_LIMIT || new TextEncoder().encode(raw).length>GRAPH_LIMIT)
    throw new GraphProblem('Файл превышает лимит 512 КиБ');
  let graph;
  try {graph=JSON.parse(raw.replace(/^\uFEFF/,''));}
  catch {throw new GraphProblem('Некорректный JSON карты');}
  if(graph?.version!==1 || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges))
    throw new GraphProblem('Неверная структура карты или версия файла');
  const {generated,method}=graph;
  const iso=/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
  // Date.parse alone rolls impossible calendar days over into the next month.
  if(typeof generated!=='string' || generated.length>64 || !iso.test(generated) ||
      !instant(generated.slice(0,10)+'T00:00:00.000Z') || !Number.isFinite(Date.parse(generated)))
    throw new GraphProblem('Некорректная дата среза');
  const text=s=>filled(s) && !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]|\/\/|\b(?:https?|file|javascript|data|mailto|obsidian):|(?:^|[\s\\/])\.\.(?:[\\/]|$)/i.test(s);
  const count=n=>Number.isSafeInteger(n) && n>=0;
  if(!text(method))throw new GraphProblem('Проверьте описание метода');
  const ids=new Set(), pairs=new Set(), nodes=[], edges=[];
  for(const node of graph.nodes) {
    const {id,label,count:n,note,group}=node??{};
    if(!text(id) || id.trim()!==id || !text(label) || !count(n) ||
        typeof group!=='string' || !Object.hasOwn(GRAPH_GROUPS,group) || !safePath(note))
      throw new GraphProblem('Проверьте поля темы и путь к заметке');
    if(ids.has(id))throw new GraphProblem('Повторяется идентификатор темы');
    ids.add(id);
    nodes.push({id,label,count:n,note,group});
  }
  for(const edge of graph.edges) {
    const {a,b,links,coMentions}=edge??{};
    if(!ids.has(a) || !ids.has(b) || a===b || !count(links) || !count(coMentions))
      throw new GraphProblem('Проверьте темы и счётчики связи');
    const key=graphPair(edge);
    if(pairs.has(key))throw new GraphProblem('Повторяется связь между темами');
    pairs.add(key);
    edges.push({a,b,links,coMentions});
  }
  if(nodes.some(n=>!noteFile(vault,n.note)))
    throw new GraphProblem('Не найдена заметка темы по точному пути');
  return {version:1,generated,method,nodes,edges};
}
async function loadGraph(vault) {
  let size=null, failure='Не удалось проверить файл карты';
  const problem=status=>({status,generated:null,method:'',nodes:[],edges:[],size});
  try {
    const stat=await vault.adapter.stat(GRAPH_PATH);
    if(!stat)return problem('Файл карты не найден');
    if(stat.type!==undefined && stat.type!=='file')return problem('Ожидался файл карты');
    if(!Number.isSafeInteger(stat.size) || stat.size<0)return problem('Размер файла неизвестен');
    size=stat.size;
    if(size>GRAPH_LIMIT)return problem('Файл превышает лимит 512 КиБ');
    failure='Не удалось прочитать файл карты';
    const raw=await vault.adapter.read(GRAPH_PATH);
    failure='Не удалось проверить данные карты';
    const {generated,method,nodes,edges}=parseGraph(raw,vault);
    return {status:'ok',generated,method,nodes,edges,size};
  } catch(err) {return problem(err instanceof GraphProblem?err.message:failure);}
}
function graphEdges(graph,selectedId) {
  const edges=graph.edges.filter(e=>!selectedId || e.a===selectedId || e.b===selectedId);
  edges.sort((x,y)=>{
    const order=(y.links-x.links)+(y.coMentions-x.coMentions) || y.links-x.links;
    if(order)return order;
    const a=graphPair(x),b=graphPair(y);
    return a<b?-1:a>b?1:0;
  });
  return selectedId?edges:edges.slice(0,55);
}

function inboxPath(path) {
  return typeof path==='string' && path.startsWith(CAPTURE_INBOX+'/') &&
    path.lastIndexOf('/')===CAPTURE_INBOX.length && safePath(path);
}

// The folder index includes notes created outside Life OS. Never read their contents.
function inboxNotes(vault) {
  try {
    const folder=vault.getAbstractFileByPath(CAPTURE_INBOX);
    if(!folder)return {status:'missing',notes:[]};
    if(folder.path!==CAPTURE_INBOX || folder instanceof TFile || !Array.isArray(folder.children))
      return {status:'unavailable',notes:[]};
    const notes=[];
    for(const file of folder.children) {
      if(!(file instanceof TFile) || !inboxPath(file.path))continue;
      const path=file.path,mtime=file.stat?.mtime;
      notes.push({path,name:path.slice(CAPTURE_INBOX.length+1),
        mtime:Number.isFinite(mtime) && Number.isFinite(+new Date(mtime))?mtime:null});
    }
    const compare=new Intl.Collator('ru',{numeric:true}).compare;
    notes.sort((a,b)=>(b.mtime??-Infinity)-(a.mtime??-Infinity) || compare(a.name,b.name));
    return {status:'ok',notes};
  } catch {return {status:'unavailable',notes:[]};}
}

function renderInbox(view,parent,compact=false) {
  const state=view.inbox??={query:'',page:0};
  const root=compact?box(parent,'lo-line lo-inbox lo-inbox-compact'):panel(parent,null,'lo-inbox');
  const head=box(root,'lo-row');
  const title=el(head,'h2','Записанные мысли');
  title.tabIndex=-1;
  let search;
  if(compact) {
    button(head,'Все записанные мысли',()=>{
      state.query='';state.page=0;
      view.openTab(8);
      view.inboxPanel.title.focus();
    });
  } else {
    button(head,'Обновить мысли',refresh);
    hint(root,`${CAPTURE_INBOX} · файлы .md без подпапок`);
    search=field(root,'Поиск по имени файла',state.query,'search');
    search.className='lo-inbox-search';
    search.oninput=()=>{state.query=search.value;state.page=0;draw();};
  }
  const status=el(root,'p','','lo-muted lo-inbox-status');
  status.setAttribute('role','status');
  const list=box(root,'lo-inbox-list');
  const pages=compact?null:box(root,'lo-library-pages lo-inbox-pages');
  const normalize=text=>text.toLowerCase().replace(/ё/g,'е');
  let snapshot;
  function draw() {
    list.replaceChildren();
    pages?.replaceChildren();
    const {notes}=snapshot;
    const key=compact?'':normalize(state.query.trim());
    const hits=key?notes.filter(n=>normalize(n.name).includes(key)):notes;
    const size=compact?3:10,total=Math.ceil(hits.length/size);
    if(!compact)state.page=Math.min(state.page,Math.max(0,total-1));
    const start=compact?0:state.page*size;
    if(snapshot.status==='missing')status.textContent=`Папка «${CAPTURE_INBOX}» не найдена.`;
    else if(snapshot.status!=='ok')status.textContent='Не удалось получить список файлов Life OS Inbox.';
    else if(!notes.length)status.textContent='В папке пока нет заметок .md.';
    else if(!hits.length)status.textContent='Нет файлов с таким именем. Измените запрос.';
    else {
      const count=key?`Найдено: ${hits.length} из ${notes.length}`:`Заметок: ${notes.length}`;
      status.textContent=total>1?`${count} · показано ${start+1}–${Math.min(start+size,hits.length)}`:count;
    }
    for(const {path,name,mtime} of hits.slice(start,start+size)) {
      const row=box(list,'lo-line lo-row');
      view.link(row,name.slice(0,-3),path);
      el(row,'small',mtime===null?'Дата изменения неизвестна':`Изменено · ${stamp(mtime)}`);
    }
    if(pages && total>1) {
      const turn=delta=>{state.page+=delta;draw();status.tabIndex=-1;status.focus();};
      button(pages,'Назад',()=>turn(-1)).disabled=!start;
      el(pages,'span',`${state.page+1} / ${total}`);
      button(pages,'Далее',()=>turn(1)).disabled=state.page+1>=total;
    }
  }
  function refresh() {
    snapshot=inboxNotes(view.app.vault);
    draw();
  }
  view.inboxPanel={root,title,search,refresh};
  refresh();
}

function setupLiveInbox(plugin) {
  const vault=plugin.app?.vault;
  if(typeof vault?.on!=='function' || typeof plugin.registerEvent!=='function')return;
  const relevant=path=>typeof path==='string' &&
    (path===CAPTURE_INBOX || CAPTURE_INBOX.startsWith(path+'/') || inboxPath(path));
  let pending=false;
  const changed=(file,oldPath)=>{
    if(pending || !plugin.views.size || !(relevant(file?.path) || relevant(oldPath)))return;
    // Coalesce a batch of vault events without replacing the pane or its search fields.
    pending=true;
    queueMicrotask(()=>{
      pending=false;
      for(const view of plugin.views) {
        const inbox=view.inboxPanel;
        if(inbox && view.pane.contains(inbox.root))inbox.refresh();
      }
    });
  };
  for(const event of ['create','modify','rename','delete']) {
    try {plugin.registerEvent(vault.on(event,changed));}
    catch { /* Manual refresh remains available on hosts with partial event support. */ }
  }
}


const SEVER_MESSAGES='03 Conversations/Live Inbox';
const SEVER_WEIGHT='00 Dashboard/Вес.md';
const SEVER_MESSAGE_INDEX='00 Dashboard/Входящие.md';
function parseSeverMessages(raw,day) {
  const rows=[], seen=new Set(); let id=null,time='',body=[],inBody=false,delim='';
  for(const line of raw.split(/\r?\n/)) {
    if(inBody) {
      if(line===delim){inBody=false;if(id&&!seen.has(id)){seen.add(id);rows.push({id,day,time,body:body.join('\n')});}id=null;body=[];}
      else body.push(line);
      continue;
    }
    const marker=line.match(/^<!-- sever-msg:(Sentinel_[A-Za-z0-9]+) -->$/);
    if(marker){id=marker[1];time='';body=[];continue;}
    if(!id)continue;
    const heading=line.match(/^## ((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d) · Владелец$/);
    if(heading){time=heading[1];continue;}
    const fence=line.match(/^(~{4,})text$/);
    if(fence&&time){inBody=true;delim=fence[1];}
  }
  return rows;
}
function parseSeverWeight(raw) {
  const front=raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if(!front)return null;
  const get=k=>front[1].match(new RegExp('^'+k+':\\s*([^\\r\\n]+)\\s*$','m'))?.[1]?.trim();
  const weight=Number(get('weight_kg')), target=Number(get('target_kg')), date=get('date');
  if(!(Number.isFinite(weight)&&weight>0&&weight<=500&&Number.isFinite(target)&&target>0&&target<=500&&validDay(date)))return null;
  return {weight,target,date};
}
async function severRead(vault,path,maxBytes) {
  const file=noteFile(vault,path);
  if(!file || !Number.isSafeInteger(file.stat?.size) || file.stat.size<0 || file.stat.size>maxBytes)return null;
  const raw=await vault.read(file);
  return typeof raw==='string'&&raw.length<=maxBytes&&new TextEncoder().encode(raw).length<=maxBytes?raw:null;
}
function renderSeverWeight(view,parent) {
  const s=panel(parent,'Вес и цель','lo-sever-weight');
  const value=el(s,'strong','Загрузка измерения…','lo-weight-number');
  const detail=el(s,'p','','lo-muted');
  const actions=box(s,'lo-actions');
  view.link(actions,'Открыть журнал веса',SEVER_WEIGHT);
  async function read(){
    try {
      const item=parseSeverWeight(await severRead(view.app.vault,SEVER_WEIGHT,128*1024)||'');
      if(!item){value.textContent='Нет подтверждённого измерения';detail.textContent='Проверьте заметку «Вес».';return;}
      const kg=n=>n.toFixed(2).replace('.',',')+' кг';
      value.textContent='Вес: '+kg(item.weight);
      detail.textContent='Цель: '+kg(item.target)+' · '+(item.target>=item.weight?'До цели: ':'Выше цели: ')+kg(Math.abs(item.target-item.weight))+' · '+item.date;
    }catch{value.textContent='Не удалось прочитать измерение';}
  }
  button(actions,'Обновить вес',read);
  void read();
}
function renderSeverMessages(view,parent,compact=false) {
  const root=panel(parent,'Сообщения владельца','lo-sever-inbox');
  const actions=box(root,'lo-actions');
  view.link(actions,'Журнал всех дней',SEVER_MESSAGE_INDEX);
  if(compact)button(actions,'Все сообщения',()=>{view.positions.delete(8);view.openTab(8);view.severSearch?.focus({preventScroll:false});});
  const state=view.severMessages??={query:'',day:'',page:0};
  const controls=box(root,'lo-actions');
  let rows=[],days=[],skipped=0,seq=0;
  let qfilter=null,dfilter=null;
  if(!compact) {
    qfilter=view.severSearch=field(controls,'Поиск в сообщениях',state.query,'search');
    dfilter=field(controls,'Дата',state.day,'select',{'':'Все дни'});
    qfilter.oninput=()=>{state.query=qfilter.value;state.page=0;draw();};
    dfilter.onchange=()=>{state.day=dfilter.value;state.page=0;draw();};
  }
  const status=el(root,'p','Загрузка дневных записей…','lo-muted');
  const list=box(root,'lo-sever-list');
  const pages=box(root,'lo-actions');
  function draw(){
    list.replaceChildren();pages.replaceChildren();
    const key=compact?'':state.query.trim().toLocaleLowerCase('ru-RU');
    const hits=rows.filter(r=>(compact||!state.day||r.day===state.day)&&(!key||r.body.toLocaleLowerCase('ru-RU').includes(key)));
    const size=compact?3:12;
    const page=compact?0:Math.min(state.page,Math.max(0,Math.ceil(hits.length/size)-1));
    if(!compact)state.page=page;
    status.textContent=hits.length+' сообщ. · '+days.length+' дней · до '+(compact?'3':'30')+' дневных файлов'+(skipped?' · пропущено файлов: '+skipped:'')+' · обновление источника каждые 5 мин при доступном ПК';
    if(!hits.length)hint(list,'Сообщения не найдены. Откройте журнал всех дней или измените фильтр.');
    for(const row of hits.slice(page*size,page*size+size)){
      const card=box(list,'lo-sever-message');
      el(card,'small',row.day+' · '+row.time+' МСК','lo-muted');
      const body=el(card,'p',row.body.length>500?row.body.slice(0,500)+'…':row.body);
      body.style.whiteSpace='pre-wrap';body.style.overflowWrap='anywhere';
      view.link(card,'Дневная заметка',SEVER_MESSAGES+'/'+row.day+'.md');
      if(!compact&&row.body.length>500){
        button(card,'Весь текст',()=>{body.textContent=row.body;});
      }
    }
    if(!compact&&page>0)button(pages,'Назад',()=>{state.page--;draw();});
    if(!compact&&(page+1)*size<hits.length)button(pages,'Ещё',()=>{state.page++;draw();});
  }
  async function read() {
    const token=++seq; status.textContent='Читаю журнал…';
    try {
      const folder=view.app.vault.getAbstractFileByPath(SEVER_MESSAGES);
      const candidates=(folder?.children||[]).filter(f=>f instanceof TFile&&/^\d{4}-\d{2}-\d{2}\.md$/.test(f.path.slice(SEVER_MESSAGES.length+1))&&f.path.startsWith(SEVER_MESSAGES+'/')).sort((a,b)=>b.path.localeCompare(a.path)).slice(0,compact?3:30);
      let draft=[], missed=0, completeDays=[];
      const seen=new Set();
      for(const file of candidates){
        try{
          const raw=await severRead(view.app.vault,file.path,1024*1024);
          if(raw===null){missed++;continue;}
          const day=file.path.slice(-13,-3);completeDays.push(day);
          for(const r of parseSeverMessages(raw,day))if(!seen.has(r.id)){seen.add(r.id);draft.push(r);}
        }catch{missed++;}
      }
      if(token!==seq)return;
      rows=draft.sort((a,b)=>(b.day+b.time).localeCompare(a.day+a.time));
      days=completeDays;skipped=missed;
      if(dfilter){dfilter.replaceChildren();for(const [v,l] of [['','Все дни'],...days.map(d=>[d,d])]){const o=el(dfilter,'option',l);o.value=v;}dfilter.value=days.includes(state.day)?state.day:'';state.day=dfilter.value;}
      draw();
    }catch{if(token===seq)status.textContent='Не удалось прочитать журнал. Попробуйте обновить.';}
  }
  button(actions,'Обновить сообщения',read);
  void read();
}

const DAY_TYPES={'':'Не выбран',field:'Выезд',remote:'Удалённый',light:'Лёгкий',rest:'Отдых'};
const DAY_STAGES={'':'Неизвестно',planned:'В плане',delivered:'Передано',accepted:'Принято',paid:'Оплачено'};
const DAY_READERS=[
  ['Система дня','08 Intellectual Atlas/Три лекции 2027/00 Система дня - синтез.md'],
  ['Итог и применение','08 Intellectual Atlas/Workshop/00 Итог и применение.md'],
  ['Реалистичная неделя','05 Decisions/Реалистичная неделя 2027 - режим v2.md'],
  ['Черновик целей','05 Decisions/Цели 2027 - на сверку.md'],
  ['Недельный лист','08 Intellectual Atlas/10 Лист недели.md']
];

function dayEditor(view,date,baseline) {
  // Keep the actual controls across refreshes: even incomplete numeric input
  // and unsaved notes belong to this pane, never to the store.
  const form=view.contentEl.ownerDocument.createElement('form');
  form.className='lo-day-form';
  const editor={date,form}, fields=new Map();
  function group(title) {
    const section=el(form,'fieldset');
    el(section,'legend',title);
    return box(section,'lo-day-grid');
  }
  function add(parent,key,title,kind='textarea',wide=false) {
    const label=el(parent,'label',null,wide?'lo-wide':'');
    el(label,'span',title);
    const choices=typeof kind==='object';
    const input=el(label,choices?'select':kind==='number'?'input':'textarea');
    input.name=key;
    if(choices) {
      for(const [value,text] of Object.entries(kind))el(input,'option',text).value=value;
    } else if(kind==='number') {
      input.type='number';input.min='0';
      input.max=key==='reading'?'1440':'24';
      input.step=key==='reading'?'1':'any';
      input.inputMode=key==='reading'?'numeric':'decimal';
    } else {
      input.rows=2;input.maxLength=4000;
    }
    input.value=baseline?.[key]??'';
    fields.set(key,input);
  }
  const work=group('План дня');
  add(work,'type','Тип дня',DAY_TYPES);
  add(work,'stage','Этап результата',DAY_STAGES);
  add(work,'result','Один главный денежный результат','textarea',true);
  add(work,'proof','Подтверждение: что передано, принято или оплачено?','textarea',true);
  add(work,'next','Следующий шаг');
  add(work,'meetings','Встречи · вручную');
  hint(work.parentNode,'«Оплачено» — ваша отметка. Поступления берём только из «Финансов».');
  const life=group('Восстановление и личное время');
  add(life,'sleep','Сон, ч','number');
  add(life,'hours','От двери до двери, ч','number');
  add(life,'reading','Чтение, мин','number');
  add(life,'recovery','Как восстанавливаюсь');
  add(life,'personal','Время для себя');
  add(life,'circle','Отношения и круг общения');
  const diary=group('Дневник');
  add(diary,'fact','Факт · что произошло?');
  add(diary,'interpretation','Как я это понимаю?');
  add(diary,'alternative','Как ещё это можно понять?');
  add(diary,'control','Что в моей власти?');
  const actions=box(form,'lo-day-save');
  const save=button(actions,'Сохранить день',null,'lo-primary');
  save.type='submit';
  button(actions,'Отменить правки',()=>{
    view.dayDraft=null;
    view.render();
    view.pane.querySelector('[name=type]').focus();
  });
  const status=el(actions,'span');
  status.setAttribute('role','status');
  form.oninput=form.onchange=()=>{
    view.dayDraft=editor;
    status.textContent='Есть несохранённые изменения';
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(save.disabled)return;
    const record={};
    for(const [key,input] of fields) {
      if(input.value.trim())record[key]=input.type==='number'?input.valueAsNumber:input.value;
    }
    view.dayDraft=editor;
    for(const control of form.elements)control.disabled=true;
    status.textContent='Сохраняем…';
    try {
      await view.plugin.commit(dailyPlanChange(date,baseline,record));
    } catch(error) {
      status.textContent=`Не сохранено. ${error.message}`;
      for(const control of form.elements)control.disabled=false;
      save.focus({preventScroll:true});
      return;
    }
    view.dayDraft=null;
    if(view.tab===0&&!view.legacyOverview) {
      view.render();
      const feedback=view.pane.querySelector('.lo-day-save [role=status]');
      if(feedback) {
        feedback.textContent=`Сохранено · ${date}`;
        feedback.tabIndex=-1;
        feedback.focus({preventScroll:true});
      }
    }
  };
  return editor;
}

// Portable boundary: adapters receive only the immutable, reviewed request.
const profiles={
  daily:['Daily planner','Turn one priority into a timed plan.',
    '00–05 min   Define one visible result.\n05–25 min   Work on it without switching tasks.\n25–30 min   Check the result and write down the next step.'],
  decision:['Decision reviewer','Compare options, risks and reversibility.',
    'List two options. For each, name the cost of being wrong. Test the cheaper assumption first and set a date to reconsider.'],
  learning:['Learning coach','Build a short practice and recall loop.',
    'Try one example from memory. Check it against a reference. Explain the gap in one sentence and retry tomorrow.'],
  custom:['Custom','Follow the role and format in the prompt.',
    'Define the role, the task and the output format. Add one example of a successful result.']
};
const models=['gpt-4.1-mini','gpt-4.1'];
const endpoint='https://api.openai.com/v1/responses';
const looksSensitive=t=>/sk-[a-z0-9_-]{12,}|bearer\s+\S+|(?:api[_ -]?key|password|secret)\s*[:=]\s*\S+/i.test(t);
function reviewAgent({profile,prompt,provider='demo',model,secretName}) {
  if(!Object.hasOwn(profiles,profile)||!filled(prompt)||looksSensitive(prompt))return null;
  const [name,instructions]=profiles[profile];
  if(provider==='demo')return Object.freeze({provider,profile,name,prompt});
  if(provider!=='openai'||!models.includes(model)||typeof secretName!=='string'||
    !/^[a-z0-9-]{1,100}$/.test(secretName)||looksSensitive(secretName))return null;
  return Object.freeze({provider,profile,name,prompt,model,secretName,
    instructions:`${name}: ${instructions}`,max_output_tokens:500,store:false});
}
const demoAdapter={
  async run({profile,prompt}) {
    return `Brief · ${prompt}\n\n${profiles[profile][2]}`;
  }
};
function responsesAdapter(storage,send) {
  return {async run({model,prompt,instructions,max_output_tokens,store,secretName}) {
    if(typeof send!=='function'||typeof storage?.getSecret!=='function')return;
    const key=await storage.getSecret(secretName);
    if(typeof key!=='string'||!key.trim()||/\s/.test(key)||prompt.includes(key))return;
    const response=await send(endpoint,{
      method:'POST',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
      headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
      body:JSON.stringify({model,input:prompt,instructions,max_output_tokens,store}),
      signal:AbortSignal.timeout(45000)
    });
    if(!response.ok)return;
    const data=await response.json();
    if(data?.status!=='completed'||data.error||!Array.isArray(data.output))return;
    const parts=[];
    for(const msg of data.output) {
      if(msg?.type!=='message'||msg.role!=='assistant'||!Array.isArray(msg.content))return;
      for(const part of msg.content) {
        if(part?.type!=='output_text'||typeof part.text!=='string')return;
        parts.push(part.text);
      }
    }
    const text=parts.join('\n');
    if(!text.includes(key)&&!parts.join('').includes(key))return text;
  }};
}
function agentHarness(adapters) {
  let pending,busy=false;
  return {
    preview(draft){if(!busy)return pending=reviewAgent(draft);},
    cancel(){pending=null;},
    async run(review,confirmed=false) {
      if(busy||!pending||pending!==review||(review.provider==='openai'&&confirmed!==true))return;
      pending=null;
      busy=true;
      try {
        const text=await adapters[review.provider].run(review);
        if(typeof text==='string'&&text.trim()&&text.length<=8000&&!looksSensitive(text))return text;
      } catch { /* Transport and provider exceptions may contain sensitive text. */ }
      finally {busy=false;}
    }
  };
}

function agentPanel(view,p) {
  const root=box(p,'lo-agents');
  const draft={profile:'daily',provider:'demo',model:models[0]};
  const adapters={demo:demoAdapter};
  const harness=agentHarness(adapters);
  const bar=box(root,'lo-agent-bar');
  const status=el(bar,'strong');
  el(bar,'span','Session only  /  No vault access');
  const clear=button(bar,'Clear session',()=>{
    harness.cancel();
    root.replaceChildren();
    view.agentRoot=null;
    view.render(0);
  });
  const cards=box(root,'lo-agent-cards');
  const grid=box(root,'lo-agent-grid');
  const editor=panel(grid,'01  /  Draft');
  const provider=field(editor,'Mode','demo','',{demo:'Local demo · free',openai:'OpenAI · paid request'});
  const settings=box(editor,'lo-agent-settings');
  const prompt=field(editor,'Your prompt','','textarea');
  prompt.placeholder='I have 30 minutes to outline a workshop. Where do I start?';
  prompt.spellcheck=false;
  prompt.autocomplete='off';
  hint(editor,'Use non-sensitive text only. Never paste a key here.');
  const preview=button(editor,'Preview request',show,'lo-primary');
  const output=panel(grid,'02  /  Review & run');
  const body=box(output,'lo-agent-body');
  body.setAttribute('aria-live','polite');
  const buttons=[];
  let busy=false;
  function reset(){
    harness.cancel();
    body.replaceChildren();
    status.textContent=draft.provider==='demo'?'●  Local demo · offline':'OpenAI · paid mode';
    hint(body,draft.provider==='demo'?'Preview your brief, then run a fixed planning template. No AI or network.':'Review the exact input and instructions before sending. No automatic requests.');
  }
  for(const [id,[name,description]] of Object.entries(profiles)) {
    const card=button(cards,'',()=>{
      draft.profile=id;
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===card)));
      reset();
    },'lo-agent-card',name);
    buttons.push(card);
    card.setAttribute('aria-pressed',String(id===draft.profile));
    el(card,'strong',name);
    el(card,'span',description);
  }
  prompt.oninput=reset;
  provider.onchange=()=>{
    settings.replaceChildren();
    draft.provider=provider.value;
    draft.secretName='';
    delete adapters.openai;
    reset();
    if(draft.provider!=='openai')return;
    try {
      const storage=view.app.secretStorage;
      if(typeof storage?.getSecret!=='function'||typeof SecretComponent!=='function'||
        typeof globalThis.fetch!=='function'||typeof globalThis.AbortSignal?.timeout!=='function')throw Error();
      const model=field(settings,'Model',draft.model,'',Object.fromEntries(models.map(m=>[m,m])));
      model.onchange=()=>{draft.model=model.value;reset();};
      hint(settings,'Choose an Obsidian secret by name. Selection lasts for this session only.');
      const picker=new SecretComponent(view.app,box(settings));
      picker.onChange(name=>{
        if(!busy&&draft.provider==='openai'&&settings.contains(model)){
          draft.secretName=name;
          reset();
        }
      });
      adapters.openai=responsesAdapter(storage,globalThis.fetch.bind(globalThis));
    } catch {
      settings.replaceChildren();
      hint(settings,'Secure picker or transport unavailable. Live mode disabled.');
    }
  };
  function show(){
    reset();
    const r=harness.preview({...draft,prompt:prompt.value});
    body.replaceChildren();
    if(!r||!adapters[draft.provider]) {
      harness.cancel();
      hint(body,'Enter a non-sensitive prompt (1–4,000 characters). Paid mode also requires a supported secret name.');
      return;
    }
    const paid=r.provider==='openai';
    el(body,'strong',paid?`${r.model} · ${endpoint}`:`${r.name} · local template`);
    if(paid)el(body,'p',`Instructions: ${r.instructions}`);
    el(body,'small','Exact prompt');
    el(body,'p',r.prompt,'lo-agent-text');
    if(paid)hint(body,'One billable request at OpenAI API rates. Cost varies with model and input + output tokens (max 500 output). Total unknown. store: false. No retries.');
    const run=button(body,paid?'Confirm cost & send once':'Run local demo',async()=>{
      if(busy||!body.contains(run)||!view.contentEl.contains(root)||!view.plugin.views.has(view))return;
      busy=true;
      const controls=[...buttons,provider,prompt,preview,run,clear];
      controls.forEach(c=>c.disabled=true);
      settings.hidden=true;
      run.textContent='Running…';
      const result=await harness.run(r,paid);
      busy=false;
      controls.forEach(c=>c.disabled=false);
      settings.hidden=false;
      body.replaceChildren();
      el(body,'strong',result?`${r.name} · ${paid?'OpenAI':'Local result'}`:'No usable result');
      el(body,'p',result||'Check the secret, model and connection. No retry was made. A sent request may still incur charges.','lo-agent-text');
    },'lo-primary');
  }
  reset();
  return root;
}

class LifeView extends ItemView {
  constructor(leaf,plugin) {
    super(leaf);
    this.plugin=plugin;
    this.tab=0;
    this.page=0;
    this.query='';
    this.sort='last';
    this.index=false;
    this.historyLimit=30;
    this.positions=new Map();
  }
  getViewType(){return VIEW;}
  getDisplayText(){return '12WX | Life OS';}
  getIcon(){return 'compass';}
  async onOpen() {
    this.contentEl.classList.add('los');
    this.plugin.views.add(this);
    this.render();
    if(!this.plugin.local) void this.plugin.refresh();
  }
  async onClose(){this.plugin.views.delete(this);this.agentRoot=null;}
  agents(p){
    if(this.agentRoot)p.appendChild(this.agentRoot);
    else this.agentRoot=agentPanel(this,p);
  }
  openTab(i) {
    if(!Number.isInteger(i) || !TABS[i] || this.tab===i)return;
    this.positions.set(this.tab,this.pane.scrollTop);
    this.tab=i;
    this.render(this.positions.get(i)??0);
    this.pane.focus({preventScroll:true});
  }
  edit(type,entry,seed){new Editor(this,type,entry,seed).open();}
  quick(kind,entry){new QuickAction(this,kind,entry).open();}
  showThoughts(parent,themeId=null,limit=Infinity) {
    const all=(this.plugin.store.data.thoughts||[]).filter(t=>themeId==null||t.themes.some(theme=>theme.id===themeId))
      .sort((a,b)=>b.saved.localeCompare(a.saved));
    const list=box(parent,'lo-thought-list');
    if(!all.length)hint(list,themeId?'К этой теме ещё нет мыслей.':'Запишите мысль кнопкой вверху. Она появится здесь и в «Знаниях».');
    for(const thought of all.slice(0,limit)) this.thoughtRow(list,thought);
    if(all.length>limit)button(list,`Все мысли · ${all.length}`,()=>this.openLibrary('thought'));
  }
  thoughtRow(list,thought) {
      const row=box(list,'lo-line');
      el(row,'small',`Мысль · ${stamp(thought.at)}${thought.themes.length?' · '+thought.themes.map(t=>t.label).join(' / '):''}`);
      const short=thought.text.length>150;
      el(row,'p',short?thought.text.slice(0,150)+'…':thought.text);
      const links=box(row,'lo-actions');
      this.link(links,'Открыть мысль',thought.path);
      if(short||thought.themes.length) {
        const details=el(row,'details',null,'lo-details');
        el(details,'summary','Текст и источники');
        if(short)el(details,'p',thought.text).style.whiteSpace='pre-wrap';
        for(const theme of thought.themes)this.link(details,theme.label,theme.note);
      }
  }
  meta(p,e) {
    hint(p,`${e.source} · ${freshness(e.at)}`);
    if(e.sourceNote) this.link(p,'Заметка-источник',e.sourceNote);
  }
  showBookStatus(p,e) {
    const row=box(p,'lo-row');
    const status=e.status!=='reading'?BOOK_STATUS[e.status]:
      e.currentReading?'Читаю сейчас':e.sourceDate?'Архив · чтение':'Отметка о чтении';
    el(row,'span',status,`lo-badge lo-${e.status}`);
    el(row,'small',e.progressAt?`Прогресс · ${shortDay(e.progressAt)}`:
      e.sourceDate?`Источник · ${shortDay(e.sourceDate)}`:`Запись · ${shortDay(e.at)}`);
  }
  bookEvidence(p,e,editable=false) {
    const links=box(p,'lo-actions');
    button(links,'Обновить прогресс',()=>this.quick('progress',e),'lo-primary',`Обновить прогресс: ${e.title}`);
    const details=el(p,'details',null,'lo-details');
    el(details,'summary','Подробнее');
    if(e.notes.trim())el(details,'p',e.notes).style.whiteSpace='pre-wrap';
    const dates=[`Источник: ${e.source}`,e.sourceDate?`Дата источника: ${e.sourceDate}`:'Дата источника неизвестна'];
    if(e.finishedDate)dates.push(`Дата завершения: ${e.finishedDate}`);
    el(details,'small',dates.join(' · '));
    el(details,'small',`Запись: ${stamp(e.at)}`);
    for(const [label,path] of [['Источник',e.sourceNote],['Документ',e.bookNote]]) {
      if(!path)continue;
      if(noteFile(this.app.vault,path))this.link(links,label,path);
      else el(details,'small',`${label} · недоступно`);
    }
    if(editable)this.controls(details,e);
  }
  controls(p,e) {
    const a=box(p,'lo-actions');
    button(a,'Изменить',()=>this.edit(e.type,e),'',`Изменить: ${e.title}`);
    button(a,'Удалить',()=>new Editor(this,e.type,e,{},true).open(),'lo-danger',`Удалить: ${e.title}`);
  }
  mutate(fn) {
    this.plugin.commit(fn).catch(err=>{new Notice(err.message);this.render();});
  }
  list(type){return this.plugin.store.data.entries.filter(e=>e.type===type).sort(byDate);}
  buildFrame() {
    const root=this.contentEl;
    root.replaceChildren();
    const wrap=box(root,'lo-wrap'), header=el(wrap,'header',null,'lo-head');
    const brand=box(header);
    el(brand,'small','12WX | Life OS');
    this.heading=el(brand,'h1');
    this.dateLabel=el(header,'small');
    this.captureButton=button(header,'Записать мысль',()=>this.plugin.captureThought(),'lo-capture lo-primary');
    this.refreshButton=button(header,'Обновить',()=>this.plugin.refresh(),'','Обновить локальные отчёты');
    this.refreshButton.setAttribute('aria-live','polite');
    const nav=el(wrap,'nav',null,'lo-nav');
    nav.setAttribute('aria-label','Разделы');
    this.switcher=el(nav,'select',null,'lo-switch');
    this.switcher.setAttribute('aria-label','Перейти в раздел');
    this.switcher.onchange=()=>this.openTab(Number(this.switcher.value));
    this.navItems=[];
    for(const [title,tabs] of NAV_GROUPS) {
      const group=box(nav,'lo-navgroup');
      el(group,'small',title);
      for(const i of tabs) {
        el(this.switcher,'option',`${title}  /  ${TABS[i]}`).value=String(i);
        const b=button(group,TABS[i],()=>this.openTab(i));
        this.navItems[i]=b;
        b.onkeydown=event=>{
          const order=NAV_GROUPS.flatMap(([,indexes])=>indexes);
          const n=order.indexOf(i);
          const target={ArrowDown:(n+1)%order.length,ArrowUp:(n+order.length-1)%order.length,Home:0,End:order.length-1}[event.key];
          if(typeof target!=='number')return;
          event.preventDefault();
          this.navItems[order[target]].focus({preventScroll:true});
        };
      }
    }
    this.pane=el(wrap,'main',null,'lo-main');
    this.pane.tabIndex=-1;
  }
  render(scroll=this.pane?.scrollTop??0) {
    if(!this.pane)this.buildFrame();
    const plugin=this.plugin,p=this.pane;
    this.dateLabel.textContent=new Date().toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
    this.heading.textContent=TABS[this.tab];
    this.refreshButton.textContent=plugin.loading?'Чтение…':'Обновить';
    this.refreshButton.disabled=!!(plugin.loading||plugin.invalid);
    this.captureButton.disabled=!!plugin.invalid;
    this.captureButton.textContent=plugin.pendingThought||plugin.store.data?.draft?'Продолжить черновик':'Записать мысль';
    this.switcher.querySelector('option').textContent=`Сегодня · ${shortDay(today())}`;
    this.switcher.value=String(this.tab);
    this.navItems.forEach((b,i)=>{
      b.className=i===this.tab?'is-active':'';
      b.setAttribute('aria-current',i===this.tab?'page':'false');
    });
    p.setAttribute('aria-label',TABS[this.tab]);
    const active=p.ownerDocument.activeElement;
    const restore=this.dayDraft?.form.contains(active);
    p.replaceChildren();
    if(plugin.invalid) {
      el(p,'p','Не удалось прочитать data.json. Запись заблокирована. Проверьте схему и перезапустите плагин.','lo-warn');
      return;
    }
    if(plugin.failed) el(p,'p','Не удалось обновить отчёты. Повторите чтение.','lo-warn');
    [this.todayPage,this.money,this.people,this.needs,this.skills,this.goals,this.quests,this.journal,this.knowledge,this.books,this.lifeMap,this.agents][this.tab].call(this,p);
    p.scrollTop=scroll;
    if(restore&&p.contains(active))active.focus({preventScroll:true});
  }
  todayPage(p) {
    const toggle=()=>{
      this.legacyOverview=!this.legacyOverview;
      this.render(0);
      this.pane.focus({preventScroll:true});
    };
    if(this.legacyOverview) {
      button(p,'Вернуться к сегодняшнему дню',toggle);
      return this.overview(p);
    }
    const date=today(), data=this.plugin.store.data, plan=data.dailyPlans?.[date];
    const {received,spent}=dailyFacts(data,date);
    const page=box(p,'lo-today'), summary=box(page,'lo-day-summary');
    el(summary,'small',`${shortDay(date)} · Тип дня: ${DAY_TYPES[plan?.type??'']}${plan?.result?' · Цель дня':''}`);
    el(summary,'h2',plan?.result??(plan?.type==='rest'?'День отдыха':'Какой результат важен сегодня?'));
    if(plan?.proof)el(summary,'p',`Подтверждение: ${plan.proof}`);
    const facts=box(summary,'lo-day-facts');
    const hours=value=>value==null?'Нет данных':`${value.toLocaleString('ru-RU')} ч`;
    for(const [label,value] of [
      ['Получено сегодня · по журналу',received??'Нет данных'],['Сон',hours(plan?.sleep)],
      ['От двери до двери',hours(plan?.hours)],['Этап · вручную',DAY_STAGES[plan?.stage??'']]
    ]) {
      const item=box(facts);
      el(item,'small',label);el(item,'strong',value);
      if(item===facts.firstChild&&spent!=null)el(item,'small',`Расходы: ${spent}`);
    }
    const actions=box(page,'lo-actions');
    this.link(actions,'Входящие · журнал',SEVER_MESSAGE_INDEX);
    this.link(actions,'Встречи и сообщества','05 Decisions/Встречи и сообщества - январь 2027.md');
    button(actions,'Прежний обзор',toggle);
    const editor=this.dayDraft??dayEditor(this,date,plan);
    if(editor.date!==date) {
      el(page,'p',`Черновик за ${editor.date}. День сменился. Скопируйте нужный текст и отмените правки, чтобы открыть сегодняшний план.`,'lo-warn');
    } else hint(page,'Все поля необязательны. Пусто — нет данных. Сводка обновится после сохранения.');
    page.appendChild(editor.form);
    const previous=Object.keys(data.dailyPlans??{}).filter(day=>day!==date).sort().reverse();
    const history=el(page,'details',null,'lo-day-history');
    el(history,'summary','Предыдущие дни · '+previous.length);
    if(!previous.length)hint(history,'История появится после сохранения плана в другой день.');
    else {
      const selection=field(history,'Дата',previous[0],'select',Object.fromEntries(previous.map(day=>[day,day])));
      const details=box(history,'lo-day-history-details');
      const draw=()=>{
        details.replaceChildren();
        const day=selection.value, saved=data.dailyPlans[day];
        if(!saved)return;
        const money=dailyFacts(data,day);
        const rows=[
          ['Тип дня',DAY_TYPES[saved.type??'']],
          ['Главный результат',saved.result],['Этап · вручную',DAY_STAGES[saved.stage??'']],
          ['Подтверждение',saved.proof],['Получено по журналу финансов',money.received],['Расходы по журналу финансов',money.spent],
          ['Сон, ч',saved.sleep],['От двери до двери, ч',saved.hours],['Чтение, мин',saved.reading],
          ['Встречи',saved.meetings],['Следующий шаг',saved.next],['Восстановление',saved.recovery],
          ['Личное время',saved.personal],['Круг общения',saved.circle],
          ['Факт',saved.fact],['Интерпретация',saved.interpretation],['Альтернативное объяснение',saved.alternative],['В моей власти',saved.control]
        ];
        for(const [label,value] of rows)if(value!=null&&value!==''){
          const row=box(details,'lo-pair');el(row,'small',label);el(row,'strong',String(value));
        }
      };
      selection.onchange=draw;draw();
    }
    el(page,'h2','Материалы');
    const links=box(page,'lo-actions'), vault=this.app.vault;
    for(const [title,path,pattern] of DAY_READERS) {
      let target=path;
      if(pattern&&!noteFile(vault,path)) {
        const matches=vault.getAbstractFileByPath('05 Decisions')?.children?.filter(
          f=>f.extension==='md'&&pattern.test(f.name)
        );
        if(matches?.length===1)target=matches[0].path;
      }
      this.link(links,title,target);
    }
  }
  overview(p) {
    const data=this.plugin.store.data;
    const {name,initials,points,level,progress}=character(data);
    const hud=panel(p,null,'lo-character'), identity=box(hud,'lo-identity');
    el(identity,'div',initials,'lo-avatar').setAttribute('aria-hidden','true');
    const person=box(identity,'lo-person');
    el(person,'small',`Уровень ${level} · ${points} XP`);
    el(person,'h2',name);
    meter(person,`До следующего уровня: ${100-points%100} XP`,progress);
    button(identity,'Изменить имя',()=>this.edit('profile',data.profile||{name:DEFAULT_NAME}));
    const stats=box(hud,'lo-stats');
    const periods=morning(this.list('quest'));
    const goals=this.list('goal');
    for(const [label,value] of [
      ['Темы на карте',this.plugin.graph?.status==='ok'?this.plugin.graph.nodes.length:'—'],
      ['Цели достигнуты',`${goals.filter(g=>goalRatio(g)===1).length} / ${goals.length}`],
      ['Навыки с документом',this.list('skill').filter(e=>e.verified).length]
    ]) {
      const stat=box(stats);
      el(stat,'small',label);el(stat,'strong',value);
    }
    const day=box(p,'lo-morning');
    for(const [key,label] of Object.entries(PERIODS)) {
      const count=periods[key].length;
      const b=button(day,'',()=>{this.period=key;this.positions.delete(6);this.openTab(6);},'',`${label}: ${count}`);
      el(b,'small',label);el(b,'strong',count);
    }
    el(day,'small','Только локальные квесты · календарь не подключён','lo-calendar');
    renderSeverWeight(this,p);
    renderSeverMessages(this,p,true);
    const grid=box(p,'lo-dashboard');
    const tile=(title,action,fn,cls='')=>{
      const s=panel(grid,null,cls),row=box(s,'lo-row');
      el(row,'h2',title);
      button(row,action,fn);
      return s;
    };
    const totals=finances(data.entries);
    const balances=[...totals].filter(([,t])=>t.balance);
    const funds=tile('Личные средства',balances.length?'Обновить баланс':'Добавить снимок',
      ()=>this.quick('balance',balances.length===1?balances[0][1].balance:null),'lo-hero');
    if(!balances.length) hint(funds,'Остаток неизвестен. Укажите сумму и дату вручную.');
    for(const [currency,t] of balances) {
      const row=box(funds,'lo-row');
      el(row,'strong',cash(t.balance.amount,currency),'lo-money');
      el(row,'span',stale(t.balance.at)?'Старше 24 ч':'До 24 ч',stale(t.balance.at)?'lo-badge lo-warn':'lo-badge');
      el(funds,'small',`Снимок · ${stamp(t.balance.at)} · ${t.balance.source}`);
      if(t.balance.sourceNote)this.link(funds,'Заметка-источник',t.balance.sourceNote);
    }
    const next=periods.pending[0];
    const task=tile('Следующий квест',next?'Все квесты':'Новый квест',()=>{
      if(next){this.period='';this.openTab(6);}else this.edit('quest');
    },'lo-next');
    if(next) {
      el(task,'strong',next.title);
      this.meta(task,next);
      button(task,'Отметить выполнение',()=>this.quick('quest',next),'lo-primary',`Отметить выполнение: ${next.title}`);
    } else hint(task,periods.done.length?'На сегодня больше нет открытых квестов.':'На сегодня нет задач. Добавьте одну, когда будете готовы.');
    const debt=tile('Долги и обязательства','Финансы',()=>this.openTab(1),'lo-debts');
    const targets=[...totals].filter(([,t])=>t.target);
    if(!targets.length)hint(debt,'Нет записей о долгах или обязательствах.');
    for(const [currency,t] of targets) {
      for(const [title,amount,bound] of [['Мой долг',t.debt,t.lower],['Обязательства',t.obligation,false],['Минимум к покрытию',t.target,true]]) {
        const row=box(debt,'lo-pair');
        el(row,'small',title);
        el(row,'strong',amount?(bound?'≥ ':'')+cash(amount,currency):'—');
      }
    }
    const entries=this.list('need');
    const needs=tile('Состояние','Отметить состояние',()=>this.quick('checkin'),'lo-condition');
    const mini=box(needs,'lo-mini-needs');
    for(const name of NEEDS) {
      const e=entries.find(e=>e.title===name);
      const cell=box(mini);
      el(cell,'small',name);
      el(cell,'strong',e?`${e.score}/10`:'Нет оценки');
      if(e) {
        meter(cell,name,e.score/10);
        el(cell,'small',shortDay(e.at),stale(e.at)?'lo-warn':'');
      }
    }
    const goal=goals.find(g=>goalRatio(g)<1)||goals[0];
    const focus=tile('Цель',goal?'Все цели':'Добавить цель',()=>goal?this.openTab(5):this.edit('goal'),'lo-focus');
    if(goal) {
      const ratio=goalRatio(goal);
      el(focus,'strong',`${goal.title} · ${Math.floor(ratio*100)}%`);
      meter(focus,goal.title,ratio);
      const step=goal.steps.find(s=>!s.done);
      if(step) hint(focus,`Далее: ${step.title}`);
      else if(!goal.steps.length) hint(focus,`${goal.current} / ${goal.target}`);
      this.meta(focus,goal);
    } else hint(focus,'Выберите результат и запишите первый этап.');
    const books=this.list('book');
    const book=books.find(b=>b.status==='reading'&&b.currentReading)||books.find(b=>b.status==='reading');
    const reading=tile('Чтение',books.length?'Библиотека':'Добавить книгу',()=>books.length?this.openTab(9):this.edit('book'),'lo-reading');
    if(book) {
      this.showBookStatus(reading,book);
      el(reading,'strong',book.title);
      el(reading,'small',book.author);
      const ratio=bookProgress(book);
      if(ratio!==null) meter(reading,book.title,ratio);
      hint(reading,bookProgressText(book));
      this.bookEvidence(reading,book);
    } else hint(reading,books.length?'Нет книг со статусом «В процессе».':'Добавьте книгу и выберите её статус.');
    const list=morningContacts(this.plugin.local?.contacts||[],this.list('contact'));
    const friends=panel(p,null),heading=box(friends,'lo-row');
    el(heading,'h2','Недавние и избранные');
    button(heading,'Все связи',()=>this.openTab(2));
    if(!list.length)hint(friends,'Пока нет избранных или датированной переписки.');
    const strip=box(friends,'lo-contacts-strip');
    for(const {contact:c,manual:e,recent} of list) {
      const row=box(strip,'lo-person-row');
      el(row,'strong',`${e?.favorite?'★ ':''}${c.name}`);
      el(row,'small',c.last?`${recent?'Последнее · ':''}${shortDay(c.last)} · ${c.count.toLocaleString('ru-RU')} сообщ.`:'Нет даты переписки');
      el(row,'small',e?.score!=null?`Моя оценка: ${e.score}/10`:'Нет моей оценки');
      const path=noteFile(this.app.vault,c.person_note)?c.person_note:c.note;
      if(noteFile(this.app.vault,path))this.link(row,'Карточка',path);
      else button(row,'Моя запись',()=>this.edit('contact',e,{title:c.name,key:c.chat_key}),'',`Моя запись: ${c.name}`);
    }
    const thoughts=panel(p,null),title=box(thoughts,'lo-row');
    el(title,'h2','Последние мысли');
    button(title,'Поиск в знаниях',()=>this.openLibrary('all'));
    button(title,'Карта жизни',()=>this.openTab(10));
    this.showThoughts(thoughts,null,3);
    renderInbox(this,thoughts,true);
  }
  funds(p) {
    const s=panel(p,null,'lo-hero');
    const top=box(s,'lo-row');
    el(top,'h2','Личные средства');
    button(top,'Добавить операцию',()=>this.edit('money',null,{kind:'income'}),'lo-primary');
    button(top,'Новый снимок',()=>this.quick('balance'));
    hint(s,'Ручные снимки, без связи с банком. Итог за всё время = получено − потрачено. Планы, долги и операции не меняют снимок.');
    const totals=finances(this.plugin.store.data.entries);
    if(!totals.size) {
      el(s,'div','Баланс неизвестен','lo-money');
      hint(s,'Доходы, расходы и долги пока не указаны.');
    }
    for(const [currency,t] of totals) {
      const line=box(s,'lo-line');
      el(line,'div',t.balance?cash(t.balance.amount,currency):`${currency} · нет снимка`,t.balance?'lo-money':'lo-badge');
      if(t.balance) this.meta(line,t.balance);
      if(t.previous) {
        el(line,'small',`Предыдущий снимок · ${cash(t.previous.amount,currency)}`);
        this.meta(line,t.previous);
      }
      if(t.confirmed) {
        el(line,'h3','Подтверждённые операции');
        const metrics=box(line,'lo-metrics');
        for(const [label,value] of [['Доход',t.income],['Расход',t.expense],['Итог',t.net]]) {
          const d=box(metrics);
          el(d,'small',label);
          el(d,'strong',cash(value,currency));
        }
      }
      if(t.lastActual) hint(line,`Последняя операция · ${freshness(t.lastActual)} · ручной учёт`);
      if(!PLAN_KINDS.some(kind=>t[kind]))continue;
      el(line,'h3','Планы и долги');
      const plan=box(line,'lo-plan');
      for(const kind of PLAN_KINDS) {
        const cell=box(plan);
        el(cell,'small',KINDS[kind]);
        el(cell,'strong',t[kind]?(kind==='debt' && t.lower?'≥ ':'')+cash(t[kind],currency):'—');
      }
      if(t.target)el(line,'p',`Цель покрытия · долг + обязательства: ≥ ${cash(t.target,currency)}`,'lo-accent');
    }
  }
  money(p) {
    this.funds(p);
    const entries=this.list('money');
    if(!entries.length)return;
    const s=panel(p,'Журнал финансов');
    const filters=box(s,'lo-tools');
    const kind=field(filters,'Тип записи',this.moneyKind||'','',{'':'Все записи',...KINDS});
    const list=box(s);
    const draw=()=>{
      list.replaceChildren();
      const items=entries.filter(e=>!kind.value||e.kind===kind.value);
      if(!items.length)hint(list,'Записей этого типа пока нет.');
      for(const e of items) {
        const line=box(list,'lo-line');
        el(line,'small',KINDS[e.kind],'lo-badge');
        el(line,'strong',`${e.title} · ${e.lower?'≥ ':''}${cash(e.amount,e.currency)}`);
        this.meta(line,e);
        this.controls(line,e);
      }
    };
    kind.onchange=()=>{this.moneyKind=kind.value;draw();};
    button(filters,'Добавить запись',()=>this.edit('money',null,{kind:kind.value||'expense'}));
    draw();
  }
  needs(p) {
    const s=panel(p,'Мои шкалы');
    const entries=this.list('need');
    button(s,'Отметить состояние',()=>this.quick('checkin'),'lo-primary');
    renderSeverWeight(this,p);
    if(this.list('journal').some(e=>/^Вес: \d{1,4},\d{2} кг$/.test(e.title)))
      button(s,'Старые записи веса в дневнике',()=>this.openLibrary('journal','Вес:'));
    const grid=box(p,'lo-grid');
    for(const title of new Set([...NEEDS,...entries.map(e=>e.title)])) {
      const records=entries.filter(x=>x.title===title);
      const item=box(grid,'lo-card');
      el(item,'h3',title);
      if(!records.length) {
        hint(item,'Нет оценки');
        button(item,'Оценить',()=>this.edit('need',null,{title}),'',`Оценить: ${title}`);
      }
      let older;
      for(const [index,e] of records.entries()) {
        if(index===1) {
          older=el(item,'details',null,'lo-details');
          el(older,'summary',`Ранее · ${records.length-1}`);
        }
        const row=box(older||item,'lo-line');
        el(row,'strong',`${e.score}/10`);
        meter(row,title,e.score/10);
        this.meta(row,e);
        this.controls(row,e);
      }
    }
    button(s,'Добавить шкалу',()=>this.edit('need'));
    button(s,'История изменений',()=>this.openTab(7));
  }
  skills(p) {
    const items=this.list('skill');
    const s=panel(p,'Мой опыт');
    hint(s,`С документом: ${items.filter(e=>e.verified).length} · уровень указывает пользователь`);
    button(s,'Добавить навык',()=>this.edit('skill'),'lo-primary');
    const grid=box(p,'lo-grid');
    for(const e of items) {
      const card=box(grid,'lo-card');
      el(card,'h3',e.score===null?e.title:`${e.title} · ${e.score}/10`);
      if(e.score===null) hint(card,'Уровень не оценён');
      else meter(card,e.title,e.score/10);
      el(card,'small',e.verified?'Документ указан':e.score===null?'Без документа':'Самооценка','lo-badge');
      this.meta(card,e); this.controls(card,e);
    }
  }
  goals(p) {
    const s=panel(p,'Цели и этапы');
    const goals=this.list('goal');
    button(s,'Добавить цель',()=>this.edit('goal'),'lo-primary');
    if(!goals.length) hint(s,'Задайте этапы или измеримую цель.');
    for(const e of goals) {
      const line=box(s,'lo-line'), ratio=goalRatio(e);
      el(line,'strong',`${e.title} · ${Math.floor(ratio*100)}%`);
      meter(line,e.title,ratio);
      if(!e.steps.length) hint(line,`${e.current} / ${e.target}`);
      else e.steps.forEach((step,i)=>{
        const f=check(line,step.title,step.done);
        f.onchange=()=>this.mutate(data=>update(data,e,{...e,at:now(),
          steps:e.steps.map((v,j)=>j===i?{...v,done:f.checked}:v)}));
      });
      this.meta(line,e);
      this.controls(line,e);
    }
  }
  quests(p) {
    const s=panel(p,`Задания · ${xp(this.plugin.store.data)} XP`);
    const actions=box(s,'lo-tools');
    const filter=field(actions,'Период',this.period||'','',{'':'Все квесты',...PERIODS});
    filter.onchange=()=>{this.period=filter.value;this.render();this.pane.querySelector('select').focus({preventScroll:true});};
    button(actions,'Новый квест',()=>this.edit('quest'),'lo-primary');
    const rank=e=>completedQuest(e)?2:e.day===today()?0:1;
    const all=this.list('quest');
    const entries=this.period?morning(all)[this.period]:all.sort((a,b)=>rank(a)-rank(b)||b.day.localeCompare(a.day));
    if(!entries.length) hint(s,this.period?'В этой группе пока нет квестов.':'Добавьте задачу и выберите день. Выполнение принесёт 10 XP.');
    for(const e of entries) {
      const line=box(s,'lo-line');
      el(line,'small',e.day===today()?'Сегодня':shortDay(e.day),'lo-badge');
      el(line,'strong',e.title);
      this.meta(line,e);
      if(completedQuest(e)) el(line,'p',`Выполнено · ${stamp(e.completed)} · +10 XP`,'lo-accent');
      else button(line,'Отметить выполнение',()=>this.quick('quest',e),'',`Отметить выполнение: ${e.title}`);
      this.controls(line,e);
    }
  }
  journal(p) {
    const notes=panel(p,'Личные записи');
    button(notes,'Новая запись',()=>this.edit('journal'),'lo-primary');
    for(const e of this.list('journal')) {
      const line=box(notes,'lo-line');
      el(line,'p',e.title).style.whiteSpace='pre-wrap';
      this.meta(line,e); this.controls(line,e);
    }
    const s=panel(p,'История состояния и квестов');
    const history=this.plugin.store.data.history;
    if(!history.length) hint(s,'Пока нет изменений.');
    for(const h of history.slice(-this.historyLimit).reverse()) {
      const line=box(s,'lo-line'),e=h.entry;
      el(line,'small',`${stamp(h.at)} · ${{add:'Добавлено',edit:'Изменено',delete:'Удалено',complete:'Выполнено'}[h.action]}`);
      el(line,'p',`${e.title} · ${e.type==='need'?e.score+'/10':e.day} · ${e.source}`);
      if(e.sourceNote) this.link(line,'Заметка-источник',e.sourceNote);
    }
    if(history.length>this.historyLimit) button(s,'Показать ещё',()=>{this.historyLimit+=30;this.render();});
  }
  link(p,title,path) {
    if(!noteFile(this.app.vault,path)) {el(p,'small',`${title} · недоступно`);return;}
    button(p,title,async()=>{
      try {
        const file=noteFile(this.app.vault,path);
        if(!file) throw Error();
        await this.app.workspace.getLeaf('tab').openFile(file);
      } catch {new Notice('Заметка недоступна');}
    });
  }
  people(p) {
    const local=this.plugin.local;
    const s=panel(p,'Контакты и переписка');
    const report=local?.reports.find(r=>r.path.endsWith('/contacts.csv'));
    hint(s,`contacts.csv · ${freshness(report?.mtime)}${report?.status==='ok'?'':' · '+(report?.status||'Нет данных')}`);
    const controls=box(s,'lo-tools');
    const query=field(controls,'Поиск по имени',this.query,'search');
    const sort=field(controls,'Сортировка',this.sort,'',{
      last:'Недавние',name:'По имени',count:'По сообщениям',activity:'По индексу активности',favorite:'Избранные сначала',score:'По моей оценке'
    });
    const toggle=check(s,'Индекс активности переписки',this.index);
    const formula=hint(s,'Индекс 0–10 = 5 × max(0, 1 − дней с последнего сообщения / 100) + 5 × min(1, сообщений / 500). Округление до десятых. Только объём и давность в выгрузке, не доверие и не качество отношений.');
    const results=box(p);
    const own=new Map(this.list('contact').map(e=>[e.key,e]));
    const all=(local?.contacts||[]).slice();
    const keys=new Set(all.map(c=>c.chat_key));
    for(const e of own.values()) if(!keys.has(e.key)) all.push({name:e.title,chat_key:e.key});
    const draw=()=>{
      results.replaceChildren();
      formula.hidden=!this.index;
      const key=c=>own.get(c.chat_key);
      const clock=Date.now();
      const metric=c=>({
        count:c.count??-1,last:Date.parse(c.last)||0,favorite:Number(!!key(c)?.favorite),
        score:key(c)?.score??-1,name:0,activity:this.sort==='activity'?activity(c,clock)??-1:0
      })[this.sort];
      const filtered=all.filter(c=>c.name.toLocaleLowerCase('ru').includes(this.query.trim().toLocaleLowerCase('ru')))
        .sort((a,b)=>metric(b)-metric(a)||a.name.localeCompare(b.name,'ru'));
      const pages=Math.max(1,Math.ceil(filtered.length/24));
      this.page=Math.min(this.page,pages-1);
      const move=delta=>{
        this.page+=delta;
        draw();
        p.scrollTop=0;
        results.tabIndex=-1;
        results.focus({preventScroll:true});
      };
      const pager=()=>{
        const row=box(results,'lo-actions');
        if(pages>1)button(row,'Назад',()=>move(-1)).disabled=this.page===0;
        el(row,'small',`${this.page+1} / ${pages} · найдено: ${filtered.length}`).setAttribute('aria-live','polite');
        if(pages>1)button(row,'Далее',()=>move(1)).disabled=this.page+1>=pages;
      };
      pager();
      if(!filtered.length) {
        hint(results,all.length?'Попробуйте другое имя.':'Для списка нужен сводный contacts.csv. Проверьте источник в разделе «Знания».');
        if(all.length)button(results,'Очистить поиск',()=>{query.value='';query.oninput();query.focus({preventScroll:true});});
        else button(results,'Проверить отчёты',()=>this.openTab(8));
      }
      const grid=box(results,'lo-grid');
      for(const c of filtered.slice(this.page*24,this.page*24+24)) {
        const card=box(grid,'lo-card'),e=key(c);
        el(card,'h3',`${e?.favorite?'★ ':''}${c.name}`);
        if(c.count!=null) {
          el(card,'small',`Переписка · ${shortDay(c.first)} — ${shortDay(c.last)}`);
          el(card,'p',`${c.count.toLocaleString('ru-RU')} сообщ. · вход. ${c.incoming} · исх. ${c.outgoing}${c.unknown?` · без метки ${c.unknown}`:''}`);
          if(this.index) {
            const index=activity(c,clock);
            el(card,'small',`Активность переписки: ${index===null?'нет данных':index.toLocaleString('ru-RU')+'/10'}`,'lo-badge');
          }
          const links=box(card,'lo-actions');
          if(noteFile(this.app.vault,c.person_note)) this.link(links,'Карточка',c.person_note);
          if(c.note!==c.person_note && noteFile(this.app.vault,c.note))this.link(links,'Хронология',c.note);
          if(!links.children.length)el(links,'small','Заметка недоступна');
        } else hint(card,'Нет строки в текущей выгрузке');
        el(card,'p',e?.score!=null?`Моя оценка отношений: ${e.score}/10`:'Отношения не оценены','lo-line lo-accent');
        if(e) {
          if(e.hidden) hint(card,'Скрыто из обзора');
          if(e.note) el(card,'p',e.note);
          this.meta(card,e); this.controls(card,e);
        } else button(card,'Оценка и избранное',()=>this.edit('contact',null,{title:c.name,key:c.chat_key}),'',`Оценка и избранное: ${c.name}`);
      }
      if(pages>1)pager();
    };
    query.oninput=()=>{this.query=query.value;this.page=0;draw();};
    sort.onchange=()=>{
      this.sort=sort.value;
      if(this.sort==='activity')this.index=toggle.checked=true;
      this.page=0;draw();
    };
    toggle.onchange=()=>{
      this.index=toggle.checked;
      if(!this.index && this.sort==='activity'){this.sort=sort.value='last';this.page=0;}
      draw();
    };
    draw();
  }
  books(p) {
    const all=this.list('book');
    const s=panel(p), header=box(s,'lo-row');
    const total=el(header,'h2',all.length?'':'Полка пока пуста');
    total.setAttribute('aria-live','polite');
    button(header,'Добавить книгу',()=>this.edit('book'),'lo-primary');
    if(!all.length) {
      this.bookQuery=this.bookStatus='';
      hint(s,'Укажите название и автора первой книги, затем выберите статус чтения.');
      return;
    }
    const counts=box(s,'lo-counts');
    for(const [status,label] of Object.entries(BOOK_STATUS))
      el(counts,'span',`${label}: ${all.filter(e=>e.status===status).length}`);
    const tools=box(s,'lo-tools');
    const query=field(tools,'Поиск по книгам',this.bookQuery,'search');
    query.placeholder='Название, автор или заметки';
    const status=field(tools,'Статус',this.bookStatus??'','',{'':'Все статусы',...BOOK_STATUS});
    const sort=field(tools,'Сортировка',this.bookSort??'recent','',{
      recent:'Недавние',title:'По названию',author:'По автору',rating:'По оценке',progress:'По прогрессу'
    });
    const reset=button(tools,'Сбросить поиск и фильтр',()=>{
      query.value=status.value='';
      draw();
      query.focus();
    });
    const shelf=box(p,'lo-shelf');
    const draw=()=>{
      this.bookQuery=query.value;
      this.bookStatus=status.value;
      this.bookSort=sort.value;
      const books=selectBooks(all,this.bookQuery,this.bookStatus,this.bookSort);
      reset.disabled=!query.value && !status.value;
      total.textContent=reset.disabled?`На полке: ${all.length}`:`Найдено: ${books.length} из ${all.length}`;
      shelf.replaceChildren();
      if(!books.length) hint(shelf,'Книги не найдены. Измените запрос или сбросьте поиск и фильтр.');
      for(const e of books) {
        const card=el(shelf,'article',null,'lo-card lo-book');
        this.showBookStatus(card,e);
        el(card,'h3',e.title);
        el(card,'p',e.author);
        const ratio=bookProgress(e);
        const pages=bookProgressText(e);
        el(card,'small',pages+(e.rating===null?'':` · ${e.rating}/10`));
        if(ratio!==null) meter(card,`Прогресс чтения: ${e.title}`,ratio);
        this.bookEvidence(card,e,true);
      }
    };
    query.oninput=status.onchange=sort.onchange=draw;
    draw();
  }

  lifeMap(p) {
    const graph=this.plugin.graph, s=panel(p,null,'lo-map');
    const head=box(s,'lo-map-head'), intro=box(head);
    el(intro,'h2','Карта тем');
    const thoughts=box(p,'lo-map-thoughts');
    if(graph?.status!=='ok' || !graph.nodes.length) {
      this.mapSelectedId=null;
      if(!graph)hint(s,'Чтение карты…');
      else if(graph.status!=='ok')el(s,'p',graph.status,'lo-warn');
      else hint(s,'В срезе пока нет тем.');
      el(s,'small',GRAPH_PATH);
      this.showThoughts?.(thoughts,null);
      return;
    }
    el(intro,'small',`Локальный срез · ${stamp(graph.generated)}`);
    const query=el(head,'input',null,'lo-map-search');
    query.type='search';
    query.placeholder='Найти тему или группу';
    query.setAttribute('aria-label','Поиск по темам и группам');
    query.value=this.mapQuery??'';
    const reset=button(head,'Все темы',()=>{select(null);query.focus({preventScroll:true});},'lo-map-reset','Все темы · сбросить поиск и выбор');
    const caption=box(s,'lo-map-caption'), legend=box(caption,'lo-map-key');
    const status=el(caption,'small',null,'lo-map-status');
    status.setAttribute('aria-live','polite');
    const body=box(s,'lo-map-body'), plot=box(body,'lo-map-plot');
    plot.setAttribute('role','group');
    plot.setAttribute('aria-label','Темы. Стрелки — переход, Enter — выбор, Escape — сброс.');
    const side=el(body,'aside',null,'lo-map-side');
    side.setAttribute('aria-label','Связи тем');
    const info=el(s,'details',null,'lo-details lo-map-info');
    el(info,'summary','Как читать карту');
    el(info,'p',graph.method);
    hint(info,'Размер точки отражает число упоминаний темы. Толщина линии — сумму ссылок и совместных упоминаний. По этим данным нельзя установить причину.');
    hint(info,'Выберите тему, чтобы увидеть все её прямые связи. Стрелки — переход между темами, Enter или пробел — выбор, Esc — сброс.');
    el(info,'small',GRAPH_PATH);

    // Staggered rows reserve a non-overlapping label area. Each group takes the
    // nearest free slot in turn, so even uneven groups keep their own centre.
    const total=graph.nodes.length, rows=Math.ceil(total/3.5), height=Math.max(320,rows*69+4);
    body.style.setProperty('--map-h',`${height}px`);
    const slots=[];
    for(let r=0;r<rows;r++) {
      const cols=Math.floor((r+1)*total/rows)-Math.floor(r*total/rows);
      for(let c=0;c<cols;c++)slots.push({
        x:Math.round(500+250*(c-(cols-1)/2)+(cols===4?12:35)*Math.sin(r*1.71+c*.81)),
        y:Math.round((r+.5)*(height-4)/rows-13+5*Math.sin(r*2.3+c*1.5))
      });
    }
    const centres={Work:[.24,.22],Creative:[.75,.21],Resources:[.485,.49],Life:[.23,.78],Growth:[.745,.76]};
    const groups=[];
    for(const [group,name] of Object.entries(GRAPH_GROUPS)) {
      const topics=graph.nodes.filter(n=>n.group===group).sort((a,b)=>b.count-a.count || (a.id<b.id?-1:1));
      if(!topics.length)continue;
      el(legend,'span',`${name} ${topics.length}`,`lo-map-${group}`);
      const [x,y]=centres[group], distance=t=>(t.x/1000-x)**2+(t.y/height-y)**2;
      groups.push({topics,free:slots.slice().sort((a,b)=>distance(b)-distance(a))});
    }
    const points=new Map();
    for(let i=0;points.size<total;i++)for(const {topics,free} of groups) {
      if(!topics[i])continue;
      while(free.at(-1).node)free.pop();
      const point=free.pop();
      point.node=topics[i];
      points.set(point.node.id,point);
    }
    if(!points.has(this.mapSelectedId))this.mapSelectedId=null;
    const doc=plot.ownerDocument, svgTag=tag=>doc.createElementNS('http://www.w3.org/2000/svg',tag);
    const svg=doc.createElementNS?svgTag('svg'):null;
    if(svg) {
      svg.setAttribute('class','lo-map-lines');
      svg.setAttribute('viewBox',`0 0 1000 ${height}`);
      svg.setAttribute('preserveAspectRatio','none');
      svg.setAttribute('aria-hidden','true');
      plot.appendChild(svg);
    }
    const overview=graphEdges(graph);
    const weight=e=>e.links+e.coMentions;
    const peak=overview.length?Math.max(1,weight(overview[0])):1;
    const lines=(edges,selected)=>{
      if(!svg)return;
      svg.replaceChildren();
      for(const edge of edges) {
        const a=points.get(edge.a), b=points.get(edge.b), path=svgTag('path');
        const mx=(a.x+b.x)/2, my=(a.y+b.y)/2;
        const cx=mx+Math.sign(mx-500)*Math.min(60,Math.abs(a.y-b.y)*.2);
        const cy=my-Math.min(42,my,Math.abs(a.x-b.x)*.1);
        const group=selected?.group || (a.node.group===b.node.group?a.node.group:'cross');
        path.setAttribute('class',`lo-map-edge lo-map-${group}${selected?' is-direct':''}`);
        path.setAttribute('d',`M${a.x} ${a.y} Q${Math.round(cx)} ${Math.round(cy)} ${b.x} ${b.y}`);
        path.setAttribute('stroke-width',String(.8+2.2*weight(edge)/peak));
        svg.appendChild(path);
      }
    };

    const normalize=t=>t.toLocaleLowerCase('ru').replace(/ё/g,'е').trim();
    const maxCount=graph.nodes.reduce((m,n)=>Math.max(m,n.count),1);
    let matches=[], lastTheme;
    const focusTopic=point=>{
      for(const t of slots)t.control.tabIndex=t===point?0:-1;
    };
    const select=id=>{
      this.mapQuery=query.value='';
      this.mapSelectedId=id;
      draw();
    };
    const escape=event=>{
      if(event.key!=='Escape' || reset.disabled)return false;
      event.preventDefault();
      event.stopPropagation?.();
      select(null);
      return true;
    };
    for(const t of slots) {
      const n=t.node, group=GRAPH_GROUPS[n.group];
      t.search=normalize(`${n.label} ${group}`);
      t.base=`lo-map-node lo-map-${n.group}`;
      const b=t.control=button(plot,n.label,()=>select(this.mapSelectedId===n.id?null:n.id),t.base,
        `${n.label} · ${group} · упоминаний: ${n.count}`);
      b.title=`${n.label} · ${group} · ${n.count}`;
      b.setAttribute('data-group',group);
      b.style.setProperty('--map-x',`${t.x/10}%`);
      b.style.setProperty('--map-y',`${100*t.y/height}%`);
      b.style.setProperty('--map-dot',`${8+Math.round(10*Math.sqrt(n.count/maxCount))}px`);
      b.onfocus=()=>focusTopic(t);
      b.onkeydown=event=>{
        if(escape(event))return;
        const i=matches.indexOf(t), end=matches.length-1;
        const prev=i>0?i-1:end, next=i<end?i+1:0;
        const index={ArrowLeft:prev,ArrowUp:prev,ArrowRight:next,ArrowDown:next,Home:0,End:end}[event.key];
        if(typeof index!=='number')return;
        event.preventDefault();
        matches[index]?.control.focus();
      };
    }
    const draw=()=>{
      const selected=points.get(this.mapSelectedId)?.node, key=normalize(query.value);
      matches=slots.filter(t=>t.search.includes(key));
      const hits=new Set(matches.map(t=>t.node.id));
      const edges=selected?graphEdges(graph,selected.id):key?overview.filter(e=>hits.has(e.a)||hits.has(e.b)):overview;
      const near=new Set(edges.flatMap(e=>[e.a,e.b]));
      reset.disabled=!query.value && !selected;
      status.textContent=key?`Найдено тем: ${matches.length} из ${total}`:selected?
        `Прямых связей: ${edges.length}`:`Тем: ${total} · связей: ${edges.length} из ${graph.edges.length}`;
      for(const {node,control,base} of slots) {
        control.disabled=!hits.has(node.id);
        control.className=base+(control.disabled?' is-miss':selected && !near.has(node.id) && selected!==node?' is-far':'');
        control.setAttribute('aria-pressed',String(node===selected));
      }
      focusTopic(points.get(this.mapSelectedId)??matches[0]);
      lines(edges,selected);
      side.replaceChildren();
      if(selected) {
        const top=box(side,`lo-map-current lo-map-${selected.group}`);
        el(top,'small',`${GRAPH_GROUPS[selected.group]} · упоминаний: ${selected.count}`);
        el(top,'h3',selected.label);
        const actions=box(top,'lo-actions');
        this.link(actions,'Заметка темы',selected.note);
        button(actions,'Записать мысль',()=>this.plugin.captureThought(selected),'lo-primary');
      }
      el(side,'h3',selected?'Соседние темы':key?'Связи найденных тем':'Сильные связи');
      if(!matches.length)hint(side,'Темы не найдены. Измените запрос.');
      else if(!edges.length)hint(side,key?'Среди сильных связей совпадений нет. Выберите тему для просмотра всех её связей.':'В срезе нет связей.');
      else {
        el(side,'small','Ссылки и совместные упоминания');
        const list=el(side,'ul',null,'lo-map-pairs');
        list.tabIndex=0;
        list.setAttribute('aria-label',selected?'Заметки соседних тем':'Пары по сумме ссылок и совместных упоминаний');
        for(const e of edges) {
          const a=points.get(e.a).node, b=points.get(e.b).node;
          const row=el(list,'li',null,'lo-map-pair');
          if(selected) {
            const other=a===selected?b:a;
            this.link(box(row,`lo-map-note lo-map-${other.group}`),other.label,other.note);
          } else {
            el(row,'span',a.label,`lo-map-${a.group}`);
            el(row,'span',b.label,`lo-map-${b.group}`);
          }
          el(row,'small',`Ссылок: ${e.links} · вместе: ${e.coMentions}`);
        }
      }
      if(lastTheme!==this.mapSelectedId) {
        lastTheme=this.mapSelectedId;
        thoughts.replaceChildren();
        this.showThoughts?.(thoughts,lastTheme);
      }
    };
    query.oninput=()=>{
      this.mapQuery=query.value;
      this.mapSelectedId=null;
      draw();
    };
    query.onkeydown=event=>{
      if(escape(event) || !matches.length || !['ArrowDown','ArrowUp','Enter'].includes(event.key))return;
      event.preventDefault();
      const t=event.key==='ArrowUp'?matches.at(-1):matches[0];
      if(event.key==='Enter')select(t.node.id);
      t.control.focus();
    };
    draw();
  }

  openLibrary(kind,query='') {
    this.library={kind,query,page:0};
    this.positions.delete(8);
    this.openTab(8);
    this.libraryInput.focus({preventScroll:true});
  }
  libraryPanel(p) {
    const state=this.library??={kind:'all',query:'',page:0};
    const s=panel(p,'База знаний','lo-library');
    const tools=box(s,'lo-library-tools');
    const query=this.libraryInput=field(tools,'Поиск в Life OS',state.query,'search');
    query.placeholder='Текст, тема, источник';
    const kind=field(tools,'Показать',state.kind,'',{
      all:'Всё',thought:'Мысли',journal:'Дневник',topic:'Темы карты',link:'Источники'
    });
    button(tools,'Сбросить',()=>{
      query.value='';kind.value='all';change();query.focus();
    });
    hint(s,'Вводите мысли, записи дневника или название источника. Последние сообщения из чата находятся в отдельном журнале ниже; старый архив доступен через поиск Obsidian (Ctrl+Shift+F).');
    const draft=this.plugin.pendingThought||this.plugin.store.data.draft;
    if(draft) {
      const resume=box(s,'lo-row');
      el(resume,'small',`Черновик · ${stamp(draft.updated)} · сохранение заметки не подтверждено`);
      button(resume,'Продолжить черновик',()=>this.plugin.captureThought());
    }
    const status=el(s,'p','','lo-library-status');
    status.setAttribute('role','status');
    const list=box(s,'lo-thought-list lo-library-results');
    const pages=box(s,'lo-library-pages');
    const normalize=text=>text.toLowerCase().replace(/ё/g,'е').replace(/(\d),(\d)/g,'$1.$2');
    const rows=[];
    const add=(kind,item,text)=>rows.push({kind,item,key:normalize(text)});
    for(const t of this.plugin.store.data.thoughts||[])
      add('thought',t,[t.text,...t.themes.map(x=>x.label)].join(' '));
    for(const e of this.list('journal'))add('journal',e,`${e.title} ${e.source}`);
    rows.sort((a,b)=>byDate(a.item,b.item));
    for(const node of this.plugin.graph?.nodes||[])add('topic',node,node.label);
    for(const [label,note] of LINKS)add('link',{label,note},label);
    const draw=()=>{
      const words=normalize(state.query.trim()).split(/\s+/);
      const recent=state.kind==='all'&&!state.query.trim();
      const hits=rows.filter(r=>(recent?!!r.item.at:state.kind==='all'||state.kind===r.kind)&&words.every(w=>r.key.includes(w)));
      const size=10,total=Math.ceil(hits.length/size);
      state.page=Math.min(state.page,Math.max(0,total-1));
      const start=state.page*size;
      status.textContent=hits.length?`${recent?'Мысли и дневник':'Найдено'}: ${hits.length} · показано ${start+1}–${Math.min(start+size,hits.length)}`:
        recent?'Здесь появятся мысли и записи дневника. Темы и источники уже можно искать по названию.':
        'Ничего не найдено. Измените запрос или сбросьте фильтр.';
      list.replaceChildren();pages.replaceChildren();
      for(const {kind,item} of hits.slice(start,start+size)) {
        if(kind==='thought'){this.thoughtRow(list,item);continue;}
        const row=box(list,'lo-line');
        if(kind==='journal') {
          el(row,'small',`Дневник · ${stamp(item.at)} · ${item.source}`);
          el(row,'p',item.title).style.whiteSpace='pre-wrap';
          if(item.sourceNote)this.link(row,'Заметка-источник',item.sourceNote);
          button(row,'Изменить запись',()=>this.edit('journal',item));
        } else {
          el(row,'small',kind==='topic'?'Тема карты':'Источник');
          this.link(row,item.label,item.note);
        }
      }
      if(total>1) {
        const turn=delta=>{state.page+=delta;draw();status.tabIndex=-1;status.focus();};
        button(pages,'Назад',()=>turn(-1)).disabled=!start;
        el(pages,'span',`${state.page+1} / ${total}`);
        button(pages,'Далее',()=>turn(1)).disabled=state.page+1>=total;
      }
    };
    const change=()=>{state.query=query.value;state.kind=kind.value;state.page=0;draw();};
    query.oninput=kind.onchange=change;
    draw();
  }
  knowledge(p) {
    const local=this.plugin.local;
    const home=panel(p,'Быстрый переход');
    const shortcuts=box(home,'lo-actions');
    this.link(shortcuts,'На главную базы','00 Dashboard/Начало.md');
    this.link(shortcuts,'Конспекты и идеи','08 Intellectual Atlas/prophecy/03-prophecy-start.md');
    this.libraryPanel(p);
    renderSeverMessages(this,p);
    renderInbox(this,p);
    const graph=this.plugin.graph;
    const map=panel(p,'Карта жизни');
    button(map,'Открыть карту',()=>this.openTab(10),'lo-primary');
    hint(map,`${GRAPH_PATH} · до 512 КиБ`);
    if(graph?.status==='ok') {
      el(map,'small',`${graph.nodes.length} тем · ${graph.edges.length} связей · ${freshness(graph.generated)}`);
      hint(map,graph.method);
      const details=el(map,'details',null,'lo-details');
      el(details,'summary','Заметки тем');
      const topics=box(details,'lo-actions');
      for(const node of graph.nodes)this.link(topics,node.label,node.note);
    } else el(map,'p',graph?.status||'Карта ещё не загружена','lo-warn');
    const s=panel(p,'Навигация по хранилищу');
    for(const [title,indices] of [['Переписка и поиск',[5,6,7,3]],['Карты и хронология',[0,1,2,13]],['Решения и работа',[8,9,10,11,12,4]]]) {
      el(s,'h3',title);
      const links=box(s,'lo-library-links');
      for(const i of indices)this.link(links,...LINKS[i]);
    }
    const info=el(p,'details',null,'lo-panel lo-details');
    el(info,'summary','Локальные отчёты · даты и ограничения');
    const bytes=(local?.reports||[]).reduce((n,r)=>n+(r.status==='ok'?r.size:0),graph?.status==='ok'?graph.size:0);
    const storage=new TextEncoder().encode(JSON.stringify(this.plugin.store.data)).length;
    hint(info,`Чтение: ${freshness(this.plugin.checked)} · принято ${bytes.toLocaleString('ru-RU')} Б · записи плагина ≈ ${storage.toLocaleString('ru-RU')} Б.`);
    hint(info,'Дата файла не гарантирует полноту выгрузки. Голосовые сегменты не проверены. Объявления не считаются доходом. Тексты новых сообщений из локального дневного журнала читаются отдельно; полный исторический архив не сканируется этим плагином.');
    hint(info,'Лимиты: контакты — 2 МиБ и 10 000 строк; площадки — 8 МиБ и 50 000 строк; JSON — 512 КиБ каждый.');
    const grid=box(info,'lo-grid');
    for(const r of local?.reports||[]) {
      const card=box(grid,'lo-card');
      el(card,'h3',r.title);
      hint(card,r.path);
      el(card,'small',`${freshness(r.mtime)} · ${r.size??'—'} Б`);
      if(r.status!=='ok') el(card,'p',r.status,'lo-warn');
      for(const [name,value] of r.items) {
        const row=box(card,'lo-row');
        el(row,'span',name);
        el(row,'strong',value);
      }
    }
  }
}

class LifePlugin extends Plugin {
  async onload() {
    this.views=new Set();
    this.store=new LifeStore(this);
    try {await this.store.init();} catch {this.invalid=true;}
    this.capture=new CaptureEngine(this);
    setupLiveInbox(this);
    this.registerView(VIEW,leaf=>new LifeView(leaf,this));
    this.addRibbonIcon('compass','Life OS: открыть панель',()=>this.activate());
    this.addCommand({id:'open-dashboard',name:'Life OS: открыть панель',callback:()=>this.activate()});
    this.addCommand({id:'capture-thought',name:'Life OS: записать мысль',callback:()=>this.captureThought()});
    this.registerInterval(window.setInterval(()=>{
      for(const v of this.views) {
        if(![2,8,9,10,11].includes(v.tab) && !v.contentEl.contains(v.contentEl.ownerDocument.activeElement)) v.render();
      }
    },60000));
  }
  async captureThought(theme) {
    if(this.invalid){new Notice('Запись заблокирована: проверьте data.json.');return;}
    if(this.publishing){new Notice('Дождитесь сохранения мысли.');return;}
    if(this.thoughtModal){this.thoughtModal.input.focus();return;}
    if(!this.graph)this.graph=await loadGraph(this.app.vault);
    if(this.thoughtModal||this.publishing)return;
    this.thoughtModal=new ThoughtModal(this,theme);
    this.thoughtModal.open();
  }
  onunload() {this.thoughtModal?.close();}
  async activate() {
    const ws=this.app.workspace;
    let leaf=ws.getLeavesOfType(VIEW)[0];
    if(!leaf) {
      leaf=ws.getLeaf('tab');
      await leaf.setViewState({type:VIEW,active:true});
    }
    await ws.revealLeaf(leaf);
  }
  redraw() {
    // A detached pane must never turn a completed store write into a failed save.
    for(const v of this.views) {
      try {v.render();}
      catch {new Notice('Не удалось обновить представление Life OS. Откройте панель заново.');}
    }
  }
  async commit(fn) {
    await this.store.change(fn);
    this.redraw();
  }
  async updateWeights(item=null,previous=null) {
    try {
      this.weights=await weightRecords(this.app.vault,item,previous);
      this.weightError='';
    } catch(error) {
      if(item||previous)throw error;
      this.weightError='Не удалось прочитать Life OS Weight.json. Проверьте файл и нажмите «Обновить».';
    }
    // A delayed measurement read must not reset search or editing in another tab.
    for(const view of this.views)if(view.tab===3) {
      try {view.render();}
      catch {new Notice('Не удалось обновить раздел «Состояние». Откройте его заново.');}
    }
  }
  refresh() {
    if(this.invalid)return;
    if(this.loading)return this.refreshTask;
    this.refreshTask=this.readLocal();
    return this.refreshTask;
  }
  async readLocal() {
    this.loading=true;
    this.redraw();
    try {
      const [local,graph]=await Promise.all([loadReports(this.app.vault),loadGraph(this.app.vault),
        null]);
      this.local=local;
      this.graph=graph;
      this.checked=Date.now();
      this.failed=false;
    } catch {this.failed=true;}
    finally {this.loading=false;this.redraw();}
  }
}
module.exports=LifePlugin;
module.exports.dailyPlanChange=dailyPlanChange;
module.exports.dailyFacts=dailyFacts;
