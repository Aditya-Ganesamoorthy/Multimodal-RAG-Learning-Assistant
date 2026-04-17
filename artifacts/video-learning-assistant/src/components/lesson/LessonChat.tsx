import React, { useState, useRef, useEffect } from "react";
import { useChatWithLesson } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, User, Bot, Loader2, Link2 } from "lucide-react";
import { ChatResponse } from "@workspace/api-client-react";

type Message = {
  role: "user" | "assistant";
  content: string;
  citations?: ChatResponse["citations"];
};

function renderMarkdown(text: string): React.ReactNode[] {
  const lines = text.split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("### ")) {
      nodes.push(<h3 key={i} className="font-semibold text-sm mt-3 mb-1 text-foreground">{inlineFormat(line.slice(4))}</h3>);
    } else if (line.startsWith("## ")) {
      nodes.push(<h2 key={i} className="font-bold text-sm mt-3 mb-1 text-foreground">{inlineFormat(line.slice(3))}</h2>);
    } else if (line.startsWith("**") && line.endsWith("**") && line.length > 4) {
      nodes.push(<p key={i} className="font-semibold text-sm">{inlineFormat(line)}</p>);
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      nodes.push(
        <li key={i} className="text-sm leading-relaxed ml-3 list-disc list-inside">
          {inlineFormat(line.slice(2))}
        </li>
      );
    } else if (/^\d+\. /.test(line)) {
      const content = line.replace(/^\d+\. /, "");
      nodes.push(
        <li key={i} className="text-sm leading-relaxed ml-3 list-decimal list-inside">
          {inlineFormat(content)}
        </li>
      );
    } else if (line.trim() === "") {
      nodes.push(<div key={i} className="h-2" />);
    } else {
      nodes.push(<p key={i} className="text-sm leading-relaxed">{inlineFormat(line)}</p>);
    }
    i++;
  }
  return nodes;
}

function inlineFormat(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={i} className="bg-black/10 dark:bg-white/10 px-1 rounded text-xs font-mono">{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

export function LessonChat({ lessonId }: { lessonId: string }) {
  const [messages, setMessages] = useState<Message[]>([{
    role: "assistant",
    content: "Hi! I'm your AI tutor for this video. Ask me anything about the content, and I'll answer using direct citations from the transcript."
  }]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const chatMutation = useChatWithLesson();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || chatMutation.isPending) return;

    const userMessage = input.trim();
    setMessages(prev => [...prev, { role: "user", content: userMessage }]);
    setInput("");

    chatMutation.mutate(
      { lessonId, data: { question: userMessage } },
      {
        onSuccess: (res) => {
          setMessages(prev => [...prev, { 
            role: "assistant", 
            content: res.answer,
            citations: res.citations
          }]);
        },
        onError: () => {
          setMessages(prev => [...prev, { 
            role: "assistant", 
            content: "Sorry, I encountered an error answering that. Please try again." 
          }]);
        }
      }
    );
  };

  return (
    <div className="flex flex-col h-[700px] max-h-[80vh] border rounded-xl bg-card shadow-sm overflow-hidden">
      <ScrollArea className="flex-1 p-4" ref={scrollRef}>
        <div className="space-y-6 pb-4">
          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-4 max-w-[85%] ${msg.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto"}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
              }`}>
                {msg.role === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
              <div className={`flex flex-col gap-2 ${msg.role === "user" ? "items-end" : "items-start"}`}>
                <div className={`p-3 rounded-2xl text-sm leading-relaxed ${
                  msg.role === "user" 
                    ? "bg-primary text-primary-foreground rounded-tr-sm" 
                    : "bg-muted/50 text-foreground rounded-tl-sm border"
                }`}>
                  {msg.role === "assistant"
                    ? <div className="space-y-0.5">{renderMarkdown(msg.content)}</div>
                    : msg.content
                  }
                </div>
                
                {msg.citations && msg.citations.length > 0 && (
                  <div className="flex flex-col gap-2 w-full mt-1">
                    {msg.citations.map((cite, j) => (
                      <div key={j} className="text-xs bg-muted/30 border p-2 rounded-lg text-muted-foreground flex gap-2 items-start">
                        <Link2 className="w-3 h-3 mt-0.5 shrink-0" />
                        <div>
                          <span className="font-semibold text-foreground">{cite.topicTitle}: </span>
                          <span className="italic">"{cite.excerpt}"</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {chatMutation.isPending && (
            <div className="flex gap-4 max-w-[85%] mr-auto">
              <div className="w-8 h-8 rounded-full bg-muted text-foreground flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="p-4 rounded-2xl bg-muted/50 rounded-tl-sm border flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Thinking...</span>
              </div>
            </div>
          )}
        </div>
      </ScrollArea>
      
      <div className="p-4 bg-card border-t shrink-0">
        <form onSubmit={handleSubmit} className="flex gap-3">
          <Input 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about the video content..."
            disabled={chatMutation.isPending}
            className="flex-1 bg-background"
          />
          <Button type="submit" disabled={!input.trim() || chatMutation.isPending} className="shrink-0 w-12 h-10 p-0">
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
