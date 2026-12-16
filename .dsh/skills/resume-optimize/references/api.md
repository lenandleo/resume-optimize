# resume-optimize API 与数据结构

应用默认地址 `http://127.0.0.1:3000`（可用 `--base`、`--port` 或 `RESUME_OPTIMIZE_URL` 覆盖）。
所有请求/响应均为 JSON，UTF-8。

## 接口

### GET /api/ai/status

```json
{"mode":"llm","model":"deepseek-chat","provider":"deepseek"}
```

- `mode`: `llm` | `mock`
- `mock` 时可能带 `reason`: `missing_api_key` | `forced`
- `llm` 时带 `model`、`provider`

### POST /api/analyze

请求：

```json
{"input": { /* UserInput */ }, "optimizeStyle": "ai-product"}
```

- 必填：`input.targetRole`、`input.jobDescription`、`input.originalResume`（缺失返回 400）。
- `optimizeStyle` 默认 `ai-product`。

响应：

```json
{"result": { /* AnalysisResult */ }, "mode": "llm"}
```

### POST /api/optimize

请求：`{"input": {/* UserInput */}, "style": "concise"}`（`originalResume` 与 `style` 必填）。

响应：`{"optimizedItems": [/* OptimizedItem */], "mode": "llm"}`

### POST /api/follow-up/bullet

请求：`{"input": {/* UserInput */}, "question": "...", "purpose": "...", "userAnswer": "..."}`（`userAnswer` 必填）。

响应：`{"bullet": "...", "mode": "llm"}`

## UserInput

| 字段 | 类型 | 说明 |
|---|---|---|
| targetRole | string | 目标岗位（必填） |
| industry | string | 目标行业 |
| companyType | `"大厂" \| "中型公司" \| "创业公司" \| "外企" \| "国企"` | 公司类型 |
| jobStage | `"校招" \| "社招-初级" \| "社招-中级" \| "社招-高级" \| "转行"` | 求职阶段 |
| highlightSkills | string | 希望突出的能力 |
| jobDescription | string | 目标 JD 全文（必填） |
| originalResume | string | 原始简历全文（必填） |
| additionalInfo | string | 补充信息（如 Demo、证书、求职动机） |

## AnalysisResult

| 字段 | 说明 |
|---|---|
| jdAnalysis | `responsibilities[]`、`hardRequirements[]`、`implicitRequirements[]`、`keywords[]`、`idealCandidate`、`coreCompetencies[{name, importance: high/medium/low, description}]` |
| diagnosis | `overallScore`（0–100）、`dimensionScores[{dimension, score, comment}]`、`mainIssues[]`、`prioritySuggestions[]` |
| matchItems | 每项 `{jdRequirement, resumeEvidence, evidenceStrength: strong/medium/weak/none, needsSupplement, optimizationSuggestion}` |
| followUpQuestions | 5–10 条 `{id, question, purpose, userAnswer, generatedBullet}` |
| optimizedItems | 5–6 条 `{id, section, before, after, reason, riskWarning}` |
| finalResume | `personalInfo{name,email,phone,location}`、`jobIntent`、`summary`、`coreSkills[]`、`workExperience[{company,role,period,bullets[]}]`、`projectExperience[{name,role,period,bullets[]}]`、`skillsAndTools[]`、`education{school,degree,period}` |
| interviewPrep | `likelyQuestions[{question,suggestedAnswer,evidenceNeeded[]}]`（约 10 条）、`evidenceToPrepare[]`、`possibleExaggerations[]`、`dataToSupplement[]`、`selfIntroduction` |

## 风格（optimizeStyle / style）

| 值 | 含义 |
|---|---|
| `ai-product` | 更偏 AI 产品（默认） |
| `concise` | 更简洁 |
| `reduce-exaggeration` | 降低夸张 |
| `tob-saas` | 更偏 ToB SaaS |

## CLI（scripts/resume-optimize.mjs）

```text
node script status
node script start
node script analyze --input input.json [--style ai-product] [--out DIR]
node script optimize --input input.json [--style concise] [--out DIR]
node script bullet --input input.json --question Q --purpose P --answer A [--out DIR]
```

- 公共选项：`--base URL`、`--port N`、`--out DIR`（默认 `./resume-optimize-out`）。
- `--input -` 从标准输入读取。
- analyze 写出 `analysis.json`、`final-resume.md`、`interview-prep.md`；optimize 写出 `optimized-items.json` / `.md`；bullet 追加写入 `followups.md`。
- `mode=mock` 时 CLI 会打印警告。

## 环境配置（应用根目录 `.env.local`）

```env
LLM_API_KEY=sk-...
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
LLM_PROVIDER=deepseek
# USE_MOCK_AI=true   # 强制 Mock
```

未配置 `LLM_API_KEY`（或 `USE_MOCK_AI=true`）时使用内置 Mock 数据。

## 运行注意

- 默认端口 3000；若该端口无法监听（例如 Windows 保留端口段导致 `EACCES`）或已被占用，改用 `--port 3300` 启动并让脚本使用同一端口。
- `next dev` 在 DSH Windows 沙箱中因内部 fork IPC 报 `spawn EPERM`，需完全权限或在普通终端启动。
- 开发服务器停止后需重启；DSH 后台任务随会话结束而结束。
- 真实分析耗时约 20–60 秒，CLI 超时设为 300 秒。
