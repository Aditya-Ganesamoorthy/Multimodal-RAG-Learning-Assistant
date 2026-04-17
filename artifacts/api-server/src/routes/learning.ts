import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { Router, type IRouter } from "express";
import mysql, { type Pool } from "mysql2/promise";
import {
  ChatWithLessonBody,
  ChatWithLessonParams,
  ChatWithLessonResponse,
  DeleteLessonParams,
  DeleteLessonResponse,
  GenerateQuizBody,
  GenerateQuizParams,
  GenerateQuizResponse,
  GetLessonAnalyticsParams,
  GetLessonAnalyticsResponse,
  GetLessonParams,
  GetLessonResponse,
  ListLessonsResponse,
  ProcessLessonBody,
  ProcessLessonResponse,
  RenameLessonBody,
  RenameLessonParams,
  RenameLessonResponse,
  SubmitQuizBody,
  SubmitQuizParams,
  SubmitQuizResponse,
} from "@workspace/api-zod";

type TopicTable = {
  title: string;
  headers: string[];
  rows: string[][];
};

type Topic = {
  id: string;
  title: string;
  summary: string;
  explanation: string;
  keyPoints: string[];
  examples: string[];
  tables: TopicTable[];
  visualizations: string[];
  diagram: string;
  mastery: number;
  startMinute: number;
};

type VideoFrame = {
  id: string;
  timestamp: number;
  imageDataUrl: string;
  analysis: string;
  contentType: string;
  topicId?: string;
};

type Lesson = {
  id: string;
  youtubeUrl: string;
  title: string;
  isEducational: boolean;
  cached: boolean;
  topicCount: number;
  createdAt: string;
  expiresAt: string;
  overview: string;
  transcript: string;
  topics: Topic[];
  knowledgeGraph: {
    nodes: string[];
    edges: { from: string; to: string; relation: string }[];
  };
  recommendations: string[];
  pipeline: { name: string; status: string; detail: string }[];
  frames?: VideoFrame[];
};

type Quiz = {
  id: string;
  lessonId: string;
  difficulty: string;
  questions: {
    id: string;
    concept: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
};

const router: IRouter = Router();
const execFileAsync = promisify(execFile);
const memoryLessons = new Map<string, Lesson>();
const quizzes = new Map<string, Quiz>();
const attempts = new Map<string, { weakConcepts: string[]; score: number; total: number }[]>();
let pool: Pool | null | undefined;
let storageNote = "MySQL cache pending initialization";

const LESSONS_CACHE_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "lessons-cache.json");

function loadLessonsFromDisk() {
  try {
    if (!existsSync(LESSONS_CACHE_FILE)) return;
    const data = JSON.parse(readFileSync(LESSONS_CACHE_FILE, "utf8")) as Record<string, Lesson>;
    const now = new Date();
    for (const [id, lesson] of Object.entries(data)) {
      if (new Date(lesson.expiresAt) > now) {
        memoryLessons.set(id, lesson);
      }
    }
  } catch { }
}

function saveLessonsToDisk() {
  try {
    const data: Record<string, Lesson> = {};
    for (const [id, lesson] of memoryLessons.entries()) {
      data[id] = lesson;
    }
    writeFileSync(LESSONS_CACHE_FILE, JSON.stringify(data));
  } catch { }
}

loadLessonsFromDisk();

type TranscriptChunk = {
  id: string;
  text: string;
  startMinute: number;
};

function readAttachedMysqlUrl() {
  try {
    const workspaceRoot = join(dirname(fileURLToPath(import.meta.url)), "../../../../..");
    const content = readFileSync(
      join(workspaceRoot, "attached_assets/MySQL_Deployed_DB_1776437013395.txt"),
      "utf8",
    );
    return content.match(/mysql:\/\/\S+/)?.[0];
  } catch {
    return undefined;
  }
}

function getMysqlUrl() {
  const url = process.env["MYSQL_URL"] ?? process.env["DATABASE_URL"] ?? readAttachedMysqlUrl();
  return url?.startsWith("mysql://") ? url : undefined;
}

