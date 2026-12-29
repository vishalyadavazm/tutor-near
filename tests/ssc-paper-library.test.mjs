import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  paperFiles,
  parsePaperOptions,
} from "../scripts/lib/ssc-paper-library.mjs";
import { paperQuestions, uploadPaper } from "../scripts/lib/ssc-pre-paper.mjs";
import { validateQuestion } from "../src/lib/test-series.ts";

const papers = paperFiles.map((file) =>
  JSON.parse(
    readFileSync(
      new URL(`../data/test-series/${file}`, import.meta.url),
      "utf8",
    ),
  ),
);
const answer = (set, number) => {
  const question = papers[set - 1].questions[number - 1];
  return question.options[question.correct_option];
};

test("the library contains four distinct 30-question papers with complete valid answer keys", () => {
  assert.equal(papers.length, 4);
  assert.equal(new Set(papers.map((paper) => paper.name)).size, 4);
  const allQuestions = [];
  papers.forEach((paper) => {
    const questions = paperQuestions(paper);
    assert.equal(questions.length, 30);
    assert.equal(
      questions.reduce((sum, item) => sum + item.marks, 0),
      60,
    );
    assert.equal(paper.duration_minutes, 18);
    const sectionCounts = {};
    paper.questions.forEach((question) => {
      sectionCounts[question.section] =
        (sectionCounts[question.section] ?? 0) + 1;
    });
    assert.deepEqual(Object.values(sectionCounts), [8, 7, 8, 7]);
    questions.forEach((question) => {
      assert.equal(validateQuestion({ ...question, test_series: 5 }), null);
      assert.equal(question.negative_marks, 0.5);
      assert.equal(
        question.options.filter((option) => option.is_correct).length,
        1,
      );
      allQuestions.push(
        question.text
          .normalize("NFKC")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim(),
      );
    });
  });
  assert.equal(allQuestions.length, 120);
  assert.equal(new Set(allQuestions).size, 120);
});

test("new papers distribute correct answers across all four option positions", () => {
  for (const paper of papers.slice(1)) {
    const counts = [0, 0, 0, 0];
    paper.questions.forEach((question) => {
      counts[question.correct_option] += 1;
    });
    assert.deepEqual(
      [...counts].sort((a, b) => a - b),
      [7, 7, 8, 8],
    );
  }
});

test("set two quantitative and reasoning answers agree with independent calculations", () => {
  assert.equal(answer(2, 1), String(78 * 2 + 2));
  assert.equal(answer(2, 3), [..."LETTER"].reverse().join(""));
  assert.equal(answer(2, 5), String(14 + 19 - 1));
  assert.equal(answer(2, 7), `${Math.abs(20 * 6 - (3 * 30 + 20 * 0.5))}°`);
  assert.equal(answer(2, 16), `₹${((4800 / 2) * 8).toLocaleString("en-IN")}`);
  assert.equal(answer(2, 17), String(4 * 7 * 9));
  assert.equal(answer(2, 18), `${Math.round((1 - 0.9 * 0.8) * 100)}%`);
  assert.equal(answer(2, 19), "16:9");
  assert.equal(answer(2, 20), `${(18 - 10) / 2} km/h`);
  assert.equal(
    answer(2, 21),
    `${((22 / 7) * 7 ** 2 * 10).toLocaleString("en-IN")} cm³`,
  );
  assert.equal(answer(2, 22), String(5 ** 2 - 2));
  assert.equal(answer(2, 23), String((500 * (40 + 30)) / 100));
});

test("set three quantitative answers agree with independent calculations", () => {
  assert.equal(answer(3, 1), String(6 * 7));
  assert.equal(
    answer(3, 4),
    String(
      [..."CODE"].reduce((sum, letter) => sum + letter.charCodeAt(0) - 64, 0),
    ),
  );
  assert.equal(answer(3, 6), String(18 / 3 + 4 * 2));
  assert.equal(answer(3, 16), String(270 / 0.6));
  assert.equal(
    answer(3, 17),
    `₹${Math.round(10000 * (1.1 ** 2 - 1)).toLocaleString("en-IN")}`,
  );
  assert.equal(answer(3, 18), `${(60 * 2 + 40 * 3) / (2 + 3)} km/h`);
  assert.equal(answer(3, 19), `${(15 * 18) / 9} days`);
  const favourable = Array.from({ length: 6 }, (_, a) =>
    Array.from({ length: 6 }, (_, b) => a + b + 2 === 9),
  )
    .flat()
    .filter(Boolean).length;
  assert.equal(favourable, 4);
  assert.equal(answer(3, 20), `1/${36 / favourable}`);
  assert.equal(answer(3, 21), `${12 ** 2 / 4}√3 cm²`);
  assert.equal(answer(3, 22), `3/${Math.hypot(3, 4)}`);
  assert.equal(answer(3, 23), "7/3");
});

