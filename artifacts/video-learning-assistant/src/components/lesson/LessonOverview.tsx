import React from "react";
import { Lesson } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BookOpen, CheckCircle2, Clock } from "lucide-react";

export function LessonOverview({ lesson }: { lesson: Lesson }) {
  return (
    <div className="space-y-6">
      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <BookOpen className="w-5 h-5 text-primary" />
            Executive Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground leading-relaxed">
            {lesson.overview}
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Key Topics Covered</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {lesson.topics.map((t) => (
                <li key={t.id} className="flex items-start gap-3 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  <span className="text-card-foreground">{t.title}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recommendations</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm text-muted-foreground">
              {lesson.recommendations.map((r, i) => (
                <li key={i} className="flex gap-3">
                  <span className="text-primary font-bold">{i + 1}.</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Full Transcript</CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[300px] w-full rounded-md border p-4 bg-muted/20">
            <div className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
              {lesson.transcript}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}