async function getPool() {
  if (pool !== undefined) {
    return pool;
  }
  const mysqlUrl = getMysqlUrl();
  if (!mysqlUrl) {
    storageNote = "MySQL URL not configured; using runtime cache";
    pool = null;
    return pool;
  }
  try {
    pool = mysql.createPool(mysqlUrl);
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS rag_lessons (
        id VARCHAR(64) PRIMARY KEY,
        youtube_url TEXT NOT NULL,
        title VARCHAR(512) NOT NULL,
        payload JSON NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMP NOT NULL,
        INDEX idx_expires_at (expires_at)
      )
    `);
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS rag_quiz_attempts (
        id VARCHAR(64) PRIMARY KEY,
        lesson_id VARCHAR(64) NOT NULL,
        score INT NOT NULL,
        total INT NOT NULL,
        weak_concepts JSON NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    storageNote = "MySQL cache connected";
  } catch {
    pool = null;
    storageNote = "MySQL unavailable; using runtime cache";
  }
  return pool;
}

function lessonIdFor(url: string) {
  return createHash("sha256").update(`rag-v2:${url.trim()}`).digest("hex").slice(0, 20);
}

function extractVideoId(url: string) {
  return (
    url.match(/[?&]v=([^&]+)/)?.[1] ??
    url.match(/youtu\.be\/([^?&]+)/)?.[1] ??
    url.match(/shorts\/([^?&]+)/)?.[1] ??
    url.trim()
  );
}

function words(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 3);
}

function sentenceSplit(text: string) {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function transcriptChunks(transcript: string): TranscriptChunk[] {
  const sentences = sentenceSplit(transcript);
  const chunkSize = Math.max(4, Math.ceil(sentences.length / 8));
  const chunks: TranscriptChunk[] = [];
  for (let i = 0; i < sentences.length; i += chunkSize) {
    chunks.push({
      id: `chunk-${chunks.length + 1}`,
      text: sentences.slice(i, i + chunkSize).join(" "),
      startMinute: chunks.length * 3,
    });
  }
  return chunks;
}

async function fetchTranscript(url: string) {
  const videoId = extractVideoId(url);
  const title = await fetchVideoTitle(url, videoId);
  const ytdlpTranscript = await fetchTranscriptWithYtDlp(url);
  if (ytdlpTranscript && ytdlpTranscript.length > 200) {
    return {
      text: ytdlpTranscript,
      title,
      source: "YouTube captions retrieved with caption extraction tooling",
    };
  }
  try {
    const captionTracks = await fetchCaptionTracks(videoId);
    const preferredTrack =
      captionTracks.find((track) => track.languageCode?.startsWith("en")) ?? captionTracks[0];

    if (preferredTrack?.baseUrl) {
      const text = await fetchCaptionText(preferredTrack.baseUrl);
      if (text.trim().length > 200) {
        return {
          text,
          title,
          source: `YouTube captions retrieved (${preferredTrack.languageCode ?? "unknown language"})`,
        };
      }
    }
  } catch {
  }

  try {
    const directText = await fetchCaptionText(
      `https://video.google.com/timedtext?lang=en&v=${encodeURIComponent(videoId)}`,
    );
    if (directText.length > 200) {
      return {
        text: directText,
        title,
        source: "YouTube transcript retrieved from timed text endpoint",
      };
    }
  } catch {
  }

  throw new Error(
    "No accessible transcript/captions were found for this YouTube video. Please use an educational video with captions enabled, or add an upload/transcript input feature before processing captionless videos.",
  );
}

function cleanVtt(raw: string) {
  const seen = new Set<string>();
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line || line === "WEBVTT" || line.includes("-->") || /^\d+$/.test(line)) {
        return false;
      }
      if (/^(Kind|Language):/i.test(line)) {
        return false;
      }
      return true;
    })
    .map((line) =>
      line
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, "\"")
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((line) => {
      if (!line || seen.has(line)) {
        return false;
      }
      seen.add(line);
      return true;
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchTranscriptWithYtDlp(url: string) {
  const dir = mkdtempSync(join(tmpdir(), "rag-captions-"));
  try {
    try {
      await execFileAsync(
        "yt-dlp",
        [
          "--skip-download",
          "--write-auto-subs",
          "--write-subs",
          "--sub-langs",
          "en,en-US,en-orig",
          "--sub-format",
          "vtt",
          "-o",
          join(dir, "%(id)s.%(ext)s"),
          url,
        ],
        { timeout: 300_000, maxBuffer: 50 * 1024 * 1024 },
      );
    } catch {
    }
    const captionFile = readdirSync(dir).find((file) => file.endsWith(".vtt"));
    if (!captionFile) {
      return undefined;
    }
    return cleanVtt(readFileSync(join(dir, captionFile), "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function fetchVideoTitle(url: string, videoId: string) {
  try {
    const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
    if (response.ok) {
      const data = (await response.json()) as { title?: string };
      if (data.title) {
        return data.title;
      }
    }
  } catch {
  }
  return `YouTube Lesson ${videoId}`;
}

type CaptionTrack = {
  baseUrl?: string;
  languageCode?: string;
  name?: { simpleText?: string };
};

function extractJsonArrayAfter(source: string, marker: string) {
  const markerIndex = source.indexOf(marker);
  if (markerIndex === -1) {
    return undefined;
  }
  const start = source.indexOf("[", markerIndex);
  if (start === -1) {
    return undefined;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i += 1) {
    const char = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === "\"") {
      inString = !inString;
      continue;
    }
    if (!inString && char === "[") {
      depth += 1;
    }
    if (!inString && char === "]") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }
  return undefined;
}

async function fetchCaptionTracks(videoId: string): Promise<CaptionTrack[]> {
  const response = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
    },
  });
  const html = await response.text();
  const captionJson = extractJsonArrayAfter(html, "\"captionTracks\"");
  if (!captionJson) {
    return [];
  }
  return JSON.parse(captionJson.replace(/\\u0026/g, "&")) as CaptionTrack[];
}

async function fetchCaptionText(captionUrl: string) {
  const url = captionUrl.includes("fmt=")
    ? captionUrl
    : `${captionUrl}${captionUrl.includes("?") ? "&" : "?"}fmt=json3`;
  const response = await fetch(url);
  const raw = await response.text();
  try {
    const parsed = JSON.parse(raw) as { events?: { segs?: { utf8?: string }[] }[] };
    return (
      parsed.events
        ?.flatMap((event) => event.segs ?? [])
        .map((segment) => segment.utf8 ?? "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim() ?? ""
    );
  } catch {
    return raw
      .replace(/<text[^>]*>/g, " ")
      .replace(/<\/text>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, "\"")
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }
}

function getAiConfig() {
  const baseUrl = process.env["AI_INTEGRATIONS_OPENAI_BASE_URL"];
  const apiKey = process.env["AI_INTEGRATIONS_OPENAI_API_KEY"];
  if (!baseUrl || !apiKey) {
    throw new Error("LLM access is not configured. AI integration setup is required before processing videos.");
  }
  return {
    baseUrl: baseUrl.replace(/\/$/, ""),
    apiKey,
  };
}

async function callLlm(messages: { role: "system" | "user"; content: string }[], json = false) {
  const { baseUrl, apiKey } = getAiConfig();
  const payload: Record<string, unknown> = {
    model: "gpt-5-nano",
    messages,
    max_completion_tokens: 8192,
  };
  if (json) {
    payload.response_format = { type: "json_object" };
  }
  let response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok && json) {
    delete payload.response_format;
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });
  }

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`LLM request failed: ${detail.slice(0, 300)}`);
  }

  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("LLM returned an empty response.");
  }
  return content;
}

