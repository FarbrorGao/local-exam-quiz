# 题库 JSON 规范（local-exam-quiz）

插件 `06-刷题与错题/本地刷题/题库/<分类路径>/<id>.json` 下的每个文件是一个题库（通常一个组）。

## 顶层字段

```json
{
  "id": "g9",
  "title": "薛睿逻辑678 · 第九组（10题）",
  "category": {
    "exam": "行测",
    "subject": "判断",
    "book": "薛睿逻辑678",
    "section": "第九组"
  },
  "questions": []
}
```

| 字段 | 约束 |
| --- | --- |
| `id` | 仅字母数字 `-` `_`；**改动会导致已刷题进度丢失** |
| `category.exam` | `行测` / `面试` / `申论` |
| `category.subject` | 仅行测必填：`言语` / `政治` / `数量` / `资料` / `判断` |
| `category.book` | 题本名，不得含 `/ \\ : * ? " < > | [ ] #` 和 `..` |
| `category.section` | 组别/章节，同上字符约束 |

## questions 元素

```json
{
  "id": "g9-q01",
  "stem": "【2025.浙江】……以下哪项最能支持？",
  "options": ["选项A文字", "选项B文字", "选项C文字", "选项D文字"],
  "answer": 2,
  "verified": true,
  "explanation": "判分依据本讲义末页答案表（第九组）。原讲义未附文字解析。",
  "answerSource": "https://…（可选，答案来源链接）",
  "image": "附件/xx.png（可选，库内安全相对路径）",
  "source": {
    "path": "01-行测/判断推理/逻辑判断/薛睿/1.【公考薛睿】逻辑678带刷讲义（1、2组）8.6.pdf",
    "page": 8,
    "answerPage": 10
  }
}
```

| 字段 | 约束 |
| --- | --- |
| `id` | 仅 `字母数字-_`；历史记录沿用 `g<组>-q<NN>` 约定 |
| `stem` | 非空字符串，保留题目来源标头（年份.考区） |
| `options` | 2–8 个非空字符串 |
| `answer` | `verified=true` 时必须是有符号整数且落在选项下标内 |
| `verified` | **必须显式 true/false**。`false` = 待核对：只进自主练习，不判分、不计正确率 |
| `source.path` | 库内 PDF 相对路径（不得以 `/` 开头、含 `..` 或盘符）；`verified=true` 时必须提供 |
| `source.page` | 题目所在 PDF 页码 |

## 文件落位规则

- 题库：`题库/<exam>/<subject>/<book>/<id>.json`（面试/申论无 subject 层）
- 错题：`错题本/<exam>/<subject>/<book>/<section>/<qid>.md`（自动生成，勿手改自动区块）
- 自主练习标记：`作答记录/自主练习/` + `待复盘/<分类路径>/…`
- 作答记录：`作答记录/<uuid>.json`（勿手改）

## 判分与错题逻辑

- 提交答案 → 与 `answer` 比较 → 答错自动写错题笔记，同一 `qid` 只建一篇，累计次数、追加作答表
- 手写错因区在笔记顶部，自动区块 `<!-- local-quiz:question -->` 之外的文字不会被覆盖