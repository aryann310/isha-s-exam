---
name: surprise-paper
description: Make a new Surprise Test paper (30 mixed questions, NMAT/SNAP/CMAT style, all subjects and difficulties, 60 minutes) and push it to the live Surprise Test tab. Use whenever the user asks to make, create, generate or push a surprise test / surprise paper / surprise exam.
---

# Make and push a Surprise Test paper

The Surprise Test tab (`/surprise`) lists papers from the exam with slug `surprise`, pattern `SURPRISE`
(`src/lib/exam-patterns.ts`): 30 MCQs, one 60-minute timer, free movement, +3 / −1, result and full solutions as
soon as the test ends (no untimed phase).

**Per-attempt 24-hour solutions window** (`src/lib/surprise.ts`): after a student finishes, their solutions and
advisor stay open for 24 hours (countdown shown). Then the solutions and advisor for that attempt are removed for the
student AND admins; the result (score, sections), the tab card, recent tests and analytics stay. A finished
surprise test can't be retaken. A paper is a JSON file loaded by `scripts/surprise/push-paper.mjs`.

**The repo is public.** Paper files hold the answer key: keep them in `X:/ISHU BABY/EXAM-SYSTEM/.surprise-papers/`
(git-excluded), never in a commit, PR or artifact.

## 1. Pick the title

```
node scripts/surprise/push-paper.mjs --list --db live
```

Next title is `Surprise Test <n+1>`. Never reuse a question that an earlier surprise paper used (the script refuses repeats).

## 2. Plan the mix (30 questions)

Default blueprint; vary it a little each time so it stays a surprise:

| Subject (`section`) | Count | Notes |
|---|---|---|
| Quantitative Aptitude | 8 | arithmetic, algebra, geometry, numbers, modern maths |
| Verbal Ability | 7 | short RC (passage in the question), para-jumble as MCQ, grammar, vocabulary, critical reasoning |
| Logical Reasoning | 6 | arrangements, syllogisms, coding, series, blood relations, puzzles |
| Data Interpretation | 5 | each question carries its own small table/chart as a Markdown table |
| General Awareness | 4 | static business/economy/polity facts; current affairs only if verified from 2+ reliable sources |

- `style`: NMAT, SNAP and CMAT only — **no CAT** (that exam is over for these students, 30 Nov 2026). The user wants NMAT as the focus: about 16–18 NMAT, 7 SNAP, 5 CMAT. Match the style: NMAT = quick, 5 options (A–E), no GA; SNAP = quick, 4 options; CMAT = includes GA, 4 options. NMAT has no General Awareness section, so GA questions are CMAT/SNAP style.
- `difficulty`: about 9 Easy, 13 Medium, 8 Hard.
- Spread answer keys across A–D (E only on NMAT 5-option questions).

### Single-subject papers

The user may ask for surprise tests "of each subject separately" (a quant test, a grammar test, …) that are still
named `Surprise Test <n>`. Set `"onlySection": "<section>"` in the paper JSON (with `"onlyStyle"` if it is for one
exam): all 30 questions are then in that section and the four-subject mix check is skipped. Sections:
Quantitative Aptitude, Verbal Ability, Logical Reasoning, Data Interpretation (data sufficiency goes here too),
General Awareness, and Ethics, Morality and Values (SNAP 2026). Keep the title and the description free of the
subject name, so the subject stays a surprise until the test starts.

The loader also refuses two options that are equal in value inside a question, and two questions that share the
same short options with the same answer (standard data-sufficiency and syllogism sets only warn). The user wants
every question checked for repeating options before a paper goes live.

## 3. Find and write the questions

- Search the web for each exam's recent question types and topics (official sample papers, previous papers, forums) and for GA facts. Questions may be adapted from public sources, but **rewrite them** (new numbers, names, wording) — never paste coaching-site text verbatim. Original questions are fine and preferred. Record `source` (URL you adapted from, or `"original"`).
- Every question must stand alone: a DI or RC question repeats its table/passage in its own text.
- Markdown and KaTeX work in question, options and solution (`$x^2$`, tables). In JSON, backslashes must be escaped (`"\\frac{a}{b}"`).
- `solution`: full worked method a student can follow, ending with `Answer: X`.

## 4. Verify every answer (accuracy is the user's top priority)

1. Solve each question yourself from scratch and check the key, options (exactly one correct, no duplicates) and solution agree.
2. Give the paper **without keys or solutions** to a fresh subagent to solve independently; compare. Fix or replace any question where you disagree, where two options could be right, or where a GA fact is not confirmed.
3. `node scripts/surprise/push-paper.mjs .surprise-papers/<file>.json --check` must pass (count, mix, options, key named in solution, control characters).

## 5. Push

From the repo root (the env files with the database URLs live in the main checkout):

```
node scripts/surprise/push-paper.mjs ../EXAM-SYSTEM/.surprise-papers/<file>.json --db test --publish
node scripts/surprise/push-paper.mjs ../EXAM-SYSTEM/.surprise-papers/<file>.json --db live --publish
```

- Test first (Neon branch exam-engine-test; local dev reads `.env.development.local`). Optional: open `/surprise` on the local dev server as the test student and take it.
- Live loads only insert a new paper, so no backup is needed. The script reads back the stored keys.
- `--replace` swaps a paper with the same title only if nobody has attempted it yet. To pull a live paper, an admin can hide it in Admin → Papers.

## 5b. Scheduling the release

To release a paper at a set time instead of at once, add `--opens-at "YYYY-MM-DD HH:MM"` (India time) to the live
push, or schedule a paper that is already loaded:

```
node scripts/surprise/push-paper.mjs --schedule "Surprise Test 3" --db live --opens-at "2026-11-29 09:30" --publish
```

Until then the Surprise tab and the exams-page banner show a live countdown, the card says "Not open yet", and the
paper cannot be started. Students are notified when it opens. `--opens-at now` opens it straight away.

## 6. Closing an old paper

If the user wants an earlier paper retired (often when a new one goes out):

```
node scripts/surprise/push-paper.mjs --close "Surprise Test 3" --db live
```

A closed surprise paper takes no new attempts (a test already running may finish) and keeps **results only**: its
solutions and advisor are removed for every student and for admins (the tab card says "Closed", result pages stay).
The user also had the stored solution texts deleted for closed papers: back up the paper's questions to
`.db-backups/` first, then set `Question.explanation` to null for that paper. Never delete the paper itself or its
attempts (`--delete-after`): results are mandatory, and deleting a paper cascades to its attempts.

## 7. Report

Tell the user the title, the mix (subjects, styles, difficulties), any questions you dropped or changed during verification, and that it is live at `/surprise` on isha-s-exam.vercel.app.
