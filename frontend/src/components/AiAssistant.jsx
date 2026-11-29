import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Bot, Loader2, Send, Sparkles, Trash2, X } from "lucide-react";
import { API_BASE, getToken } from "../lib/api";


const SUGGESTIONS = [
  "How much did I spend this month?",
  "What's my biggest expense category?",
  "How can I improve my savings rate?",
  "How do I export my expenses?",
];

const WELCOME = {
  role: "assistant",
  content:
    "Hi! I'm your AI Help assistant. Ask me about your spending, income and savings, or how to use the app.",
};

const getAuthHeaders = () => {
  const token =
    getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const AiAssistant = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const sendMessage = async (text) => {
    const question = text.trim();
    if (!question || loading) return;

    const next = [...messages, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setLoading(true);

    try {
      // The welcome message is UI-only, so it isn't sent to the server.
      const history = next.filter((m) => m !== WELCOME && !m.error);
      const res = await axios.post(
        `${API_BASE}/ai/chat`,
        { messages: history },
        { headers: getAuthHeaders() },
      );
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: res.data.reply },
      ]);
    } catch (err) {
      const message =
        err?.response?.status === 401
          ? "Your session has expired. Please log in again."
          : err?.response?.data?.message ||
            "Couldn't reach AI Help. Is the backend running?";
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: message, error: true },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const clearChat = () => setMessages([WELCOME]);

  return (
    <>
      {/* floating launcher */}
        {!open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open AI Help"
            className="fixed bottom-5 right-5 z-40 flex animate-[pop-in_180ms_ease-out] items-center gap-2 rounded-full bg-navy px-4 py-3 text-white shadow-[var(--shadow-pop)] ring-1 ring-white/10 transition hover:bg-navy-2 dark:bg-brand dark:text-[#04261b] dark:hover:brightness-110"
          >
            <Sparkles className="w-5 h-5" />
            <span className="font-medium hidden sm:inline">AI Help</span>
          </button>
        )}

      {/* chat panel */}
        {open && (
          <div
            role="dialog"
            aria-label="AI Help"
            className="fixed z-50 bottom-0 right-0 sm:bottom-5 sm:right-5 w-full sm:w-[380px] h-[85dvh] sm:h-[560px] flex flex-col bg-surface sm:rounded-2xl rounded-t-2xl shadow-[var(--shadow-dialog)] border border-line overflow-hidden animate-[pop-in_180ms_ease-out]"
          >
            {/* header */}
            <div className="flex items-center justify-between px-4 py-3 bg-navy text-white">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-white/20">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-semibold leading-tight">AI Help</p>
                  <p className="text-xs text-white/80 leading-tight">
                    Ask about your finances
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={clearChat}
                  aria-label="Clear chat"
                  title="Clear chat"
                  className="p-2 rounded-lg hover:bg-white/20"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  aria-label="Close AI Help"
                  className="p-2 rounded-lg hover:bg-white/20"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* messages */}
            <div
              ref={listRef}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-gray-50"
            >
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words ${
                      m.role === "user"
                        ? "bg-indigo-600 text-white rounded-br-sm"
                        : m.error
                          ? "bg-red-50 text-red-700 border border-red-200 rounded-bl-sm"
                          : "bg-white text-gray-800 border border-gray-200 rounded-bl-sm"
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm bg-white border border-gray-200 px-3.5 py-2.5 text-sm text-gray-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Thinking...
                  </div>
                </div>
              )}

              {messages.length === 1 && !loading && (
                <div className="pt-2 flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => sendMessage(s)}
                      className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-full px-3 py-1.5 hover:bg-indigo-100 text-left"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* input */}
            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 border-t border-gray-200 p-3 bg-white"
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                maxLength={4000}
                placeholder="Ask a question..."
                className="flex-1 resize-none max-h-28 rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send"
                className="p-2.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            <p className="text-[10px] text-gray-400 text-center pb-2 bg-white">
              AI answers can be wrong. Not financial advice.
            </p>
          </div>
        )}
    </>
  );
};

export default AiAssistant;
