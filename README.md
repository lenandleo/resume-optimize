# 简历专家 · resume-expert

基于目标岗位 JD 的 AI 简历优化 Agent Web App，并附带一个 **DeepSeek Harness Skill**，让 AI Agent 可以直接驱动整套简历优化流程。

> 输入目标岗位 JD 与原始简历 → 解析 JD → 诊断简历 → 匹配度分析 → 经历追问 → bullet 改写 → 生成定制简历与面试准备。

## 功能

- **JD 解析**：职责、硬性要求、隐含要求、关键词、理想候选人画像、核心能力
- **简历诊断**：总分与维度评分、主要问题、优先修改建议
- **匹配度分析**：逐条 JD 要求 ↔ 简历证据，标记证据强度与是否需要补充
- **经历追问**：自动生成 5–7 条追问，回答内容可改写为简历 bullet
- **优化改写**：支持四种风格 —— 更简洁、降低夸张、更偏 AI 产品、更偏 ToB SaaS
- **最终简历**：结构化生成可导出的定制简历
- **面试准备**：10 道高频问题 + 建议回答 + 需准备的证据 + 夸大风险自查 + 自我介绍
- **Mock 模式**：未配置 API Key 时自动使用内置示例数据，方便先体验界面

## 技术栈

- [Next.js 15](https://nextjs.org/)（App Router）
- TypeScript
- Tailwind CSS + shadcn/ui
- Zustand
- lucide-react
- 任意 OpenAI 兼容大模型接口（DeepSeek / OpenAI / Moonshot …）

## 快速开始

需要 Node.js ≥ 18.18。

```bash
npm install
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
# 编辑 .env.local，填入 LLM_API_KEY 等配置
npm run dev
```

打开 <http://localhost:3000>。

不配置 Key 也可以直接运行，应用会自动使用 **Mock 模式**（返回内置示例数据，仅用于体验界面与流程）。

## 大模型配置

`.env.local` 示例（默认推荐 DeepSeek）：

```env
LLM_API_KEY=sk-xxx
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
LLM_PROVIDER=deepseek
```

常用 Provider：

| Provider | LLM_BASE_URL | LLM_MODEL |
|----------|--------------|-----------|
| DeepSeek | https://api.deepseek.com/v1 | deepseek-chat |
| OpenAI | https://api.openai.com/v1 | gpt-4o-mini |
| Moonshot | https://api.moonshot.cn/v1 | moonshot-v1-8k |

- 需要强制使用 Mock 时在 `.env.local` 中加入 `USE_MOCK_AI=true`。
- 修改 `.env.local` 后 Next.js 会自动热重载。
- 顶部导航会显示当前是 **AI 模式** 还是 **Mock 模式**。

## 界面使用流程

1. 点击「使用示例数据」填充示例
2. 点击「开始分析」触发 AI 分析（真实调用约 20–60 秒）
3. 按左侧流程导航逐步查看各模块结果
4. 在「经历追问」中填写回答并生成 bullet
5. 在「导出结果」中复制最终简历

## 作为 DeepSeek Harness Skill 使用

本仓库自带一个技能：`.dsh/skills/resume-expert/`，让 Agent 能通过命令行调用应用完成同样的事。

- **方式一（项目级，推荐）**：用 [DeepSeek Harness](https://github.com/deepseek-ai) 打开本仓库目录，技能会自动出现在可用技能列表中。然后直接对 Agent 说：「帮我针对这份 JD 优化简历」或「用示例输入跑一遍简历分析」。
- **方式二（用户级，全局可用）**：把 `.dsh/skills/resume-expert` 复制到 `~/.dsh/skills/resume-expert`，并在应用目录运行，或设置环境变量 `RESUME_EXPERT_APP=<应用根目录>`。

技能自带命令行客户端，也可手动调用：

```bash
# 确认应用状态（应用需已启动：npm run dev）
node .dsh/skills/resume-expert/scripts/resume-expert.mjs status

# 使用示例输入跑完整分析，结果写入 ./resume-expert-out
node .dsh/skills/resume-expert/scripts/resume-expert.mjs analyze \
  --input .dsh/skills/resume-expert/examples/sample-input.json \
  --out ./resume-expert-out
```

更多用法见 [SKILL.md](.dsh/skills/resume-expert/SKILL.md) 与 [references/api.md](.dsh/skills/resume-expert/references/api.md)。

### Skill 使用注意

- 脚本默认连接 `http://127.0.0.1:3000`；若应用改了端口，给脚本加 `--port 3300` 或设置 `RESUME_EXPERT_URL`。
- 某些 Windows 机器上 3000 端口可能处于系统保留端口段而无法监听（`EACCES`），此时用 `npm run dev -- --port 3300` 启动，并让脚本使用同一端口。
- 在 DSH Windows 沙箱里启动 `next dev` 可能因内部子进程 IPC 报 `spawn EPERM`：需要完全权限启动，或在普通终端手动启动应用后再使用技能。
- 技能会明确区分 `llm` / `mock` 模式，Mock 结果不会被当作真实简历分析交付。

## API

应用提供了三个 HTTP 接口（供前端与 Skill 共用）：

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/api/ai/status` | 当前模式、模型、Provider |
| POST | `/api/analyze` | 完整分析（JD 解析/诊断/匹配/追问/优化/最终简历/面试准备） |
| POST | `/api/optimize` | 按风格重新生成优化项 |
| POST | `/api/follow-up/bullet` | 把一条追问回答改写为简历 bullet |

请求/响应字段见 [references/api.md](.dsh/skills/resume-expert/references/api.md)。

## 项目结构

```
.
├── .dsh/skills/resume-expert/   # DeepSeek Harness Skill
│   ├── SKILL.md
│   ├── scripts/resume-expert.mjs
│   ├── references/api.md
│   └── examples/sample-input.json
└── src/
    ├── app/                     # Next.js App Router
    │   └── api/                 # analyze / optimize / follow-up/bullet / ai/status
    ├── components/
    │   ├── layout/              # 布局组件
    │   ├── steps/               # 流程步骤页面
    │   ├── shared/              # 共享 UI 辅助
    │   └── ui/                  # shadcn/ui 组件
    ├── lib/ai/                  # 客户端配置、Prompt、类型、JSON 解析
    ├── services/ai/             # AI 服务层（Mock / LLM 切换）
    │   ├── resumeAgent.ts
    │   ├── resumeAgent.server.ts
    │   ├── resumeAgent.llm.ts
    │   └── resumeAgent.mock.ts
    ├── store/                   # Zustand 状态管理
    └── types/                   # TypeScript 类型定义
```

## 故障排查

| 现象 | 处理 |
|---|---|
| `listen EACCES ... :3000` | 3000 端口被系统保留/占用，改用 `npm run dev -- --port 3300` |
| 页面显示 Mock / 分析结果像示例数据 | `.env.local` 未配置 `LLM_API_KEY` 或设置了 `USE_MOCK_AI=true` |
| 分析返回 `fetch failed` | 检查 `LLM_BASE_URL` 是否可达；部分网络无法直连 `api.openai.com`，可换 DeepSeek 或其他可达接口 |
| 在 DSH 沙箱启动报 `spawn EPERM` | 需要完全权限启动，或用户在终端手动 `npm run dev` |
| 安装依赖很慢 | 可使用镜像，例如 `npm install --registry=https://registry.npmmirror.com` |

## 安全提示

- 不要提交 `.env.local`、API Key 或真实简历数据；`.env*.local` 已在 `.gitignore` 中忽略。
- 分析结果可能包含不准确或过度改写的内容，请自行核对后再用于求职；应用会在优化项中给出 `riskWarning`。
- 简历与 JD 内容会发送给你配置的大模型服务商，请留意隐私。

## License

[MIT](LICENSE)
