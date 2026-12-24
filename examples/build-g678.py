from pathlib import Path
import re, json

w = Path('/Users/beike/WorkBuddy/2026-12-22-10-30-31')
out = w / 'local-quiz' / 'xuerui-banks'
if not out.exists():
    out.mkdir(parents=True)

FILES = {
    'drill-1.txt': '01-行测/判断推理/逻辑判断/薛睿/1.【公考薛睿】逻辑678带刷讲义（1、2组）8.6.pdf',
    'drill-2.txt': '01-行测/判断推理/逻辑判断/薛睿/2.【公考薛睿】逻辑678带刷讲义（3、4组）8.7.pdf',
    'drill-3.txt': '01-行测/判断推理/逻辑判断/薛睿/3.【公考薛睿】逻辑678带刷讲义（5、6组）8.10.pdf',
    'drill-4.txt': '01-行测/判断推理/逻辑判断/薛睿/4.【公考薛睿】逻辑678带刷讲义（7、8组）8.11.pdf',
}
CN = '零一二三四五六七八九十'
GROUP_RE = re.compile(r'(?m)^第\s*(\d+|[一二三四五六七八九十]+)\s*组\s*$')
EXT_RE = re.compile(r'(?m)^拓展\s*[:：]?\s*$')
MARK_RE = re.compile(r'(?m)^【([^】\n]+)】')
QNUM_RE = re.compile(r'(?m)^(\d{1,2})\s*[.．、]\s*(?![\d%])')
YEAR_RE = re.compile(r'【(?:19|20)\d{2}[^】]*】')
OPT_LINE = re.compile(r'(?m)^([A-E])[.．、]')
OPT_ANY = re.compile(r'\s*([A-E])[.．、]\s*')


def norm_label(s):
    s = re.sub(r'\s', '', s)
    if '拓展' in s:
        return 'ext'
    s = s.replace('组', '').lstrip('第')
    if s.isdigit():
        return int(s)
    return CN.index(s)


def clean(raw):
    lines, offsets = [], []
    off = 0
    for page, t in enumerate(raw.split('\f'), 1):
        for ln in t.splitlines():
            if re.fullmatch(r'\s*\d+\s*', ln):
                continue
            ln = re.sub(r'^笔记：\s*', '', ln)
            if re.fullmatch(r'\s*\d+\s*', ln):
                continue
            offsets.append((off, page))
            lines.append(ln)
            off += len(ln) + 1
    return '\n'.join(lines), offsets


def page_of(offsets, pos):
    return next(p for o, p in reversed(offsets) if o <= pos)


summaries, errors, total = [], [], 0
for fname, pdf in FILES.items():
    text, offsets = clean((w / fname).read_text())
    ans_m = re.search(r'(?m)^答案\s*$', text)
    if not ans_m:
        errors.append({'file': fname, 'issue': '未找到答案表'})
        continue
    body, table = text[:ans_m.start()], text[ans_m.end():]
    ans_blocks = {}
    for gm in MARK_RE.finditer(table):
        key = norm_label(gm.group(1))
        nx = table.find('【', gm.end())
        seg = table[gm.end():len(table) if nx == -1 else nx]
        mapping = {}
        for lo, hi, vals in re.findall(r'(\d+)\s*~\s*(\d+)\s*[:：]?\s*([A-E、\s]+)', seg):
            vals = re.sub(r'[\s、]', '', vals)
            assert int(hi) - int(lo) + 1 == len(vals), (fname, key, lo, hi, vals)
            mapping.update({int(lo) + j: ord(v) - 65 for j, v in enumerate(vals)})
        ans_blocks[key] = mapping
    groups = [(int(m.group(1)) if m.group(1).isdigit() else CN.index(m.group(1)), m.start()) for m in GROUP_RE.finditer(body)]
    groups += [('ext', m.start()) for m in EXT_RE.finditer(body)]
    groups.sort(key=lambda x: x[1])
    if not groups:
        errors.append({'file': fname, 'issue': '未识别组别'})
        continue
    for gi, (key, gstart) in enumerate(groups):
        gend = groups[gi + 1][1] if gi + 1 < len(groups) else len(body)
        seg = body[gstart:gend]
        expected = len(ans_blocks.get(key, {}))
        if expected == 0:
            errors.append({'file': fname, 'group': key, 'issue': '答案表为空'})
            continue
        cands = list(QNUM_RE.finditer(seg))
        nums = [int(m.group(1)) for m in cands]
        if nums != list(range(1, expected + 1)):
            errors.append({'file': fname, 'group': key, 'issue': '题号不连续', 'nums': nums, 'expected': expected})
            continue
        questions, carry = [], ''
        for j, m in enumerate(cands):
            chunk = seg[m.end():cands[j + 1].start() if j + 1 < len(cands) else len(seg)]
            parts = list(OPT_LINE.split(chunk))
            letters = parts[1::2]
            if letters not in (['A', 'B', 'C', 'D'], ['A', 'B', 'C', 'D', 'E']):
                parts = list(OPT_ANY.split(chunk))
                letters = parts[1::2]
            if letters not in (['A', 'B', 'C', 'D'], ['A', 'B', 'C', 'D', 'E']):
                errors.append({'file': fname, 'group': key, 'number': nums[j], 'issue': '选项结构异常', 'letters': letters})
                continue
            texts = [re.sub(r'\s*\n\s*', '', parts[k]).strip() for k in range(2, len(parts), 2)]
            if not all(texts):
                errors.append({'file': fname, 'group': key, 'number': nums[j], 'issue': '选项为空'})
                continue
            carry_new = ''
            tm = YEAR_RE.search(texts[-1])
            if tm:
                carry_new = texts[-1][tm.start():]
                texts[-1] = texts[-1][:tm.start()].rstrip()
            stem0 = re.sub(r'\s*\n\s*', '', parts[0]).strip()
            if carry and not stem0.startswith('【'):
                stem = carry + ' ' + stem0
            else:
                stem = stem0
            if stem0.startswith('【'):
                carry = ''
            if carry_new:
                carry = carry_new
            page = page_of(offsets, gstart + m.start())
            questions.append({
                'id': 'q%02d' % nums[j], 'stem': stem, 'options': texts,
                'answer': ans_blocks[key][nums[j]], 'verified': True,
                'explanation': '判分依据本讲义末页答案表（%s）。原讲义未附文字解析。' % ('拓展' if key == 'ext' else '第%s组' % key),
                'source': {'path': pdf, 'page': page},
            })
        if len(questions) != expected:
            errors.append({'file': fname, 'group': key, 'issue': '题数不足', 'got': len(questions), 'expected': expected})
            continue
        if key == 'ext':
            bank_id, section = 'xuerui-ext', '拓展'
        else:
            bank_id, section = 'xuerui-g%d' % key, '第%d组' % key
        bank = {
            'id': bank_id,
            'title': '薛睿逻辑678 · %s（%d题）' % (section, len(questions)),
            'category': {'exam': '行测', 'subject': '判断', 'book': '薛睿逻辑678', 'section': section},
            'questions': questions,
        }
        (out / (bank_id + '.json')).write_text(json.dumps(bank, ensure_ascii=False, indent=2))
        summaries.append({'bank': bank_id, 'file': fname, 'questions': len(questions)})
        total += len(questions)

print('TOTAL', total)
print(json.dumps(summaries, ensure_ascii=False))
print('ERRORS', len(errors))
if errors:
    (w / 'local-quiz' / 'g678-errors.json').write_text(json.dumps(errors, ensure_ascii=False, indent=2))
    print(json.dumps(errors, ensure_ascii=False, indent=1))
