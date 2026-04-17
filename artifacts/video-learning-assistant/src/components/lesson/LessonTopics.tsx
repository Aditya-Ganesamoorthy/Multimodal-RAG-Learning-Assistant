import React, { useEffect, useRef, useState } from "react";
import { Topic, VideoFrame } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  Lightbulb,
  FlaskConical,
  Network,
  Clock,
  Camera,
  BarChart2,
  Code2,
  Table2,
  Layers,
  Image,
  PlayCircle,
} from "lucide-react";
import mermaid from "mermaid";

mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "loose" });
let mermaidCounter = 0;

function normalizeMermaidChart(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t")
    .replace(/\\"/g, "\"")
    .replace(/\r\n/g, "\n")
    .trim();
}

function cleanupMermaidArtifacts(id: string) {
  try {
    document.getElementById(id)?.remove();
    document.getElementById(`d${id}`)?.remove();
    document.querySelectorAll(`[id^="${id}"]`).forEach((el) => el.remove());
  } catch {
    // ignore DOM cleanup errors
  }
}

function MermaidDiagram({ chart }: { chart: string }) {
  const [svg, setSvg] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    const id = `mermaid-${++mermaidCounter}`;
    const normalized = normalizeMermaidChart(chart);
    setError(false);
    setSvg("");

    if (!normalized) {
      setError(true);
      return;
    }

    mermaid
      .parse(normalized)
      .then(() => mermaid.render(id, normalized))
      .then((r) => setSvg(r.svg))
      .catch(() => {
        cleanupMermaidArtifacts(id);
        setError(true);
      });

    return () => {
      cleanupMermaidArtifacts(id);
    };
  }, [chart]);

  if (error) return null;
  if (!svg) return <div className="h-10 bg-muted/40 rounded animate-pulse" />;
  return (
    <div
      className="overflow-x-auto rounded-lg border bg-white/60 dark:bg-card p-3 [&_svg]:max-w-full [&_svg]:h-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatMinute(minutes: number) {
  const m = Math.floor(minutes);
  const s = Math.round((minutes - m) * 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

const contentTypeConfig: Record<string, { label: string; icon: React.ReactNode; badgeColor: string; borderColor: string }> = {
  diagram:    { label: "Diagram",    icon: <Network className="w-3 h-3" />,               badgeColor: "bg-purple-500/15 text-purple-300 border-purple-500/30",  borderColor: "border-purple-500/30" },
  table:      { label: "Table",      icon: <Table2 className="w-3 h-3" />,                badgeColor: "bg-blue-500/15 text-blue-300 border-blue-500/30",        borderColor: "border-blue-500/30" },
  code:       { label: "Code",       icon: <Code2 className="w-3 h-3" />,                 badgeColor: "bg-green-500/15 text-green-300 border-green-500/30",     borderColor: "border-green-500/30" },
  slide:      { label: "Slide",      icon: <Layers className="w-3 h-3" />,                badgeColor: "bg-orange-500/15 text-orange-300 border-orange-500/30",  borderColor: "border-orange-500/30" },
  chart:      { label: "Chart",      icon: <BarChart2 className="w-3 h-3" />,             badgeColor: "bg-pink-500/15 text-pink-300 border-pink-500/30",        borderColor: "border-pink-500/30" },
  formula:    { label: "Formula",    icon: <span className="text-xs font-bold">∑</span>,  badgeColor: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",  borderColor: "border-indigo-500/30" },
  none:       { label: "Screenshot", icon: <Camera className="w-3 h-3" />,                badgeColor: "bg-muted/60 text-muted-foreground border-border",        borderColor: "border-border" },
  screenshot: { label: "Screenshot", icon: <Camera className="w-3 h-3" />,                badgeColor: "bg-muted/60 text-muted-foreground border-border",        borderColor: "border-border" },
};

function getCfg(contentType: string) {
  return contentTypeConfig[contentType] ?? contentTypeConfig["none"];
}

function HeroFrame({ frame }: { frame: VideoFrame }) {
  const cfg = getCfg(frame.contentType);
  return (
    <div className={`rounded-xl overflow-hidden border-2 ${cfg.borderColor} bg-card shadow-md my-4`}>
      <div className="relative">
        <img
          src={frame.imageDataUrl}
          alt={`Video at ${formatTime(frame.timestamp)}`}
          className="w-full object-cover max-h-80"
          loading="lazy"
        />
        <div className="absolute top-2 left-2 flex gap-1.5">
          <span className="inline-flex items-center gap-1 bg-black/75 text-white text-xs px-2.5 py-1 rounded-md font-mono backdrop-blur-sm">
            <PlayCircle className="w-3 h-3" />
            {formatTime(frame.timestamp)}
          </span>
          <span className={`inline-flex items-center gap-1 border text-xs px-2 py-1 rounded-md font-medium backdrop-blur-sm ${cfg.badgeColor}`}>
            {cfg.icon}
            {cfg.label}
          </span>
        </div>
      </div>
      {frame.analysis && (
        <div className="px-4 py-3 bg-muted/30 border-t text-xs text-muted-foreground leading-relaxed">
          <span className="font-semibold text-foreground">Visual context: </span>
          {frame.analysis}
        </div>
      )}
    </div>
  );
}

function InlineFrameGrid({ frames }: { frames: VideoFrame[] }) {
  if (frames.length === 0) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-4">
      {frames.map((frame) => {
        const cfg = getCfg(frame.contentType);
        return (
          <div key={frame.id} className={`rounded-lg overflow-hidden border ${cfg.borderColor} bg-card shadow-sm`}>
            <div className="relative">
              <img
                src={frame.imageDataUrl}
                alt={`Video at ${formatTime(frame.timestamp)}`}
                className="w-full object-cover"
                loading="lazy"
              />
              <div className="absolute top-1.5 left-1.5 flex gap-1">
                <span className="inline-flex items-center gap-1 bg-black/75 text-white text-[10px] px-2 py-0.5 rounded font-mono backdrop-blur-sm">
                  <Clock className="w-2.5 h-2.5" />
                  {formatTime(frame.timestamp)}
                </span>
                <span className={`inline-flex items-center gap-1 border text-[10px] px-1.5 py-0.5 rounded font-medium backdrop-blur-sm ${cfg.badgeColor}`}>
                  {cfg.label}
                </span>
              </div>
            </div>
            {frame.analysis && (
              <div className="px-3 py-2 border-t bg-muted/20">
                <p className="text-[11px] text-muted-foreground leading-relaxed">{frame.analysis}</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SectionHeading({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h4 className="flex items-center gap-2 font-semibold text-foreground text-sm mb-3 mt-6">
      <span className="text-primary">{icon}</span>
      {children}
    </h4>
  );
}

function TopicSection({
  topic,
  topicFrames,
  index,
}: {
  topic: Topic;
  topicFrames: VideoFrame[];
  index: number;
}) {

  const heroFrame = topicFrames[0] ?? null;
  // Split remaining frames: show half after explanation, half before key takeaways
  const restFrames = topicFrames.slice(1);
  const midpoint = Math.ceil(restFrames.length / 2);
  const framesAfterExplanation = restFrames.slice(0, midpoint);
  const framesBeforeKeyPoints = restFrames.slice(midpoint);

  return (
    <section id={topic.id} className="scroll-mt-6">
      <div className="mb-8">
        {/* Header */}
        <div className="flex items-start gap-4 mb-4">
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
            {index + 1}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h2 className="text-xl font-bold text-foreground">{topic.title}</h2>
              <Badge variant="outline" className="font-mono text-xs flex items-center gap-1 shrink-0">
                <Clock className="w-3 h-3" />
                {formatMinute(topic.startMinute)}
              </Badge>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <div className="flex-1 max-w-32 h-1.5 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${topic.mastery}%` }} />
              </div>
              <span className="text-xs text-muted-foreground">{topic.mastery}% mastery</span>
            </div>
          </div>
        </div>

        {/* Summary */}
        <p className="text-muted-foreground text-sm leading-relaxed pl-12 mb-2">{topic.summary}</p>

        {/* Hero frame — first screenshot of this topic */}
        {heroFrame && (
          <div className="pl-12">
            <HeroFrame frame={heroFrame} />
          </div>
        )}

        {/* Explanation */}
        {topic.explanation && topic.explanation !== topic.summary && (
          <div className="pl-12">
            <SectionHeading icon={<BookOpen className="w-4 h-4" />}>Explanation</SectionHeading>
            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground">
              <p className="text-sm leading-relaxed whitespace-pre-line">{topic.explanation}</p>
            </div>
          </div>
        )}

        {/* Frames interleaved after explanation */}
        {framesAfterExplanation.length > 0 && (
          <div className="pl-12">
            <SectionHeading icon={<Image className="w-4 h-4" />}>
              Video Screenshots
            </SectionHeading>
            <InlineFrameGrid frames={framesAfterExplanation} />
          </div>
        )}

        {/* Examples */}
        {topic.examples && topic.examples.length > 0 && (
          <div className="pl-12">
            <SectionHeading icon={<FlaskConical className="w-4 h-4" />}>
              Examples from the Video
            </SectionHeading>
            <div className="space-y-2">
              {topic.examples.map((ex, i) => (
                <div
                  key={i}
                  className="flex gap-3 text-sm bg-primary/5 border border-primary/10 rounded-lg px-4 py-3"
                >
                  <span className="font-mono text-primary font-bold shrink-0">{i + 1}.</span>
                  <span className="text-foreground">{ex}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tables */}
        {topic.tables && topic.tables.length > 0 && (
          <div className="pl-12">
            <SectionHeading icon={<Table2 className="w-4 h-4" />}>Data & Structures</SectionHeading>
            <div className="space-y-4">
              {topic.tables.map((table, i) => (
                <div key={i} className="overflow-x-auto rounded-lg border">
                  {table.title && (
                    <div className="bg-muted/40 px-4 py-2 text-xs font-semibold text-muted-foreground border-b">
                      {table.title}
                    </div>
                  )}
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/30 border-b">
                        {table.headers.map((h, hi) => (
                          <th key={hi} className="px-4 py-2 text-left font-semibold text-foreground">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row, ri) => (
                        <tr key={ri} className={ri % 2 === 0 ? "bg-background" : "bg-muted/20"}>
                          {row.map((cell, ci) => (
                            <td key={ci} className="px-4 py-2 text-muted-foreground border-b last:border-b-0">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* More frames before key takeaways */}
        {framesBeforeKeyPoints.length > 0 && (
          <div className="pl-12">
            <SectionHeading icon={<Camera className="w-4 h-4" />}>
              More from this Section
            </SectionHeading>
            <InlineFrameGrid frames={framesBeforeKeyPoints} />
          </div>
        )}

        {/* Key Takeaways */}
        <div className="pl-12">
          <SectionHeading icon={<Lightbulb className="w-4 h-4" />}>Key Takeaways</SectionHeading>
          <ul className="space-y-2">
            {topic.keyPoints.map((point, i) => (
              <li key={i} className="flex gap-3 text-sm text-muted-foreground">
                <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Mermaid Diagrams */}
        {topic.visualizations && topic.visualizations.length > 0 && (
          <div className="pl-12">
            <SectionHeading icon={<Network className="w-4 h-4" />}>
              Diagrams & Relationships
            </SectionHeading>
            <div className="space-y-4">
              {topic.visualizations.map((vis, i) => (
                <MermaidDiagram key={i} chart={vis} />
              ))}
            </div>
          </div>
        )}

        {/* Concept Map */}
        {topic.diagram && (
          <div className="pl-12">
            <SectionHeading icon={
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="5" r="2" />
                <circle cx="5" cy="19" r="2" />
                <circle cx="19" cy="19" r="2" />
                <line x1="12" y1="7" x2="5" y2="17" />
                <line x1="12" y1="7" x2="19" y2="17" />
              </svg>
            }>
              Concept Map
            </SectionHeading>
            <div className="bg-muted/30 p-4 rounded-lg border font-mono text-xs whitespace-pre overflow-x-auto text-foreground">
              {topic.diagram}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-dashed my-8 pl-12" />
    </section>
  );
}

function assignFramesToTopics(topics: Topic[], frames: VideoFrame[]): Map<string, VideoFrame[]> {
  const map = new Map<string, VideoFrame[]>(topics.map((t) => [t.id, []]));

  for (const frame of frames) {
    if (frame.topicId && map.has(frame.topicId)) {
      map.get(frame.topicId)!.push(frame);
    } else {
      // Assign by timestamp range
      let assigned = false;
      for (let i = 0; i < topics.length; i++) {
        const startSec = topics[i].startMinute * 60;
        const endSec = (topics[i + 1]?.startMinute ?? 99999) * 60;
        if (frame.timestamp >= startSec && frame.timestamp < endSec) {
          map.get(topics[i].id)!.push(frame);
          assigned = true;
          break;
        }
      }
      // If still not assigned (e.g. before first topic), add to first topic
      if (!assigned && topics.length > 0) {
        map.get(topics[0].id)!.push(frame);
      }
    }
  }

  // Sort each topic's frames by timestamp
  for (const [id, list] of map) {
    map.set(id, list.sort((a, b) => a.timestamp - b.timestamp));
  }

  return map;
}

export function LessonTopics({
  topics,
  frames,
}: {
  topics: Topic[];
  frames: VideoFrame[];
}) {
  const framesByTopic = assignFramesToTopics(topics, frames);

  return (
    <div className="space-y-0">
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Study Notes</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Complete notes for the entire video · {topics.length} topics
            {frames.length > 0 && ` · ${frames.length} screenshots`}
          </p>
        </div>
        <Badge variant="secondary">{topics.length} Topics</Badge>
      </div>

      <nav className="mb-10 p-4 rounded-xl border bg-card">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Table of Contents
        </p>
        <ol className="space-y-1.5">
          {topics.map((topic, i) => (
            <li key={topic.id}>
              <a
                href={`#${topic.id}`}
                className="flex items-center gap-3 text-sm text-muted-foreground hover:text-primary transition-colors group"
              >
                <span className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-xs font-bold group-hover:bg-primary/10 shrink-0">
                  {i + 1}
                </span>
                <span className="flex-1 truncate">{topic.title}</span>
                <span className="font-mono text-xs shrink-0">{formatMinute(topic.startMinute)}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {topics.map((topic, i) => (
        <TopicSection
          key={topic.id}
          topic={topic}
          topicFrames={framesByTopic.get(topic.id) ?? []}
          index={i}
        />
      ))}
    </div>
  );
}
