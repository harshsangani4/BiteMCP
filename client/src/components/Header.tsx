import { Sparkles, User, LogOut, ShieldCheck } from "lucide-react";
import { UserProfile } from "../types";

interface HeaderProps {
  user: UserProfile | null;
  onOpenProfile: () => void;
  onLogout: () => void;
}

const DIET_LABELS: Record<string, string> = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-Veg",
};

export function Header({ user, onOpenProfile, onLogout }: HeaderProps) {
  return (
    <header className="h-16 border-b border-slate-200 bg-white px-4 lg:px-6 flex items-center justify-between shrink-0 shadow-sm z-10">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-sm">
          <Sparkles className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-slate-900 leading-tight flex items-center gap-2">
            Twiggy Genie
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
              MCP Powered
            </span>
          </h1>
          <p className="text-xs text-slate-500">AI Food Ordering with Code-Level Safety Guardrails</p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {user ? (
          <>
            <button
              onClick={onOpenProfile}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 transition text-xs text-slate-800 border border-slate-200"
              title="Click to edit profile, diet, allergens, or budget"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-semibold">{user.city}</span>
              <span className="text-slate-400">•</span>
              <span className="font-medium text-orange-700">{DIET_LABELS[user.diet] || user.diet}</span>
              <span className="text-slate-400">•</span>
              <span>₹{user.budget}</span>
              {user.allergens.length > 0 && (
                <>
                  <span className="text-slate-400 hidden sm:inline">•</span>
                  <span className="hidden sm:inline text-amber-700 font-medium">
                    No: {user.allergens.join(", ")}
                  </span>
                </>
              )}
            </button>
            <button
              onClick={onLogout}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </>
        ) : (
          <button
            onClick={onOpenProfile}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-medium transition shadow-sm"
          >
            <User className="w-4 h-4" />
            Sign In / Start
          </button>
        )}
      </div>
    </header>
  );
}
