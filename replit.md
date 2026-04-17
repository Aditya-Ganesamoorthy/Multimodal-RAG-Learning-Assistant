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
- The app processes a YouTube URL, attempts transcript retrieval, performs educational classification, topic segmentation, lightweight semantic retrieval, knowledge graph creation, quiz generation/evaluation, weak-concept detection, recommendations, caching status, and analytics.
- Cached processed lessons are stored in a MySQL-compatible table when `MYSQL_URL`, a MySQL `DATABASE_URL`, or the uploaded Railway DB reference is available; otherwise the app explicitly reports runtime-cache fallback in the processing pipeline.

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
