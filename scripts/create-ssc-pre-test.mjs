import { readFileSync } from "node:fs";
import { createInterface, emitKeypressEvents } from "node:readline";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import { paperQuestions, uploadPaper } from "./lib/ssc-pre-paper.mjs";

const paperPath = new URL(
  "../data/test-series/ssc-pre-cgl-tier-1.json",
  import.meta.url,
);
const args = process.argv.slice(2);
const allowed = new Set(["--dry-run", "--help", "--resume-id"]);
let resumeId;
for (let i = 0; i < args.length; i += 1) {
  if (!allowed.has(args[i]))
    throw new Error(
      "Unsupported argument. Use --help. Credentials must not be passed as arguments.",
    );
  if (args[i] === "--resume-id") {
    resumeId = Number(args[++i]);
    if (!Number.isSafeInteger(resumeId) || resumeId < 1)
      throw new Error("Provide a positive draft ID after --resume-id.");
  }
}

async function promptEmail() {
  const reader = createInterface({ input: stdin, output: stdout });
  try {
    return await new Promise((resolve) =>
      reader.question("UAT Admin email: ", (value) => resolve(value.trim())),
    );
  } finally {
    reader.close();
  }
}
async function promptPassword() {
  if (!stdin.isTTY)
    throw new Error(
      "Use an interactive terminal to enter your password privately.",
    );
  stdout.write("UAT Admin password (hidden): ");
  emitKeypressEvents(stdin);
  const wasRaw = stdin.isRaw;
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let password = "";
    function finish(error) {
      stdin.removeListener("keypress", keypress);
      stdin.setRawMode(!!wasRaw);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error);
      else resolve(password);
      password = "";
    }
    function keypress(text, key = {}) {
      if (key.ctrl && key.name === "c") {
        finish(new Error("Upload cancelled."));
        return;
      }
      if (key.name === "return" || key.name === "enter") {
        finish();
        return;
      }
      if (key.name === "backspace" || key.name === "delete") {
        password = password.slice(0, -1);
        return;
      }
      if (typeof text === "string" && !key.ctrl && !key.meta) password += text;
    }
    stdin.on("keypress", keypress);
  });
}

async function main() {
  if (args.includes("--help")) {
    console.log(
      "Create the SSC CGL Tier-I 30-question practice paper as a UAT draft.\n\nnode scripts/create-ssc-pre-test.mjs --dry-run\nnode scripts/create-ssc-pre-test.mjs\nnode scripts/create-ssc-pre-test.mjs --resume-id 123\n\nCredentials are requested interactively and are never written to disk. Nothing is published automatically.",
    );
    return;
  }
  const paper = JSON.parse(readFileSync(paperPath, "utf8"));
  const questions = paperQuestions(paper);
  console.log(
    `${paper.name}\n${questions.length} questions · ${questions.length * paper.marks_per_question} marks · ${paper.duration_minutes} minutes · -${paper.negative_marks} per wrong answer`,
  );
  if (args.includes("--dry-run")) {
    console.log(
      `Validated: ${fileURLToPath(paperPath)}\nNo API requests were made.`,
    );
    return;
  }
  if (!stdin.isTTY)
    throw new Error(
      "Run this command in your terminal to sign in privately. Do not put passwords in command arguments.",
    );
  const origin = "https://uat-backend.thepolyvalent.in";
  const cookies = new Map();
  let token;
  async function api(method, path, body) {
    const response = await fetch(`${origin}/v1/api${path}`, {
      method,
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(cookies.size
          ? {
              Cookie: [...cookies]
                .map(([name, value]) => `${name}=${value}`)
                .join("; "),
            }
          : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const first = cookie.split(";", 1)[0];
      const index = first.indexOf("=");
      if (index > 0) {
        const name = first.slice(0, index);
        const value = first.slice(index + 1);
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
    }
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(
        `UAT returned HTTP ${response.status} without a JSON API response.`,
      );
    }
    if (!response.ok)
      throw new Error(
        `UAT HTTP ${response.status}: ${String(data.error || data.detail || data.message || "Request failed").slice(0, 250)}`,
      );
    return data;
  }
  console.log(
    `Target: ${origin}. This command creates or resumes your matching draft.`,
  );
  const email = await promptEmail();
  let password = await promptPassword();
  try {
    const login = await api("POST", "/auth/adminpasswordlogin", {
      email,
      password,
    });
    token =
      login.token || login.access || login.auth_token || login.data?.token;
  } finally {
    password = "";
  }
  const result = await uploadPaper(api, paper, {
    resumeId,
    onProgress(progress) {
      if (progress.stage === "draft")
        console.log(
          `Draft ID: ${progress.id}. If interrupted, resume with --resume-id ${progress.id}.`,
        );
      else
        console.log(
          `Questions verified/saved: ${progress.completed}/${progress.total}`,
        );
    },
  });
  console.log(
    `Verified test ${result.id}: ${result.questions} questions (${result.is_published ? "already published" : "draft"}).\nOpen /admin/test-series/${result.id} in your frontend to review${result.is_published ? "." : " and publish."}`,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
