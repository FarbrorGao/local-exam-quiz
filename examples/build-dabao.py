from pathlib import Path
import re,json
base=Path('/Users/beike/WorkBuddy/2026-12-22-10-30-31')
raw=(base/'dabao-questions.txt').read_text()
lines=[];pagepos=[];pos=0
for page,txt in enumerate(raw.split('\f'),1):
 for line in txt.splitlines():
  if line.startswith('CCtalk：') or re.fullmatch(r'\s*\d+\s*',line):continue
  lines.append(line+'\n');pagepos.append((pos,page));pos+=len(line)+1
text=''.join(lines).replace('借鉴 D 有条不紊','借鉴 D.有条不紊')
heads=list(re.finditer(r'(?m)^超级刷题([一二三四五六七八九十]+)\s*$',text))
a=(base/'dabao-answers.txt').read_text();ah=list(re.finditer(r'刷题([一二三四五六七八九十]+)：',a));answers={}
for i,m in enumerate(ah):
 block=a[m.end():ah[i+1].start() if i+1<len(ah) else len(a)]
 rows=re.findall(r'(\d+)-(\d+)：\s*([ABCD]+)',block);mapping={}
 for lo,hi,vals in rows:
  assert int(hi)-int(lo)+1==len(vals)
  mapping.update({int(lo)+j:ord(v)-65 for j,v in enumerate(vals)})
 answers[m.group(1)]=mapping
out=base/'local-quiz/dabao-banks'
if not out.exists():out.mkdir()
errors=[];summary=[]
for i,h in enumerate(heads):
 sec=h.group(1);start=h.end();end=heads[i+1].start() if i+1<len(heads) else len(text)
 block=text[start:end];qs=list(re.finditer(r'(?m)^\s*([1-9]\d*)[.．、]',block));questions=[]
 for j,m in enumerate(qs):
  n=int(m.group(1));chunk=block[m.end():qs[j+1].start() if j+1<len(qs) else len(block)].strip()
  parts=re.split(r'(?:^|\s)([ABCD])[.．、]',chunk)
  if len(parts)!=9 or parts[1::2]!=list('ABCD') or n not in answers[sec]:
   errors.append({'section':sec,'number':n,'parts':parts});continue
  offset=start+m.start();page=next(p for off,p in reversed(pagepos) if off<=offset)
  questions.append({'id':f'q{n:03d}','stem':parts[0].strip(),'options':[parts[k].strip() for k in (2,4,6,8)],'answer':answers[sec][n],'verified':True,'explanation':'判分依据《讲义参考答案》刷题'+sec+'。原文提示：答案仅供参考，具体以课堂为准（可能修改）。原资料未附文字解析。','source':{'path':'01-行测/言语理解/大宝小宝言语/大宝小宝讲义.pdf','page':page,'answerPath':'01-行测/言语理解/大宝小宝言语/讲义参考答案.pdf'}})
 expected=set(answers[sec]);actual={int(q['id'][1:]) for q in questions}
 summary.append({'group':sec,'parsed':len(questions),'expected':len(expected),'missing':sorted(expected-actual)})
 bank={'id':f'dabao-{i+1:02d}','title':f'大宝小宝 · 超级刷题{sec}（{len(questions)}题）','questions':questions}
 (out/(bank['id']+'.json')).write_text(json.dumps(bank,ensure_ascii=False,indent=2))
print(json.dumps(summary,ensure_ascii=False,indent=2));print('errors',len(errors))
(base/'local-quiz/dabao-errors.json').write_text(json.dumps(errors,ensure_ascii=False,indent=2))
assert len(heads)==15
