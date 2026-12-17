---
name: resume-optimize
version: 1.0.0
display_name: 简历优化
display_name_en: Resume Optimize
description: 基于目标岗位 JD 优化简历：调用本地「resume-optimize」Next.js 应用完成 JD 解析、简历诊断、匹配度分析、经历追问、bullet 改写、最终简历与面试准备。
description_zh: 基于目标岗位 JD 优化简历：JD 解析、简历诊断、匹配度分析、经历追问、bullet 改写、定制简历与面试准备。
description_en: "Optimize a resume for a target job description: JD analysis, resume diagnosis, requirement matching, follow-up questions, bullet rewrites, a tailored resume, and interview prep."
whenToUse: 用户要针对某个岗位 JD 优化/改写/诊断简历、评估简历与岗位匹配度、生成岗位定制版简历、根据经历追问补全简历 bullet、或准备面试问答时使用。
---

# resume-optimize

把用户的「目标岗位 JD + 原始简历」交给本地应用「resume-optimize」，产出：JD 解析、简历诊断、匹配度分析、经历追问、优化项、最终简历、面试准备。

- 应用根目录：含 `package.json`（`"name": "resume-optimize"`）的目录。本技能随应用仓库放在 `<app-root>/.dsh/skills/resume-optimize/`，也可把本目录复制到 `~/.dsh/skills/resume-optimize/` 全局使用（此时需在应用目录运行，或设置环境变量 `RESUME_OPTIMIZE_APP=<应用根目录>`）。
- 本技能自带的命令行客户端：`scripts/resume-optimize.mjs`（下文简写为 `$CLI`）。它会从脚本位置和当前目录向上查找应用根目录。
- API 与数据结构细节见 `references/api.md`；输入示例见 `examples/sample-input.json`。

## 第一步：确认应用是否在运行

在应用根目录执行：

```powershell
node .dsh/skills/resume-optimize/scripts/resume-optimize.mjs status
```

- 返回含 `"mode"` 的 JSON 即已就绪：`llm` = 真实大模型；`mock` = 示例数据（**不能当作真实结果交付**）。
- 退出码 2 表示连不上。此时启动应用（后台运行）：

```powershell
npm run dev
```

等待日志出现 `Ready`，再执行 `status`。默认端口 3000；若 3000 无法监听（例如 Windows 保留端口段导致 `EACCES`）或已被占用，改用 `npm run dev -- --port 3300`，并给脚本加 `--port 3300`（或设置 `RESUME_OPTIMIZE_PORT=3300`）。

环境注意：
- 在 DSH Windows 沙箱中 `next dev` 会因内部 `fork` 的 IPC 管道报 `spawn EPERM`，启动这一步需要**完全权限**（或请用户在自己的终端里启动）。也可尝试 `$CLI start`，但沙箱限制下同样可能失败。
- 配置在应用根目录 `.env.local`（`LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`、`LLM_PROVIDER`；`USE_MOCK_AI=true` 强制 Mock）。修改后 Next 自动热重载。未配置 Key 时自动使用 Mock。

## 工作流程

1. **收集输入**，整理成 `UserInput` JSON（字段见 `references/api.md`）：
   - 必填：`targetRole`（目标岗位）、`jobDescription`（目标 JD 全文）、`originalResume`（原始简历）。
   - 建议补齐：`industry`、`companyType`（大厂/中型公司/创业公司/外企/国企）、`jobStage`（校招/社招-初级/社招-中级/社招-高级/转行）、`highlightSkills`、`additionalInfo`。
   - 用户没给的 JD/简历/经历不要编造；缺关键信息先问用户。
2. **运行完整分析**（真实调用约 20–60 秒）：
   ```powershell
   node .dsh/skills/resume-optimize/scripts/resume-optimize.mjs analyze --input <input.json> --style ai-product --out <输出目录>
   ```
   输出目录会得到 `analysis.json`、`final-resume.md`、`interview-prep.md`，终端打印摘要。
3. **向用户汇报**诊断总分、主要问题、匹配缺口（`needsSupplement` 项）与优先建议；`mode=mock` 时必须明确说明这是示例数据。
4. **经历追问**：从 `followUpQuestions` 中挑 3–5 条最影响匹配度的问题向用户提问；拿到回答后逐条生成 bullet：
   ```powershell
   node .dsh/skills/resume-optimize/scripts/resume-optimize.mjs bullet --input <input.json> --question "追问原句" --purpose "追问目的" --answer "用户回答" --out <输出目录>
   ```
   生成的 bullet 追加保存在 `<输出目录>/followups.md`；告诉用户这些 bullet 需本人确认属实后才能写入简历。
5. **按风格重生成优化项**（可选）：
   ```powershell
   node .dsh/skills/resume-optimize/scripts/resume-optimize.mjs optimize --input <input.json> --style concise --out <输出目录>
   ```
   `--style` 可选：`concise`（更简洁）、`reduce-exaggeration`（降低夸张）、`ai-product`（更偏 AI 产品）、`tob-saas`（更偏 ToB SaaS）。
6. **交付**：把 `<输出目录>/final-resume.md` 交给用户（可直接在回复中贴出或告知文件路径），同时告知 `interview-prep.md`；把 `optimizedItems[].riskWarning` 中的风险提示转达用户。
7. 需要交互式界面时，引导用户打开 http://localhost:3000（若使用了其他端口则相应替换；应用已在运行时）。

## 事实与安全约束

- 任何分析结果都基于用户提供的材料；追问回答只能来自用户本人，不得代用户编造经历、数字或项目。
- `mode=mock` 时全部结果是内置示例（含示例人名/公司），**不得**当作对用户简历的分析结果。
- 改写内容若在 `riskWarning` 中提示可能夸大，需在交付时明确提醒用户核实。

## 常见问题

| 现象 | 处理 |
|---|---|
| `无法连接resume-optimize应用` | 应用未启动或端口不对；按「第一步」启动，确认端口（默认 3000） |
| `listen EACCES ... :3000` | 该端口无法监听（如 Windows 保留端口段）；改用 `--port 3300`，并给脚本加 `--port 3300` |
| `spawn EPERM` | DSH 沙箱禁止子进程 IPC；需要完全权限启动，或让用户手动启动 |
| 返回 `{"error":"fetch failed"}` | 上游大模型不可达（如 api.openai.com 直连超时）；改用可达的 `LLM_BASE_URL` 或先用 Mock |
| 输出 `mode: "mock"` | `.env.local` 未配置 `LLM_API_KEY` 或设置了 `USE_MOCK_AI=true` |
