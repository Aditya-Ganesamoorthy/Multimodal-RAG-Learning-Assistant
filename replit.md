# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: MySQL-compatible lesson cache for the video assistant, with runtime fallback when unavailable; PostgreSQL/Drizzle scaffold remains present for future built-in DB use
- **AI**: Replit-managed OpenAI-compatible LLM access for transcript-grounded lesson structuring, RAG chat, and quiz generation
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

## Current App

- **Multimodal RAG Video Learning Assistant** lives in `artifacts/video-learning-assistant` and is served at `/`.
- Backend learning routes live in `artifacts/api-server/src/routes/learning.ts` under `/api/lessons`.
- The app processes a YouTube URL, retrieves actual captions/transcripts using caption extraction tooling and YouTube caption endpoints, performs educational classification, topic segmentation, LLM-grounded rich explanations/examples/tables/Mermaid visualizations/diagrams/knowledge graph, RAG chat using retrieved transcript chunks, LLM-generated quizzes from transcript evidence, weak-concept detection, recommendations, caching status, and analytics.
- Topics include: `explanation` (educational prose), `examples` (from video), `tables` (structured data), `visualizations` (Mermaid diagrams). Frontend uses the `mermaid` library to render diagram strings client-side.
- The backend must not fabricate sample video data. If no accessible transcript/captions can be retrieved, `/api/lessons/process` returns an error instead of creating a fake lesson.
- Cached processed lessons are stored in a MySQL-compatible table when `MYSQL_URL`, a MySQL `DATABASE_URL`, or the uploaded Railway DB reference is available; otherwise the app explicitly reports runtime-cache fallback in the processing pipeline.
- **7-day persistent file cache**: Lessons are persisted to `artifacts/api-server/lessons-cache.json` on every write via `saveLessonsToDisk()`, and loaded back via `loadLessonsFromDisk()` on server start. Expired lessons are filtered out on load.
- **Delete/rename lessons**: `DELETE /api/lessons/:lessonId` and `PATCH /api/lessons/:lessonId` routes allow deleting and renaming cached lessons. The sidebar has per-lesson context menus (three-dot icon on hover) with rename (inline edit) and delete actions.
- **Markdown chat responses**: The LLM system prompt instructs the AI to format chat answers using Markdown (bullet points, bold, subheadings). `LessonChat.tsx` includes an inline markdown renderer (`renderMarkdown` + `inlineFormat`) for assistant messages.
- **Codegen fix**: `lib/api-spec/package.json` codegen script patches `lib/api-zod/src/index.ts` after orval runs to prevent duplicate-export collisions between Zod const schemas and generated TypeScript interfaces with the same name.

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
