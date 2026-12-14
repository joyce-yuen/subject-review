# Study Review

A small web app for a parent (Joyce) and her kids. The teacher adds subjects and labelled concepts. The app drafts a 4-option multiple-choice question for each concept. After the teacher reviews and approves a question, students can quiz themselves and see a score.

Built to run on **Node.js 20** (Windows included). It does not need Node 22.

## What you can do

- **Teacher desk:** create, rename, and delete subjects; add concepts under a subject; tag concepts with labels; filter concepts by label; review, edit, regenerate, and approve questions.
- **Student practice:** enter a name, pick a subject (and optionally a label), answer one question at a time, see whether each answer is right, and get a score at the end.
- **Results:** finished quizzes are saved so Joyce can see scores later.

## Requirements

- [Node.js 20](https://nodejs.org/en/download) (LTS). On Windows, the installer from nodejs.org is enough.
- In Command Prompt or PowerShell, check the version:

```bat
node -v
```

It should look like `v20.11.1` or another `v20.x`. If it says `v22`, install Node 20 side-by-side and use that for this project. You do **not** need to upgrade Node.

## Run on Windows

1. Open the project folder in File Explorer, then open Command Prompt there (`File` → `Open in Terminal`, or `Shift` + right-click → **Open PowerShell window here**).
2. Install dependencies:

```bat
npm install
```

3. Start the app:

```bat
npm start
```

4. Open a browser to [http://localhost:3000](http://localhost:3000).

You can also double-click `start.bat`. It runs `npm install` if needed, then starts the app.

Stop the server with `Ctrl+C`.

The first start creates `data\db.json` with a **Physics** example:

- Concept: *Force is a vector quantity*
- Labels: Mechanics, Vectors
- An approved 4-option question, plus two extra Physics concepts so a quiz has more than one item

You can try **I'm a student** immediately, or open **I'm the teacher** to add more.

### Optional: AI-drafted questions

The app works with no API key. New questions are drafted by a built-in generator, and you can always edit them.

To use OpenAI instead when a key is available:

1. Copy `.env.example` to `.env` in the project folder.
2. Set `OPENAI_API_KEY` to your key.
3. Restart `npm start`.

If the API call fails, the app falls back to the built-in generator.

## Other commands

```bat
npm test
npm run reset-data
```

`reset-data` replaces `data\db.json` with the original Physics seed. Student scores are cleared.

## How question generation works

1. When you save a concept, the server drafts a question with exactly four options (one correct, three distractors) and stores it as a **draft**.
2. If `OPENAI_API_KEY` is set, it asks `gpt-4o-mini` for a short student-friendly question in JSON. That is optional.
3. Otherwise it uses the fallback generator: the concept statement is the correct option, and distractors come from negation, common antonyms (for example vector/scalar), and related mix-ups.
4. On **Review question**, you can edit the prompt and options, pick the correct answer, regenerate, or **Approve for students**.
5. Students only receive **approved** questions. The quiz API does not tell the browser which option is correct until after an answer is submitted.

Data lives in `data\db.json`, so subjects, concepts, questions, and results survive restarts. No database install is required.

## Project layout

- `server/` — Express API, JSON store, question generator
- `public/` — kid-friendly single-page UI
- `test/` — Node 20 built-in test runner (`node --test`)
- `data/` — saved app data (`db.json` is created at runtime)

## Limitations

- There is no login. Anyone who can open the app on the computer can use the teacher desk. That is intentional for a family PC.
- The fallback generator is rule-based, so some drafts will sound stiff. Always skim them before approving.
- OpenAI use needs a network connection and a paid key. It is never required.
- The app is meant for local use on one computer (`localhost`), not as a public internet service.
