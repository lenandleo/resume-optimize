#!/usr/bin/env node
/**
 * resume-optimize CLI — 「resume-optimize」本地应用的命令行客户端。
 *
 * 用法：
 *   node scripts/resume-optimize.mjs status
 *   node scripts/resume-optimize.mjs start
 *   node scripts/resume-optimize.mjs analyze --input input.json [--style ai-product] [--out DIR]
 *   node scripts/resume-optimize.mjs optimize --input input.json [--style concise] [--out DIR]
 *   node scripts/resume-optimize.mjs bullet --input input.json --question "..." --purpose "..." --answer "..." [--out DIR]
 *
 * 环境变量：
 *   RESUME_OPTIMIZE_URL     应用地址（默认 http://127.0.0.1:3000）
 *   RESUME_OPTIMIZE_PORT    端口（默认 3000；被系统保留或占用时可用 --port 3300）
 *   RESUME_OPTIMIZE_APP     手工指定应用根目录（默认从脚本位置或当前目录向上查找 package.json name=resume-optimize）
 */
import { existsSync, openSync, readFileSync } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ENV = process.env;
const DEFAULT_PORT = String(ENV.RESUME_OPTIMIZE_PORT || "3000");
const STYLES = ["concise", "reduce-exaggeration", "ai-product", "tob-saas"];
const DEFAULT_COMPANY_TYPE = "中型公司";
const DEFAULT_JOB_STAGE = "社招-中级";

let BASE = "";

function parseArgs(argv) {
  const positional = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      let key = arg.slice(2);
      const eq = key.indexOf("=");
      let value;
      if (eq !== -1) {
        value = key.slice(eq + 1);
        key = key.slice(0, eq);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
        value = argv[++i];
      } else {
        value = true;
      }
      opts[key] = value;
    } else {
      positional.push(arg);
    }
  }
  return { command: positional[0], opts };
}