function parseJsonObject<T>(content: string): T {
  const cleaned = content
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

function classifyEducational(transcript: string) {
  const educationalTerms = [
    "learn",
    "lesson",
    "concept",
    "student",
    "explain",
    "definition",
    "example",
    "topic",
    "course",
    "quiz",
    "data",
    "model",
    "system",
    "process",
  ];
  const transcriptWords = new Set(words(transcript));
  return educationalTerms.filter((term) => transcriptWords.has(term)).length >= 4;
}

function summarize(sentences: string[], max = 2) {
  return sentences.slice(0, max).join(" ");
}

function titleFromChunk(chunk: string, index: number) {
  const important = Array.from(new Set(words(chunk)))
    .filter((word) => !["this", "that", "with", "from", "into", "then", "such"].includes(word))
    .slice(0, 3);
  if (important.length === 0) {
    return `Topic ${index + 1}`;
  }
  return important.map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
}

function buildExtractiveTopics(transcript: string): Topic[] {
  const sentences = sentenceSplit(transcript);
  const chunkSize = Math.max(3, Math.ceil(sentences.length / 5));
  const chunks: string[][] = [];
  for (let i = 0; i < sentences.length; i += chunkSize) {
    chunks.push(sentences.slice(i, i + chunkSize));
  }
  return chunks.slice(0, 6).map((chunk, index) => {
    const text = chunk.join(" ");
    const title = titleFromChunk(text, index);
    const keyPoints = chunk.slice(0, 4).map((sentence) => sentence.replace(/\.$/, ""));
    return {
      id: `topic-${index + 1}`,
      title,
      summary: summarize(chunk, 2),
      explanation: chunk.join(" "),
      keyPoints,
      examples: [],
      tables: [],
      visualizations: [],
      diagram: `${title}\n  -> ${keyPoints[0] ?? "Core idea"}\n  -> ${keyPoints[1] ?? "Supporting detail"}\n  -> ${keyPoints[2] ?? "Revision cue"}`,
      mastery: Math.max(45, 88 - index * 8),
      startMinute: index * 4,
    };
  });
}

function buildKnowledgeGraph(topics: Topic[]) {
  const nodes = topics.map((topic) => topic.title);
  const edges = topics.slice(1).map((topic, index) => ({
    from: topics[index].title,
    to: topic.title,
    relation: "leads to",
  }));
  return { nodes, edges };
}

function buildRecommendations(topics: Topic[]) {
  return topics
    .slice()
    .sort((a, b) => a.mastery - b.mastery)
    .slice(0, 3)
    .map((topic) => `Revise ${topic.title} using its diagram, then answer one adaptive MCQ.`);
}

function isRealTranscriptLesson(lesson: Lesson) {
  return !lesson.pipeline.some((step) => step.detail.toLowerCase().includes("generated a review-ready sample"));
}

async function buildTopicsWithLlm(transcript: string, title: string): Promise<{
  overview: string;
  topics: Topic[];
  knowledgeGraph: Lesson["knowledgeGraph"];
  recommendations: string[];
}> {
  const chunks = transcriptChunks(transcript).slice(0, 10);
  const content = await callLlm(
    [
      {
        role: "system",
        content:
          "You are a strict RAG lesson-structuring assistant. Use ONLY the provided YouTube transcript chunks. Do not invent facts, names, examples, tools, or concepts that are not present in the transcript. Return valid JSON only.",
      },
      {
        role: "user",
        content: `Video title: ${title}

Transcript chunks:
${chunks.map((chunk) => `[${chunk.id} | minute ${chunk.startMinute}]\n${chunk.text}`).join("\n\n")}

Create a rich, detailed structured learning workspace. Return exactly this JSON shape:
{
  "overview": "4-6 sentence overview grounded only in the transcript",
  "topics": [
    {
      "title": "topic title from transcript",
      "summary": "2-3 sentence topic summary grounded only in transcript",
      "explanation": "Detailed multi-paragraph explanation (5-10 sentences) of exactly what is taught in this topic section, written as clear educational prose that a student can read and understand. Cover the core ideas, how they work, and why they matter, using only transcript content.",
      "keyPoints": ["4-6 specific transcript-grounded key points"],
      "examples": ["concrete examples, analogies, or demonstrations mentioned in this section of the transcript"],
      "tables": [
        {
          "title": "table title if a comparison, list, or structured data was presented",
          "headers": ["Column 1", "Column 2"],
          "rows": [["value", "value"]]
        }
      ],
      "visualizations": [
        "graph TD\\n  A[Concept] --> B[Sub-concept]\\n  B --> C[Detail]"
      ],
      "diagram": "plain text concept map using only transcript concepts",
      "mastery": 50,
      "startMinute": 0
    }
  ],
  "knowledgeGraph": {
    "nodes": ["concept names from transcript"],
    "edges": [{"from":"concept","to":"concept","relation":"relationship stated or clearly implied by transcript"}]
  },
  "recommendations": ["specific revision recommendations based only on transcript topics"]
}

Rules:
- explanation must be educational prose covering the core concepts of the section (not a list).
- examples must come directly from the transcript (real examples the speaker gave, not invented ones). Omit if none.
- tables must only be included when the video actually presents structured/comparative data. Each table must have at least 2 columns and 2 data rows. Omit if none.
- visualizations must be valid Mermaid diagram strings (graph TD, flowchart, sequenceDiagram, classDiagram etc.) that represent a concept, process, or relationship from that topic. Include 1-2 per topic where relevant. Omit if not applicable.
- diagram is a plain text fallback concept map.`,
      },
    ],
    true,
  );
  const parsed = parseJsonObject<{
    overview?: string;
    topics?: Partial<Topic & { tables?: unknown[]; visualizations?: unknown[]; examples?: unknown[] }>[];
    knowledgeGraph?: Partial<Lesson["knowledgeGraph"]>;
    recommendations?: string[];
  }>(content);
  const fallbackTopics = buildExtractiveTopics(transcript);
  const topics =
    parsed.topics?.slice(0, 8).map((topic, index) => ({
      id: `topic-${index + 1}`,
      title: String(topic.title ?? fallbackTopics[index]?.title ?? `Topic ${index + 1}`),
      summary: String(topic.summary ?? fallbackTopics[index]?.summary ?? ""),
      explanation: String(topic.explanation ?? ""),
      keyPoints: Array.isArray(topic.keyPoints)
        ? topic.keyPoints.map(String).slice(0, 6)
        : (fallbackTopics[index]?.keyPoints ?? []),
      examples: Array.isArray(topic.examples) ? topic.examples.map(String) : [],
      tables: Array.isArray(topic.tables)
        ? topic.tables.filter(
            (t): t is { title: unknown; headers: unknown[]; rows: unknown[][] } =>
              t !== null &&
              typeof t === "object" &&
              Array.isArray((t as Record<string, unknown>)["headers"]) &&
              Array.isArray((t as Record<string, unknown>)["rows"]),
          ).map((t) => ({
            title: String((t as Record<string, unknown>)["title"] ?? ""),
            headers: (t.headers as unknown[]).map(String),
            rows: (t.rows as unknown[][]).map((row) => (Array.isArray(row) ? row.map(String) : [])),
          }))
        : [],
      visualizations: Array.isArray(topic.visualizations)
        ? topic.visualizations
            .map((v) =>
              String(v)
                .replace(/\\n/g, "\n")
                .replace(/\\t/g, "\t")
                .replace(/\\"/g, "\"")
                .trim(),
            )
            .filter((v) => v.length > 0)
        : [],
      diagram: String(topic.diagram ?? fallbackTopics[index]?.diagram ?? ""),
      mastery: Number.isFinite(topic.mastery) ? Number(topic.mastery) : Math.max(45, 88 - index * 8),
      startMinute: Number.isFinite(topic.startMinute) ? Number(topic.startMinute) : index * 3,
    })) ?? fallbackTopics.map((t) => ({ ...t, explanation: t.summary, examples: [], tables: [], visualizations: [] }));

  return {
    overview: String(parsed.overview ?? summarize(sentenceSplit(transcript), 4)),
    topics,
    knowledgeGraph:
      parsed.knowledgeGraph?.nodes && parsed.knowledgeGraph?.edges
        ? {
            nodes: parsed.knowledgeGraph.nodes.map(String),
            edges: parsed.knowledgeGraph.edges.map((edge) => ({
              from: String(edge.from),
              to: String(edge.to),
              relation: String(edge.relation),
            })),
          }
        : buildKnowledgeGraph(topics),
    recommendations:
      Array.isArray(parsed.recommendations) && parsed.recommendations.length > 0
        ? parsed.recommendations.map(String)
        : buildRecommendations(topics),
  };
}

async function analyzeFrameWithVision(imageBase64: string, timestampSec: number): Promise<{
  description: string;
  contentType: "diagram" | "table" | "code" | "slide" | "chart" | "formula" | "none";
}> {
  const { baseUrl, apiKey } = getAiConfig();
  const mins = Math.floor(timestampSec / 60);
  const secs = timestampSec % 60;
  const label = `${mins}:${String(secs).padStart(2, "0")}`;
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-5-nano",
        max_completion_tokens: 512,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: { url: `data:image/jpeg;base64,${imageBase64}`, detail: "low" },
              },
              {
                type: "text",
                text: `This is a frame from a YouTube educational video at timestamp ${label}. Analyze what educational visual content is shown.

Return JSON exactly:
{"contentType":"diagram|table|code|slide|chart|formula|none","description":"what is shown - describe any diagrams, tables, code, charts, formulas, or visual structures relevant to learning. Empty string if just a person talking or no meaningful visual content."}

Use "none" when: only a talking head, blank background, intro/outro, or no educational visual content.
Use "slide" when: presentation slide with text/bullets.
Use "diagram" when: flowchart, architecture, concept map, process flow.
Use "table" when: a table or structured grid of data.
Use "code" when: source code, pseudocode, terminal output.
Use "chart" when: bar chart, line graph, pie chart, histogram, scatter plot.
Use "formula" when: mathematical equations, formulas, proofs.`,
              },
            ],
          },
        ],
      }),
    });
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = data.choices?.[0]?.message?.content?.trim() ?? "";
    const parsed = parseJsonObject<{ contentType?: string; description?: string }>(raw);
    const validTypes = ["diagram", "table", "code", "slide", "chart", "formula", "none"];
    const ct = validTypes.includes(parsed.contentType ?? "") ? parsed.contentType : "none";
    return {
      description: String(parsed.description ?? ""),
      contentType: (ct ?? "none") as "diagram" | "table" | "code" | "slide" | "chart" | "formula" | "none",
    };
  } catch {
    return { description: "", contentType: "none" };
  }
}

