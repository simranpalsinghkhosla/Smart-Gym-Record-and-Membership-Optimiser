"use client";

import { useState, useRef, useEffect } from "react";
import { 
  Send, 
  Bot, 
  User, 
  Terminal, 
  ChevronRight, 
  Sparkles,
  TrendingUp,
  CreditCard,
  AlertOctagon,
  CalendarDays,
  Play
} from "lucide-react";
import { assistantService } from "@/lib/api";

export default function AssistantPage() {
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState<any[]>([
    {
      role: "assistant",
      content: "Hello! I am the SmartGym AI multi-agent director. Ask me about membership expiries, revenue breakdowns, churn risks, or request checking-in users."
    }
  ]);
  const [agentLogs, setAgentLogs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const quickPrompts = [
    { text: "Who has pending payments?", icon: CreditCard, color: "text-amber-500 bg-amber-500/10" },
    { text: "Which members may churn?", icon: AlertOctagon, color: "text-rose-500 bg-rose-500/10" },
    { text: "What is today's revenue?", icon: TrendingUp, color: "text-emerald-500 bg-emerald-500/10" },
    { text: "How many memberships expire this week?", icon: CalendarDays, color: "text-blue-500 bg-blue-500/10" }
  ];

  const handleSend = async (textToSend: string) => {
    if (!textToSend.trim() || loading) return;
    
    // Add user message
    const userMsg = { role: "user", content: textToSend };
    setMessages(prev => [...prev, userMsg]);
    setQuery("");
    setLoading(true);

    try {
      const res = await assistantService.ask(textToSend);
      
      // Update messages & agent logs
      setMessages(prev => [...prev, { role: "assistant", content: res.response }]);
      if (res.agent_logs && res.agent_logs.length > 0) {
        setAgentLogs(prev => [...prev, ...res.agent_logs]);
      }
    } catch {
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "Sorry, I encountered an issue coordinating the agent team. Verify backend connection settings." 
      }]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  return (
    <div className="flex-1 flex flex-col md:flex-row h-screen bg-slate-950 overflow-hidden">
      {/* Left Chat Console */}
      <div className="flex-1 flex flex-col h-full border-r border-slate-900">
        {/* Header */}
        <div className="p-6 border-b border-slate-900 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600/10 border border-blue-500/30 p-2.5 rounded-xl text-blue-500 shadow-inner">
              <Sparkles size={18} className="animate-spin duration-1000" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">AI Business Advisor</h2>
              <p className="text-[11px] text-slate-500">Google ADK Multi-Agent Orchestrator Pipeline</p>
            </div>
          </div>
        </div>

        {/* Chat History Panel */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.map((msg, idx) => (
            <div 
              key={idx} 
              className={`flex items-start gap-4 max-w-3xl ${msg.role === "user" ? "ml-auto flex-row-reverse" : ""}`}
            >
              <div className={`p-2.5 rounded-xl border ${
                msg.role === "user" 
                  ? "bg-blue-600 border-blue-500 text-white" 
                  : "bg-slate-900 border-slate-800 text-slate-200"
              }`}>
                {msg.role === "user" ? <User size={16} /> : <Bot size={16} />}
              </div>
              <div className={`p-4 rounded-2xl text-sm leading-relaxed border ${
                msg.role === "user" 
                  ? "bg-blue-600/10 border-blue-550/30 text-slate-100" 
                  : "bg-slate-900/50 border-slate-850 text-slate-300"
              }`}>
                {msg.content.split("\n").map((line: string, i: number) => (
                  <p key={i} className="mb-1">{line}</p>
                ))}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-start gap-4">
              <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-blue-500">
                <Bot size={16} className="animate-bounce" />
              </div>
              <div className="bg-slate-900/50 border border-slate-850 p-4 rounded-2xl flex items-center gap-2">
                <span className="h-2 w-2 bg-blue-500 rounded-full animate-bounce delay-75" />
                <span className="h-2 w-2 bg-blue-500 rounded-full animate-bounce delay-150" />
                <span className="h-2 w-2 bg-blue-500 rounded-full animate-bounce delay-220" />
              </div>
            </div>
          )}
          <div ref={scrollRef} />
        </div>

        {/* Quick Prompts & Inputs */}
        <div className="p-6 border-t border-slate-900 bg-slate-950/60 space-y-4">
          {/* Quick Prompts selectors */}
          {messages.length === 1 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {quickPrompts.map((p, idx) => {
                const Icon = p.icon;
                return (
                  <button
                    key={idx}
                    onClick={() => handleSend(p.text)}
                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-900 bg-slate-900/30 hover:bg-slate-900/70 hover:border-slate-800 text-left transition-all"
                  >
                    <div className={`p-2 rounded-lg ${p.color}`}>
                      <Icon size={14} />
                    </div>
                    <span className="text-xs font-semibold text-slate-350">{p.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Form input */}
          <form 
            onSubmit={(e) => { e.preventDefault(); handleSend(query); }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask a question (e.g. 'Predict churn for John Doe', 'Show footfall trend')..."
              className="flex-1 bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-650 focus:outline-none focus:border-blue-500 transition-colors"
            />
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white font-semibold flex items-center gap-2 transition-colors"
            >
              <Send size={15} />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
          </form>
        </div>
      </div>

      {/* Right Agent Trace Console */}
      <div className="w-full md:w-80 bg-slate-950/80 p-6 flex flex-col h-full overflow-hidden shrink-0">
        <div className="flex items-center gap-2 text-slate-300 font-bold text-xs uppercase tracking-wider mb-4 border-b border-slate-900 pb-3">
          <Terminal size={14} className="text-blue-500" />
          <span>Agent Execution Trace</span>
        </div>
        
        <div className="flex-1 overflow-y-auto space-y-3 font-mono text-[10px] text-slate-400 bg-slate-900/30 p-4 border border-slate-900 rounded-xl">
          {agentLogs.length > 0 ? (
            agentLogs.map((log, idx) => (
              <div key={idx} className="flex gap-2 items-start border-b border-slate-900/30 pb-2">
                <ChevronRight size={10} className="shrink-0 mt-0.5 text-blue-500" />
                <span className="leading-relaxed">{log}</span>
              </div>
            ))
          ) : (
            <div className="text-center text-slate-600 py-12 flex flex-col items-center gap-2">
              <Play size={16} className="text-slate-600 animate-pulse" />
              <span>Awaiting agent query routing signals...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
