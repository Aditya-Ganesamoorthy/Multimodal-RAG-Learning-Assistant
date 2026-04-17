import React, { useState, useRef, useEffect } from "react";
import { LessonSummary, useDeleteLesson, useRenameLesson } from "@workspace/api-client-react";
import {
  Brain,
  Library,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  MoreHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useQueryClient } from "@tanstack/react-query";

interface AppLayoutProps {
  children: React.ReactNode;
  lessons: LessonSummary[];
  selectedLessonId: string | null;
  onSelectLesson: (id: string | null) => void;
  isLoadingLessons: boolean;
}

function LessonItem({
  lesson,
  isSelected,
  onSelect,
  onDeleted,
  onRenamed,
}: {
  lesson: LessonSummary;
  isSelected: boolean;
  onSelect: () => void;
  onDeleted: () => void;
  onRenamed: (title: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(lesson.title);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const deleteMutation = useDeleteLesson({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/lessons"] });
        onDeleted();
      },
    },
  });

  const renameMutation = useRenameLesson({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/lessons"] });
        onRenamed(editTitle);
        setEditing(false);
      },
    },
  });

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  function startEdit() {
    setEditTitle(lesson.title);
    setEditing(true);
    setMenuOpen(false);
  }

  function confirmRename() {
    const trimmed = editTitle.trim();
    if (!trimmed || trimmed === lesson.title) {
      setEditing(false);
      return;
    }
    renameMutation.mutate({ lessonId: lesson.id, data: { title: trimmed } });
  }

  function cancelEdit() {
    setEditTitle(lesson.title);
    setEditing(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") confirmRename();
    if (e.key === "Escape") cancelEdit();
  }

  if (editing) {
    return (
      <div className="flex items-center gap-1 px-2 py-1.5 rounded-md bg-sidebar-accent/30">
        <Input
          ref={inputRef}
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          className="h-7 text-xs flex-1 px-2"
        />
        <button
          onClick={confirmRename}
          disabled={renameMutation.isPending}
          className="p-1 rounded hover:bg-sidebar-accent text-green-600"
          title="Save"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={cancelEdit}
          className="p-1 rounded hover:bg-sidebar-accent text-muted-foreground"
          title="Cancel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative group">
      <button
        onClick={onSelect}
        className={`w-full text-left px-3 py-2.5 rounded-md text-sm transition-colors flex flex-col gap-1 ${
          isSelected
            ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
            : "text-sidebar-foreground hover:bg-sidebar-accent/50"
        }`}
      >
        <span className="line-clamp-1 pr-6">{lesson.title}</span>
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-normal">
          <span>{lesson.topicCount} topics</span>
          <span>•</span>
          <span>{new Date(lesson.createdAt).toLocaleDateString()}</span>
        </div>
      </button>

      <div className="absolute right-2 top-2.5" ref={menuRef}>
        <button
          onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
          className={`p-1 rounded hover:bg-sidebar-accent transition-opacity ${
            menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          }`}
          title="Options"
        >
          <MoreHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-full mt-1 w-36 bg-popover border rounded-lg shadow-lg z-50 overflow-hidden text-xs">
            <button
              onClick={(e) => { e.stopPropagation(); startEdit(); }}
              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-muted transition-colors text-left"
            >
              <Pencil className="w-3.5 h-3.5" /> Rename
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                deleteMutation.mutate({ lessonId: lesson.id });
              }}
              disabled={deleteMutation.isPending}
              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-destructive/10 text-destructive transition-colors text-left"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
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
      <aside className="w-72 flex-shrink-0 border-r bg-sidebar flex flex-col hidden md:flex">
        <div className="p-4 flex items-center gap-3 font-semibold text-sidebar-foreground border-b">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-primary-foreground">
            <Brain className="w-5 h-5" />
          </div>
          <span>RAG Learning Agent</span>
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
            <div className="space-y-0.5 pb-4">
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
                    onDeleted={() => {
                      if (selectedLessonId === lesson.id) onSelectLesson(null);
                    }}
                    onRenamed={(_title) => {}}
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
