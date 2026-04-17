import React, { useState, useRef, useEffect } from "react";
import { LessonSummary } from "@workspace/api-client-react";
import {
  Brain,
  Library,
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  Check,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface AppLayoutProps {
  children: React.ReactNode;
  lessons: LessonSummary[];
  selectedLessonId: string | null;
  onSelectLesson: (id: string | null) => void;
  isLoadingLessons: boolean;
  onDeleteLesson: (id: string) => void;
  onRenameLesson: (id: string, newTitle: string) => void;
}

function LessonItem({
  lesson,
  isSelected,
  onSelect,
  onDelete,
  onRename,
}: {
  lesson: LessonSummary;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onRename: (newTitle: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(lesson.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      setEditValue(lesson.title);
      setTimeout(() => inputRef.current?.select(), 0);
    }
  }, [isEditing, lesson.title]);

  const commitRename = () => {
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== lesson.title) {
      onRename(trimmed);
    }
    setIsEditing(false);
  };

  const cancelRename = () => {
    setEditValue(lesson.title);
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div className="px-3 py-2 rounded-md bg-sidebar-accent/60 flex flex-col gap-2">
        <Input
          ref={inputRef}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitRename();
            if (e.key === "Escape") cancelRename();
          }}
          className="h-7 text-sm px-2"
        />
        <div className="flex gap-1.5">
          <Button size="sm" className="h-6 px-2 text-xs flex-1" onClick={commitRename}>
            <Check className="w-3 h-3 mr-1" /> Save
          </Button>
          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs flex-1" onClick={cancelRename}>
            <X className="w-3 h-3 mr-1" /> Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group w-full text-left px-3 py-2.5 rounded-md text-sm transition-colors flex items-start gap-1 ${
        isSelected
          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
          : "text-sidebar-foreground hover:bg-sidebar-accent/50"
      }`}
    >
      <button className="flex-1 min-w-0 text-left" onClick={onSelect}>
        <span className="line-clamp-1 block">{lesson.title}</span>
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-normal mt-0.5">
          <span>{lesson.topicCount} topics</span>
          <span>•</span>
          <span>{new Date(lesson.createdAt).toLocaleDateString()}</span>
        </div>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="shrink-0 mt-0.5 p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-muted/60 transition-opacity"
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" className="w-40">
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              setIsEditing(true);
            }}
            className="gap-2 cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="gap-2 cursor-pointer text-destructive focus:text-destructive"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function AppLayout({
  children,
  lessons,
  selectedLessonId,
  onSelectLesson,
  isLoadingLessons,
  onDeleteLesson,
  onRenameLesson,
}: AppLayoutProps) {
  return (
    <div className="flex h-screen w-full bg-background overflow-hidden text-foreground">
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
                  <LessonItem
                    key={lesson.id}
                    lesson={lesson}
                    isSelected={selectedLessonId === lesson.id}
                    onSelect={() => onSelectLesson(lesson.id)}
                    onDelete={() => onDeleteLesson(lesson.id)}
                    onRename={(newTitle) => onRenameLesson(lesson.id, newTitle)}
                  />
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 bg-background">
        {children}
      </main>
    </div>
  );
}
