const {Plugin,ItemView,Modal,Notice,TFile,PluginSettingTab,Setting,requestUrl}=require('obsidian');
const C=(()=>{
'use strict';
let ROOT = '06-刷题与错题/本地刷题';
function setRoot(root){ROOT=root;}
function category(bank) {
 const id=bank.id||bank.bankId;
 const c=bank.category || (id.startsWith('dabao-')?{exam:'行测',subject:'言语',book:'大宝小宝',section:'超级刷题'+['一','二','三','四','五','六','七','八','九','十','十一','十二','十三','十四','十五'][Number(id.slice(6))-1]}:id==='xuerui-g1'?{exam:'行测',subject:'判断',book:'薛睿逻辑678',section:'第一组'}:null);
 if(!c||!['行测','面试','申论'].includes(c.exam))throw Error('请填写 category.exam：行测、面试或申论');
 if(c.exam==='行测'&&!['言语','政治','数量','资料','判断'].includes(c.subject))throw Error('行测科目需为言语、政治、数量、资料、判断');
 for(const val of [c.book,c.section,...(c.exam==='行测'?[c.subject]:[])])if(typeof val!=='string'||!val.trim()||/[\\/\\\\:*?"<>|\[\]#]/.test(val)||val.includes('..'))throw Error('分类名称不合法');
 return {...c};
}
function categoryPath(bank){const c=category(bank);return [c.exam,...(c.exam==='行测'?[c.subject]:[]),c.book].join('/');}
function wrongPath(e){return ROOT.replace(/\/本地刷题$/,'')+'/错题本/'+categoryPath(e)+'/'+category(e).section+'/'+e.qid+'.md';}
function validate(bank) {
 category(bank);
 if (!bank || !/^[a-zA-Z0-9_-]+$/.test(bank.id) || typeof bank.title !== 'string' || !Array.isArray(bank.questions)) throw Error('题库需要合法 id、title、questions');
 const ids = new Set();
 for (const q of bank.questions) {
  if (!/^[a-zA-Z0-9_-]+$/.test(q.id) || ids.has(q.id)) throw Error('题号无效或重复'); ids.add(q.id);
  if (typeof q.stem !== 'string' || !q.stem.trim() || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 8 || q.options.some(x => typeof x !== 'string')) throw Error('题干或选项不合法：'+q.id);
  if (q.verified !== true && q.verified !== false) throw Error('必须标明 verified：'+q.id);
  if(q.verified && (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length || !q.source || !q.source.path || !q.source.page)) throw Error('已核对题必须有答案与来源页：'+q.id);
  for (const p of [q.image, q.source && q.source.path].filter(Boolean)) if(typeof p !== 'string' || p.startsWith('/') || p.includes('..') || /^[a-z]+:/i.test(p)) throw Error('只支持库内安全相对路径');
 }
 return bank;
}
function result(bank,q,choice,id,at) { return {id,at,category:category(bank),bankId:bank.id,bankTitle:bank.title,qid:q.id,choice,answer:q.answer,correct:choice===q.answer,question:JSON.parse(JSON.stringify(q))}; }
function stats(events) {const correct=events.filter(e=>e.correct).length;return {total:events.length,correct,wrong:events.length-correct};}
function mistakes(events,bankId) {return new Set(events.filter(e=>e.bankId===bankId&&!e.correct).map(e=>e.qid));}
function letter(i){return String.fromCharCode(65+i);}
function wrongText(events){const q=events[events.length-1].question;return `# ${q.id} 错题记录\n\n${q.stem}\n\n${q.image?'![](<'+q.image+'>)\n\n':''}${q.options.map((o,i)=>letter(i)+'. '+o).join('\n\n')}\n\n**标准答案：${letter(q.answer)}**\n\n${q.explanation||'原资料未提供解析。'}\n\n来源：[[${q.source.path}#page=${q.source.page}|原题 PDF 第 ${q.source.page} 页]]\n\n累计答错：${events.filter(e=>!e.correct).length} 次\n\n| 时间 | 所选 | 结果 |\n| --- | --- | --- |\n${events.map(e=>`| ${e.at} | ${letter(e.choice)} | ${e.correct?'正确':'错误'} |`).join('\n')}\n`;}
return {get ROOT(){return ROOT;},setRoot,validate,result,stats,mistakes,wrongText,letter,category,categoryPath,wrongPath};

})();
const VIEW='local-exam-quiz';
class ImportModal extends Modal {
 constructor(app,plugin){super(app);this.plugin=plugin;}
 onOpen(){this.contentEl.createEl('h2',{text:'导入题库 JSON'});this.contentEl.createEl('p',{text:'只接收已整理的题库。verified=false 的题保留待核对，不进入刷题。不会上传资料。'});const input=this.contentEl.createEl('textarea',{cls:'lq-import'});const b=this.contentEl.createEl('button',{text:'校验并导入'});b.onclick=async()=>{try{const bank=C.validate(JSON.parse(input.value));const path=this.plugin.settings.bankDir+'/'+C.categoryPath(bank)+'/'+bank.id+'.json';if((await this.plugin.banks()).some(x=>x.id===bank.id)||this.app.vault.getAbstractFileByPath(path))throw Error('该题库已存在，请更换题库 id，避免覆盖');await this.plugin.put(path,JSON.stringify(bank,null,2));new Notice('已导入 '+bank.title);this.close();await this.plugin.open();}catch(e){new Notice(e.message);}};}
}
class QuizView extends ItemView {
 constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.exam='行测';this.subject='言语';this.busy=false;}
 getViewType(){return VIEW;}getDisplayText(){return '本地刷题';}getIcon(){return 'list-checks';}
 async onOpen(){await this.home();}
 button(parent,text,fn,cls=''){const b=parent.createEl('button',{text,cls});b.onclick=fn;return b;}
 progress(parent,value){const bar=parent.createDiv({cls:'lq-progress'});bar.createDiv().style.width=Math.min(100,value)+'%';}
 cleanStem(s){return String(s||'').replace(/\r/g,'').replace(/([A-Za-z0-9])\n([A-Za-z0-9])/g,'$1 $2').replace(/([。！？；：])\n/g,'$1\0').replace(/\n{2,}/g,'\0').replace(/\n/g,'').replace(/\0/g,'\n\n');}
 setupDoodle(wrap,barParent){const canvas=wrap.createEl('canvas',{cls:'lq-doodle-canvas'});const bar=(barParent||wrap).createDiv({cls:'lq-doodle-bar'});let drawing=false;this.doodleCanvas=canvas;this.doodleDirty=false;this.doodleOn=false;this.doodleColor='#d64541';
 const dpr=()=>window.devicePixelRatio||1;
 const size=()=>{const r=wrap.getBoundingClientRect();if(r.width<10||r.height<10)return;canvas.width=Math.round(r.width*dpr());canvas.height=Math.round(r.height*dpr());canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';const c=canvas.getContext('2d');c.lineWidth=2.6*dpr();c.lineCap='round';c.lineJoin='round';};
 requestAnimationFrame(()=>requestAnimationFrame(size));wrap.querySelectorAll('img').forEach(im=>im.addEventListener('load',size));
 const pt=e=>{const r=wrap.getBoundingClientRect();return [(e.clientX-r.left)*dpr(),(e.clientY-r.top)*dpr()];};
 canvas.addEventListener('pointerdown',e=>{if(!this.doodleOn)return;drawing=true;canvas.setPointerCapture(e.pointerId);const c=canvas.getContext('2d');const [x,y]=pt(e);c.strokeStyle=this.doodleColor;c.lineWidth=2.6*dpr();c.beginPath();c.moveTo(x,y);c.lineTo(x+0.01,y+0.01);c.stroke();this.doodleDirty=true;});
 canvas.addEventListener('pointermove',e=>{if(!drawing)return;const c=canvas.getContext('2d');const [x,y]=pt(e);c.lineTo(x,y);c.stroke();});
 const stop=()=>{drawing=false;};canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);
 const pen=this.button(bar,'画笔',()=>{this.doodleOn=!this.doodleOn;wrap.toggleClass('lq-doodle-on',this.doodleOn);pen.toggleClass('is-on',this.doodleOn);});
 this.button(bar,'清除',()=>{const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);this.doodleDirty=false;});
 const chips=[];for(const c of ['#d64541','#2369d6','#404040']){const chip=this.button(bar,'',()=>{this.doodleColor=c;chips.forEach(x=>x.toggleClass('is-color',x===chip));},'lq-color');chip.style.background=c;chip.toggleClass('is-color',c==='#d64541');chips.push(chip);}}
 async statsHome(){this.mode='stats';this.allEventsCache=await this.plugin.allEvents();if(this.weekOffset===undefined)this.weekOffset=0;if(!this.selectedDay){const has=new Set(this.allEventsCache.map(e=>e.at.slice(0,10)));const today=this.plugin.day();this.selectedDay=has.has(today)?today:[...has].sort().pop()||today;}this.drawStats();}
 dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
 parseDay(s){const a=s.split('-').map(Number);return new Date(a[0],a[1]-1,a[2]);}
 subjOf(e){try{const c=C.category(e);return c.exam==='行测'?c.subject:(c.exam||'其他');}catch(err){return '其他';}}
 heatLevel(n){return n<=0?0:n<=5?1:n<=15?2:n<=30?3:4;}
 drawStats(){
  const el=this.contentEl,sc=el.scrollTop;el.empty();el.addClass('lq');
  const all=this.allEventsCache||[],byDay=new Map();
  for(const e of all){const d=e.at.slice(0,10);byDay.set(d,(byDay.get(d)||0)+1);}
  const days=[...byDay.keys()].sort();
  let longest=0,run=0,prev=null;
  for(const d of days){const gap=prev?Math.round((this.parseDay(d)-this.parseDay(prev))/86400000):99;run=gap===1?run+1:1;longest=Math.max(longest,run);prev=d;}
  const today=this.plugin.day();let streak=0;const cur=this.parseDay(today);
  if(!byDay.has(today))cur.setDate(cur.getDate()-1);
  while(byDay.has(this.dayKey(cur))){streak++;cur.setDate(cur.getDate()-1);}
  const t=this.parseDay(today),last7=new Set();
  for(let i=0;i<7;i++){const d=new Date(t);d.setDate(t.getDate()-i);last7.add(this.dayKey(d));}
  const week7=all.filter(e=>last7.has(e.at.slice(0,10))).length;
  const hero=el.createDiv({cls:'lq-hero'});hero.createDiv({text:'STUDY / ACTIVITY',cls:'lq-eyebrow'});hero.createEl('h1',{text:'做题统计'});hero.createEl('p',{text:'按日记录做题节奏；点击热力图色块，查看当天每一道题的作答细节。'});
  const metrics=hero.createDiv({cls:'lq-metrics'});
  for(const [v,l] of [[all.length,'累计作答'],[days.length,'活跃天数'],[week7,'近 7 天'],[streak,'当前连续'],[longest,'最长连续']]){const m=metrics.createDiv();m.createEl('strong',{text:String(v)});m.createEl('span',{text:l});}
  const toolbar=el.createDiv({cls:'lq-toolbar'});
  this.button(toolbar,'← 题库首页',()=>this.home(),'lq-quiet');
  this.button(toolbar,'错题本',()=>this.wrongHome(),'lq-quiet');
  const heat=el.createDiv({cls:'lq-panel'});heat.createDiv({text:'DAILY ACTIVITY',cls:'lq-eyebrow'});heat.createEl('h2',{text:'每日做题热力图（近 52 周）'});
  heat.createEl('p',{text:'颜色越深，当天做题越多；点击任意一天查看明细。',cls:'lq-muted'});
  this.renderHeatmap(heat,byDay);
  const detail=el.createDiv({cls:'lq-panel'});detail.createDiv({text:'DAY DETAIL',cls:'lq-eyebrow'});this.renderDayDetail(detail,all,this.selectedDay);
  const week=el.createDiv({cls:'lq-panel'});week.createDiv({text:'WEEKLY SUBJECT MIX',cls:'lq-eyebrow'});this.renderWeekSubjects(week,all);
  el.scrollTop=sc;
 }
 renderHeatmap(parent,byDay){
  const wrap=parent.createDiv({cls:'lq-heat-wrap'});
  const cal=wrap.createDiv({cls:'lq-heat'});
  const labels=cal.createDiv({cls:'lq-heat-months'});
  const body=cal.createDiv({cls:'lq-heat-body'});
  const wd=body.createDiv({cls:'lq-heat-wdays'});
  for(const s of ['一','','三','','五','','日'])wd.createDiv({text:s,cls:'lq-heat-wday'});
  const grid=body.createDiv({cls:'lq-heat-grid'});
  const today=new Date(),end=new Date(today.getFullYear(),today.getMonth(),today.getDate());
  end.setDate(end.getDate()+((7-end.getDay())%7));
  const start=new Date(end);start.setDate(end.getDate()-52*7-6);
  let lastMonth=-1;
  for(let d=new Date(start);d<=end;d.setDate(d.getDate()+7)){
   const week=grid.createDiv({cls:'lq-heat-week'});
   if(d.getMonth()!==lastMonth&&d<=end){const tag=labels.createDiv({text:(d.getMonth()+1)+'月',cls:'lq-heat-month'});tag.style.left=String(Math.round((d-start)/86400000/7)*15)+'px';lastMonth=d.getMonth();}
   for(let i=0;i<7;i++){
    const day=new Date(d);day.setDate(d.getDate()+i);
    const key=this.dayKey(day),n=byDay.get(key)||0,future=day>end;
    const cell=week.createDiv({cls:'lq-heat-cell'});cell.addClass('lq-h'+this.heatLevel(n));if(future)cell.addClass('is-future');if(key===this.selectedDay)cell.addClass('is-selected');
    cell.setAttribute('title',key+'：'+n+' 题');
    cell.setAttribute('aria-label',key+'：'+n+' 题');
    if(!future)cell.onclick=()=>{this.selectedDay=key;this.drawStats();};
   }
  }
  const legend=wrap.createDiv({cls:'lq-heat-legend'});
  legend.createSpan({text:'少'});
  for(let i=0;i<=4;i++)legend.createDiv({cls:'lq-heat-cell'}).addClass('lq-h'+i);
  legend.createSpan({text:'多'});
 }
 renderDayDetail(parent,all,day){
  parent.createEl('h2',{text:'单日做题细节'});
  const list=all.filter(e=>e.at.slice(0,10)===day).sort((a,b)=>a.at.localeCompare(b.at));
  const graded=list.filter(e=>e.mode!=='self'),self=list.filter(e=>e.mode==='self');
  const ok=graded.filter(e=>e.correct).length;
  const bar=parent.createDiv({cls:'lq-day-bar'});
  this.button(bar,'← 前一天',()=>{this.selectedDay=this.dayKey(new Date(this.parseDay(day).getTime()-86400000));this.drawStats();},'lq-quiet');
  bar.createEl('strong',{text:day});
  this.button(bar,'后一天 →',()=>{this.selectedDay=this.dayKey(new Date(this.parseDay(day).getTime()+86400000));this.drawStats();},'lq-quiet');
  const sum=parent.createDiv({cls:'lq-muted'});
  sum.textContent='作答 '+list.length+' 题'+(graded.length?' · 判分 '+graded.length+' 题，正确 '+ok+' 题，正确率 '+Math.round(100*ok/graded.length)+'%':'')+(self.length?' · 自主练习 '+self.length+' 题':'');
  if(!list.length){parent.createEl('p',{text:'这一天没有作答记录。',cls:'lq-empty'});return;}
  const table=parent.createEl('table',{cls:'lq-hist'});table.addClass('lq-detail-table');
  const head=table.createTHead().insertRow();
  for(const h of ['时间','科目','题本 / 组别','题号','结果','所选 / 答案'])head.createEl('th',{text:h});
  const body=table.createTBody();
  for(const e of list){
   const tr=body.insertRow();
   const subj=this.subjOf(e);
   const cells=[e.at.slice(11,19),subj,(e.bankTitle||'')+' · '+(e.category&&e.category.section||''),e.qid,
    e.mode==='self'?'自主':(e.correct?'正确':'错误'),
    e.mode==='self'?(e.choice===null||e.choice===undefined?'未选':C.letter(Number(e.choice))):(C.letter(Number(e.choice))+' / '+C.letter(Number(e.answer)))];
   for(const c of cells)tr.createEl('td',{text:c});
   tr.addClass(e.mode==='self'?'lq-row-self':(e.correct?'lq-row-ok':'lq-row-bad'));
  }
 }
 renderWeekSubjects(parent,all){
  parent.createEl('h2',{text:'一周各科目做题分布'});
  const t=this.parseDay(this.plugin.day()),monday=new Date(t);
  monday.setDate(t.getDate()-((t.getDay()+6)%7)+this.weekOffset*7);
  const days=[];for(let i=0;i<7;i++){const d=new Date(monday);d.setDate(monday.getDate()+i);days.push(this.dayKey(d));}
  const inWeek=e=>days.includes(e.at.slice(0,10));
  const list=all.filter(inWeek);
  const counts=new Map(),matrix=new Map();
  for(const e of list){const s=this.subjOf(e);counts.set(s,(counts.get(s)||0)+1);if(!matrix.has(s))matrix.set(s,new Array(7).fill(0));matrix.get(s)[days.indexOf(e.at.slice(0,10))]++;}
  const subs=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a));
  const colors={'言语':'#4e79a7','判断':'#59a14f','数量':'#f28e2b','资料':'#e15759','政治':'#af7aa1','申论':'#76b7b2','面试':'#b07aa1','其他':'#9c9c9c'};
  const color=s=>colors[s]||'#8c8c8c';
  const bar=parent.createDiv({cls:'lq-day-bar'});
  this.button(bar,'← 上一周',()=>{this.weekOffset--;this.drawStats();},'lq-quiet');
  bar.createEl('strong',{text:days[0]+' ~ '+days[6]+'（共 '+list.length+' 题）'});
  this.button(bar,'下一周 →',()=>{if(this.weekOffset<0){this.weekOffset++;this.drawStats();}},'lq-quiet').disabled=this.weekOffset>=0;
  const legend=parent.createDiv({cls:'lq-week-legend'});
  for(const s of subs){const chip=legend.createDiv({cls:'lq-week-chip'});chip.createDiv({cls:'lq-week-dot'}).style.background=color(s);chip.createSpan({text:s+' '+counts.get(s)});}
  if(!list.length){parent.createEl('p',{text:'这一周还没有作答记录。',cls:'lq-empty'});return;}
  const chart=parent.createDiv({cls:'lq-week-chart'});
  const max=Math.max(1,...days.map((_,i)=>subs.reduce((n,s)=>n+(matrix.get(s)[i]||0),0)));
  days.forEach((day,i)=>{
   const col=chart.createDiv({cls:'lq-week-col'});
   const total=subs.reduce((n,s)=>n+(matrix.get(s)[i]||0),0);
   const h=Math.max(4,Math.round(95*total/max));
   const stack=col.createDiv({cls:'lq-week-stack'});stack.style.height=h+'px';
   for(const s of subs){const n=matrix.get(s)[i]||0;if(!n)continue;const seg=stack.createDiv({cls:'lq-week-seg'});seg.style.background=color(s);seg.style.height=Math.max(2,h*n/total)+'px';seg.setAttribute('title',day+' '+s+' '+n+' 题');}
   col.createDiv({text:String(total||''),cls:'lq-week-num'});
   col.createDiv({text:day.slice(5).replace('-','/'),cls:'lq-week-day'});
  });
  const table=parent.createEl('table',{cls:'lq-hist'});table.addClass('lq-week-table');
  const head=table.createTHead().insertRow();
  for(const h of ['科目',...days.map(d=>d.slice(5).replace('-','/')),'合计','占比'])head.createEl('th',{text:h});
  const body=table.createTBody();
  for(const s of subs){const tr=body.insertRow();tr.createEl('td',{text:s});let sum=0;for(const n of matrix.get(s)){tr.createEl('td',{text:n||''});sum+=n;}tr.createEl('td',{text:String(sum)});tr.createEl('td',{text:Math.round(100*sum/list.length)+'%'});}
  const totalRow=body.insertRow();totalRow.createEl('td',{text:'合计'});
  days.forEach((_,i)=>totalRow.createEl('td',{text:String(subs.reduce((n,s)=>n+(matrix.get(s)[i]||0),0))}));
  totalRow.createEl('td',{text:String(list.length)});totalRow.createEl('td',{text:'100%'});
 }

  async home(){this.mode='home';this.eventsCache=await this.plugin.events();this.banksCache=await this.plugin.banks();this.drawHome();}
 drawHome(){const el=this.contentEl;el.empty();el.addClass('lq');const all=this.eventsCache,banks=this.banksCache;const today=all.filter(e=>e.at.startsWith(this.plugin.day()));const s=C.stats(today);const hero=el.createDiv({cls:'lq-hero'});hero.createDiv({text:'STUDY / DAILY PRACTICE',cls:'lq-eyebrow'});hero.createEl('h1',{text:'每一道题，都算数。'});hero.createEl('p',{text:'从一道题开始，把薄弱点留在错题本。'});const metrics=hero.createDiv({cls:'lq-metrics'});for(const [value,label] of [[s.total,'今日作答'],[s.total?Math.round(s.correct/s.total*100)+'%':'—','今日正确率'],[new Set(all.filter(e=>!e.correct).map(e=>e.bankId+'/'+e.qid)).size,'历史错题']]){const m=metrics.createDiv();m.createEl('strong',{text:String(value)});m.createEl('span',{text:label});}
 const toolbar=el.createDiv({cls:'lq-toolbar'});const tabs=toolbar.createDiv({cls:'lq-tabs'});for(const exam of ['行测','面试','申论'])this.button(tabs,exam,()=>{this.exam=exam;if(this.mode==='wrong')this.drawWrong();else this.drawHome();},this.exam===exam?'active':'');this.button(toolbar,'＋ 导入题库',()=>new ImportModal(this.app,this.plugin).open(),'lq-quiet');this.button(toolbar,'错题本 '+(new Set(all.filter(e=>!e.correct).map(e=>e.bankId+'/'+e.qid)).size),()=>this.mode==='wrong'?this.home():this.wrongHome(),'lq-quiet'+(this.mode==='wrong'?' active':''));this.button(toolbar,'📊 学习统计',()=>this.statsHome(),'lq-quiet'+(this.mode==='stats'?' active':''));this.button(toolbar,'⇣⇡ 同步题库',async()=>{await this.plugin.syncBanks();this.home();},'lq-quiet');this.button(toolbar,'⇣⇡ 同步插件',()=>this.plugin.syncPlugin(),'lq-quiet');
 const layout=el.createDiv({cls:'lq-layout'}),side=layout.createDiv({cls:'lq-sidebar'}),main=layout.createDiv({cls:'lq-main'});side.createDiv({text:'学习科目',cls:'lq-eyebrow'});for(const subject of this.exam==='行测'?['言语','政治','数量','资料','判断']:['全部']){const n=banks.filter(b=>{const c=C.category(b);return c.exam===this.exam&&(this.exam!=='行测'||c.subject===subject);}).reduce((n,b)=>n+b.questions.length,0);this.button(side,subject+'  ·  '+n,()=>{this.subject=subject;this.drawHome();},'lq-subject '+(this.subject===subject?'active':''));}side.createEl('p',{text:'答错自动归档\n日志自动记录\n全部保存在本地',cls:'lq-side-note'});
 const heading=main.createDiv({cls:'lq-toolbar'});heading.createEl('h2',{text:this.exam==='行测'?this.subject+'题本':this.exam+'题本'});const search=heading.createEl('input',{type:'search',placeholder:'搜索题本或组别…'});const container=main.createDiv();const renderBooks=()=>{container.empty();const filtered=banks.filter(b=>{const c=C.category(b);return c.exam===this.exam&&(this.exam!=='行测'||c.subject===this.subject)&&(!search.value||b.title.includes(search.value));});if(!filtered.length){const empty=container.createDiv({cls:'lq-empty'});empty.createEl('h3',{text:'这门科目还没有题本'});empty.createEl('p',{text:'导入题库后，会在这里按题本和组别展示。'});return;}const books=new Map();for(const b of filtered.sort((a,b)=>a.id.localeCompare(b.id))){const name=C.category(b).book;if(!books.has(name))books.set(name,[]);books.get(name).push(b);}for(const [name,items] of books){const book=container.createDiv({cls:'lq-book'});const count=items.reduce((n,b)=>n+b.questions.length,0);book.createDiv({text:'QUESTION BANK',cls:'lq-eyebrow'});book.createEl('h2',{text:name});book.createEl('p',{text:items.length+' 个练习组 · '+count+' 道题',cls:'lq-muted'});const grid=book.createDiv({cls:'lq-grid'});for(const bank of items){const card=grid.createDiv({cls:'lq-group'});const ready=bank.questions.filter(q=>q.verified);const attempts=all.filter(e=>e.bankId===bank.id);const done=new Set(attempts.map(e=>e.qid));const wrong=C.mistakes(all,bank.id);card.createEl('h3',{text:C.category(bank).section});card.createEl('p',{text:`已练 ${done.size} / ${ready.length} 题 · 错题 ${wrong.size}`,cls:'lq-muted'});this.progress(card,ready.length?done.size/ready.length*100:0);const actions=card.createDiv({cls:'lq-actions'});const pending=ready.filter(q=>!done.has(q.id));const start=this.button(actions,pending.length&&done.size?'继续练习':'开始练习',()=>this.start(bank,pending.length?pending:ready),'mod-cta');start.disabled=!ready.length;this.button(actions,'自主练习',()=>this.start(bank,bank.questions,'self'),'lq-quiet');card.createEl('p',{text:`可判分 ${ready.length} 题 · 待核对 ${bank.questions.length-ready.length} 题`,cls:'lq-muted'});const retry=this.button(actions,'错题重练',()=>this.start(bank,ready.filter(q=>wrong.has(q.id))),'lq-quiet');retry.disabled=!wrong.size;if(wrong.size)this.button(actions,'查看错题 '+wrong.size,()=>{this.wrongBack='home';this.mode='wrong';this.wrongBankData=bank;this.renderWrongBank();},'lq-quiet');if(done.size)this.button(card,'从头再练',()=>this.start(bank,ready),'lq-text-button');}}};search.oninput=renderBooks;renderBooks();}
 renderWrongBank(){const el=this.contentEl;el.empty();el.addClass('lq');const bank=this.wrongBankData;const all=this.eventsCache||[];const bad=all.filter(e=>e.bankId===bank.id&&!e.correct);const ids=new Set(bad.map(e=>e.qid));if(this.lastWrongBank!==bank){this.lastWrongBank=bank;delete this.wrongIndex;delete this.wrongQueue;}this.wrongQueue=bank.questions.filter(q=>ids.has(q.id));const back=()=>{delete this.wrongIndex;delete this.wrongQueue;delete this.lastWrongBank;if(this.wrongBack==='home')this.home();else{this.mode='wrong';this.drawWrong();}};const top=el.createDiv({cls:'lq-toolbar'});this.button(top,'← 返回',back,'lq-quiet');const title=top.createDiv();title.createEl('h2',{text:bank.title+' · 错题本'});if(!this.wrongQueue.length){const e=el.createDiv({cls:'lq-empty'});e.createEl('h3',{text:'这个题本还没有错题'});e.createEl('p',{text:'答错的题会在这里按题列出。'});return;}if(typeof this.wrongIndex!=='number'||this.wrongIndex<0||this.wrongIndex>=this.wrongQueue.length)this.wrongIndex=0;const q=this.wrongQueue[this.wrongIndex];const my=bad.filter(e=>e.qid===q.id).sort((a,b)=>a.at.localeCompare(b.at));const last=my[my.length-1];const page=el.createDiv({cls:'lq-question'});const head=page.createDiv({cls:'lq-toolbar'});head.createDiv({text:C.category(bank).section+' · 错题回顾',cls:'lq-eyebrow'});head.createEl('strong',{text:(this.wrongIndex+1)+' / '+this.wrongQueue.length});this.progress(page,(this.wrongIndex+1)/this.wrongQueue.length*100);page.createEl('h2',{text:this.cleanStem(q.stem),cls:'lq-stem'});if(q.image){const f=this.app.vault.getAbstractFileByPath(q.image);if(f instanceof TFile)page.createEl('img',{attr:{src:this.app.vault.getResourcePath(f)},cls:'lq-image'});else page.createEl('p',{text:'题图缺失，请打开原 PDF 核对。'});}const options=page.createDiv({cls:'lq-options'});q.options.forEach((o,i)=>{const b=this.button(options,C.letter(i)+'. '+o,null,'lq-option');b.disabled=true;b.toggleClass('is-correct',i===q.answer);b.toggleClass('is-wrong',i===last.choice&&i!==q.answer);});const info=page.createDiv({cls:'lq-feedback'});info.createEl('h3',{text:'标准答案 '+C.letter(q.answer)+' · 你当时选了 '+C.letter(last.choice)+' · 答错 '+my.length+' 次'});const table=info.createEl('table',{cls:'lq-hist'});const thr=table.createEl('tr');for(const h of ['时间','所选','结果']){const th=thr.createEl('th');th.setText(h);}for(const e of my){const r=table.createEl('tr');const t1=r.createEl('td');t1.setText(e.at);const t2=r.createEl('td');t2.setText(C.letter(e.choice));const t3=r.createEl('td');t3.setText('错误');}const review=info.createDiv({cls:'lq-review'});review.createEl('h3',{text:'我的复盘'});review.createEl('p',{text:'写在这里的内容会保存到错题笔记的手写复盘区，自动区块与复盘互不覆盖。',cls:'lq-muted'});const ta=review.createEl('textarea',{cls:'lq-review-input',placeholder:'错在哪一步？正确思路是什么？下次怎么避免？'});const save=this.button(review,'保存复盘',async()=>{save.disabled=true;try{await this.plugin.saveReview(bank,q,ta.value);new Notice('复盘已保存到错题笔记');save.setText('已保存 ✓');setTimeout(()=>{if(save.isConnected)save.setText('保存复盘');},1500);}catch(e){new Notice('保存失败：'+e.message);save.disabled=false;}},'mod-cta');save.disabled=true;(async()=>{const v=await this.plugin.reviewText(bank,q);if(!ta.isConnected)return;ta.value=v;save.disabled=false;})();const acts=info.createDiv({cls:'lq-actions'});this.button(acts,'打开错题笔记',()=>this.app.workspace.openLinkText(this.plugin.wrongPath({category:C.category(bank),bankId:bank.id,qid:q.id}).replace('.md',''),'',true),'lq-quiet');this.button(acts,'打开原 PDF',()=>this.app.workspace.openLinkText(q.source.path+'#page='+q.source.page,'',true),'lq-quiet');this.button(acts,'重做本题',()=>this.start(bank,[q]),'lq-quiet');const footer=el.createDiv({cls:'lq-footer'});footer.createEl('span',{text:'错题回顾 · 不做判分、不计作答次数',cls:'lq-muted'});const nav=footer.createDiv({cls:'lq-actions'});const prev=this.button(nav,'← 上一题',()=>{this.wrongIndex--;this.renderWrongBank();},'lq-quiet');prev.disabled=this.wrongIndex===0;const next=this.button(nav,this.wrongIndex+1===this.wrongQueue.length?'完成 →':'下一题 →',()=>{if(this.wrongIndex+1<this.wrongQueue.length){this.wrongIndex++;this.renderWrongBank();}else back();},'mod-cta');}
