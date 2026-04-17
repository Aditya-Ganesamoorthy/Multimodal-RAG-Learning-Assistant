import React from "react";
import { LessonSummary } from "@workspace/api-client-react";
import {
  BookOpen,
  Brain,
  History,
  Library,
  Plus,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

interface AppLayoutProps {
  children: React.ReactNode;
  lessons: LessonSummary[];
  selectedLessonId: string | null;
  onSelectLesson: (id: string | null) => void;
  isLoadingLessons: boolean;
}

export function AppLayout({
  children,
  lessons,
  selectedLessonId,
  onSelectLesson,
  isLoadingLessons,
}: AppLayoutProps) {
  return (
    <div className="flex h-screen w-full bg-background overflow-hidden text-foreground">
      {/* Sidebar */}
      <aside className="w-72 flex-shrink-0 border-r bg-sidebar flex flex-col hidden md:flex">
        <div className="p-4 flex items-center gap-3 font-semibold text-sidebar-foreground border-b">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-primary-foreground">
            <Brain className="w-5 h-5" />
          </div>
          <span>RAG Learning Agent-3</span>
        </div>

        <div className="p-4">
          <Button
            className="w-full justify-start gap-2"
            variant={selectedLessonId === null ? "secondary" : "default"}
            onClick={() => onSelectLesson(null)}
          >
            <Plus className="w-4 h-4" />
            New Workspace
          </Button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="px-4 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase flex items-center gap-2">
            <Library className="w-3 h-3" />
            <span>Cached Lessons</span>
          </div>

          <ScrollArea className="flex-1 px-2">
            <div className="space-y-1 pb-4">
              {isLoadingLessons ? (
                <div className="px-4 py-3 text-sm text-muted-foreground animate-pulse">
                  Loading...
                </div>
              ) : lessons.length === 0 ? (
                <div className="px-4 py-3 text-sm text-muted-foreground">
                  No lessons yet.
                </div>
              ) : (
                lessons.map((lesson) => (
                  <button
                    key={lesson.id}
                    onClick={() => onSelectLesson(lesson.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-md text-sm transition-colors flex flex-col gap-1 ${
                      selectedLessonId === lesson.id
                        ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                    }`}
                  >
                    <span className="line-clamp-1">{lesson.title}</span>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground font-normal">
                      <span>{lesson.topicCount} topics</span>
                      <span>•</span>
                      <span>
                        {new Date(lesson.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 bg-background">
        {children}
      </main>
    </div>
  );
}
