import React, { useState } from "react";
import { useListLessons } from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { LessonForm } from "@/components/video/LessonForm";
import { LessonDashboard } from "@/components/lesson/LessonDashboard";
import { Loader2, PlaySquare } from "lucide-react";

export default function Home() {
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);

  const { data: lessons, isLoading } = useListLessons();

  return (
    <AppLayout 
      lessons={lessons || []} 
      selectedLessonId={selectedLessonId}
      onSelectLesson={setSelectedLessonId}
      isLoadingLessons={isLoading}
    >
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {selectedLessonId ? (
          <LessonDashboard lessonId={selectedLessonId} />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 max-w-3xl mx-auto w-full text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-6">
              <PlaySquare className="w-8 h-8" />
            </div>
            <h1 className="text-3xl font-bold mb-4 tracking-tight">AI Video Learning Assistant</h1>
            <p className="text-muted-foreground mb-12 max-w-lg text-lg">
              Process any educational YouTube video into a structured study workspace. Get topic summaries, quizzes, concept mastery tracking, and chat with the transcript.
            </p>
            
            <div className="w-full bg-card border rounded-xl p-6 shadow-sm">
              <LessonForm onSuccess={setSelectedLessonId} />
            </div>

            <div className="mt-16 grid grid-cols-3 gap-6 text-left w-full">
              <FeatureCard 
                title="Structured Overview" 
                desc="Automatic topic segmentation with key points and diagrammatic notes."
              />
              <FeatureCard 
                title="Interactive Quizzes" 
                desc="Adaptive difficulty quizzes that pinpoint your weak concepts."
              />
              <FeatureCard 
                title="RAG Chat" 
                desc="Ask anything about the video. Get answers cited directly from the transcript."
              />
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function FeatureCard({ title, desc }: { title: string, desc: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-semibold text-foreground">{title}</h3>
      <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
    </div>
  );
}