async wrongHome(){this.mode='wrong';this.eventsCache=await this.plugin.events();this.banksCache=await this.plugin.banks();this.drawWrong();}
 drawWrong(){const el=this.contentEl;el.empty();el.addClass('lq');const all=this.eventsCache,banks=this.banksCache;const wrongList=all.filter(e=>!e.correct),uniqAll=new Set(wrongList.map(e=>e.bankId+'/'+e.qid)),lastWrong=wrongList[wrongList.length-1];const hero=el.createDiv({cls:'lq-hero'});hero.createDiv({text:'WRONG BOOK / REVIEW',cls:'lq-eyebrow'});hero.createEl('h1',{text:'错题本'});hero.createEl('p',{text:'答错的题都收在这里。同一道题再错会累计次数，笔记保留你的复盘。'});const metrics=hero.createDiv({cls:'lq-metrics'});for(const item of [[uniqAll.size,'累计错题'],[new Set(wrongList.map(e=>e.bankId)).size,'涉及题本'],[lastWrong?lastWrong.at.slice(0,10):'—','最近记录']]){const m=metrics.createDiv();m.createEl('strong',{text:String(item[0])});m.createEl('span',{text:item[1]});}
 const toolbar=el.createDiv({cls:'lq-toolbar'});const tabs=toolbar.createDiv({cls:'lq-tabs'});for(const exam of ['行测','面试','申论'])this.button(tabs,exam,()=>{this.exam=exam;this.drawWrong();},this.exam===exam?'active':'');this.button(toolbar,'＋ 导入题库',()=>new ImportModal(this.app,this.plugin).open(),'lq-quiet');this.button(toolbar,'📊 学习统计',()=>this.statsHome(),'lq-quiet'+(this.mode==='stats'?' active':''));this.button(toolbar,'← 题库首页',()=>this.home(),'lq-quiet');
 const layout=el.createDiv({cls:'lq-layout'}),side=layout.createDiv({cls:'lq-sidebar'}),main=layout.createDiv({cls:'lq-main'});side.createDiv({text:'错题分类',cls:'lq-eyebrow'});const subjects=this.exam==='行测'?['言语','政治','数量','资料','判断']:['全部'];for(const subject of subjects){const n=new Set(all.filter(e=>{const c=C.category(e);return !e.correct&&c.exam===this.exam&&(this.exam!=='行测'||c.subject===subject);}).map(e=>e.bankId+'/'+e.qid)).size;this.button(side,subject+'  ·  '+n,()=>{this.subject=subject;this.drawWrong();},'lq-subject '+(this.subject===subject?'active':''));}side.createEl('p',{text:'错题笔记也按这套分类存放\n同题再错自动累计次数\n个人错因单独保留',cls:'lq-side-note'});
 const heading=main.createDiv({cls:'lq-toolbar'});heading.createEl('h2',{text:(this.exam==='行测'?this.subject:this.exam)+'错题'});const search=heading.createEl('input',{type:'search',placeholder:'搜索题本…'});const container=main.createDiv();const render=()=>{container.empty();const cards=[];for(const bank of banks){const ids=new Set(all.filter(e=>e.bankId===bank.id&&!e.correct).map(e=>e.qid));if(!ids.size)continue;const c=C.category(bank);if(c.exam!==this.exam)continue;if(this.exam==='行测'&&c.subject!==this.subject)continue;if(search.value&&!bank.title.includes(search.value))continue;cards.push({bank:bank,ids:ids});}if(!cards.length){const empty=container.createDiv({cls:'lq-empty'});empty.createEl('h3',{text:'这里还没有错题'});empty.createEl('p',{text:'答错后会自动归档到这里，按考试、科目、题本分类。'});return;}const groups=new Map();for(const item of cards){const name=C.category(item.bank).book;if(!groups.has(name))groups.set(name,[]);groups.get(name).push(item);}for(const [name,items] of groups){const book=container.createDiv({cls:'lq-book'});book.createDiv({text:'WRONG GROUP',cls:'lq-eyebrow'});book.createEl('h2',{text:name});book.createEl('p',{text:items.length+' 个组 · '+items.reduce((n,x)=>n+x.ids.size,0)+' 道错题',cls:'lq-muted'});const grid=book.createDiv({cls:'lq-grid'});for(const item of items){const bank=item.bank,wrongQs=bank.questions.filter(q=>item.ids.has(q.id));const card=grid.createDiv({cls:'lq-group'});card.createEl('h3',{text:C.category(bank).section});card.createEl('p',{text:'错题 '+item.ids.size+' 道',cls:'lq-muted'});const actions=card.createDiv({cls:'lq-actions'});const view=this.button(actions,'查看错题',()=>{this.wrongBack='wrong';this.wrongBankData=bank;this.renderWrongBank();},'mod-cta');view.disabled=!wrongQs.length;const retry=this.button(actions,'重练这组错题',()=>this.start(bank,wrongQs),'lq-quiet');retry.disabled=!wrongQs.length;}}};search.oninput=render;render();}
 start(bank,questions,mode='auto'){this.bank=bank;this.queue=questions;this.index=0;this.session=[];this.selfCount=0;this.practiceMode=mode;if(mode==='self')this.selfRender();else this.render();}

 selfRender(){this.mode='self';const el=this.contentEl;el.empty();const q=this.queue[this.index];this.selfChoice=null;this.selfFlag='';this.selfEvent=null;const top=el.createDiv({cls:'lq-toolbar'});this.button(top,'← 返回题本',()=>{if(!this.busy)this.home();},'lq-quiet');top.createEl('span',{text:'自主练习 · 不判分、不计入正确率',cls:'lq-muted'});const page=el.createDiv({cls:'lq-question'});const label=page.createDiv({cls:'lq-toolbar'});label.createDiv({text:C.category(this.bank).section+' · 自主练习',cls:'lq-eyebrow'});const right=label.createDiv({cls:'lq-head-right'});right.createEl('strong',{text:(this.index+1)+' / '+this.queue.length});this.progress(page,this.index/this.queue.length*100);const qwrap=page.createDiv({cls:'lq-doodle-wrap'});const stemEl=page.createEl('h2',{text:this.cleanStem(q.stem),cls:'lq-stem'});qwrap.appendChild(stemEl);if(q.image){const f=this.app.vault.getAbstractFileByPath(q.image);if(f instanceof TFile){const img=page.createEl('img',{attr:{src:this.app.vault.getResourcePath(f)},cls:'lq-image'});qwrap.appendChild(img);}else page.createEl('p',{text:'题图缺失，请打开原PDF核对。'});}this.setupDoodle(qwrap,right);const buttons=[];q.options.forEach((o,i)=>{const b=this.button(page,C.letter(i)+'. '+o,()=>{if(this.busy||this.selfEvent)return;this.selfChoice=i;buttons.forEach((x,j)=>x.toggleClass('is-selected',i===j));},'lq-option');buttons.push(b);});const flags=page.createDiv({cls:'lq-actions'});const flagButtons=[];for(const label of ['存疑','待复盘']){const b=this.button(flags,label,()=>{if(this.busy||this.selfEvent)return;this.selfFlag=this.selfFlag===label?'':label;flagButtons.forEach(x=>x.toggleClass('mod-cta',x.textContent===this.selfFlag));});flagButtons.push(b);}this.button(flags,'打开原 PDF',()=>this.app.workspace.openLinkText(q.source.path+'#page='+q.source.page,'',true),'lq-quiet');page.createEl('p',{text:'选择和标记在点击下一题时保存；未选择也可跳过。标记题收进独立的待复盘目录。',cls:'lq-muted'});const footer=el.createDiv({cls:'lq-footer'});footer.createEl('span',{text:'答案补齐后可返回题本，选择自动判分练习。',cls:'lq-muted'});const next=this.button(footer,this.index+1===this.queue.length?'保存并完成':'保存并下一题 →',async()=>{if(this.busy)return;this.busy=true;next.disabled=true;try{this.selfEvent=this.selfEvent||{id:crypto.randomUUID(),at:this.plugin.time(),mode:'self',bankId:this.bank.id,bankTitle:this.bank.title,category:C.category(this.bank),qid:q.id,choice:this.selfChoice,flag:this.selfFlag,question:JSON.parse(JSON.stringify(q))};await this.plugin.recordSelf(this.selfEvent);this.selfCount++;this.index++;if(this.index===this.queue.length){el.empty();const box=el.createDiv({cls:'lq-hero'});box.createEl('h1',{text:'自主练习已完成'});box.createEl('p',{text:'已保存 '+this.selfCount+' 道浏览／作答记录，不计分。'});this.button(el,'返回题本',()=>this.home(),'mod-cta');}else this.selfRender();}catch(e){new Notice('保存未完成，可重试：'+e.message);next.disabled=false;}finally{this.busy=false;}},'mod-cta');}

 render(){this.mode='quiz';this.submitted=false;this.event=null;this.choice=null;const el=this.contentEl;el.empty();const q=this.queue[this.index],c=C.category(this.bank);const top=el.createDiv({cls:'lq-toolbar'});this.button(top,'← 返回题本',()=>{if(!this.busy)this.home();},'lq-quiet');top.createEl('span',{text:c.exam+' / '+(c.subject||'')+' / '+c.book,cls:'lq-muted'});const page=el.createDiv({cls:'lq-question'});const label=page.createDiv({cls:'lq-toolbar'});label.createDiv({text:c.section+' · 单选题',cls:'lq-eyebrow'});const right=label.createDiv({cls:'lq-head-right'});right.createEl('strong',{text:(this.index+1)+' / '+this.queue.length});this.progress(page,this.index/this.queue.length*100);const qwrap=page.createDiv({cls:'lq-doodle-wrap'});const stemEl=page.createEl('h2',{text:this.cleanStem(q.stem),cls:'lq-stem'});qwrap.appendChild(stemEl);if(q.image){const f=this.app.vault.getAbstractFileByPath(q.image);if(f instanceof TFile){const img=page.createEl('img',{attr:{src:this.app.vault.getResourcePath(f)},cls:'lq-image'});qwrap.appendChild(img);}else page.createEl('p',{text:'题图缺失，请先补齐后作答。'});}this.setupDoodle(qwrap,right);
 const options=page.createDiv({cls:'lq-options'});const buttons=[];q.options.forEach((o,i)=>{const b=this.button(options,'',()=>{if(this.submitted||this.busy||this.event)return;this.choice=i;buttons.forEach((x,j)=>{x.toggleClass('is-selected',i===j);x.setAttribute('aria-pressed',String(i===j));});submit.disabled=false;},'lq-option');b.createEl('span',{text:C.letter(i),cls:'lq-letter'});b.createEl('span',{text:o});b.setAttribute('aria-pressed','false');buttons.push(b);});
 const feedback=page.createDiv();const footer=el.createDiv({cls:'lq-footer'});footer.createEl('span',{text:'选择后提交 · 答错自动收录',cls:'lq-muted'});const actions=footer.createDiv({cls:'lq-actions'});const submit=this.button(actions,'提交答案',async()=>{if(this.busy||this.submitted||this.choice===null)return;this.busy=true;submit.disabled=true;submit.textContent='正在保存…';try{if(q.image&&!this.app.vault.getAbstractFileByPath(q.image))throw Error('题图缺失');this.event=this.event||C.result(this.bank,q,this.choice,crypto.randomUUID(),this.plugin.time());await this.plugin.record(this.event);this.submitted=true;this.session.push(this.event);buttons.forEach((b,i)=>{b.disabled=true;b.toggleClass('is-correct',i===q.answer);b.toggleClass('is-wrong',i===this.choice&&!this.event.correct);});feedback.addClass('lq-feedback');feedback.createEl('h3',{text:this.event.correct?'回答正确':'已收录错题 · 正确答案 '+C.letter(q.answer)});feedback.createEl('p',{text:q.explanation||'原资料未提供解析。'});this.button(feedback,'查看原题',()=>this.app.workspace.openLinkText(q.source.path+'#page='+q.source.page,'',true),'lq-quiet');if(!this.event.correct)this.button(feedback,'补充我的错因 ↗',()=>this.app.workspace.openLinkText(this.plugin.wrongPath(this.event),'',true),'lq-quiet');submit.style.display='none';next.style.display='';next.focus();}catch(e){new Notice('保存未完成，点击重试：'+e.message);submit.disabled=false;submit.textContent='重试保存';}finally{this.busy=false;}},'mod-cta');submit.disabled=true;const next=this.button(actions,this.index+1===this.queue.length?'查看本次结果':'下一题 →',()=>{if(!this.submitted||this.busy)return;if(++this.index>=this.queue.length)this.finish();else this.render();},'mod-cta');next.style.display='none';}
 finish(){const el=this.contentEl;el.empty();const s=C.stats(this.session);const box=el.createDiv({cls:'lq-hero'});box.createDiv({text:'SESSION COMPLETE',cls:'lq-eyebrow'});box.createEl('h1',{text:'这一组，完成了。'});box.createEl('p',{text:`本次作答 ${s.total} 题 · 正确 ${s.correct} 题 · 正确率 ${s.total?Math.round(s.correct/s.total*100):0}%`});const actions=el.createDiv({cls:'lq-actions'});this.button(actions,'返回题本',()=>this.home(),'mod-cta');const wrong=new Set(this.session.filter(e=>!e.correct).map(e=>e.qid));if(wrong.size)this.button(actions,'再练本次错题',()=>this.start(this.bank,this.queue.filter(q=>wrong.has(q.id))));this.button(actions,'查看今日日志',()=>this.app.workspace.openLinkText(this.plugin.settings.journalDir+'/'+this.plugin.day()+'.md','',true));}
}
class QuizSettings extends PluginSettingTab {
 display(){const el=this.containerEl;el.empty();el.createEl('h2',{text:'本地刷题 · 存储目录'});el.createEl('p',{text:'填写库内相对路径。保存只改变读写位置，不移动已有题库、错题或作答记录。'});const draft={...this.plugin.settings};for(const [key,label] of [['bankDir','题库目录'],['wrongDir','错题本目录'],['journalDir','日志目录'],['eventDir','作答记录目录']])new Setting(el).setName(label).setDesc(this.app.vault.getAbstractFileByPath(draft[key])?'当前目录存在':'目录尚不存在，写入时创建；题库目录必须已存在').addText(t=>t.setValue(draft[key]).onChange(v=>draft[key]=v.trim()));new Setting(el).setName('GitHub Token（用于同步推送）').setDesc('公开仓库推送需要。仅保存在本机插件配置（已被 .gitignore 排除，不会上传）；留空则同步时只拉取不推送。token 需 repo 写权限').setClass('lq-token-input').addText(t=>t.setValue(draft.ghToken||'').onChange(v=>draft.ghToken=v.trim()));new Setting(el).addButton(b=>b.setButtonText('保存目录设置').setCta().onClick(async()=>{try{for(const k of Object.keys(draft)){if(k==='ghToken')continue;const p=draft[k];if(!p||p.startsWith('/')||/[\\:*?"<>|]/.test(p)||p.split('/').some(x=>!x||x==='.'||x==='..'||x.startsWith('.')))throw Error('请填写有效的库内目录：'+k);const f=this.app.vault.getAbstractFileByPath(p);if(f instanceof TFile)throw Error('不能使用文件作为目录');}if(!this.app.vault.getAbstractFileByPath(draft.bankDir))throw Error('题库目录不存在，请检查路径');if(new Set(['bankDir','wrongDir','journalDir','eventDir'].map(k=>draft[k])).size!==4)throw Error('四个目录不能相同');await this.plugin.saveData(draft);this.plugin.settings=draft;new Notice('已保存，下次打开工作台使用新目录');this.display();}catch(e){new Notice(e.message);}}));}
}

module.exports=class LocalQuiz extends Plugin {
 async onload(){this.detectRoot();this.settings=Object.assign({bankDir:C.ROOT+'/题库',wrongDir:C.ROOT.replace(/\/本地刷题$/,'')+'/错题本',journalDir:'00-总览/日志',eventDir:C.ROOT+'/作答记录',ghToken:''},await this.loadData());this.addSettingTab(new QuizSettings(this.app,this));this.registerView(VIEW,l=>new QuizView(l,this));this.addRibbonIcon('list-checks','本地刷题',()=>this.open());this.addCommand({id:'open-quiz',name:'打开刷题工作台',callback:()=>this.open()});this.addCommand({id:'import-bank',name:'导入题库 JSON',callback:()=>new ImportModal(this.app,this).open()});this.addCommand({id:'repair-records',name:'从作答记录修复错题和日志',callback:async()=>{try{for(const e of await this.events())await this.project(e);new Notice('记录修复完成');}catch(e){new Notice(e.message);}}});}
 detectRoot(){for(const root of ['06-刷题与错题/本地刷题','06-模考与错题/本地刷题'])if(this.app.vault.getAbstractFileByPath(root+'/题库')){C.setRoot(root);return;}const folder=this.app.vault.getAllLoadedFiles().find(f=>f.path.endsWith('/本地刷题/题库'));if(folder)C.setRoot(folder.path.replace(/\/题库$/,''));}
 wrongPath(e){return this.settings.wrongDir+'/'+C.categoryPath(e)+'/'+C.category(e).section+'/'+e.qid+'.md';}
async reviewText(bank,q){const p=this.wrongPath({category:C.category(bank),bankId:bank.id,qid:q.id});const f=this.app.vault.getAbstractFileByPath(p);if(!(f instanceof TFile))return '';const t=await this.app.vault.read(f);const mk='<!-- local-quiz:question -->';const i=t.indexOf(mk);const head=i>=0?t.slice(0,i):t;const m=head.match(/^(#+\s*[^\n]*\n+)([\s\S]*)$/);const v=m?m[2].replace(/\n+$/,'').trim():'';return v==='待补充。'?'':v;}
async saveReview(bank,q,text){const p=this.wrongPath({category:C.category(bank),bankId:bank.id,qid:q.id});const clean=text.replace(/^\s+|\s+$/g,'');const f=this.app.vault.getAbstractFileByPath(p);if(f instanceof TFile){await this.app.vault.process(f,t=>{const mk='<!-- local-quiz:question -->';const i=t.indexOf(mk);const head=i>=0?t.slice(0,i):t;const tail=i>=0?t.slice(i):'';const m=head.match(/^(#+\s*[^\n]*\n+)([\s\S]*)$/);const title=m?m[1]:(head.trim()?head+'\n\n':'')+'## 我的错因与复盘\n\n';return title+clean+'\n\n'+tail;});}else{await this.mkdir(p.substring(0,p.lastIndexOf('/')));await this.app.vault.create(p,'## 我的错因与复盘\n\n'+clean+'\n');}}
 day(){return window.moment().format('YYYY-MM-DD');}time(){return window.moment().format('YYYY-MM-DD HH:mm:ss');}
 async ghFetch(url){const r=await requestUrl({url:url,method:'GET',headers:{'User-Agent':'local-exam-quiz'}});return r;}
 async blobSha(text){try{const data=new TextEncoder().encode(text);const prefix='blob '+data.length+'\0';const buf=await crypto.subtle.digest('SHA-1',new TextEncoder().encode(prefix+text));const a=new Uint8Array(buf);let h='';for(const b of a)h+=b.toString(16).padStart(2,'0');return h;}catch(e){return '';}}
 b64(text){return btoa(unescape(encodeURIComponent(text)));}
 encPath(path){return path.split('/').map(encodeURIComponent).join('/');}
 async ghPut(repo,path,text,sha){if(!this.settings.ghToken)return -1;const headers={Authorization:'Bearer '+this.settings.ghToken,'User-Agent':'local-exam-quiz','Content-Type':'application/json'};const body={message:'sync: '+path,content:this.b64(text)};if(sha)body.sha=sha;const r=await requestUrl({url:'https://api.github.com/repos/FarbrorGao/'+repo+'/contents/'+this.encPath(path),method:'PUT',headers,body:JSON.stringify(body)});return r.status;}
 async ghDel(repo,path,sha){if(!this.settings.ghToken)return -1;const headers={Authorization:'Bearer '+this.settings.ghToken,'User-Agent':'local-exam-quiz','Content-Type':'application/json'};const r=await requestUrl({url:'https://api.github.com/repos/FarbrorGao/'+repo+'/contents/'+this.encPath(path),method:'DELETE',headers,body:JSON.stringify({message:'sync delete: '+path,sha:sha})});return r.status;}
 async syncBanks(){const n=new Notice('正在同步题库…（先拉取后推送）',0);let pulled=0,pushed=0,deleted=0,skipped=0;try{
  const api=await this.ghFetch('https://api.github.com/repos/FarbrorGao/gongkao-beikao/git/trees/main?recursive=1');
  if(api.status!==200)throw Error('无法读取远端题库清单');
  const mark='/本地刷题/题库/';
  const remote={},remoteText={},pulledSet=new Set();
  for(const t of api.json.tree){if(t.type==='blob'&&t.path.includes(mark)&&t.path.endsWith('.json')){const rel=t.path.slice(t.path.indexOf(mark)+mark.length);remote[rel]=t.sha;}}
  const local={};
  for(const f of this.app.vault.getFiles()){if(f.path.startsWith(this.settings.bankDir+'/')&&f.extension==='json')local[f.path.slice(this.settings.bankDir.length+1)]=await this.app.vault.read(f);}
  const undoablePull=new Set();
  for(const rel of Object.keys(remote)){const url='https://raw.githubusercontent.com/FarbrorGao/gongkao-beikao/main/06-刷题与错题/本地刷题/题库/'+rel.split('/').map(encodeURIComponent).join('/');const r=await this.ghFetch(url);if(r.status!==200){if(!(rel in local))undoablePull.add(rel);continue;}await this.put(this.settings.bankDir+'/'+rel,r.text);remoteText[rel]=r.text;pulled++;}
  const after={};
  for(const f of this.app.vault.getFiles()){if(f.path.startsWith(this.settings.bankDir+'/')&&f.extension==='json')after[f.path.slice(this.settings.bankDir.length+1)]=await this.app.vault.read(f);}
  if(this.settings.ghToken){
    for(const rel of Object.keys(after)){const sha=remote[rel];if(sha&&(remoteText[rel]===undefined||remoteText[rel]===after[rel])){skipped++;continue;}const st=await this.ghPut('gongkao-beikao','06-刷题与错题/本地刷题/题库/'+rel,after[rel],sha||undefined);if(st===200||st===201)pushed++;else skipped++;}
    for(const rel of Object.keys(remote)){if(!(rel in after)&&!undoablePull.has(rel)){const st=await this.ghDel('gongkao-beikao','06-刷题与错题/本地刷题/题库/'+rel,remote[rel]);if(st===200||st===204)deleted++;}}
  }
  n.hide();new Notice('题库同步完成：拉取 '+pulled+(this.settings.ghToken?' · 推送 '+pushed+' · 删除 '+deleted+' · 已最新 '+skipped:'（未配置 Token，仅拉取）'));
 }catch(e){n.hide();new Notice('同步题库失败：'+e.message);}}
 async syncPlugin(){const n=new Notice('正在同步插件…（先拉取后推送）',0);let pulled=0,pushed=0,skipped=0;try{
  const files=['main.js','styles.css','manifest.json'];
  const tree=await this.ghFetch('https://api.github.com/repos/FarbrorGao/local-exam-quiz/git/trees/main?recursive=1');
  const shaMap={};if(tree.status===200)for(const t of tree.json.tree)if(t.type==='blob')shaMap[t.path]=t.sha;
  const dir='.obsidian/plugins/'+this.manifest.id;
  for(const file of files){const r=await this.ghFetch('https://raw.githubusercontent.com/FarbrorGao/local-exam-quiz/main/'+file);if(r.status!==200)throw Error('下载 '+file+' 失败');await this.app.vault.adapter.write(dir+'/'+file,r.text);pulled++;}
  if(this.settings.ghToken){for(const file of files){const text=await this.app.vault.adapter.read(dir+'/'+file);if(shaMap[file]&&await this.blobSha(text)===shaMap[file]){skipped++;continue;}const st=await this.ghPut('local-exam-quiz',file,text,shaMap[file]||undefined);if(st===200||st===201)pushed++;}}
  n.hide();new Notice('插件同步完成：拉取 '+pulled+(this.settings.ghToken?' · 推送 '+pushed+' · 已最新 '+skipped:'（未配置 Token，仅拉取）')+'，请重启 Obsidian 生效');
 }catch(e){n.hide();new Notice('同步插件失败：'+e.message);}}
 async open(){let leaf=this.app.workspace.getLeavesOfType(VIEW)[0];if(!leaf){leaf=this.app.workspace.getLeaf('tab');await leaf.setViewState({type:VIEW,active:true});}await this.app.workspace.revealLeaf(leaf);if(leaf.view instanceof QuizView)await leaf.view.home();}
 async mkdir(path){let current='';for(const part of path.split('/')){current=current?current+'/'+part:part;if(!this.app.vault.getAbstractFileByPath(current))await this.app.vault.createFolder(current);}}
 async put(path,text){await this.mkdir(path.substring(0,path.lastIndexOf('/')));const f=this.app.vault.getAbstractFileByPath(path);if(f instanceof TFile)await this.app.vault.modify(f,text);else await this.app.vault.create(path,text);}
 async banks(){const out=[];for(const f of this.app.vault.getFiles().filter(f=>f.path.startsWith(this.settings.bankDir+'/')&&f.extension==='json')){try{out.push(C.validate(JSON.parse(await this.app.vault.read(f))));}catch(e){new Notice('题库校验失败 '+f.basename+'：'+e.message);}}return out;}
 async events(){const out=[];for(const f of this.app.vault.getFiles().filter(f=>f.path.startsWith(this.settings.eventDir+'/')&&!f.path.startsWith(this.settings.eventDir+'/自主练习/')&&f.extension==='json'))out.push(JSON.parse(await this.app.vault.read(f)));return out.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));}
  async allEvents(){const out=[];for(const f of this.app.vault.getFiles().filter(f=>f.path.startsWith(this.settings.eventDir+'/')&&f.extension==='json')){try{out.push(JSON.parse(await this.app.vault.read(f)));}catch(e){}}return out.sort((a,b)=>String(a.at).localeCompare(String(b.at))||String(a.id).localeCompare(String(b.id)));}
 async recordSelf(e){const path=this.settings.eventDir+'/自主练习/'+e.id+'.json';if(!this.app.vault.getAbstractFileByPath(path))await this.put(path,JSON.stringify(e,null,2));if(e.flag){const q=e.question;const target=this.settings.eventDir.replace(/\/[^/]+$/,'')+'/待复盘/'+C.categoryPath(e)+'/'+C.category(e).section+'/'+e.qid+'.md';await this.block(target,e.id,'## '+e.flag+' · '+e.at+'\n\n'+q.stem+'\n\n'+q.options.map((o,i)=>C.letter(i)+'. '+o).join('\n\n')+'\n\n我的选择：'+(e.choice===null?'未选择':C.letter(e.choice))+'（未判分）\n\n来源：[['+q.source.path+'#page='+q.source.page+'|打开原PDF]]','## 我的复盘\n\n');}}
 async record(e){const path=this.settings.eventDir+'/'+e.id+'.json';if(!this.app.vault.getAbstractFileByPath(path))await this.put(path,JSON.stringify(e,null,2));await this.project(e);}
 async block(path,id,body,initial){await this.mkdir(path.substring(0,path.lastIndexOf('/')));let f=this.app.vault.getAbstractFileByPath(path);if(!f){await this.app.vault.create(path,initial||'');f=this.app.vault.getAbstractFileByPath(path);}const start='<!-- local-quiz:'+id+' -->',end='<!-- /local-quiz:'+id+' -->';await this.app.vault.process(f,text=>{const a=text.indexOf(start),b=text.indexOf(end);const block=start+'\n'+body+'\n'+end;if(a>=0&&b>=a)return text.slice(0,a)+block+text.slice(b+end.length);if(a>=0||b>=0)throw Error('自动记录标记不完整，请检查 '+path);return text+'\n\n'+block+'\n';});}
 async project(e){const all=await this.events();const related=all.filter(x=>x.bankId===e.bankId&&x.qid===e.qid);if(related.some(x=>!x.correct))await this.block(this.wrongPath(e),'question',C.wrongText(related),'## 我的错因与复盘\n\n待补充。\n');const day=e.at.slice(0,10),daily=all.filter(x=>x.at.startsWith(day)),s=C.stats(daily);const wrong=[...new Set(daily.filter(x=>!x.correct).map(x=>`- [[${this.wrongPath(x).replace(/\.md$/,'')}|${x.bankTitle} · ${x.qid}]]`))];await this.block(this.settings.journalDir+'/'+day+'.md','daily','## 本地刷题统计\n\n作答 '+s.total+' 次，正确 '+s.correct+' 次，错误 '+s.wrong+' 次，正确率 '+(s.total?Math.round(100*s.correct/s.total):0)+'%。\n\n'+wrong.join('\n'),'# '+day+'\n');}
};