function usage() {
  console.log(`resume-optimize CLI

  命令:
    status                                         查看应用状态（需要应用已启动）
    start                                          在应用根目录启动 next dev（后台，等待就绪）
    analyze --input <file|-> [--style STYLE] [--out DIR]
                                                   完整分析：JD 解析/诊断/匹配/追问/优化/最终简历/面试准备
    optimize --input <file|-> [--style STYLE] [--out DIR]
                                                   按风格重新生成优化项
    bullet --input <file|-> --question Q --purpose P --answer A [--out DIR]
                                                   把一条追问回答改写为简历 bullet

  选项:
    --base URL    覆盖应用地址（如 http://127.0.0.1:3300）
    --port N      覆盖端口（默认 3000）
    --style       ${STYLES.join(" | ")}（analyze 默认 ai-product）
    --out DIR     输出目录（默认 ./resume-optimize-out）

  环境变量: RESUME_OPTIMIZE_URL / RESUME_OPTIMIZE_PORT / RESUME_OPTIMIZE_APP`);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function rel(file) {
  return path.relative(process.cwd(), file) || file;
}

function findAppRootFrom(startDir) {
  let dir = startDir;
  for (let i = 0; i < 8; i++) {
    const pkg = path.join(dir, "package.json");
    if (existsSync(pkg)) {
      try {
        if (JSON.parse(readFileSync(pkg, "utf8")).name === "resume-optimize") return dir;
      } catch {
        /* ignore */
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function findAllRoot() {
  if (ENV.RESUME_OPTIMIZE_APP && existsSync(ENV.RESUME_OPTIMIZE_APP)) return ENV.RESUME_OPTIMIZE_APP;
  return findAppRootFrom(SCRIPT_DIR) || findAppRootFrom(process.cwd());
}

async function request(pathname, { method = "GET", body, timeoutMs = 300000 } = {}) {
  let res;
  try {
    res = await fetch(BASE + pathname, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const code = err?.cause?.code || err?.code || err?.name || "";
    console.error(`无法连接resume-optimize应用（${BASE}）：${[code, err?.message].filter(Boolean).join(" ")}`);
    console.error("请先启动应用：在应用根目录运行 npm run dev（默认 3000 端口），或运行本脚本 start。");
    console.error("若该端口无法监听/已被占用，改用其他端口（例如 3300）并给本脚本加 --port 3300。");
    process.exit(2);
  }
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    fail(`应用返回 HTTP ${res.status}${data && data.error ? `：${data.error}` : ""}`);
  }
  return data;
}

async function probe(base, timeoutMs = 3000) {
  try {
    const res = await fetch(base + "/api/ai/status", { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeInput(raw) {
  if (!raw || typeof raw !== "object") fail("--input 内容必须是 JSON 对象");
  const s = (v) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
  return {
    targetRole: s(raw.targetRole),
    industry: s(raw.industry),
    companyType: s(raw.companyType) || DEFAULT_COMPANY_TYPE,
    jobStage: s(raw.jobStage) || DEFAULT_JOB_STAGE,
    highlightSkills: s(raw.highlightSkills),
    jobDescription: s(raw.jobDescription),
    originalResume: s(raw.originalResume),
    additionalInfo: s(raw.additionalInfo),
  };
}

function validateAnalyzeInput(input) {
  const missing = [];
  if (!input.targetRole) missing.push("targetRole（目标岗位）");
  if (!input.jobDescription) missing.push("jobDescription（目标 JD）");
  if (!input.originalResume) missing.push("originalResume（原始简历）");
  if (missing.length) fail(`输入缺少必填字段：${missing.join("、")}`);
}

async function loadInput(file) {
  if (!file || file === true) fail("缺少 --input <file|->");
  let text;
  if (file === "-") {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    text = Buffer.concat(chunks).toString("utf8");
  } else {
    try {
      text = await readFile(file, "utf8");
    } catch (err) {
      fail(`读取输入失败：${err.message}`);
    }
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    fail(`--input 不是合法 JSON：${err.message}`);
  }
  return normalizeInput(raw);
}

function resolveStyle(style) {
  const value = typeof style === "string" ? style : "ai-product";
  if (!STYLES.includes(value)) {
    fail(`不支持的 --style：${value}（可选：${STYLES.join("、")}）`);
  }
  return value;
}

async function prepareOut(outOpt) {
  const dir = path.resolve(typeof outOpt === "string" ? outOpt : "resume-optimize-out");
  await mkdir(dir, { recursive: true });
  return dir;
}

function clip(text, max = 80) {
  const s = String(text ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max) + "…" : s;
}

function bulletList(items, emptyText = "（无）") {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return `- ${emptyText}`;
  return list.map((item) => `- ${item}`).join("\n");
}

function renderResumeMarkdown(resume) {
  const r = resume || {};
  const p = r.personalInfo || {};
  const lines = [`# ${p.name || "个人简历"}`];
  const contact = [p.phone, p.email, p.location].filter(Boolean).join(" | ");
  if (contact) lines.push("", contact);
  if (r.jobIntent) lines.push("", `**求职意向：** ${r.jobIntent}`);
  if (r.summary) lines.push("", "## 个人总结", "", r.summary);
  if (Array.isArray(r.coreSkills) && r.coreSkills.length) {
    lines.push("", "## 核心能力", "", ...r.coreSkills.map((s) => `- ${s}`));
  }
  if (Array.isArray(r.workExperience) && r.workExperience.length) {
    lines.push("", "## 工作经历");
    for (const w of r.workExperience) {
      const head = [w.company, w.role].filter(Boolean).join(" · ");
      lines.push("", `### ${head}${w.period ? `（${w.period}）` : ""}`, "");
      for (const b of w.bullets || []) lines.push(`- ${b}`);
    }
  }
  if (Array.isArray(r.projectExperience) && r.projectExperience.length) {
    lines.push("", "## 项目经历");
    for (const proj of r.projectExperience) {
      const head = [proj.name, proj.role].filter(Boolean).join(" · ");
      lines.push("", `### ${head}${proj.period ? `（${proj.period}）` : ""}`, "");
      for (const b of proj.bullets || []) lines.push(`- ${b}`);
    }
  }
  if (Array.isArray(r.skillsAndTools) && r.skillsAndTools.length) {
    lines.push("", "## 技能工具", "", r.skillsAndTools.join("、"));
  }
  const edu = r.education || {};
  if (edu.school || edu.degree || edu.period) {
    const head = [edu.school, edu.degree].filter(Boolean).join(" · ");
    lines.push("", "## 教育背景", "", `${head}${edu.period ? `（${edu.period}）` : ""}`);
  }
  return lines.join("\n") + "\n";
}

function renderInterviewMarkdown(prep) {
  const p = prep || {};
  const lines = ["# 面试准备"];
  if (p.selfIntroduction) lines.push("", "## 自我介绍", "", p.selfIntroduction);
  const qs = Array.isArray(p.likelyQuestions) ? p.likelyQuestions : [];
  if (qs.length) {
    lines.push("", `## 高频问题（${qs.length}）`);
    qs.forEach((q, i) => {
      lines.push("", `### ${i + 1}. ${q.question}`, "", `**建议回答：** ${q.suggestedAnswer}`);
      if (Array.isArray(q.evidenceNeeded) && q.evidenceNeeded.length) {
        lines.push("", `**需准备的证据：** ${q.evidenceNeeded.join("、")}`);
      }
    });
  }
  lines.push("", "## 需准备的证据", "", bulletList(p.evidenceToPrepare));
  lines.push("", "## 可能的夸大点（面试前自查）", "", bulletList(p.possibleExaggerations));
  lines.push("", "## 需补充的数据", "", bulletList(p.dataToSupplement));
  return lines.join("\n") + "\n";
}

function renderOptimizedMarkdown(items) {
  const list = Array.isArray(items) ? items : [];
  const lines = ["# 优化项"];
  for (const item of list) {
    lines.push("", `## ${item.id || ""} · ${item.section || ""}`, "");
    lines.push(`- **原文：** ${item.before || ""}`);
    lines.push(`- **改写：** ${item.after || ""}`);
    if (item.reason) lines.push(`- **理由：** ${item.reason}`);
    if (item.riskWarning) lines.push(`- **风险提示：** ${item.riskWarning}`);
  }
  return lines.join("\n") + "\n";
}

function warnMock(mode) {
  if (mode === "mock") {
    console.log("");
    console.log("⚠️ 当前为 Mock 模式：返回的是内置示例数据，不是用户真实简历，请勿作为真实结果交付。");
    console.log("   在应用根目录 .env.local 配置 LLM_API_KEY 并去掉 USE_MOCK_AI=true 后重试。");
  }
}

function printAnalysisSummary(data, paths) {
  const r = data.result || {};
  const d = r.diagnosis || {};
  const jd = r.jdAnalysis || {};
  console.log(`模式: ${data.mode}`);
  console.log("");
  console.log(`## 诊断（总分 ${d.overallScore}/100）`);
  console.log("主要问题:");
  console.log(bulletList(d.mainIssues));
  console.log("优先建议:");
  console.log(bulletList(d.prioritySuggestions));
  console.log("");
  console.log("## JD 关键词");
  console.log((Array.isArray(jd.keywords) && jd.keywords.join("、")) || "（无）");
  const matches = Array.isArray(r.matchItems) ? r.matchItems : [];
  const need = matches.filter((m) => m.needsSupplement).length;
  console.log("");
  console.log(`## 匹配度：${matches.length} 项，其中需补充证据 ${need} 项`);
  for (const m of matches) {
    console.log(`- [${m.evidenceStrength}] ${m.jdRequirement}${m.needsSupplement ? "（需补充）" : ""}`);
  }
  const questions = Array.isArray(r.followUpQuestions) ? r.followUpQuestions : [];
  console.log("");
  console.log(`## 经历追问 ${questions.length} 条（需用户回答）`);
  for (const q of questions) console.log(`- [${q.id}] ${q.question}（目的：${q.purpose}）`);
  const opt = Array.isArray(r.optimizedItems) ? r.optimizedItems : [];
  console.log("");
  console.log(`## 优化项 ${opt.length} 条`);
  for (const o of opt) console.log(`- [${o.id}] ${o.section}: ${clip(o.after, 60)}`);
  console.log("");
  console.log("## 输出文件");
  console.log(`- 完整 JSON: ${paths.json}`);
  console.log(`- 最终简历 Markdown: ${paths.resume}`);
  console.log(`- 面试准备: ${paths.interview}`);
  warnMock(data.mode);
}

async function cmdStatus() {
  const data = await request("/api/ai/status", { timeoutMs: 15000 });
  console.log(`应用地址: ${BASE}`);
  console.log(JSON.stringify(data, null, 2));
  if (data.mode === "mock") {
    console.log("");
    console.log(`⚠️ Mock 模式（原因: ${data.reason || "unknown"}）：分析结果将是示例数据。`);
  }
}

async function cmdStart(opts) {
  if (await probe(BASE)) {
    console.log(`应用已在运行：${BASE}`);
    return;
  }
  const appRoot = findAllRoot();
  if (!appRoot) fail("找不到应用根目录（package.json name=resume-optimize）。可用 RESUME_OPTIMIZE_APP 指定。");
  const nextBin = path.join(appRoot, "node_modules", "next", "dist", "bin", "next");
  if (!existsSync(nextBin)) fail(`未安装依赖：请在 ${appRoot} 执行 npm install。`);
  const port = String(opts.port || DEFAULT_PORT);
  const logPath = path.join(appRoot, ".resume-optimize-server.log");
  const fd = openSync(logPath, "a");
  const child = spawn(process.execPath, [nextBin, "dev", "--port", port], {
    cwd: appRoot,
    detached: true,
    stdio: ["ignore", fd, fd],
    env: { ...process.env, NODE_ENV: "development" },
    windowsHide: true,
  });
  child.unref();
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    await sleep(1000);
    if (await probe(BASE)) {
      console.log(`应用已启动：${BASE}`);
      console.log(`日志：${logPath}`);
      return;
    }
  }
  let tail = "";
  try {
    tail = (await readFile(logPath, "utf8")).split(/\r?\n/).slice(-12).join("\n");
  } catch {
    /* ignore */
  }
  console.error("启动超时（90s）。");
  if (tail) console.error(`日志末尾：\n${tail}`);
  if (/EPERM|EACCES/.test(tail)) {
    console.error("提示：在受限沙箱里 next dev 需要子进程 IPC，会报 spawn EPERM；某些 Windows 机器上 3000 端口还会被系统保留而报 EACCES。");
    console.error("请在完整权限下启动，或让用户在终端手动执行：npm run dev（若端口被占用/拒绝，用 npm run dev -- --port 3300，并给本脚本加 --port 3300）");
  }
  process.exit(1);
}

async function cmdAnalyze(opts) {
  const input = await loadInput(opts.input);
  validateAnalyzeInput(input);
  const style = resolveStyle(opts.style);
  console.log(`正在分析（style=${style}，真实大模型可能需要 20–60 秒）...`);
  const data = await request("/api/analyze", {
    method: "POST",
    body: { input, optimizeStyle: style },
    timeoutMs: 300000,
  });
  const outDir = await prepareOut(opts.out);
  const jsonPath = path.join(outDir, "analysis.json");
  await writeFile(jsonPath, JSON.stringify({ input, style, ...data }, null, 2) + "\n", "utf8");
  const resumePath = path.join(outDir, "final-resume.md");
  await writeFile(resumePath, renderResumeMarkdown(data.result && data.result.finalResume), "utf8");
  const interviewPath = path.join(outDir, "interview-prep.md");
  await writeFile(interviewPath, renderInterviewMarkdown(data.result && data.result.interviewPrep), "utf8");
  printAnalysisSummary(data, { json: rel(jsonPath), resume: rel(resumePath), interview: rel(interviewPath) });
}

async function cmdOptimize(opts) {
  const input = await loadInput(opts.input);
  if (!input.originalResume) fail("输入缺少必填字段：originalResume（原始简历）");
  const style = resolveStyle(opts.style);
  const data = await request("/api/optimize", {
    method: "POST",
    body: { input, style },
    timeoutMs: 180000,
  });
  const outDir = await prepareOut(opts.out);
  const jsonPath = path.join(outDir, "optimized-items.json");
  await writeFile(jsonPath, JSON.stringify({ input, style, ...data }, null, 2) + "\n", "utf8");
  const md = renderOptimizedMarkdown(data.optimizedItems);
  const mdPath = path.join(outDir, "optimized-items.md");
  await writeFile(mdPath, md, "utf8");
  console.log(`模式: ${data.mode}\n`);
  console.log(md);
  console.log(`已保存: ${rel(jsonPath)} , ${rel(mdPath)}`);
  warnMock(data.mode);
}

async function cmdBullet(opts) {
  const input = await loadInput(opts.input);
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const question = str(opts.question);
  const purpose = str(opts.purpose);
  const answer = str(opts.answer);
  const missing = [];
  if (!question) missing.push("--question");
  if (!purpose) missing.push("--purpose");
  if (!answer) missing.push("--answer");
  if (missing.length) fail(`缺少参数：${missing.join("、")}`);
  const data = await request("/api/follow-up/bullet", {
    method: "POST",
    body: { input, question, purpose, userAnswer: answer },
    timeoutMs: 180000,
  });
  const outDir = await prepareOut(opts.out);
  const mdPath = path.join(outDir, "followups.md");
  await appendFile(
    mdPath,
    `\n## ${question}\n- 目的：${purpose}\n- 用户回答：${answer}\n- 生成 bullet：${data.bullet}\n`,
    "utf8"
  );
  console.log(`模式: ${data.mode}\n`);
  console.log(data.bullet);
  console.log(`\n已追加保存: ${rel(mdPath)}`);
  warnMock(data.mode);
}

async function main() {
  const { command, opts } = parseArgs(process.argv.slice(2));
  if (!command || command === "help" || opts.help) {
    usage();
    return;
  }
  BASE = String(opts.base || ENV.RESUME_OPTIMIZE_URL || `http://127.0.0.1:${opts.port || DEFAULT_PORT}`).replace(
    /\/+$/,
    ""
  );
  switch (command) {
    case "status":
      await cmdStatus();
      return;
    case "start":
      await cmdStart(opts);
      return;
    case "analyze":
      await cmdAnalyze(opts);
      return;
    case "optimize":
      await cmdOptimize(opts);
      return;
    case "bullet":
      await cmdBullet(opts);
      return;
    default:
      usage();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
