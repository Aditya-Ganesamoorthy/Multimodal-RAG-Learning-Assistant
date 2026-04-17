import React from "react";
import { Topic } from "@workspace/api-client-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Clock } from "lucide-react";

function formatTime(minutes: number) {
  const m = Math.floor(minutes);
  const s = Math.round((minutes - m) * 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function LessonTopics({ topics }: { topics: Topic[] }) {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold">Topic Breakdown</h2>
        <Badge variant="secondary">{topics.length} Topics</Badge>
      </div>

      <Accordion type="single" collapsible className="w-full space-y-4" defaultValue={topics[0]?.id}>
        {topics.map((topic) => (
          <AccordionItem value={topic.id} key={topic.id} className="border bg-card rounded-xl px-4 shadow-sm">
            <AccordionTrigger className="hover:no-underline py-4">
              <div className="flex items-center gap-4 text-left w-full pr-4">
                <Badge variant="outline" className="shrink-0 flex items-center gap-1 font-mono text-xs">
                  <Clock className="w-3 h-3" />
                  {formatTime(topic.startMinute)}
                </Badge>
                <span className="font-semibold text-card-foreground line-clamp-1 flex-1">{topic.title}</span>
                <div className="shrink-0 hidden sm:block">
                  <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-primary" 
                      style={{ width: `${topic.mastery * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent className="pt-2 pb-6 text-muted-foreground space-y-6">
              <p className="text-sm leading-relaxed">{topic.summary}</p>
              
              <div>
                <h4 className="font-semibold text-card-foreground text-sm mb-3">Key Takeaways</h4>
                <ul className="space-y-2">
                  {topic.keyPoints.map((point, i) => (
                    <li key={i} className="flex gap-3 text-sm">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {topic.diagram && (
                <div className="bg-muted/30 p-4 rounded-lg border font-mono text-xs whitespace-pre overflow-x-auto text-card-foreground">
                  {topic.diagram}
                </div>
              )}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
