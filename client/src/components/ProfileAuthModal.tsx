import { useState } from "react";
import { X, Shield, Sparkles } from "lucide-react";
import { DietType, UserProfile } from "../types";
import { fetchProfile, login, mintDemoToken, signup, updateProfile } from "../api";

interface ProfileAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string | null;
  user: UserProfile | null;
  onAuthSuccess: (token: string, user: UserProfile) => void;
  onProfileUpdated: (user: UserProfile) => void;
}

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGEN_OPTIONS = ["peanut", "tree_nut", "dairy", "gluten", "shellfish", "soy", "egg"];
const DIETS: Array<{ value: DietType; label: string }> = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-Veg" },
];

export function ProfileAuthModal({
  isOpen,
  onClose,
  token,
  user,
  onAuthSuccess,
  onProfileUpdated,
}: ProfileAuthModalProps) {
  const [tab, setTab] = useState<"demo" | "login" | "signup">(user ? "demo" : "demo");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState(user?.name || "");
  const [city, setCity] = useState(user?.city || "Bengaluru");
  const [address, setAddress] = useState(user?.address || "Indiranagar 100ft Rd");
  const [diet, setDiet] = useState<DietType>(user?.diet || "veg");
  const [allergens, setAllergens] = useState<string[]>(user?.allergens || []);
  const [budget, setBudget] = useState<number>(user?.budget || 500);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await updateProfile(token, { name, city, address, diet, allergens, budget });
      onProfileUpdated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { token: newToken } = await mintDemoToken({ diet, allergens, city, budget });
      const { user: profile } = await fetchProfile(newToken);
      onAuthSuccess(newToken, profile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start session");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await login({ email, password });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await signup({ email, password, name, city, address, diet, allergens, budget });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-orange-600" />
            <h2 className="font-bold text-slate-900">
              {user ? "Safety Profile & Preferences" : "Welcome to Twiggy Genie"}
            </h2>
          </div>
          {user && (
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto">
          {!user && (
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl mb-5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab("demo")}
                className={`py-2 rounded-lg transition ${tab === "demo" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
              >
                Quick Start
              </button>
              <button
                type="button"
                onClick={() => setTab("login")}
                className={`py-2 rounded-lg transition ${tab === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setTab("signup")}
                className={`py-2 rounded-lg transition ${tab === "signup" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
              >
                Sign Up
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          {!user && tab === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm transition disabled:opacity-50"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>
          ) : (
            <form
              onSubmit={user ? handleSaveProfile : tab === "signup" ? handleSignup : handleQuickDemo}
              className="space-y-4"
            >
              {!user && tab === "signup" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      placeholder="you@example.com"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      placeholder="Min 6 chars"
                    />
                  </div>
                </div>
              )}

              {(user || tab === "signup") && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Delivery Address</label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target Budget (₹)</label>
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Dietary Preference (Hard Guardrail)</label>
                <div className="grid grid-cols-4 gap-2">
                  {DIETS.map((d) => (
                    <button
                      type="button"
                      key={d.value}
                      onClick={() => setDiet(d.value)}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition ${
                        diet === d.value
                          ? "bg-orange-50 border-orange-500 text-orange-700"
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Allergens to Block (Zero Tolerance)</label>
                <div className="flex flex-wrap gap-2">
                  {ALLERGEN_OPTIONS.map((a) => {
                    const active = allergens.includes(a);
                    return (
                      <button
                        type="button"
                        key={a}
                        onClick={() => toggleAllergen(a)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                          active
                            ? "bg-red-50 border-red-400 text-red-700"
                            : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {active ? `✕ ${a}` : a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {loading
                  ? "Saving..."
                  : user
                    ? "Save Safety Profile"
                    : tab === "signup"
                      ? "Create Account & Start"
                      : "Start Instant Genie Session"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
