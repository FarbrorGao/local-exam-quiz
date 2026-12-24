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
module.exports={get ROOT(){return ROOT;},setRoot,validate,result,stats,mistakes,wrongText,letter,category,categoryPath,wrongPath};