async function getVideoDuration(url: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync(
      "yt-dlp",
      ["--print", "duration", url],
      { timeout: 15_000, maxBuffer: 1024 * 1024 },
    );
    const secs = parseInt(stdout.trim(), 10);
    return Number.isFinite(secs) && secs > 0 ? secs : 0;
  } catch {
    return 0;
  }
}

function keywordTimestampsFromTranscript(transcript: string, durationSeconds: number): number[] {
  const visualCuePatterns = [
    "for example",
    "here is an example",
    "let me show",
    "as you can see",
    "look at this",
    "notice that",
    "this diagram",
    "this chart",
    "this graph",
    "this table",
    "the figure",
    "take a look",
    "shown here",
    "illustrated",
    "in this slide",
    "on the screen",
  ];
  const lower = transcript.toLowerCase();
  const len = transcript.length;
  const timestamps: number[] = [];
  for (const kw of visualCuePatterns) {
    let from = 0;
    while (from < len) {
      const pos = lower.indexOf(kw, from);
      if (pos === -1) break;
      const ts = Math.round((pos / len) * durationSeconds);
      if (ts > 10 && ts < durationSeconds - 10) {
        timestamps.push(ts);
      }
      from = pos + kw.length;
    }
  }
  return timestamps;
}

async function extractVideoFrames(url: string, topics: Topic[], transcript: string): Promise<VideoFrame[]> {
  let streamUrl = "";
  let durationSeconds = 0;

  try {
    durationSeconds = await getVideoDuration(url);
  } catch { }

  try {
    const { stdout } = await execFileAsync(
      "yt-dlp",
      ["-f", "worst[ext=mp4]/worst[height<=480]/worst", "--get-url", url],
      { timeout: 25_000, maxBuffer: 1024 * 1024 },
    );
    streamUrl = stdout.trim().split("\n")[0]?.trim() ?? "";
  } catch {
    return [];
  }
  if (!streamUrl || streamUrl.length < 10) return [];

  // Periodic sampling — every 5 min for short videos, 10 min for long
  const intervalSec = durationSeconds > 5400 ? 600 : 300;
  const effectiveDuration = durationSeconds > 0 ? durationSeconds : 1800;
  const periodicTs: number[] = [];
  for (let t = 60; t < effectiveDuration - 30; t += intervalSec) {
    periodicTs.push(t);
  }

  // One screenshot per topic start
  const topicTs = topics.map((t) => Math.max(10, t.startMinute * 60));

  // Keyword-triggered moments from transcript
  const keywordTs = durationSeconds > 0
    ? keywordTimestampsFromTranscript(transcript, durationSeconds)
    : [];

  // Merge, deduplicate with min 45 s gap, cap at 22 frames
  const merged = Array.from(new Set([...periodicTs, ...topicTs, ...keywordTs])).sort((a, b) => a - b);
  const selected: number[] = [];
  let lastPicked = -999;
  for (const ts of merged) {
    if (ts - lastPicked >= 45) {
      selected.push(ts);
      lastPicked = ts;
    }
    if (selected.length >= 22) break;
  }

  const frames: VideoFrame[] = [];

  // Sequential to avoid hammering resources
  for (const ts of selected) {
    const dir = mkdtempSync(join(tmpdir(), "rag-frame-"));
    try {
      const framePath = join(dir, "frame.jpg");
      await execFileAsync(
        "ffmpeg",
        ["-ss", String(ts), "-i", streamUrl, "-frames:v", "1", "-s", "640x360", "-q:v", "5", "-y", framePath],
        { timeout: 20_000 },
      );
      const buffer = readFileSync(framePath);
      const base64 = buffer.toString("base64");
      const { description, contentType } = await analyzeFrameWithVision(base64, ts);

      // Always include frame — even if analysis failed or returned empty
      // (a screenshot at the right timestamp is useful even without AI description)
      const effectiveType = contentType === "none" && !description ? "screenshot" : contentType;
      const topicId = topics.find((t, i) => {
        const nextStart = (topics[i + 1]?.startMinute ?? 9999) * 60;
        return t.startMinute * 60 <= ts && ts < nextStart;
      })?.id;
      frames.push({
        id: `frame-${ts}`,
        timestamp: ts,
        imageDataUrl: `data:image/jpeg;base64,${base64}`,
        analysis: description || "",
        contentType: effectiveType as VideoFrame["contentType"],
        topicId,
      });
    } catch {
      // skip failed frame
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return frames.sort((a, b) => a.timestamp - b.timestamp);
}

async function buildLesson(url: string, transcript: string, title: string, source: string): Promise<Lesson> {
  const structured = await buildTopicsWithLlm(transcript, title);
  const topics = structured.topics;
  const videoFrames = await extractVideoFrames(url, topics, transcript).catch(() => [] as VideoFrame[]);
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 10 * 24 * 60 * 60 * 1000);
  const isEducational = classifyEducational(transcript);
  const frameNote = videoFrames.length > 0
    ? `${videoFrames.length} video frames extracted and analyzed with vision AI`
    : "Frame extraction unavailable for this video";
  return {
    id: lessonIdFor(url),
    youtubeUrl: url,
    title,
    isEducational,
    cached: false,
    topicCount: topics.length,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    overview: structured.overview,
    transcript,
    topics,
    knowledgeGraph: structured.knowledgeGraph,
    recommendations: structured.recommendations,
    frames: videoFrames,
    pipeline: [
      { name: "Data Acquisition", status: "complete", detail: "YouTube URL accepted and video ID extracted" },
      { name: "Audio/Text Processing", status: "complete", detail: source },
      { name: "Preprocessing", status: "complete", detail: "Transcript cleaned, normalized, and split into sentences" },
      { name: "Chunking", status: "complete", detail: `${topics.length} topic-level chunks created` },
      { name: "LLM Structuring", status: "complete", detail: "LLM generated topics, explanations, examples, tables, diagrams, and knowledge graph from transcript chunks" },
      { name: "Multimodal Analysis", status: videoFrames.length > 0 ? "complete" : "skipped", detail: frameNote },
      { name: "RAG Retrieval", status: "complete", detail: `${transcriptChunks(transcript).length} transcript chunks indexed for lesson-specific retrieval` },
      { name: "Cache", status: "complete", detail: storageNote },
    ],
  };
}

async function readLesson(id: string) {
  const current = memoryLessons.get(id);
  if (current && new Date(current.expiresAt) > new Date()) {
    return { ...current, cached: true };
  }
  const db = await getPool();
  if (!db) {
    return undefined;
  }
  try {
    const [rows] = await db.execute(
      "SELECT payload FROM rag_lessons WHERE id = ? AND expires_at > NOW() LIMIT 1",
      [id],
    );
    const rawPayload = (rows as { payload: Lesson | string }[])[0]?.payload;
    const lesson = typeof rawPayload === "string" ? (JSON.parse(rawPayload) as Lesson) : rawPayload;
    return lesson ? { ...lesson, cached: true } : undefined;
  } catch {
    return undefined;
  }
}

async function saveLesson(lesson: Lesson) {
  memoryLessons.set(lesson.id, lesson);
  saveLessonsToDisk();
  const db = await getPool();
  if (!db) {
    return;
  }
  try {
    await db.execute(
      "REPLACE INTO rag_lessons (id, youtube_url, title, payload, expires_at) VALUES (?, ?, ?, CAST(? AS JSON), ?)",
      [
        lesson.id,
        lesson.youtubeUrl,
        lesson.title,
        JSON.stringify(lesson),
        new Date(lesson.expiresAt).toISOString().slice(0, 19).replace("T", " "),
      ],
    );
  } catch {
  }
}

async function listStoredLessons() {
  const db = await getPool();
  if (db) {
    try {
      const [rows] = await db.execute(
        "SELECT payload FROM rag_lessons WHERE expires_at > NOW() ORDER BY created_at DESC LIMIT 10",
      );
      return (rows as { payload: Lesson | string }[])
        .map((row) => {
          const lesson = typeof row.payload === "string" ? (JSON.parse(row.payload) as Lesson) : row.payload;
          return { ...lesson, cached: true };
        })
        .filter(isRealTranscriptLesson);
    } catch {
    }
  }
  return Array.from(memoryLessons.values())
    .map((lesson) => ({ ...lesson, cached: true }))
    .filter(isRealTranscriptLesson);
}

function retrieveTopics(lesson: Lesson, question: string) {
  const queryWords = new Set(words(question));
  return lesson.topics
    .map((topic) => {
      const haystack = new Set(words(`${topic.title} ${topic.summary} ${topic.keyPoints.join(" ")}`));
      let score = 0;
      queryWords.forEach((word) => {
        if (haystack.has(word)) {
          score += 1;
        }
      });
      return { topic, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.topic);
}

function retrieveTranscriptChunks(lesson: Lesson, query: string, limit = 5) {
  const queryWords = new Set(words(query));
  return transcriptChunks(lesson.transcript)
    .map((chunk) => {
      const haystack = new Set(words(chunk.text));
      let score = 0;
      queryWords.forEach((word) => {
        if (haystack.has(word)) {
          score += 1;
        }
      });
      return { chunk, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.chunk);
}

function difficultyGuidance(difficulty: string): string {
  if (difficulty === "easy") {
    return "Easy level: Ask straightforward recall and definition questions. Questions should test whether the student remembers basic facts, terms, and definitions directly stated in the transcript. Avoid multi-step reasoning.";
  }
  if (difficulty === "hard") {
    return "Hard level: Ask analysis, synthesis, and application questions. Questions should require the student to compare concepts, infer relationships, apply ideas to new scenarios, or reason through multiple steps using transcript content. Distractors should be plausible and require careful thinking.";
  }
  return "Medium level: Ask comprehension and application questions. Questions should test understanding of how concepts work, why steps are taken, and what they mean — not just definitions. Moderate difficulty distractors.";
}

async function createQuiz(lesson: Lesson, difficulty: string, count: number): Promise<Quiz> {
  const allTopics = lesson.topics;
  const topicsForContext = allTopics.length > 0 ? allTopics : [];
  const context = topicsForContext
    .map((topic) => {
      const chunks = retrieveTranscriptChunks(lesson, `${topic.title} ${topic.summary}`, 2);
      const evidence = chunks.map((c) => c.text).join(" ").slice(0, 600);
      return `Topic: ${topic.title}\nSummary: ${topic.summary}\nKey points: ${topic.keyPoints.join("; ")}\nTranscript evidence: ${evidence || topic.keyPoints.join(" ")}`;
    })
    .join("\n\n---\n\n");

  const guidance = difficultyGuidance(difficulty);

  const content = await callLlm(
    [
      {
        role: "system",
        content:
          "You generate MCQ quizzes strictly from provided transcript evidence. Do not invent facts, concepts, or examples not in the transcript. Return valid JSON only.",
      },
      {
        role: "user",
        content: `${guidance}

Generate exactly ${count} MCQ questions spread across the following topics. Distribute questions proportionally — cover all topics, generating more questions for richer topics.

Transcript-derived context:
${context}

Return exactly this JSON (no extra text):
{
  "questions": [
    {
      "concept": "topic or concept name from context",
      "question": "complete MCQ question answerable from transcript evidence",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "why the correct answer is supported by the transcript"
    }
  ]
}

Requirements:
- Exactly ${count} questions total
- 4 options per question, correctIndex is 0-3
- All questions grounded strictly in the provided transcript evidence
- Apply the difficulty level as described above`,
      },
    ],
    true,
  );
  const parsed = parseJsonObject<{
    questions?: {
      concept?: string;
      question?: string;
      options?: string[];
      correctIndex?: number;
      explanation?: string;
    }[];
  }>(content);

  const topicForIndex = (index: number) => allTopics[index % Math.max(allTopics.length, 1)];
  const quiz: Quiz = {
    id: randomUUID(),
    lessonId: lesson.id,
    difficulty,
    questions: (parsed.questions ?? []).slice(0, count).map((question, index) => {
      const fallbackTopic = topicForIndex(index);
      return {
        id: `q-${index + 1}`,
        concept: String(question.concept ?? fallbackTopic?.title ?? "Transcript concept"),
        question: String(question.question ?? `What does the transcript say about ${fallbackTopic?.title ?? "this concept"}?`),
        options:
          Array.isArray(question.options) && question.options.length === 4
            ? question.options.map(String)
            : [
                fallbackTopic?.summary ?? "The transcript explains this concept.",
                "This answer is not supported by the transcript.",
                "The video does not discuss this concept.",
                "The transcript says this is unrelated.",
              ],
        correctIndex:
          Number.isInteger(question.correctIndex) &&
          Number(question.correctIndex) >= 0 &&
          Number(question.correctIndex) <= 3
            ? Number(question.correctIndex)
            : 0,
        explanation: String(question.explanation ?? fallbackTopic?.summary ?? ""),
      };
    }),
  };
  if (quiz.questions.length === 0) {
    throw new Error("LLM did not generate quiz questions from the transcript context.");
  }
  quizzes.set(quiz.id, quiz);
  return quiz;
}

router.post("/lessons/process", async (req, res) => {
  try {
    const body = ProcessLessonBody.parse(req.body);
    await getPool();
    const id = lessonIdFor(body.youtubeUrl);
    const cached = await readLesson(id);
    if (cached) {
      res.json(ProcessLessonResponse.parse(cached));
      return;
    }
    const transcript = await fetchTranscript(body.youtubeUrl);
    const lesson = await buildLesson(body.youtubeUrl, transcript.text, transcript.title, transcript.source);
    await saveLesson(lesson);
    res.json(ProcessLessonResponse.parse(lesson));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Video processing failed";
    res.status(message.includes("No accessible transcript") ? 422 : 502).json({ message });
  }
});

router.get("/lessons", async (_req, res) => {
  const lessons = await listStoredLessons();
  res.json(
    ListLessonsResponse.parse(
      lessons.map((lesson) => ({
        id: lesson.id,
        youtubeUrl: lesson.youtubeUrl,
        title: lesson.title,
        isEducational: lesson.isEducational,
        cached: lesson.cached,
        topicCount: lesson.topicCount,
        createdAt: lesson.createdAt,
        expiresAt: lesson.expiresAt,
      })),
    ),
  );
});

router.get("/lessons/:lessonId", async (req, res) => {
  const params = GetLessonParams.parse(req.params);
  const lesson = await readLesson(params.lessonId);
  if (!lesson) {
    res.status(404).json({ message: "Lesson not found or cache expired" });
    return;
  }
  res.json(GetLessonResponse.parse(lesson));
});

router.delete("/lessons/:lessonId", async (req, res) => {
  const params = DeleteLessonParams.parse(req.params);
  const lesson = memoryLessons.get(params.lessonId);
  if (!lesson) {
    res.status(404).json({ message: "Lesson not found" });
    return;
  }
  memoryLessons.delete(params.lessonId);
  saveLessonsToDisk();
  const db = await getPool();
  if (db) {
    try {
      await db.execute("DELETE FROM rag_lessons WHERE id = ?", [params.lessonId]);
    } catch { }
  }
  res.json(DeleteLessonResponse.parse({ success: true }));
});

router.patch("/lessons/:lessonId", async (req, res) => {
  const params = RenameLessonParams.parse(req.params);
  const body = RenameLessonBody.parse(req.body);
  const lesson = memoryLessons.get(params.lessonId);
  if (!lesson) {
    res.status(404).json({ message: "Lesson not found" });
    return;
  }
  lesson.title = body.title;
  memoryLessons.set(params.lessonId, lesson);
  saveLessonsToDisk();
  const db = await getPool();
  if (db) {
    try {
      await db.execute("UPDATE rag_lessons SET title = ? WHERE id = ?", [body.title, params.lessonId]);
    } catch { }
  }
  res.json(RenameLessonResponse.parse({ success: true }));
});

router.post("/lessons/:lessonId/chat", async (req, res) => {
  const params = ChatWithLessonParams.parse(req.params);
  const body = ChatWithLessonBody.parse(req.body);
  const lesson = await readLesson(params.lessonId);
  if (!lesson) {
    res.status(404).json({ message: "Lesson not found or cache expired" });
    return;
  }
  const topics = retrieveTopics(lesson, body.question);
  const chunks = retrieveTranscriptChunks(lesson, body.question, 5);
  const answer = await callLlm([
    {
      role: "system",
      content:
        "You are a RAG assistant for one YouTube lesson. Answer only from the retrieved transcript chunks. Format your answers using Markdown with bullet points, bold for key terms, and subheadings where the answer covers multiple aspects. If the chunks do not contain the answer, say the video transcript does not provide enough information. Keep the answer useful for a student.",
    },
    {
      role: "user",
      content: `Question: ${body.question}

Retrieved transcript chunks:
${chunks.map((chunk) => `[${chunk.id} | minute ${chunk.startMinute}]\n${chunk.text}`).join("\n\n")}`,
    },
  ]);
  res.json(
    ChatWithLessonResponse.parse({
      answer,
      citations: chunks.map((chunk, index) => ({
        topicTitle: topics[index]?.title ?? chunk.id,
        excerpt: chunk.text.slice(0, 240),
      })),
    }),
  );
});

router.post("/lessons/:lessonId/quiz", async (req, res) => {
  const params = GenerateQuizParams.parse(req.params);
  const body = GenerateQuizBody.parse(req.body);
  const lesson = await readLesson(params.lessonId);
  if (!lesson) {
    res.status(404).json({ message: "Lesson not found or cache expired" });
    return;
  }
  try {
    res.json(GenerateQuizResponse.parse(await createQuiz(lesson, body.difficulty, body.count)));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Quiz generation failed";
    res.status(502).json({ message });
  }
});

router.post("/lessons/:lessonId/quiz/submit", async (req, res) => {
  const params = SubmitQuizParams.parse(req.params);
  const body = SubmitQuizBody.parse(req.body);
  const quiz = quizzes.get(body.quizId);
  if (!quiz || quiz.lessonId !== params.lessonId) {
    res.status(404).json({ message: "Quiz not found" });
    return;
  }
  const score = quiz.questions.reduce((total, question) => {
    const answer = body.answers.find((item) => item.questionId === question.id);
    return total + (answer?.selectedIndex === question.correctIndex ? 1 : 0);
  }, 0);
  const weakConcepts = quiz.questions
    .filter((question) => body.answers.find((item) => item.questionId === question.id)?.selectedIndex !== question.correctIndex)
    .map((question) => question.concept);
  const percentage = Math.round((score / quiz.questions.length) * 100);
  const nextDifficulty = percentage >= 80 ? "hard" : percentage >= 50 ? "medium" : "easy";
  const result = {
    score,
    total: quiz.questions.length,
    percentage,
    weakConcepts,
    nextDifficulty,
    feedback:
      percentage >= 80
        ? "Strong mastery. Move to harder questions and revise diagrams quickly."
        : "Revise the weak concepts using topic summaries and retry an adaptive quiz.",
  };
  attempts.set(params.lessonId, [...(attempts.get(params.lessonId) ?? []), { weakConcepts, score, total: quiz.questions.length }]);
  const db = await getPool();
  if (db) {
    try {
      await db.execute(
        "INSERT INTO rag_quiz_attempts (id, lesson_id, score, total, weak_concepts) VALUES (?, ?, ?, ?, CAST(? AS JSON))",
        [randomUUID(), params.lessonId, score, quiz.questions.length, JSON.stringify(weakConcepts)],
      );
    } catch {
    }
  }
  res.json(SubmitQuizResponse.parse(result));
});

router.get("/lessons/:lessonId/analytics", async (req, res) => {
  const params = GetLessonAnalyticsParams.parse(req.params);
  const lesson = await readLesson(params.lessonId);
  if (!lesson) {
    res.status(404).json({ message: "Lesson not found or cache expired" });
    return;
  }
  const localAttempts = attempts.get(params.lessonId) ?? [];
  const weakConcepts = Array.from(new Set(localAttempts.flatMap((attempt) => attempt.weakConcepts)));

  // Compute average quiz score across all attempts (0-1 scale)
  const quizBasedMastery =
    localAttempts.length > 0
      ? localAttempts.reduce((sum, a) => sum + a.score / Math.max(a.total, 1), 0) / localAttempts.length
      : null;

  // Base mastery from topics (LLM assigns 0-100, convert to 0-1)
  const baseTopicMastery =
    lesson.topics.reduce((sum, t) => sum + t.mastery, 0) / Math.max(lesson.topics.length, 1) / 100;

  // Blend quiz performance with base mastery (quiz takes precedence when available)
  const averageMastery =
    quizBasedMastery !== null
      ? Math.min(1, Math.max(0, quizBasedMastery * 0.7 + baseTopicMastery * 0.3))
      : baseTopicMastery;

  // Per-topic mastery: penalise weak concepts, boost topics answered correctly
  const topicProgress = lesson.topics.map((topic) => {
    const isWeak = weakConcepts.includes(topic.title);
    const baseMastery = topic.mastery / 100;
    const topicMastery = isWeak
      ? Math.max(0.1, baseMastery - 0.25)
      : quizBasedMastery !== null
        ? Math.min(1, baseMastery * 0.4 + quizBasedMastery * 0.6)
        : baseMastery;
    return {
      topic: topic.title,
      mastery: Math.round(topicMastery * 100) / 100,
      quizScore: isWeak ? 0.45 : quizBasedMastery ?? 0.82,
    };
  });

  res.json(
    GetLessonAnalyticsResponse.parse({
      lessonId: params.lessonId,
      averageMastery: Math.round(averageMastery * 100) / 100,
      completedQuizzes: localAttempts.length,
      weakConcepts,
      topicProgress,
    }),
  );
});

export default router;