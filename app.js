/* Colt iOS PWA — V1.7
   Ultra-compact layout, cleaned formatting (monospace money, right-aligned),
   fixed list density, no seed/preset numbers.
*/
const SCREENS = ["home","budget","tasks","stats","settings"];
const DB_NAME = 'colt-app'; const DB_VERSION = 8;
let idb;

// ---------- DB ----------
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME, DB_VERSION);r.onupgradeneeded=(e)=>{const db=e.target.result;
  if(!db.objectStoreNames.contains('transactions')){const s=db.createObjectStore('transactions',{keyPath:'id',autoIncrement:true});s.createIndex('byDate','date');}
  if(!db.objectStoreNames.contains('tasks')) db.createObjectStore('tasks',{keyPath:'id',autoIncrement:true});
  if(!db.objectStoreNames.contains('meta')) db.createObjectStore('meta',{keyPath:'key'});
};r.onsuccess=()=>{idb=r.result;res(idb);};r.onerror=()=>rej(r.error);});}
const store=(name,mode='readonly')=>idb.transaction([name],mode).objectStore(name);
const setMeta=(key,value)=>new Promise((res,rej)=>{const r=store('meta','readwrite').put({key,value});r.onsuccess=()=>res(true);r.onerror=()=>rej(r.error);});
const getMeta=(key)=>new Promise((res,rej)=>{const r=store('meta').get(key);r.onsuccess=()=>res(r.result?.value);r.onerror=()=>rej(r.error);});
const addTx=(o)=>new Promise((res,rej)=>{const r=store('transactions','readwrite').add(o);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const allTx=()=>new Promise((res,rej)=>{const r=store('transactions').getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error);});
const addTask=(text)=>new Promise((res,rej)=>{const r=store('tasks','readwrite').add({text,done:false,createdAt:Date.now()});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const toggleTask=(id)=>new Promise((res,rej)=>{const tx=idb.transaction(['tasks'],'readwrite');const s=tx.objectStore('tasks');const g=s.get(id);g.onsuccess=()=>{const it=g.result;if(!it)return res(false);it.done=!it.done;s.put(it).onsuccess=()=>res(true);};g.onerror=()=>rej(g.error);});
const delTask=(id)=>new Promise((res,rej)=>{const r=store('tasks','readwrite').delete(id);r.onsuccess=()=>res(true);r.onerror=()=>rej(r.error);});

// ---------- Utils ----------
const $=(sel)=>document.querySelector(sel);
const el=(t,a={},...c)=>{const n=document.createElement(t);for(const[k,v]of Object.entries(a)){if(k==='class')n.className=v;else if(k==='dataset')Object.assign(n.dataset,v);else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(v!=null)n.setAttribute(k,v);}for(const x of c)n.append(x instanceof Node?x:document.createTextNode(String(x)));return n;};
const fmt=(n)=>`$${(Math.round(n*100)/100).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const todayISO=()=>new Date().toISOString().slice(0,10);
const ymKey=(d)=>{const dt=new Date(d);return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;};

// ---------- Nav (delegated) ----------
function setupTabs(){
  const screens = SCREENS.map(id=>document.getElementById(id));
  const buttons = Array.from(document.querySelectorAll('.tabbar button'));
  function show(id){
    screens.forEach(s=>s.classList.toggle('active', s.id===id));
    buttons.forEach(b=>b.classList.toggle('active', b.dataset.screen===id));
    window.scrollTo({top:0, behavior:'instant'});
  }
  buttons.forEach(b=>b.addEventListener('click', ()=>show(b.dataset.screen)));
  document.body.addEventListener('click', (e)=>{
    const t = e.target.closest('[data-screen]'); if(!t) return;
    const s = t.getAttribute('data-screen'); if(SCREENS.includes(s)) show(s);
  });
}

// ---------- Renderers ----------
async function renderRecent(){
  const list=$('#recentList'); if(!list) return;
  const all=(await allTx()).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,6);
  list.innerHTML='';
  for(const t of all){
    const amount = `${t.type==='income'?'+':'-'}${fmt(Math.abs(t.amount))}`;
    list.append(el('li',{},
      el('div',{}, el('span',{class:'badge'}, t.category||t.type), el('div',{class:'meta'}, new Date(t.date).toLocaleDateString())) ),
      el('div',{}, el('span',{class:`amount mono ${t.type==='income'?'pos':'neg'}`}, amount ))
    ));
  }
}
async function renderTxList(){
  const list=$('#txList'); list.innerHTML=''; const all=(await allTx()).sort((a,b)=>new Date(b.date)-new Date(a.date));
  for(const t of all){
    const amount = `${t.type==='income'?'+':'-'}${fmt(Math.abs(t.amount))}`;
    list.append(el('li',{},
      el('div',{}, el('span',{class:'badge'}, t.category||t.type), el('div',{class:'meta'}, new Date(t.date).toLocaleDateString(), t.note?` • ${t.note}`:'')),
      el('div',{}, el('span',{class:`amount mono ${t.type==='income'?'pos':'neg'}`}, amount ))
    ));
  }
}
async function renderTasks(){
  const list=$('#taskList'); list.innerHTML='';
  const all=(await new Promise((res,rej)=>{const r=store('tasks').getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error);})).sort((a,b)=>a.done-b.done||a.createdAt-b.createdAt);
  for(const t of all){
    list.append(el('li',{},
      el('label',{}, el('input',{type:'checkbox',checked:t.done?'':'',onchange:async()=>{await toggleTask(t.id);renderTasks();}}),' ', t.text)
    ));
  }
}
async function refreshHomeStats(){
  const all=await allTx(); const ym=ymKey(new Date()); let inc=0,exp=0;
  for(const t of all){ if(ymKey(t.date)!==ym) continue; if(t.type==='income') inc+=Number(t.amount||0); else exp+=Number(t.amount||0); }
  $('#homeIncome').textContent=fmt(inc); $('#homeExpenses').textContent=fmt(exp); $('#homeNet').textContent=fmt(inc-exp);
}

// ---------- Chart (slimmer) ----------
function drawBars(ctx,labels,values,goal){
  const W=ctx.canvas.width,H=ctx.canvas.height; ctx.clearRect(0,0,W,H);
  const css=getComputedStyle(document.documentElement); ctx.fillStyle=css.getPropertyValue('--card')||'#0a0a0a'; ctx.fillRect(0,0,W,H);
  const pad=16,axis=16,innerW=W-pad*2,innerH=H-pad*2-axis; const maxVal=Math.max(...values,goal||0,10); const barW=Math.max(5, innerW/values.length*.7); const step=innerW/values.length;
  ctx.strokeStyle=css.getPropertyValue('--border')||'#1f1f1f'; ctx.lineWidth=1;
  for(let i=0;i<=3;i++){const y=pad+innerH-(innerH*i/3); ctx.beginPath(); ctx.moveTo(pad,y); ctx.lineTo(W-pad,y); ctx.stroke();}
  if(goal&&goal>0){const y=pad+innerH-(innerH*goal/maxVal); ctx.strokeStyle='#ef4444'; ctx.setLineDash([5,5]); ctx.beginPath(); ctx.moveTo(pad,y); ctx.lineTo(W-pad,y); ctx.stroke(); ctx.setLineDash([]);}
  ctx.fillStyle='#4ade80'; values.forEach((v,i)=>{const x=pad+i*step+(step-barW)/2; const h=innerH*(v/maxVal); ctx.fillRect(x,pad+innerH-h,barW,Math.max(2,h));});
  ctx.fillStyle='#9ca3af'; ctx.font='10px -apple-system, Inter, sans-serif'; labels.forEach((lb,i)=>{ if(i%Math.ceil(labels.length/8)!==0) return; ctx.fillText(lb,pad+i*step,H-3);});
}
async function drawChart(){
  const c=$('#chart'); const ctx=c.getContext('2d'); const all=await allTx(); const now=new Date(); const ym=ymKey(now);
  const days=new Date(now.getFullYear(),now.getMonth()+1,0).getDate(); const vals=Array.from({length:days},()=>0);
  for(const t of all){ if(t.type!=='expense') continue; if(ymKey(t.date)!==ym) continue; vals[new Date(t.date).getDate()-1]+=Number(t.amount||0); }
  const labels=vals.map((_,i)=>String(i+1)); const spent=vals.reduce((a,b)=>a+b,0);
  const goal=Number($('#budgetGoal').value || await getMeta('budgetGoal') || 0);
  drawBars(ctx,labels,vals,goal);
  $('#sumCarry').textContent=fmt(0); $('#sumEffective').textContent=fmt(goal||0); $('#sumSpent').textContent=fmt(spent);
}

// ---------- Category budgets (compact) ----------
async function catBudgets(){return (await getMeta('catBudgets'))||{};}
async function setCatBudget(cat,amt){const all=await catBudgets();all[cat]=Number(amt)||0;await setMeta('catBudgets',all);}
async function delCatBudget(cat){const all=await catBudgets();delete all[cat];await setMeta('catBudgets',all);}
async function spendByCatCurrent(){ const all=await allTx(); const ym=ymKey(new Date()); const sums={}; for(const t of all){ if(t.type!=='expense'||ymKey(t.date)!==ym) continue; const c=(t.category||'').trim(); sums[c]=(sums[c]||0)+Number(t.amount||0);} return sums; }
function barClass(p){ if(p>=100) return 'bar over'; if(p>=80) return 'bar warn'; return 'bar'; }
async function renderCatBudgets(){ const list=$('#catBudgetsList'); list.innerHTML=''; const budgets=await catBudgets(); const spent=await spendByCatCurrent(); const cats=Object.keys(budgets).sort((a,b)=>a.localeCompare(b));
  for(const c of cats){ const b=Number(budgets[c]||0), s=Number(spent[c]||0); const pct=b>0?Math.round((s/b)*100):0;
    const row=el('li',{}, el('div',{class:'budget-row'}, el('div',{class:'badge'},c), el('button',{class:'ghost',onclick:async()=>{await delCatBudget(c); renderCatBudgets();}},'✕')),
      el('div',{class:barClass(pct)}, el('div',{class:'fill',style:`width:${Math.min(100,(b?(s/b)*100:0))}%`})), el('div',{class:'budget-meta'}, `${fmt(s)} / ${fmt(b)} • ${pct}%`) );
    list.append(row);
  } }

// ---------- Forms (trimmed) ----------
function setupForms(){
  const txForm=$('#txForm'); txForm.querySelector('input[name=date]').value=todayISO();
  txForm.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd=new FormData(txForm);
    const obj={ type:fd.get('type'), amount:Number(fd.get('amount')), category:fd.get('category'), date:fd.get('date'), note:fd.get('note')||'' };
    if(!obj.amount||obj.amount<=0) return alert('Amount must be > 0');
    await addTx(obj); txForm.reset(); txForm.querySelector('input[name=date]').value=todayISO(); await renderAll();
  });
  const quick=$('#quickExpenseForm'); quick.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd=new FormData(quick); const amount=Number(fd.get('amount')); if(!amount||amount<=0) return alert('Amount must be > 0');
    await addTx({type:'expense', amount, category:fd.get('category'), date:todayISO(), note:fd.get('note')||''}); quick.reset(); await renderAll();
  });
  const taskForm=$('#taskForm'); taskForm.addEventListener('submit', async (e)=>{ e.preventDefault(); const fd=new FormData(taskForm); await addTask(fd.get('text')); taskForm.reset(); renderTasks(); });
  $('#budgetGoal').addEventListener('change', async(e)=>{await setMeta('budgetGoal', Number(e.target.value||0)); drawChart();});
  $('#themeToggle').addEventListener('change', async(e)=>{document.documentElement.dataset.theme=e.target.checked?'light':'dark'; await setMeta('theme',document.documentElement.dataset.theme);});
  const catForm=$('#budgetCatForm'); catForm.addEventListener('submit', async(e)=>{ e.preventDefault(); const fd=new FormData(catForm); const cat=(fd.get('cat')||'').trim(); const amt=Number(fd.get('amt')); if(!cat||!amt||amt<=0) return alert('Enter a category and a budget > 0'); await setCatBudget(cat,amt); catForm.reset(); await renderCatBudgets(); });
}

// ---------- RenderAll ----------
async function renderAll(){ await renderRecent(); await renderTxList(); await renderTasks(); await refreshHomeStats(); await renderCatBudgets(); await drawChart(); }

// ---------- SW / Tabs / Theme / Boot ----------
function setupSW(){ if('serviceWorker' in navigator){ window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js')); } }
async function initTheme(){ const t=(await getMeta('theme'))||'dark'; document.documentElement.dataset.theme=t; }
function setupTabs(){ const screens = SCREENS.map(id=>document.getElementById(id)); const buttons = Array.from(document.querySelectorAll('.tabbar button')); function show(id){ screens.forEach(s=>s.classList.toggle('active', s.id===id)); buttons.forEach(b=>b.classList.toggle('active', b.dataset.screen===id)); window.scrollTo({top:0, behavior:'instant'});} buttons.forEach(b=>b.addEventListener('click', ()=>show(b.dataset.screen))); document.body.addEventListener('click',(e)=>{const t=e.target.closest('[data-screen]'); if(!t) return; const s=t.getAttribute('data-screen'); if(SCREENS.includes(s)) show(s);}); }

(async function boot(){
  try{ await openDB(); }catch(e){ alert('IndexedDB failed.'); }
  setupTabs(); setupSW(); setupForms(); await initTheme();
  await renderAll();
})();