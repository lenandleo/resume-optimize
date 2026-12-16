# resume-optimize

基于目标岗位 JD 的 AI 简历优化 Agent Web App。输入目标岗位 JD 与原始简历，自动完成 JD 解析、简历诊断、匹配度分析、经历追问、bullet 改写，并生成定制简历与面试准备。

本地运行：`npm install && npm run dev`，打开 <http://localhost:3000>。

## 接入大模型

1. 复制环境变量模板：

```bash
cp .env.example .env.local
```

2. 在 `.env.local` 中填写 API Key 与模型配置（支持任意 OpenAI 兼容接口）：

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

未配置 `LLM_API_KEY` 时自动使用 Mock 模式；也可在 `.env.local` 中设置 `USE_MOCK_AI=true` 强制 Mock。修改配置后重启应用生效。
