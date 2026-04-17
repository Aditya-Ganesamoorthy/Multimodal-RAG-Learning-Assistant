import React, { useState } from "react";
import { useGetLesson, getGetLessonQueryKey } from "@workspace/api-client-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LessonOverview } from "./LessonOverview";
import { LessonTopics } from "./LessonTopics";
import { LessonChat } from "./LessonChat";
import { LessonQuiz } from "./LessonQuiz";
import { LessonAnalytics } from "./LessonAnalytics";
import { LessonKnowledgeGraph } from "./LessonKnowledgeGraph";
import { Loader2, LayoutDashboard, ListTree, MessageSquareText, Target, Network, BarChart3 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";

export function LessonDashboard({ lessonId }: { lessonId: string }) {
  const [activeTab, setActiveTab] = useState("overview");

  const { data: lesson, isLoading, error } = useGetLesson(lessonId, {
    query: { enabled: !!lessonId, queryKey: getGetLessonQueryKey(lessonId) }
  });

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Loading workspace...</p>
      </div>
    );
  }

  if (error || !lesson) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-full text-destructive">
        <p>Failed to load lesson data.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      {/* Header */}
      <header className="flex-shrink-0 border-b bg-card px-6 py-4 flex flex-col gap-2">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-card-foreground mb-1">{lesson.title}</h1>
            <a 
              href={lesson.youtubeUrl} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="text-sm text-primary hover:underline flex items-center gap-1 w-fit"
            >
              Watch Original Video
            </a>
          </div>
          <Badge variant={lesson.cached ? "secondary" : "default"}>
            {lesson.cached ? "Cached" : "Newly Processed"}
          </Badge>
        </div>
      </header>

      {/* Main Workspace */}
      <Tabs 
        value={activeTab} 
        onValueChange={setActiveTab} 
        className="flex flex-col flex-1 overflow-hidden"
      >
        <div className="border-b px-6 bg-card flex-shrink-0">
          <TabsList className="bg-transparent h-12 p-0 space-x-6 justify-start w-full overflow-x-auto">
            <TabsTrigger value="overview" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-12 flex items-center gap-2 font-medium">
              <LayoutDashboard className="w-4 h-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="topics" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-12 flex items-center gap-2 font-medium">
              <ListTree className="w-4 h-4" />
              Topics & Notes
            </TabsTrigger>
            <TabsTrigger value="chat" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-12 flex items-center gap-2 font-medium">
              <MessageSquareText className="w-4 h-4" />
              RAG Chat
            </TabsTrigger>
            <TabsTrigger value="quiz" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-12 flex items-center gap-2 font-medium">
              <Target className="w-4 h-4" />
              Quiz
            </TabsTrigger>
            <TabsTrigger value="graph" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-12 flex items-center gap-2 font-medium">
              <Network className="w-4 h-4" />
              Knowledge Graph
            </TabsTrigger>
            <TabsTrigger value="analytics" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-12 flex items-center gap-2 font-medium">
              <BarChart3 className="w-4 h-4" />
              Analytics
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="flex-1 overflow-hidden bg-background relative">
          <ScrollArea className="h-full">
            <div className="max-w-5xl mx-auto p-6 md:p-8">
              <TabsContent value="overview" className="mt-0 outline-none">
                <LessonOverview lesson={lesson} />
              </TabsContent>
              <TabsContent value="topics" className="mt-0 outline-none">
                <LessonTopics topics={lesson.topics} frames={lesson.frames ?? []} />
              </TabsContent>
              <TabsContent value="chat" className="mt-0 outline-none">
                <LessonChat lessonId={lesson.id} />
              </TabsContent>
              <TabsContent value="quiz" className="mt-0 outline-none">
                <LessonQuiz lessonId={lesson.id} />
              </TabsContent>
              <TabsContent value="graph" className="mt-0 outline-none h-[600px] border rounded-xl overflow-hidden bg-card">
                <LessonKnowledgeGraph graph={lesson.knowledgeGraph} />
              </TabsContent>
              <TabsContent value="analytics" className="mt-0 outline-none">
                <LessonAnalytics lessonId={lesson.id} />
              </TabsContent>
            </div>
          </ScrollArea>
        </div>
      </Tabs>
    </div>
  );
}