test("set four quantitative and calendar answers agree with independent calculations", () => {
  assert.equal(answer(4, 1), String(52 + 48));
  assert.equal(
    answer(4, 3),
    [..."DOG"].map((letter) => letter.charCodeAt(0) - 64).join(""),
  );
  assert.equal(new Date("2024-03-01T00:00:00Z").getUTCDay(), 5);
  assert.equal(answer(4, 5), "Friday");
  assert.equal(answer(4, 6), String(40 - 15 + 1 - 11 - 1));
  assert.equal(answer(4, 8), String(60 - (35 + 30 - 15)));
  assert.equal(answer(4, 16), `${((5000 - 4600) / 5000) * 100}%`);
  assert.equal(
    answer(4, 17),
    String(
      Array.from({ length: 10 }, (_, i) => 2 * i + 1).reduce(
        (sum, value) => sum + value,
        0,
      ) / 10,
    ),
  );
  assert.equal(answer(4, 18), String(16 - (1000 % 16)));
  assert.equal(answer(4, 19), `${(64 / 2 / 8) ** 2 * 5 * 3} cm²`);
  assert.equal(
    answer(4, 20),
    `${Math.round(1 / (1 / 12 + 1 / 18 - 1 / 36))} hours`,
  );
  assert.equal(answer(4, 21), `${((40 * 0.25) / (40 + 10)) * 100}%`);
  assert.equal(answer(4, 22), `${(4 / 3) * 3 ** 3}π cm³`);
  assert.equal(
    answer(4, 23),
    String([14, 22, 18, 31, 25].sort((a, b) => a - b)[2]),
  );
});

test("paper selectors retain the original default and reject ambiguous batch resume commands", () => {
  assert.equal(parsePaperOptions([]).set, 1);
  assert.equal(
    parsePaperOptions(["--set", "3", "--resume-id", "55"]).resumeId,
    55,
  );
  assert.equal(parsePaperOptions(["--all", "--dry-run"]).all, true);
  assert.equal(parsePaperOptions(["--list"]).list, true);
  for (const args of [
    ["--set", "5"],
    ["--set", "0"],
    ["--set"],
    ["--resume-id", "0"],
    ["--all", "--set", "2"],
    ["--all", "--resume-id", "55"],
    ["--password", "secret"],
  ]) {
    assert.throws(() => parsePaperOptions(args));
  }
});

test("batch upload creates four owned drafts, verifies 120 questions and skips all of them on rerun", async () => {
  const records = new Map();
  const questions = new Map();
  let writes = 0;
  const api = async (method, path, body) => {
    const url = new URL(path, "https://example.test");
    const route = url.pathname;
    if (route === "/permission/me") return { data: { id: 2, is_admin: true } };
    if (route === "/test-series/categories")
      return {
        data: [{ id: 10, name: "SSC", is_active: true }],
        info: { more_records: false },
      };
    if (method === "POST") writes += 1;
    if (method === "GET" && route === "/test-series/sub-categories") return { data: [{ id: 20, name: "SSC CGL Tier-I Practice", category: { id: 10, name: "SSC" }, created_by: { id: 2 }, is_active: true }], info: { more_records: false } };
    if (method === "POST" && route === "/test-series/series") {
      const id = records.size + 50;
      records.set(id, {
        ...body,
        id,
        category: { id: 10 }, sub_category: { id: body.sub_category },
        created_by: { id: 2 },
      });
      questions.set(id, []);
      return { status: "created successfully" };
    }
    if (method === "GET" && route === "/test-series/series") {
      const name = url.searchParams
        .get("filter")
        .split(",")[0]
        .slice("name:eq:".length);
      return {
        data: [...records.values()].filter((record) => record.name === name),
        info: { more_records: false },
      };
    }
    if (method === "GET" && route.startsWith("/test-series/series/")) {
      const id = Number(route.split("/").at(-1));
      return {
        data: { ...records.get(id), question_count: questions.get(id).length },
      };
    }
    if (method === "POST" && route === "/test-series/questions") {
      questions.get(body.test_series).push({ ...body });
      return { status: "created successfully" };
    }
    if (method === "GET" && route === "/test-series/questions") {
      const id = Number(url.searchParams.get("filter").split(":").at(-1));
      return { data: questions.get(id), info: { more_records: false } };
    }
    throw new Error(`Unexpected ${method} ${route}`);
  };
  for (const paper of papers) {
    const result = await uploadPaper(api, paper);
    assert.equal(result.questions, 30);
    assert.equal(result.is_published, false);
  }
  assert.equal(records.size, 4);
  assert.equal(writes, 124);
  for (const paper of papers) await uploadPaper(api, paper);
  assert.equal(writes, 124);
});

test("the CLI validates all four papers without requesting credentials or making API calls", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/create-ssc-pre-test.mjs", "--all", "--dry-run"],
    { cwd: new URL("..", import.meta.url), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal((result.stdout.match(/30 questions/g) ?? []).length, 4);
  assert.match(result.stdout, /No API requests were made/);
  assert.doesNotMatch(result.stdout, /Admin email:/);
});
