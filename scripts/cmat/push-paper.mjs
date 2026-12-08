#!/usr/bin/env node
// Validates a CMAT mock paper and loads it into the CMAT exam (pattern CMAT: 5 sections × 20 questions,
// 180 minutes, +4 / −1, one timer, free movement). The paper is one JSON file, or a folder of per-section JSON
// arrays (qtdi.json, lr.json, lc.json, ga.json, ie.json) plus paper.json with { "title", "description" }.
//
//   node scripts/cmat/push-paper.mjs <paper.json | folder> --check            validate only, no database
//   node scripts/cmat/push-paper.mjs <paper> --blind <out-dir>                 write per-section question files
//                                                                              without answers, for blind solvers
//   node scripts/cmat/push-paper.mjs <paper> --compare <answers.json>          compare blind answers with the key
//                                                                              ({ "1": "A", "2": "C", ... } numbers 1–100)
//   node scripts/cmat/push-paper.mjs <paper> --db test                          load to the Neon test branch
//   node scripts/cmat/push-paper.mjs <paper> --db live --publish                load to production and show it
//
// Options: --publish (visible to students; default hidden), --replace (replace a paper with the same title that
// nobody has attempted yet). Paper files contain answer keys: keep them out of the repo (it is public); the
// convention is X:/ISHU BABY/EXAM-SYSTEM/.surprise-papers/<paper>/ (git-excluded).
//
// Question object: { section, topic, difficulty: Easy|Medium|Hard, format: direct|statement|match|assertion-reason|
// sequence, question (markdown, $…$ maths), options {A,B,C,D}, answer, solution ending "Answer: X", source }.
//
// Past papers: paper.json { "title", "kind": "pyq", "year": 2024, "shift": "Slot 1", "durationMinutes"?: 210 }. A past paper may have
// fewer than 20 questions in a section (broken questions left out) and may have only four sections (CMAT 2021
// had Innovation & Entrepreneurship as an optional extra); "format" is optional there.

import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);

// Section names must match the CMAT pattern in src/lib/exam-patterns.ts (in exam order).
export const SECTIONS = [
  { name: "Quantitative Techniques and Data Interpretation", file: "qtdi.json" },
  { name: "Logical Reasoning", file: "lr.json" },
  { name: "Language Comprehension", file: "lc.json" },
  { name: "General Awareness", file: "ga.json" },
  { name: "Innovation and Entrepreneurship", file: "ie.json" },
];
const PER_SECTION = 20;
const FORMATS = ["direct", "statement", "match", "assertion-reason", "sequence"];
const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const DURATION_SECONDS = 180 * 60;
const EXAM = { slug: "cmat", name: "CMAT", description: "Common Management Admission Test (NTA): 5 sections × 20 questions, 180 minutes." };
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/;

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
  const pyq = paper.kind === "pyq";
  if (pyq && !(Number.isInteger(paper.year) && paper.year >= 2010 && paper.year <= 2030)) err("year", "past papers need a year");

  for (const s of names) {
    const n = qs.filter((q) => q.section === s).length;
    if (pyq) {
      if (n > 25) err("sections", `${s}: ${n} questions is more than a CMAT section holds`);
      else if (n > 0 && n < PER_SECTION) warnings.push(`${s}: ${n} of ${PER_SECTION} questions (some left out?)`);
    } else if (n !== PER_SECTION) err("sections", `${s}: need ${PER_SECTION} questions, found ${n}`);
  }
  if (pyq && names.filter((s) => qs.some((q) => q.section === s)).length < 4) err("sections", "a past paper needs at least four sections");
  const seen = new Set();
  qs.forEach((q, i) => {
    const at = `#${i + 1} (${(q.section ?? "?").split(" ")[0]})`;
    if (!names.includes(q.section)) err(at, `section must be one of ${names.join(" | ")} (got ${JSON.stringify(q.section)})`);
    if (!FORMATS.includes(q.format ?? (pyq ? "direct" : undefined))) err(at, `format must be one of ${FORMATS.join(" | ")}`);
    if (!DIFFICULTIES.includes(q.difficulty)) err(at, `difficulty must be one of ${DIFFICULTIES.join(" | ")}`);
    if (typeof q.topic !== "string" || !q.topic.trim()) err(at, "topic missing");
    if (typeof q.question !== "string" || q.question.trim().length < 15) err(at, "question text missing or too short");
    if (typeof q.solution !== "string" || q.solution.trim().length < 20) err(at, "solution missing or too short");
    if (typeof q.source !== "string" || !q.source.trim()) err(at, "source missing (a URL, or \"original\")");
    const opts = q.options && typeof q.options === "object" && !Array.isArray(q.options) ? q.options : null;
    if (!opts || Object.keys(opts).join("") !== "ABCD") {
      err(at, "options must be exactly {A, B, C, D} in order (CMAT has four options)");
    } else {
      const values = Object.values(opts).map((v) => String(v ?? "").trim());
      if (values.some((v) => !v)) err(at, "an option is empty");
      const norm = values.map((v) => v.toLowerCase().replace(/\s+/g, " "));
      if (new Set(norm).size !== norm.length) err(at, "two options are the same");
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

  if (qs.length) {
    const answers = "ABCD".split("").map((k) => qs.filter((q) => q.answer === k).length);
    if (Math.max(...answers) > 32 || Math.min(...answers) < 18) warnings.push(`answer keys are lopsided (A–D counts ${answers.join("/")})`);
    const styled = qs.filter((q) => q.format && q.format !== "direct").length;
    if (!pyq && styled < 18) warnings.push(`only ${styled} statement/match/assertion-reason/sequence questions; the real CMAT has about 23`);
  }
  return { errors, warnings };
}

/** Questions in exam order (section by section, file order within a section), numbered 1..100. */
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
  for (const s of SECTIONS) {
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
        const exam = (await tx.exam.findUnique({ where: { slug: EXAM.slug } })) ?? (await tx.exam.create({ data: { ...EXAM, isActive: true } }));
        if (publish && !exam.isActive) await tx.exam.update({ where: { id: exam.id }, data: { isActive: true } });
        const existing = await tx.paper.findFirst({ where: { examId: exam.id, title: paper.title.trim() }, include: { _count: { select: { attempts: true } } } });
        if (existing) {
          if (!replace) throw new Error(`A CMAT paper titled "${paper.title}" already exists (${existing.id}). Use a new title, or --replace.`);
          if (existing._count.attempts > 0) throw new Error(`"${paper.title}" has ${existing._count.attempts} attempt(s); it cannot be replaced.`);
          await tx.paper.delete({ where: { id: existing.id } });
        }
        const created = await tx.paper.create({
          data: {
            examId: exam.id,
            title: paper.title.trim(),
            year: paper.kind === "pyq" ? paper.year : 0,
            shift: paper.kind === "pyq" ? paper.shift?.trim() || null : null,
            description: paper.description?.trim() || null,
            // A past paper may set its own length (CMAT 2021: 180 min + 30 for the optional I&E section).
            durationSeconds: Number.isInteger(paper.durationMinutes) ? paper.durationMinutes * 60 : DURATION_SECONDS,
            totalQuestions: questions.length,
            isActive: !!publish,
            correctMarks: 4,
            incorrectMarks: -1,
            unattemptedMarks: 0,
            examPattern: "CMAT",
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
    console.error("Usage: node scripts/cmat/push-paper.mjs <paper.json|folder> (--check | --blind <dir> | --compare <answers.json> | --db test|live [--publish] [--replace])");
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
  console.log(`    formats:      ${tally("format", FORMATS)}`);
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
