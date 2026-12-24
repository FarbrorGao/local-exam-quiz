import re,json,pathlib
base=pathlib.Path('/Users/beike/WorkBuddy/2026-12-22-10-30-31')
text=(base/'drill-extract.txt').read_text()
pages=text.split('\f')
clean=[]
for p in pages[:4]:
 lines=p.splitlines()
 lines=[re.sub(r'^笔记：\s*','',x) for x in lines if not re.fullmatch(r'\s*\d+\s*',x)]
 clean.append('\n'.join(lines))
s='\n'.join(clean)
starts=list(re.finditer(r'(?m)^(\d+)\.\s*【',s))
answers='DBCCDDCDCA'
questions=[]
for i,m in enumerate(starts):
 n=int(m.group(1)); chunk=s[m.end()-1:starts[i+1].start() if i+1<len(starts) else len(s)].strip()
 parts=re.split(r'(?m)^([ABCD])\.',chunk)
 assert len(parts)==9,(n,parts)
 stem=parts[0].replace('\n','')
 opts=[parts[j].replace('\n','').strip() for j in [2,4,6,8]]
 page=next(k+1 for k,p in enumerate(pages) if re.search(r'(?:^|\n|笔记：\s*)'+str(n)+r'\.\s*【',p))
 questions.append(dict(id='g1-q%02d'%n,stem=stem,options=opts,answer=ord(answers[n-1])-65,verified=True,explanation='标准答案据本讲义 PDF 第 10 页第一组答案表核对。原讲义未附文字解析。',source=dict(path='01-行测/判断推理/逻辑判断/薛睿/1.【公考薛睿】逻辑678带刷讲义（1、2组）8.6.pdf',page=page,answerPage=10)))
assert len(questions)==10
(base/'local-quiz/xuerui-g1.json').write_text(json.dumps(dict(id='xuerui-g1',title='薛睿逻辑678 · 第一组（10题）',questions=questions),ensure_ascii=False,indent=2))
print('已生成10题，答案 '+answers+'，来源页 '+str([q['source']['page'] for q in questions]))
