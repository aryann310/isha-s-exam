#!/usr/bin/env node
// Validates an original SNAP mock paper and loads it into the SNAP exam (official SNAP 2026 pattern: 60 questions in
// 60 minutes, one timer, sections in any order, +1 / −0.25; General English 10, Analytical & Logical Reasoning 20,
// Quantitative, Data Interpretation & Data Sufficiency 20, Ethics, Morality and Values 10). The paper is a folder of
// per-section JSON arrays (ge.json, alr.json, qa.json, emv.json) plus paper.json with { "title", "description" },
// or one JSON file with { title, description, questions }.
// A topic test (any number of questions from any of the sections) sets "kind": "topic" and "durationMinutes".
//
//   node scripts/snap/push-paper.mjs <folder> --check                 validate only, no database
//   node scripts/snap/push-paper.mjs <folder> --blind <out-dir>       question files without answers, for blind solvers
//   node scripts/snap/push-paper.mjs <folder> --compare <answers.json> compare blind answers ({ "1": "A", ... } 1–60)
//   node scripts/snap/push-paper.mjs <folder> --db test               load to the Neon test branch
//   node scripts/snap/push-paper.mjs <folder> --db live --publish     load to production and show it
//
// Options: --publish (visible to students; default hidden), --replace (replace a paper with the same title that
// nobody has attempted yet). Paper files contain answer keys: keep them out of the repo (it is public); the
// convention is X:/ISHU BABY/EXAM-SYSTEM/.snap-papers/<paper>/ (git-excluded).
//
// Question object: { section, topic, difficulty: Easy|Medium|Hard, question (markdown, $…$ maths),
// options {A,B,C,D}, answer, solution ending "Answer: X", source: "original" }.

import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);

// Section names must match the SNAP pattern in src/lib/exam-patterns.ts (in exam order).
export const SECTIONS = [
  { name: "General English", file: "ge.json", count: 10 },
  { name: "Analytical & Logical Reasoning", file: "alr.json", count: 20 },
  { name: "Quantitative, Data Interpretation & Data Sufficiency", file: "qa.json", count: 20 },
  { name: "Ethics, Morality and Values", file: "emv.json", count: 10 },
];
const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const DURATION_SECONDS = 60 * 60;
const EXAM = { slug: "snap" };
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/;

/** An option as the student reads it: no markdown or LaTeX wrappers, ₹/Rs alike, no digit-group commas, lower case. */
const plainOption = (v) =>
  String(v ?? "")
    .replace(/\\dfrac/g, "\\frac")
    .replace(/\$|\*\*|\*|__/g, "")
    .replace(/₹|Rs\.?/gi, "rs ")
    .replace(/(\d),(?=\d{2,3}(?!\d))/g, "$1")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/, "")
    .trim();

/** The number an option stands for (with its unit text), or null when it is not a plain number. */
function optionValue(v) {
  const t = plainOption(v).replace(/\s+/g, "");
  let m = t.match(/^(-?\d+)\\frac\{(\d+)\}\{(\d+)\}(.*)$/);
  if (m) return { value: Math.sign(+m[1] || 1) * (Math.abs(+m[1]) + +m[2] / +m[3]), unit: m[4] };
  m = t.match(/^(rs)?(-?)\\frac\{([\d.]+)\}\{([\d.]+)\}(.*)$/);
  if (m) return { value: ((m[2] ? -1 : 1) * +m[3]) / +m[4], unit: (m[1] ?? "") + m[5] };
  m = t.match(/^(rs)?(-?[\d.]+)\/([\d.]+)(\D*)$/);
  if (m) return { value: +m[2] / +m[3], unit: (m[1] ?? "") + m[4] };
  m = t.match(/^(rs)?(-?\d+(?:\.\d+)?)(\D*)$/);
  if (m) return { value: +m[2], unit: (m[1] ?? "") + m[3] };
  return null;
}

/** Reads a paper from one JSON file or a folder of per-section files. */
export function readPaper(path) {
  const full = resolve(path);
  if (statSync(full).isDirectory()) {
    const meta = existsSync(join(full, "paper.json")) ? JSON.parse(readFileSync(join(full, "paper.json"), "utf8")) : {};
    const questions = SECTIONS.flatMap((s) => {
      const f = join(full, s.file);
      return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
    });
    return { ...meta, questions };
  }
  return JSON.parse(readFileSync(full, "utf8"));
}

