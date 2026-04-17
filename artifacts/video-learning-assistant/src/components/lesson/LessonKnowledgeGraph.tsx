import React, { useEffect, useRef } from "react";
import { KnowledgeGraph } from "@workspace/api-client-react";

// Note: A real implementation would use something like vis.js, d3, or react-flow-renderer.
// For this frontend build without adding heavy D3 dependencies, we build a simplified 
// force-directed graph simulation in a canvas or render a stylized list if it's too complex.
// We'll create a nice visual list of relations as a fallback since canvas force graphs 
// are complex to implement raw.

export function LessonKnowledgeGraph({ graph }: { graph: KnowledgeGraph }) {
  if (!graph.nodes.length || !graph.edges.length) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground p-8 text-center">
        No knowledge graph available for this lesson.
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-slate-950 p-6">
      <div className="mb-6 shrink-0">
        <h2 className="text-xl font-bold text-white mb-2">Concept Network</h2>
        <p className="text-slate-400 text-sm">Semantic relationships extracted from the video.</p>
      </div>

      <div className="flex-1 overflow-auto pr-4 space-y-2">
        {graph.edges.map((edge, i) => (
          <div key={i} className="flex items-center gap-4 p-4 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors">
            <div className="flex-1 text-right font-medium text-slate-200">
              {edge.from}
            </div>
            <div className="shrink-0 flex flex-col items-center justify-center w-32 px-2 text-[10px] uppercase tracking-wider font-bold text-indigo-400">
              <span className="mb-1 text-center leading-tight">{edge.relation}</span>
              <div className="h-[2px] w-full bg-indigo-500/30 rounded-full relative">
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 border-t-2 border-r-2 border-indigo-500/50"></div>
              </div>
            </div>
            <div className="flex-1 text-left font-medium text-slate-200">
              {edge.to}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
