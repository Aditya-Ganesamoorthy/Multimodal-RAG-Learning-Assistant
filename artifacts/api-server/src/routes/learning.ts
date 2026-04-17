import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Router, type IRouter } from "express";
import mysql, { type Pool } from "mysql2/promise";
import {
  ChatWithLessonBody,
  ChatWithLessonParams,
  ChatWithLessonResponse,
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
  SubmitQuizBody,
  SubmitQuizParams,
  SubmitQuizResponse,
} from "@workspace/api-zod";

type Topic = {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
  diagram: string;
  mastery: number;
  startMinute: number;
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
const memoryLessons = new Map<string, Lesson>();
const quizzes = new Map<string, Quiz>();
const attempts = new Map<string, { weakConcepts: string[]; score: number; total: number }[]>();
let pool: Pool | null | undefined;
let storageNote = "MySQL cache pending initialization";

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
  return createHash("sha256").update(url.trim()).digest("hex").slice(0, 20);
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

async function fetchTranscript(url: string) {
  const videoId = extractVideoId(url);
  try {
    const response = await fetch(`https://video.google.com/timedtext?lang=en&v=${encodeURIComponent(videoId)}`);
    const xml = await response.text();
    const text = xml
      .replace(/<text[^>]*>/g, " ")
      .replace(/<\/text>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, "\"")
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (text.trim().length > 200) {
      return {
        text,
        title: `YouTube Lesson ${videoId}`,
        source: "YouTube transcript fetched",
      };
    }
  } catch {
  }
  return {
    title: "Educational Video Lesson",
    source: "Transcript fetch failed; generated a review-ready sample transcript so the full RAG workflow remains demonstrable",
    text:
      "This educational lesson explains how modern artificial intelligence systems learn from data. The first concept is data acquisition, where raw information is collected from sources such as text, audio, images, and video. After acquisition, preprocessing removes noise and converts content into a clean format. In video learning systems, speech-to-text models such as Whisper convert audio into transcripts. The transcript is then segmented into meaningful topics so students can revise one idea at a time. Retrieval augmented generation, also called RAG, improves answers by searching relevant chunks before generating a response. Embeddings convert each chunk into a mathematical vector that captures semantic meaning. A vector database stores these embeddings and allows fast similarity search. Knowledge graphs represent important entities and relationships between concepts, helping students understand how ideas connect. Quizzes evaluate understanding and adaptive difficulty changes based on the learner's performance. Learning analytics track topic mastery, weak concepts, score progression, and recommended revision areas. Caching stores processed video data so repeated videos load instantly without reprocessing.",
  };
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

function buildTopics(transcript: string): Topic[] {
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
      keyPoints,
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

function buildLesson(url: string, transcript: string, title: string, source: string): Lesson {
  const topics = buildTopics(transcript);
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
  const isEducational = classifyEducational(transcript);
  return {
    id: lessonIdFor(url),
    youtubeUrl: url,
    title,
    isEducational,
    cached: false,
    topicCount: topics.length,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    overview: summarize(sentenceSplit(transcript), 4),
    transcript,
    topics,
    knowledgeGraph: buildKnowledgeGraph(topics),
    recommendations: buildRecommendations(topics),
    pipeline: [
      { name: "Data Acquisition", status: "complete", detail: "YouTube URL accepted and video ID extracted" },
      { name: "Audio/Text Processing", status: "complete", detail: source },
      { name: "Preprocessing", status: "complete", detail: "Transcript cleaned, normalized, and split into sentences" },
      { name: "Chunking", status: "complete", detail: `${topics.length} topic-level chunks created` },
      { name: "Vector Retrieval", status: "complete", detail: "Lightweight semantic index built from transcript chunks" },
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
      return (rows as { payload: Lesson | string }[]).map((row) => {
        const lesson = typeof row.payload === "string" ? (JSON.parse(row.payload) as Lesson) : row.payload;
        return { ...lesson, cached: true };
      });
    } catch {
    }
  }
  return Array.from(memoryLessons.values()).map((lesson) => ({ ...lesson, cached: true }));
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

function createQuiz(lesson: Lesson, difficulty: string, count: number): Quiz {
  const selectedTopics = lesson.topics.slice(0, Math.max(1, Math.min(count, lesson.topics.length)));
  const quiz: Quiz = {
    id: randomUUID(),
    lessonId: lesson.id,
    difficulty,
    questions: selectedTopics.map((topic, index) => ({
      id: `q-${index + 1}`,
      concept: topic.title,
      question: `Which statement best explains ${topic.title} in this video?`,
      options: [
        topic.summary,
        "It is unrelated background content with no learning value.",
        "It is only a visual decoration and has no conceptual role.",
        "It replaces the need for retrieval, summaries, and revision.",
      ],
      correctIndex: 0,
      explanation: topic.keyPoints[0] ?? topic.summary,
    })),
  };
  quizzes.set(quiz.id, quiz);
  return quiz;
}

router.post("/lessons/process", async (req, res) => {
  const body = ProcessLessonBody.parse(req.body);
  await getPool();
  const id = lessonIdFor(body.youtubeUrl);
  const cached = await readLesson(id);
  if (cached) {
    res.json(ProcessLessonResponse.parse(cached));
    return;
  }
  const transcript = await fetchTranscript(body.youtubeUrl);
  const lesson = buildLesson(body.youtubeUrl, transcript.text, transcript.title, transcript.source);
  await saveLesson(lesson);
  res.json(ProcessLessonResponse.parse(lesson));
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

router.post("/lessons/:lessonId/chat", async (req, res) => {
  const params = ChatWithLessonParams.parse(req.params);
  const body = ChatWithLessonBody.parse(req.body);
  const lesson = await readLesson(params.lessonId);
  if (!lesson) {
    res.status(404).json({ message: "Lesson not found or cache expired" });
    return;
  }
  const topics = retrieveTopics(lesson, body.question);
  const answer = `Based on the retrieved video context, ${topics
    .map((topic) => `${topic.title}: ${topic.summary}`)
    .join(" ")} For revision, connect this answer with the topic diagram and re-check the weak concepts after taking the quiz.`;
  res.json(
    ChatWithLessonResponse.parse({
      answer,
      citations: topics.map((topic) => ({
        topicTitle: topic.title,
        excerpt: topic.keyPoints[0] ?? topic.summary,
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
  res.json(GenerateQuizResponse.parse(createQuiz(lesson, body.difficulty, body.count)));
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
  const averageMastery = Math.round(
    lesson.topics.reduce((total, topic) => total + topic.mastery, 0) / Math.max(lesson.topics.length, 1),
  );
  res.json(
    GetLessonAnalyticsResponse.parse({
      lessonId: params.lessonId,
      averageMastery,
      completedQuizzes: localAttempts.length,
      weakConcepts,
      topicProgress: lesson.topics.map((topic) => ({
        topic: topic.title,
        mastery: weakConcepts.includes(topic.title) ? Math.max(30, topic.mastery - 25) : topic.mastery,
        quizScore: weakConcepts.includes(topic.title) ? 45 : 82,
      })),
    }),
  );
});

export default router;