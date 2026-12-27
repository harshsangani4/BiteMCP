import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Send, Sparkles, Loader2 } from "lucide-react";
import { ChatMessage } from "../types";
import { ToolTrace } from "./ToolTrace";

interface ChatPanelProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  onSend: (text: string) => void;
  disabled: boolean;
  quickPrompts: string[];
}

export function ChatPanel({
  messages,
  isStreaming,
  onSend,
  disabled,
  quickPrompts,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming || disabled) return;
    setInput("");
    onSend(trimmed);
  };

  return (
    <section className="flex-1 flex flex-col min-w-0 bg-slate-50 h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto px-4 lg:px-8 py-6 space-y-5">
        {messages.length === 0 ? (
          <div className="max-w-xl mx-auto text-center pt-10">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-md">
              <Sparkles className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">
              What are you craving today?
            </h2>
            <p className="text-sm text-slate-500 mb-6">
              I search live menus, enforce your diet &amp; allergen guardrails in code, and always preview before placing an order.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {quickPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={disabled || isStreaming}
                  onClick={() => onSend(p)}
                  className="p-3 rounded-xl bg-white border border-slate-200 hover:border-orange-400 hover:bg-orange-50/40 text-xs text-slate-700 transition shadow-sm"
                >
                  “{p}”
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] lg:max-w-[78%] rounded-2xl px-4 py-3 shadow-sm ${
                  m.role === "user"
                    ? "bg-orange-600 text-white rounded-br-sm"
                    : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                }`}
              >
                {m.role === "assistant" && m.toolTraces && m.toolTraces.length > 0 && (
                  <ToolTrace traces={m.toolTraces} />
                )}
                <div className="text-sm leading-relaxed prose-chat">
                  {m.role === "assistant" ? (
                    m.content ? (
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-slate-400 text-xs">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Genie is working...
                      </span>
                    )
                  ) : (
                    m.content
                  )}
                </div>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-200 bg-white px-4 lg:px-8 py-3 shrink-0">
        {messages.length > 0 && quickPrompts.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-2 mb-1">
            {quickPrompts.slice(0, 3).map((q) => (
              <button
                key={q}
                type="button"
                disabled={disabled || isStreaming}
                onClick={() => onSend(q)}
                className="shrink-0 px-3 py-1 rounded-full bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-[11px] text-slate-600 border border-slate-200 transition"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={submit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={disabled || isStreaming}
            placeholder={
              disabled
                ? "Sign in to start ordering..."
                : "Ask Genie for spicy veg under ₹300, confirm order, or edit cart..."
            }
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={disabled || isStreaming || !input.trim()}
            className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-medium text-sm flex items-center gap-1.5 transition disabled:opacity-40"
          >
            {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send
          </button>
        </form>
      </div>
    </section>
  );
}
