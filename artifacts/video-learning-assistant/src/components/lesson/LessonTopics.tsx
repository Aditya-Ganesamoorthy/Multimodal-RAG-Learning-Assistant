import React, { useEffect, useRef, useState } from "react";
import { Topic } from "@workspace/api-client-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Clock, BookOpen, Lightbulb, FlaskConical, Network } from "lucide-react";
import mermaid from "mermaid";

mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "loose" });

let mermaidCounter = 0;

function MermaidDiagram({ chart }: { chart: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    const id = `mermaid-diagram-${++mermaidCounter}`;
    setError(false);
    setSvg("");
    mermaid
      .render(id, chart)
      .then((result) => {
        setSvg(result.svg);
      })
      .catch(() => {
        setError(true);
      });
  }, [chart]);

  if (error) return null;
  if (!svg) return <div className="h-10 animate-pulse bg-muted rounded" />;

  return (
    <div
      ref={ref}
      className="overflow-x-auto rounded-lg border bg-white/60 dark:bg-card p-3 [&_svg]:max-w-full [&_svg]:h-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function TopicTableView({ table }: { table: { title: string; headers: string[]; rows: string[][] } }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      {table.title && (
        <div className="bg-muted/40 px-4 py-2 text-xs font-semibold text-muted-foreground border-b">{table.title}</div>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-muted/30 border-b">
            {table.headers.map((h, i) => (
              <th key={i} className="px-4 py-2 text-left font-semibold text-card-foreground">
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
  );
}

function formatTime(minutes: number) {
  const m = Math.floor(minutes);
  const s = Math.round((minutes - m) * 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function SectionHeading({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h4 className="flex items-center gap-2 font-semibold text-card-foreground text-sm mb-3">
      <span className="text-primary">{icon}</span>
      {children}
    </h4>
  );
}

export function LessonTopics({ topics }: { topics: Topic[] }) {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold">Topics & Notes</h2>
        <Badge variant="secondary">{topics.length} Topics</Badge>
      </div>

      <Accordion type="single" collapsible className="w-full space-y-4" defaultValue={topics[0]?.id}>
        {topics.map((topic) => (
          <AccordionItem
            value={topic.id}
            key={topic.id}
            className="border bg-card rounded-xl px-4 shadow-sm"
          >
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-4 text-left w-full pr-4">
                <Badge
                  variant="outline"
                  className="shrink-0 flex items-center gap-1 font-mono text-xs"
                >
                  <Clock className="w-3 h-3" />
                  {formatTime(topic.startMinute)}
                </Badge>
                <span className="font-semibold text-card-foreground line-clamp-1 flex-1">
                  {topic.title}
                </span>
                <div className="shrink-0 hidden sm:flex items-center gap-2">
                  <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${topic.mastery}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground font-mono">{topic.mastery}%</span>
                </div>
              </div>
            </AccordionTrigger>

            <AccordionContent className="pt-2 pb-6 space-y-6">
              <p className="text-sm leading-relaxed text-muted-foreground">{topic.summary}</p>

              {topic.explanation && topic.explanation !== topic.summary && (
                <div>
                  <SectionHeading icon={<BookOpen className="w-4 h-4" />}>
                    Explanation
                  </SectionHeading>
                  <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                    {topic.explanation}
                  </p>
                </div>
              )}

              <div>
                <SectionHeading icon={<Lightbulb className="w-4 h-4" />}>
                  Key Takeaways
                </SectionHeading>
                <ul className="space-y-2">
                  {topic.keyPoints.map((point, i) => (
                    <li key={i} className="flex gap-3 text-sm text-muted-foreground">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {topic.examples && topic.examples.length > 0 && (
                <div>
                  <SectionHeading icon={<FlaskConical className="w-4 h-4" />}>
                    Examples from the Video
                  </SectionHeading>
                  <div className="space-y-2">
                    {topic.examples.map((example, i) => (
                      <div
                        key={i}
                        className="flex gap-3 text-sm bg-primary/5 border border-primary/10 rounded-lg px-4 py-3"
                      >
                        <span className="font-mono text-primary font-bold shrink-0">{i + 1}.</span>
                        <span className="text-card-foreground">{example}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {topic.tables && topic.tables.length > 0 && (
                <div>
                  <SectionHeading icon={
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <line x1="3" y1="9" x2="21" y2="9" />
                      <line x1="3" y1="15" x2="21" y2="15" />
                      <line x1="9" y1="3" x2="9" y2="21" />
                    </svg>
                  }>
                    Data & Structures
                  </SectionHeading>
                  <div className="space-y-4">
                    {topic.tables.map((table, i) => (
                      <TopicTableView key={i} table={table} />
                    ))}
                  </div>
                </div>
              )}

              {topic.visualizations && topic.visualizations.length > 0 && (
                <div>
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

              {topic.diagram && (
                <div>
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
                  <div className="bg-muted/30 p-4 rounded-lg border font-mono text-xs whitespace-pre overflow-x-auto text-card-foreground">
                    {topic.diagram}
                  </div>
                </div>
              )}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
