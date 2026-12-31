"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../src/lib/supabase";
import { MessageCircle, Headset, ShoppingBag, Send, Plus, RefreshCw } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type Tab = "support" | "product_chat";
type Conversation = {
  id: string;
  type: Tab;
  status: "open" | "pending" | "resolved";
  subject: string | null;
  lastMessageAt?: string | null;
  unreadCount?: number;
};
type Message = {
  id: string;
  senderUserId: string;
  body: string;
  createdAt: string;
};

function dateLabel(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

export default function DashboardMessaging({ initialTab }: { initialTab: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [userId, setUserId] = useState("");
  const [subject, setSubject] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const api = useCallback(async (path: string, options: RequestInit = {}) => {
    if (!API_URL) throw new Error("API address is not configured.");
    const { data, error: authError } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (authError || !token) throw new Error("Your session has expired. Please log in again.");

    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
      cache: "no-store",
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const message = Array.isArray(result?.message) ? result.message.join(", ") : result?.message;
      throw new Error(message || `Request failed (${response.status}).`);
    }
    return result;
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const result = await api("/messaging/mine");
      const rows = Array.isArray(result) ? result as Conversation[] : [];
      setConversations(rows);
      setSelectedId((current) =>
        current && rows.some((item) => item.id === current)
          ? current
          : rows.find((item) => item.type === tab)?.id ?? ""
      );
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load conversations.");
    } finally {
      setLoading(false);
    }
  }, [api, tab]);

  const loadMessages = useCallback(async (id: string) => {
    if (!id) {
      setMessages([]);
      return;
    }
    try {
      const result = await api(`/messaging/${id}/messages`);
      setMessages(Array.isArray(result) ? result as Message[] : []);
      await api(`/messaging/${id}/read`, { method: "PATCH" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load messages.");
    }
  }, [api]);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setUserId(data.user?.id ?? "");
    });
    void loadConversations();
    const timer = window.setInterval(() => void loadConversations(), 7000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void loadMessages(selectedId);
    const timer = window.setInterval(() => void loadMessages(selectedId), 5000);
    return () => window.clearInterval(timer);
  }, [selectedId, loadMessages]);

  const visible = useMemo(
    () => conversations.filter((item) => item.type === tab),
    [conversations, tab]
  );
  const selected = conversations.find((item) => item.id === selectedId);

  function switchTab(next: Tab) {
    setTab(next);
    setSelectedId(conversations.find((item) => item.type === next)?.id ?? "");
    setError("");
    setNotice("");
  }

  async function createSupport() {
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const result = await api("/messaging/support", {
        method: "POST",
        body: JSON.stringify({ subject: subject.trim() || "Customer support" }),
      });
      setSubject("");
      await loadConversations();
      if (result?.id) setSelectedId(result.id);
      setTab("support");
      setNotice("Your support request has been created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create support request.");
    } finally {
      setCreating(false);
    }
  }

  async function sendMessage() {
    const body = draft.trim();
    if (!body || !selectedId || sending) return;
    setSending(true);
    setError("");
    try {
      await api(`/messaging/${selectedId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      setDraft("");
      await loadMessages(selectedId);
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send message.");
    } finally {
      setSending(false);
    }
  }

  const statusLabel = (status: Conversation["status"]) =>
    status === "resolved" ? "Resolved" : status === "pending" ? "Awaiting support" : "Open";

  return (
    <section className="ml-dashboard-panel ml-dm-panel">
      <div className="ml-panel-heading">
        <div>
          <span className="ml-section-eyebrow">CUSTOMER EXPERIENCE</span>
          <h2>Messages &amp; support</h2>
          <p className="ml-deposit-muted">Contact MercaLoop support or discuss products with resellers.</p>
        </div>
        <span className="ml-panel-icon"><MessageCircle /></span>
      </div>

      <div className="ml-dm-tabs">
        <button type="button" className={tab === "support" ? "active" : ""} onClick={() => switchTab("support")}><Headset size={17} /> Customer Support</button>
        <button type="button" className={tab === "product_chat" ? "active" : ""} onClick={() => switchTab("product_chat")}><ShoppingBag size={17} /> Product Chats</button>
      </div>

      {tab === "support" && (
        <div className="ml-dm-new-support">
          <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} placeholder="What do you need help with?" />
          <button type="button" disabled={creating} onClick={createSupport}><Plus size={17} /> {creating ? "Creating..." : "New support request"}</button>
        </div>
      )}

      {error && <p className="ml-dm-error" role="alert">{error}</p>}
      {notice && <p className="ml-dm-notice" role="status">{notice}</p>}

      <div className="ml-dm-layout">
        <aside className="ml-dm-list">
          <div className="ml-dm-list-heading">
            <strong>{tab === "support" ? "Support requests" : "Product conversations"}</strong>
            <button type="button" aria-label="Refresh conversations" onClick={() => void loadConversations()}><RefreshCw size={16} /></button>
          </div>
          {loading ? <p className="ml-dm-empty">Loading conversations...</p> :
            visible.length === 0 ? (
              <p className="ml-dm-empty">{tab === "support" ? "No support requests yet. Create one above to contact our team." : "Product conversations started from shop and product pages will appear here."}</p>
            ) : visible.map((item) => (
              <button type="button" key={item.id} className={`ml-dm-conversation ${selectedId === item.id ? "active" : ""}`} onClick={() => setSelectedId(item.id)}>
                <strong>{item.subject || (tab === "support" ? "Customer support" : "Product discussion")}</strong>
                <span>{statusLabel(item.status)}{item.unreadCount ? ` · ${item.unreadCount} unread` : ""}</span>
                <small>{dateLabel(item.lastMessageAt)}</small>
              </button>
            ))}
        </aside>

        <div className="ml-dm-chat">
          {selected ? (
            <>
              <div className="ml-dm-chat-heading"><strong>{selected.subject || "Conversation"}</strong><span>{statusLabel(selected.status)}</span></div>
              <div className="ml-dm-messages">
                {messages.length === 0 ? <p className="ml-dm-empty">Send a message to start the conversation.</p> :
                  messages.map((message) => {
                    const own = Boolean(userId) && message.senderUserId === userId;
                    return <div key={message.id} className={`ml-dm-message ${own ? "own" : "other"}`}><p>{message.body}</p><time>{dateLabel(message.createdAt)}</time></div>;
                  })}
              </div>
              {selected.status === "resolved" ? (
                <p className="ml-dm-resolved">This conversation is resolved. Create a new support request if you need further assistance.</p>
              ) : (
                <form className="ml-dm-composer" onSubmit={(event) => { event.preventDefault(); void sendMessage(); }}>
                  <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write your message..." maxLength={5000} rows={2} />
                  <button type="submit" disabled={sending || !draft.trim()}><Send size={17} /> {sending ? "Sending..." : "Send"}</button>
                </form>
              )}
            </>
          ) : (
            <div className="ml-dm-no-selection"><MessageCircle size={30} /><strong>Select a conversation</strong><span>Choose a conversation to read and send messages.</span></div>
          )}
        </div>
      </div>
    </section>
  );
}