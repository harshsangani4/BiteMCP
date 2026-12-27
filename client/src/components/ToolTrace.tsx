import { useState } from "react";
import { ChevronDown, ChevronRight, Wrench, ShieldAlert, CheckCircle2, Loader2 } from "lucide-react";
import { ToolTraceItem } from "../types";

const GUARDRAIL_BADGE_LABELS: Record<string, { label: string; color: string }> = {
  ALLERGEN_VIOLATION: { label: "Allergen Blocked", color: "bg-red-100 text-red-800 border-red-300" },
  DIET_VIOLATION: { label: "Diet Guardrail", color: "bg-red-100 text-red-800 border-red-300" },
  RESTAURANT_CLOSED: { label: "Closed Blocked", color: "bg-amber-100 text-amber-800 border-amber-300" },
  HIGH_VALUE_CONFIRMATION_REQUIRED: { label: "High-Value Guard (>₹2,000)", color: "bg-amber-100 text-amber-800 border-amber-300" },
  PROMPT_INJECTION_REDACTED: { label: "Prompt Injection Neutralized", color: "bg-amber-100 text-amber-900 border-amber-400" },
};

export function ToolTrace({ traces }: { traces: ToolTraceItem[] }) {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  if (!traces || traces.length === 0) return null;

  const toggle = (id: string) =>
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="mb-2.5 space-y-1.5">
      {traces.map((t) => {
        const isOpen = !!openIds[t.id];
        const badge = t.guardrailCode ? GUARDRAIL_BADGE_LABELS[t.guardrailCode] : null;
        return (
          <div
            key={t.id}
            className={`rounded-xl border text-xs overflow-hidden ${
              t.guardrailTriggered
                ? "border-amber-300 bg-amber-50/70"
                : "border-slate-200 bg-slate-50"
            }`}
          >
            <button
              type="button"
              onClick={() => toggle(t.id)}
              className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-black/5 transition text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                {t.pending ? (
                  <Loader2 className="w-3.5 h-3.5 text-orange-500 animate-spin shrink-0" />
                ) : t.guardrailTriggered ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
                <Wrench className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="font-mono font-semibold text-slate-700 truncate">
                  {t.toolName}
                </span>
                {badge && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.color}`}>
                    🛡 {badge.label}
                  </span>
                )}
              </div>
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </button>
            {isOpen && (
              <div className="px-3 py-2 border-t border-slate-200/70 bg-white space-y-2 font-mono text-[11px] overflow-x-auto">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-sans font-semibold mb-0.5">
                    Arguments
                  </div>
                  <pre className="text-slate-700 whitespace-pre-wrap break-all">
                    {JSON.stringify(t.args, null, 2)}
                  </pre>
                </div>
                {t.result && (
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-sans font-semibold mb-0.5">
                      Result
                    </div>
                    <pre className="text-slate-700 whitespace-pre-wrap break-all max-h-56 overflow-y-auto">
                      {JSON.stringify(t.result, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
