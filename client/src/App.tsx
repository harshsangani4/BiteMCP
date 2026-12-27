import { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { ProfileAuthModal } from "./components/ProfileAuthModal";
import { ChatPanel } from "./components/ChatPanel";
import { Sidebar } from "./components/Sidebar";
import { CartState, ChatMessage, OrderState, UserProfile } from "./types";
import { fetchCart, fetchOrders, fetchProfile, streamChat } from "./api";
import { fetchContextualSuggestions } from "./utils/contextSuggestions";

const STORAGE_TOKEN_KEY = "twiggy_genie_token";

const DEFAULT_PROMPTS = [
  "Order something spicy under ₹300 that arrives in 30 minutes",
  "Bhai spicy veg bhejo under 300",
  "Get me a light Jain lunch",
  "Show me top rated restaurants in my city",
];

export function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_TOKEN_KEY)
  );
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartState | null>(null);
  const [orders, setOrders] = useState<OrderState[]>([]);
  const [activeOrder, setActiveOrder] = useState<OrderState | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [quickPrompts, setQuickPrompts] = useState<string[]>(DEFAULT_PROMPTS);
  const [weatherSummary, setWeatherSummary] = useState<string>("");
  const [voiceOutEnabled, setVoiceOutEnabled] = useState<boolean>(false);

  // Fetch Open-Meteo weather + time-of-day contextual suggestions when user profile loads
  useEffect(() => {
    if (!user) return;
    fetchContextualSuggestions(user.city, user.lat, user.lng, user.budget).then(
      ({ weatherSummary: summary, prompts }) => {
        setWeatherSummary(summary);
        if (prompts.length > 0) setQuickPrompts(prompts);
      }
    );
  }, [user?.city, user?.lat, user?.lng, user?.budget]);

  const speakReply = (text: string) => {
    if (!voiceOutEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/[*#`_]/g, "").slice(0, 320);
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = "en-IN";
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis failures
    }
  };

  useEffect(() => {
    if (!token) {
      setModalOpen(true);
      return;
    }
    Promise.all([fetchProfile(token), fetchCart(token), fetchOrders(token)])
      .then(([prof, cartData, ordersData]) => {
        setUser(prof.user);
        setCart(cartData);
        setOrders(ordersData.orders);
        if (ordersData.orders.length > 0) {
          setActiveOrder(ordersData.orders[0]);
        }
      })
      .catch(() => {
        localStorage.removeItem(STORAGE_TOKEN_KEY);
        setToken(null);
        setUser(null);
        setModalOpen(true);
      });
  }, [token]);

  const handleAuthSuccess = (newToken: string, profile: UserProfile) => {
    localStorage.setItem(STORAGE_TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(profile);
    setMessages([]);
    setModalOpen(false);
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    setToken(null);
    setUser(null);
    setCart(null);
    setOrders([]);
    setActiveOrder(null);
    setMessages([]);
    setModalOpen(true);
  };

  const handleSend = async (text: string) => {
    if (!token || isStreaming) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    const assistantId = `a-${Date.now() + 1}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      toolTraces: [],
      streaming: true,
    };

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);

    let fullReplyText = "";

    await streamChat(token, text, history, {
      onToken: (chunk) => {
        fullReplyText += chunk;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: m.content + chunk } : m
          )
        );
      },
      onToolCall: (toolName, args) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  toolTraces: [
                    ...(m.toolTraces || []),
                    {
                      id: `t-${Date.now()}-${Math.random()}`,
                      toolName,
                      args,
                      pending: true,
                    },
                  ],
                }
              : m
          )
        );
      },
      onToolResult: (payload) => {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== assistantId) return m;
            const traces = [...(m.toolTraces || [])];
            const pendingIdx = traces.findIndex(
              (t) => t.toolName === payload.toolName && t.pending
            );
            if (pendingIdx >= 0) {
              traces[pendingIdx] = {
                ...traces[pendingIdx],
                pending: false,
                result: payload.result,
                isError: payload.isError,
                guardrailTriggered: payload.guardrailTriggered,
                guardrailCode: payload.guardrailCode,
                injectionDetected: payload.injectionDetected,
              };
            }
            return { ...m, toolTraces: traces };
          })
        );
      },
      onCartUpdate: (updatedCart) => setCart(updatedCart),
      onOrderUpdate: (updatedOrder) => {
        setActiveOrder(updatedOrder);
        setOrders((prev) => {
          const exists = prev.some((o) => o.order_id === updatedOrder.order_id);
          return exists
            ? prev.map((o) => (o.order_id === updatedOrder.order_id ? updatedOrder : o))
            : [updatedOrder, ...prev];
        });
      },
      onDone: () => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, streaming: false } : m))
        );
        setIsStreaming(false);
        if (fullReplyText) speakReply(fullReplyText);
      },
      onError: (errMsg) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: `⚠️ Error: ${errMsg}`, streaming: false }
              : m
          )
        );
        setIsStreaming(false);
      },
    });
  };

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      <Header
        user={user}
        onOpenProfile={() => setModalOpen(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        <ChatPanel
          messages={messages}
          isStreaming={isStreaming}
          onSend={handleSend}
          disabled={!user}
          quickPrompts={quickPrompts}
          weatherSummary={weatherSummary}
          voiceOutEnabled={voiceOutEnabled}
          onToggleVoiceOut={() => setVoiceOutEnabled((v) => !v)}
        />
        <Sidebar
          token={token}
          cart={cart}
          orders={orders}
          activeOrder={activeOrder}
          onCartUpdated={setCart}
          onOrderUpdated={(order) => {
            setActiveOrder(order);
            setOrders((prev) =>
              prev.map((o) => (o.order_id === order.order_id ? order : o))
            );
          }}
        />
      </main>

      <ProfileAuthModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        token={token}
        user={user}
        onAuthSuccess={handleAuthSuccess}
        onProfileUpdated={setUser}
      />
    </div>
  );
}

export default App;
