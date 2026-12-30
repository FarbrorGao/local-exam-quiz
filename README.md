# Local Exam Quiz

Practice local multiple-choice questions, archive mistakes, and review daily study activity — all inside your Obsidian vault. All question banks, answer logs, and mistake notes are stored locally as JSON and Markdown. No Anki, no account, and no external service required. Desktop and mobile are both supported.

## Installation

### From the Obsidian Community Plugins directory

1. In Obsidian, open **Settings → Community plugins**.
2. Turn off **Restricted mode** if it is enabled.
3. Click **Browse**, search for **Local Exam Quiz**, click **Install**, then **Enable**.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/FarbrorGao/local-exam-quiz/releases/latest).
2. Copy the three files into `<your vault>/.obsidian/plugins/local-exam-quiz/`.
3. Restart Obsidian (or reload the app), then go to **Settings → Community plugins** and enable **Local Exam Quiz**.

On mobile, place the `local-exam-quiz` folder inside your vault's `.obsidian/plugins/` directory (for example via iCloud Drive or Syncthing), then enable the plugin in Obsidian's settings.

## Usage

### 1. Add a question bank

Put question bank JSON files under `06-刷题与错题/本地刷题/题库/<exam>/<subject>/<book>/` by default. You can change the question bank, mistake notebook, daily log, and answer-history directories in the plugin settings. See `skills/bank-builder/docs/schema.md` for the JSON schema and file layout rules.

### 2. Practice questions

Open the plugin from the ribbon icon or the command palette, then pick **exam → subject → book → group**. Select an option and submit to grade it, reveal the correct answer, and jump back to the matching page of the source PDF. Questions without a verified answer can still be practiced in free-practice mode (no grading, no accuracy stats); you can flag them as "needs review".

### 3. Review mistakes

Wrong answers are automatically archived into the mistake notebook. Each question gets one note with an attempt counter and answer history; the handwritten section of the note is preserved and never overwritten by automatic updates. Mistake notes mirror the question bank's category tree.

### 4. Study statistics

Click **📊 学习统计 (Study Statistics)** in the toolbar to see:

- a GitHub-style heatmap of daily question counts over the last 52 weeks,
- a per-question breakdown for any selected day,
- a weekly distribution of questions across subjects.

Both graded answers and free-practice activity are included.

### 5. Optional GitHub sync

If you want to sync question banks and plugin files with your own GitHub repository, add a Personal Access Token in the plugin settings and use the manual sync commands. Without a token, the plugin makes no network requests and all data stays on your device.

## Question bank JSON format

See `skills/bank-builder/docs/schema.md` for top-level fields, question item fields, file placement rules, and grading/mistake-archive behavior.

## bank-builder skill

`skills/bank-builder/` captures the "lecture PDF → question bank JSON" workflow: text extraction, splitting groups/question numbers/options, answer-key parsing, JSON generation, validation, and installation, plus common layout pitfalls encountered in real PDFs.

`examples/` contains reference conversion scripts used for real question banks.

## Development

- `main.js` is the bundled single-file plugin (includes `core.js`) that Obsidian loads.
- `main.src.js` is the plugin source and `core.js` holds question bank validation and archive logic.
- After editing `main.src.js` or `core.js`, run `python3 bundle.py` in this directory to regenerate `main.js`; otherwise your changes will not appear in the plugin.

## License

MIT — see [LICENSE](LICENSE).
