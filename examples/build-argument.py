from pathlib import Path
import re,json
w=Path('/Users/beike/WorkBuddy/2026-12-22-10-30-31');v=Path('/Users/beike/Documents/公考备考')
raw=(w/'argument-extract.txt').read_text();lines=[];offsets=[];offset=0
for page,t in enumerate(raw.split('\f'),1):
 for line in t.splitlines():
  if re.fullmatch(r'\s*\d+\s*',line):continue
  line=re.sub(r'^笔记：\s*','',line)
  offsets.append((offset,page));lines.append(line+'\n');offset+=len(line)+1
text=''.join(lines)
heads=list(re.finditer(r'(?m)^【(?:19|20)\d{2}[^】]*】',text))
qs=[];skipped=[]
for i,h in enumerate(heads):
 end=heads[i+1].start() if i+1<len(heads) else len(text)
 chunk=text[h.start():end]
 parts=re.split(r'(?:^|\n)\s*([A-E])[.．、]',chunk)
 if parts[1::2] not in [list('ABCD'),list('ABCDE')]:skipped.append({'page':next(p for o,p in reversed(offsets) if o<=h.start()),'text':chunk});continue
 # Exclude trailing teaching notes after last option; retain first wrapped paragraph only.
 last=parts[-1];last=re.split(r'\n(?:\s*\n|【|第[一二三四五六七八九十]+章|\d+\.\d+|[（(]\d[）)])',last)[0];parts[-1]=last
 page=next(p for o,p in reversed(offsets) if o<=h.start())
 qs.append({'id':f'q{i+1:03d}','stem':parts[0].strip(),'options':[parts[k].strip() for k in range(2,len(parts),2)],'answer':None,'verified':False,'explanation':'讲义未检索到配套答案表；题干、选项截取与答案均待核对，不参与自动判分。','source':{'path':'01-行测/判断推理/逻辑判断/薛睿/【逻辑薛睿】论证推理-完整版讲义.pdf','page':page}})
bank={'id':'xuerui-argument','title':'薛睿论证推理 · 讲义题目（待核对）','category':{'exam':'行测','subject':'判断','book':'薛睿论证推理','section':'讲义题目（待核对）'},'questions':qs}
(w/'local-quiz/xuerui-argument.json').write_text(json.dumps(bank,ensure_ascii=False,indent=2))
(w/'local-quiz/argument-unparsed.json').write_text(json.dumps(skipped,ensure_ascii=False,indent=2))
print('识别年份题头',len(heads),'提取待核对题',len(qs),'未规则化片段',len(skipped))
