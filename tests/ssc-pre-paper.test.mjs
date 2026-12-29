import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { paperQuestions, uploadPaper } from "../scripts/lib/ssc-pre-paper.mjs";
import { validateQuestion } from "../src/lib/test-series.ts";

const paper = JSON.parse(
  readFileSync(
    new URL("../data/test-series/ssc-pre-cgl-tier-1.json", import.meta.url),
    "utf8",
  ),
);

test("the SSC paper has 30 unique valid questions, 60 marks, four subjects and one correct option each", () => {
  const questions = paperQuestions(paper);
  assert.equal(questions.length, 30);
  assert.equal(new Set(questions.map((item) => item.text)).size, 30);
  assert.equal(
    questions.reduce((sum, item) => sum + item.marks, 0),
    60,
  );
  const sections = {};
  for (const question of paper.questions)
    sections[question.section] = (sections[question.section] ?? 0) + 1;
  assert.deepEqual(sections, {
    "General Intelligence and Reasoning": 8,
    "General Awareness": 7,
    "Quantitative Aptitude": 8,
    "English Comprehension": 7,
  });
  questions.forEach((question) => {
    assert.equal(
      question.options.filter((option) => option.is_correct).length,
      1,
    );
    assert.equal(validateQuestion({ ...question, test_series: 50 }), null);
  });
});

test("numerical answer keys agree with independent calculations", () => {
  const answer = (text) => {
    const question = paper.questions.find((item) => item.text.includes(text));
    assert.ok(question);
    return question.options[question.correct_option];
  };
  assert.equal(answer("4, 9, 19"), String(79 * 2 + 1));
  assert.equal(answer("36 : 216"), String(7 ** 3));
  assert.equal(
    answer("increased by 20%"),
    `${Math.round((1 - 1.2 * 0.8) * 100)}% decrease`,
  );
  assert.equal(answer("40% above"), `${Math.round((1.4 * 0.85 - 1) * 100)}%`);
  assert.equal(answer("220 m bridge"), `${(180 + 220) / (180 / 9)} seconds`);
  assert.equal(answer("average of six"), String(6 * 18 - 5 * 16));
  assert.equal(answer("incircle"), `${(9 + 12 - Math.hypot(9, 12)) / 2} cm`);
  let smallest = 1;
  while (!(
    smallest % 12 === 0 &&
    smallest % 15 === 0 &&
    smallest % 20 === 0 &&
    smallest % 7 === 3
  ))
    smallest += 1;
  assert.equal(answer("smallest positive integer"), String(smallest));
});

function backend({ failAfterQuestion, admin = true } = {}) {
  const state = {
    series: null,
    questions: [],
    writes: [],
    fail: failAfterQuestion,
  };
  const api = async (method, path, body) => {
    const url = new URL(path, "https://example.test");
    const route = url.pathname;
    if (method === "POST") state.writes.push({ path: route, body });
    if (route === "/permission/me") return { data: { id: 2, is_admin: admin } };
    if (method === "GET" && route === "/test-series/categories")
      return {
        data: [{ id: 10, name: "SSC", is_active: true }],
        info: { more_records: false },
      };
    if (method === "GET" && route === "/test-series/sub-categories") return { data: [{ id: 20, name: "SSC CGL Tier-I Practice", category: { id: 10, name: "SSC" }, created_by: { id: 2 }, is_active: true }], info: { more_records: false } };
    if (method === "POST" && route === "/test-series/series") {
      state.series = {
        ...body,
        id: 50,
        category: { id: 10, name: "SSC" }, sub_category: { id: body.sub_category, name: "SSC CGL Tier-I Practice" },
        created_by: { id: 2 },
      };
      return { status: "created successfully" };
    }
    if (method === "GET" && route === "/test-series/series")
      return {
        data: state.series ? [state.series] : [],
        info: { more_records: false },
      };
    if (method === "GET" && route === "/test-series/series/50")
      return {
        data: { ...state.series, question_count: state.questions.length },
      };
    if (method === "GET" && route === "/test-series/questions")
      return { data: state.questions, info: { more_records: false } };
    if (method === "POST" && route === "/test-series/questions") {
      state.questions.push({ ...body, id: state.questions.length + 100 });
      if (body.order === state.fail) {
        state.fail = undefined;
        throw new Error("Connection lost after the server saved the question.");
      }
      return { status: "created successfully" };
    }
    throw new Error(`Unexpected request ${method} ${route}`);
  };
  return { state, api };
}

test("upload creates one draft with 30 questions and reruns without duplicates or publishing", async () => {
  const view = backend();
  const result = await uploadPaper(view.api, paper);
  assert.deepEqual(result, { id: 50, questions: 30, is_published: false });
  assert.equal(view.state.writes.length, 31);
  assert.equal(view.state.series.is_published, false);
  await uploadPaper(view.api, paper);
  assert.equal(view.state.writes.length, 31);
});

test("an interrupted upload resumes by reading saved questions instead of posting them twice", async () => {
  const view = backend({ failAfterQuestion: 6 });
  await assert.rejects(uploadPaper(view.api, paper), /Connection lost/);
  assert.equal(view.state.questions.length, 7);
  await uploadPaper(view.api, paper, { resumeId: 50 });
  assert.equal(view.state.questions.length, 30);
  assert.equal(
    new Set(view.state.questions.map((item) => item.order)).size,
    30,
  );
  assert.equal(view.state.writes.length, 31);
});

test("upload refuses a non-admin account and never overwrites a modified or published incomplete paper", async () => {
  const denied = backend({ admin: false });
  await assert.rejects(uploadPaper(denied.api, paper), /Admin account/);
  assert.equal(denied.state.writes.length, 0);
  const view = backend({ failAfterQuestion: 0 });
  await assert.rejects(uploadPaper(view.api, paper));
  const writes = view.state.writes.length;
  view.state.questions[0].text = "Manually edited question";
  await assert.rejects(
    uploadPaper(view.api, paper, { resumeId: 50 }),
    /different or duplicate/,
  );
  assert.equal(view.state.writes.length, writes);
  view.state.questions[0].text = paperQuestions(paper)[0].text;
  view.state.series.is_published = true;
  await assert.rejects(
    uploadPaper(view.api, paper, { resumeId: 50 }),
    /published and incomplete/,
  );
  assert.equal(view.state.writes.length, writes);
});