export function validatePaper(paper) {
  const errors = [];
  const warnings = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  if (!paper || typeof paper !== "object") return { errors: ["file: not a JSON object"], warnings };
  if (typeof paper.title !== "string" || !paper.title.trim()) err("title", "missing");
  const qs = Array.isArray(paper.questions) ? paper.questions : [];
  const names = SECTIONS.map((s) => s.name);
  for (const sec of SECTIONS) {
    const n = qs.filter((q) => q.section === sec.name).length;
    if (paper.kind !== "topic" && n !== sec.count) err("sections", `${sec.name}: need ${sec.count} questions, found ${n}`);
  }
  if (paper.kind === "topic") {
    if (!qs.length) err("questions", "none found");
    if (!Number.isInteger(paper.durationMinutes) || paper.durationMinutes < 1) err("durationMinutes", "a topic test needs a whole number of minutes");
  } else if (paper.durationMinutes !== undefined) {
    err("durationMinutes", 'only for a topic test ("kind": "topic"); a full mock is always 60 minutes');
  }
  const seen = new Set();
  qs.forEach((q, i) => {
    const at = `#${i + 1} (${(q.section ?? "?").split(" ")[0]})`;
    if (!names.includes(q.section)) err(at, `section must be one of ${names.join(" | ")} (got ${JSON.stringify(q.section)})`);
    if (!DIFFICULTIES.includes(q.difficulty)) err(at, `difficulty must be one of ${DIFFICULTIES.join(" | ")}`);
    if (typeof q.topic !== "string" || !q.topic.trim()) err(at, "topic missing");
    if (typeof q.question !== "string" || q.question.trim().length < 15) err(at, "question text missing or too short");
    if (typeof q.solution !== "string" || q.solution.trim().length < 20) err(at, "solution missing or too short");
    if (typeof q.source !== "string" || !q.source.trim()) err(at, "source missing (a URL, or \"original\")");
    const opts = q.options && typeof q.options === "object" && !Array.isArray(q.options) ? q.options : null;
    if (!opts || Object.keys(opts).join("") !== "ABCD") {
      err(at, "options must be exactly {A, B, C, D} in order (SNAP has four options)");
    } else {
      const values = Object.values(opts).map((v) => String(v ?? "").trim());
      if (values.some((v) => !v)) err(at, "an option is empty");
      const norm = values.map(plainOption);
      if (new Set(norm).size !== norm.length) err(at, "two options are the same");
      const nums = values.map(optionValue);
      for (let a = 0; a < nums.length; a++) {
        for (let b = a + 1; b < nums.length; b++) {
          if (nums[a] && nums[b] && nums[a].unit === nums[b].unit && Math.abs(nums[a].value - nums[b].value) < 1e-9 && norm[a] !== norm[b]) {
            err(at, `options ${"ABCD"[a]} and ${"ABCD"[b]} are equal in value (${values[a]} / ${values[b]})`);
          }
        }
      }
      if (!"ABCD".includes(q.answer) || !q.answer) err(at, `answer ${JSON.stringify(q.answer)} is not A–D`);
      for (const v of values) if (CONTROL.test(v)) err(at, "control character in an option (lost backslash in LaTeX?)");
    }
    for (const field of ["question", "solution"]) {
      if (typeof q[field] === "string" && CONTROL.test(q[field])) err(at, `control character in ${field} (lost backslash in LaTeX?)`);
    }
    if (typeof q.question === "string") {
      const key = q.question.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seen.has(key)) err(at, "duplicate of an earlier question");
      seen.add(key);
    }
    if (opts && typeof q.solution === "string") {
      const named = [...q.solution.matchAll(/answer\s*[:-]\s*\**\s*\(?\s*([A-D])\b/gi)].map((m) => m[1].toUpperCase());
      if (!named.length) err(at, `solution must end with "Answer: ${q.answer}"`);
      else if (named[named.length - 1] !== q.answer) err(at, `solution says Answer ${named[named.length - 1]} but the key is ${q.answer}`);
    }
  });

  // The same four options in two questions: with short options and the same answer, one question answers the
  // other (a mistake). Standard sets (data sufficiency, syllogism conclusions) repeat by design, so they only warn.
  const optionSets = new Map();
  qs.forEach((q, i) => {
    if (!q.options || typeof q.options !== "object" || Array.isArray(q.options)) return;
    const values = Object.values(q.options).map(plainOption);
    const key = [...values].sort().join(" | ");
    if (!optionSets.has(key)) optionSets.set(key, []);
    optionSets.get(key).push({ n: i + 1, answer: plainOption(q.options[q.answer]), short: values.every((v) => v.split(" ").length <= 3) });
  });
  for (const [key, list] of optionSets) {
    if (list.length < 2) continue;
    const where = list.map((x) => `#${x.n}`).join(", ");
    const sameAnswer = new Set(list.map((x) => x.answer)).size < list.length;
    if (list[0].short && sameAnswer) err("options", `${where} use the same four options with the same answer (${key}); change one of them`);
    else warnings.push(`${where} use the same four options (${key.length > 90 ? key.slice(0, 90) + "…" : key})`);
  }

  if (qs.length) {
    const answers = "ABCD".split("").map((k) => qs.filter((q) => q.answer === k).length);
    if (Math.max(...answers) > qs.length * 0.35 || Math.min(...answers) < qs.length / 6) warnings.push(`answer keys are lopsided (A–D counts ${answers.join("/")})`);
  }
  return { errors, warnings };
}

