# resume-optimize

A JD-tailored resume optimization agent. Give it a job description and your resume to get JD analysis, resume diagnosis, requirement matching, follow-up questions, bullet rewrites, a tailored resume, and interview prep.

```bash
npm install && npm run dev
```

Open <http://localhost:3000>.

## LLM setup

Copy `.env.example` to `.env.local` and configure any OpenAI-compatible endpoint:

```env
LLM_API_KEY=sk-xxx
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
LLM_PROVIDER=deepseek
```

Without `LLM_API_KEY` (or with `USE_MOCK_AI=true`), the app runs in mock mode.