/** Questions in exam order (section by section, file order within a section), numbered from 1. */
export function orderedQuestions(paper) {
  const rank = (q) => SECTIONS.findIndex((s) => s.name === q.section);
  return paper.questions
    .map((q, i) => ({ q, i }))
    .sort((a, b) => rank(a.q) - rank(b.q) || a.i - b.i)
    .map(({ q }, n) => ({ ...q, number: n + 1 }));
}

/** Per-section markdown files with questions and options only (no keys, no solutions), for blind solving. */
function writeBlind(paper, outDir) {
  mkdirSync(resolve(outDir), { recursive: true });
  const qs = orderedQuestions(paper);
  for (const s of SECTIONS.filter((sec) => qs.some((q) => q.section === sec.name))) {
    const body = qs
      .filter((q) => q.section === s.name)
      .map((q) => `### Question ${q.number}\n\n${q.question.trim()}\n\n${Object.entries(q.options).map(([k, v]) => `(${k}) ${v}`).join("\n")}\n`)
      .join("\n");
    const file = join(resolve(outDir), s.file.replace(".json", ".md"));
    writeFileSync(file, `# ${s.name}\n\n${body}`, "utf8");
    console.log(`wrote ${file}`);
  }
}

function compare(paper, answersFile) {
  const given = JSON.parse(readFileSync(resolve(answersFile), "utf8"));
  const qs = orderedQuestions(paper);
  const off = qs.filter((q) => given[String(q.number)] !== undefined && String(given[String(q.number)]).toUpperCase() !== q.answer);
  const missing = qs.filter((q) => given[String(q.number)] === undefined);
  for (const q of off) console.log(`Q${q.number} [${q.section.split(" ")[0]} · ${q.topic}]: key ${q.answer}, blind solver ${given[String(q.number)]}`);
  console.log(`${qs.length - off.length - missing.length}/${qs.length - missing.length} match${missing.length ? `, ${missing.length} not answered` : ""}.`);
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

function databaseUrl(target) {
  const file = target === "live" ? ".env" : target === "test" ? ".env.development.local" : null;
  if (!file) throw new Error('--db must be "test" or "live"');
  const candidates = [resolve(ROOT, file), resolve(ROOT, "..", "EXAM-SYSTEM", file)];
  const path = candidates.find((p) => existsSync(p));
  if (!path) throw new Error(`${file} not found`);
  const line = readFileSync(path, "utf8").split(/\r?\n/).find((l) => /^\s*DATABASE_URL\s*=/.test(l));
  if (!line) throw new Error(`DATABASE_URL not set in ${file}`);
  let url = line.replace(/^\s*DATABASE_URL\s*=\s*/, "").trim().replace(/^["']|["']$/g, "");
  if (!/connect_timeout=/.test(url)) url += (url.includes("?") ? "&" : "?") + "connect_timeout=60&pool_timeout=60";
  return url;
}

async function push(paper, { target, publish, replace }) {
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl(target) } } });
  try {
    const questions = orderedQuestions(paper);
    const result = await prisma.$transaction(
      async (tx) => {
        const exam = await tx.exam.findUnique({ where: { slug: EXAM.slug } });
        if (!exam) throw new Error("SNAP exam not found in this database.");
        if (publish && !exam.isActive) await tx.exam.update({ where: { id: exam.id }, data: { isActive: true } });
        const existing = await tx.paper.findFirst({ where: { examId: exam.id, title: paper.title.trim() }, include: { _count: { select: { attempts: true } } } });
        if (existing) {
          if (!replace) throw new Error(`A SNAP paper titled "${paper.title}" already exists (${existing.id}). Use a new title, or --replace.`);
          if (existing._count.attempts > 0) throw new Error(`"${paper.title}" has ${existing._count.attempts} attempt(s); it cannot be replaced.`);
          await tx.paper.delete({ where: { id: existing.id } });
        }
        const created = await tx.paper.create({
          data: {
            examId: exam.id,
            title: paper.title.trim(),
            year: 0,
            shift: null,
            description: paper.description?.trim() || null,
            durationSeconds: paper.kind === "topic" ? paper.durationMinutes * 60 : DURATION_SECONDS,
            totalQuestions: questions.length,
            isActive: !!publish,
            correctMarks: 1,
            incorrectMarks: -0.25,
            unattemptedMarks: 0,
            examPattern: "SNAP",
            sectionConfig: JSON.stringify(SECTIONS.filter((s) => questions.some((q) => q.section === s.name)).map((s) => ({ name: s.name, durationSeconds: null }))),
          },
        });
        await tx.question.createMany({
          data: questions.map((q) => ({
            paperId: created.id,
            questionNumber: q.number,
            questionText: q.question.trim(),
            section: q.section,
            topic: q.topic.trim(),
            difficulty: q.difficulty,
            questionType: "MCQ",
            options: JSON.stringify(Object.fromEntries(Object.entries(q.options).map(([k, v]) => [k, String(v).trim()]))),
            correctAnswer: q.answer,
            explanation: q.solution.trim(),
          })),
        });
        return created;
      },
      { timeout: 60_000, maxWait: 30_000 }
    );
    const stored = await prisma.question.findMany({ where: { paperId: result.id }, orderBy: { questionNumber: "asc" }, select: { correctAnswer: true, section: true } });
    const ok = stored.length === questions.length && stored.every((s, i) => s.correctAnswer === questions[i].answer && s.section === questions[i].section);
    if (!ok) throw new Error("Read-back mismatch: stored questions differ from the file.");
    return { paperId: result.id, questions: stored.length, published: !!publish };
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const value = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
  const flag = (name) => args.includes(`--${name}`);
  const valueArgs = new Set(["--db", "--blind", "--compare"]);
  const input = args.find((a, i) => !a.startsWith("--") && !valueArgs.has(args[i - 1]));
  const target = value("db");
  if (!input || (!flag("check") && !target && !value("blind") && !value("compare"))) {
    console.error("Usage: node scripts/snap/push-paper.mjs <paper.json|folder> (--check | --blind <dir> | --compare <answers.json> | --db test|live [--publish] [--replace])");
    process.exit(2);
  }
  const paper = readPaper(input);
  const { errors, warnings } = validatePaper(paper);
  for (const w of warnings) console.warn(`warning  ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`error    ${e}`);
    console.error(`\n${errors.length} problem(s); nothing was done.`);
    process.exit(1);
  }
  const qs = orderedQuestions(paper);
  const tally = (field, values) => values.map((v) => `${v} ${qs.filter((q) => q[field] === v).length}`).join(", ");
  console.log(`OK  "${paper.title}" — ${qs.length} questions`);
  console.log(`    difficulty:   ${tally("difficulty", DIFFICULTIES)}`);
  console.log(`    answer keys:  ${tally("answer", ["A", "B", "C", "D"])}`);
  if (value("blind")) return writeBlind(paper, value("blind"));
  if (value("compare")) return compare(paper, value("compare"));
  if (flag("check")) return;
  const res = await push(paper, { target, publish: flag("publish"), replace: flag("replace") });
  console.log(`\nLoaded to ${target.toUpperCase()}: paper ${res.paperId}, ${res.questions} questions, ${res.published ? "PUBLISHED" : "hidden (add --publish to show students)"}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`\nFailed: ${e.message}`);
    process.exit(1);
  });
}
