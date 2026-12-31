"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminSupabase } from "../src/lib/supabase";
import {
  MessageCircle,
  Send,
  RefreshCw,
  CheckCircle2,
  Clock3,
  UserRound,
} from "lucide-react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

type SupportStatus = "open" | "pending" | "resolved";

type SupportConversation = {
  id: string;
  type: "support";
  status: SupportStatus;
  requesterType: "customer" | "reseller";
  requesterName: string | null;
  requesterUid: string | null;
  subject: string | null;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string | null;
  lastMessage: {
    body: string;
    senderUserId: string;
    createdAt: string;
  } | null;
};

type SupportMessage = {
  id: string;
  senderUserId: string;
  body: string;
  createdAt: string;
};

type Props = {
  getAccessToken: () => Promise<string>;
};

function formatDate(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString();
}

function statusLabel(status: SupportStatus) {
  if (status === "pending") return "Awaiting customer";
  if (status === "resolved") return "Resolved";
  return "Open";
}

export default function AdminCustomerSupport({
  getAccessToken,
}: Props) {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [adminUserId, setAdminUserId] = useState("");
  const [messageBody, setMessageBody] = useState("");
  const [filter, setFilter] = useState<"all" | SupportStatus>("all");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;

    void adminSupabase.auth.getUser().then(({ data, error }) => {
      if (active && !error) {
        setAdminUserId(data.user?.id ?? "");
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const selectedConversation = useMemo(
    () => conversations.find((item) => item.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const filteredConversations = useMemo(
    () =>
      filter === "all"
        ? conversations
        : conversations.filter((item) => item.status === filter),
    [conversations, filter],
  );

  const request = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const token = await getAccessToken();

      const response = await fetch(`${API_URL}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          ...(init.headers || {}),
        },
        cache: "no-store",
      });

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          body && typeof body.message === "string"
            ? body.message
            : "The request could not be completed.";

        throw new Error(message);
      }

      return body;
    },
    [getAccessToken],
  );

  const loadConversations = useCallback(async () => {
    try {
      setError("");
      const result = await request("/messaging/admin");

      if (!Array.isArray(result)) {
        throw new Error("The support inbox returned an unexpected response.");
      }

      setConversations(result as SupportConversation[]);

      setSelectedId((current) => {
        if (current && result.some((item: SupportConversation) => item.id === current)) {
          return current;
        }

        return result[0]?.id ?? "";
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load support conversations.",
      );
    } finally {
      setLoading(false);
    }
  }, [request]);

  const loadMessages = useCallback(
    async (conversationId: string) => {
      if (!conversationId) {
        setMessages([]);
        return;
      }

      setMessagesLoading(true);

      try {
        const result = await request(
          `/messaging/${encodeURIComponent(conversationId)}/messages`,
        );

        if (!Array.isArray(result)) {
          throw new Error("The message history returned an unexpected response.");
        }

        setMessages(result as SupportMessage[]);

        await request(
          `/messaging/${encodeURIComponent(conversationId)}/read`,
          { method: "PATCH" },
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load messages.",
        );
      } finally {
        setMessagesLoading(false);
      }
    },
    [request],
  );

  useEffect(() => {
    void loadConversations();

    const interval = window.setInterval(() => {
      void loadConversations();
    }, 7000);

    return () => window.clearInterval(interval);
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }

    void loadMessages(selectedId);

    const interval = window.setInterval(() => {
      void loadMessages(selectedId);
    }, 5000);

    return () => window.clearInterval(interval);
  }, [selectedId, loadMessages]);

  async function sendReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const body = messageBody.trim();

    if (!selectedId || !body || sending) return;

    setSending(true);
    setError("");
    setSuccess("");

    try {
      await request(
        `/messaging/${encodeURIComponent(selectedId)}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ body }),
        },
      );

      setMessageBody("");
      await loadMessages(selectedId);
      await loadConversations();
      setSuccess("Reply sent successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send your reply.",
      );
    } finally {
      setSending(false);
    }
  }

  async function changeStatus(status: SupportStatus) {
    if (!selectedId || updatingStatus) return;

    setUpdatingStatus(true);
    setError("");
    setSuccess("");

    try {
      await request(
        `/messaging/admin/${encodeURIComponent(selectedId)}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
      );

      await loadConversations();
      setSuccess(`Conversation marked as ${statusLabel(status).toLowerCase()}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update conversation status.",
      );
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <section className="ml-support-page">
      <div className="ml-support-heading">
        <div>
          <span className="ml-section-eyebrow">CUSTOMER EXPERIENCE</span>
          <h1>Customer Support</h1>
          <p>Manage support conversations from customers and resellers.</p>
        </div>

        <button
          type="button"
          className="ml-support-refresh"
          onClick={() => void loadConversations()}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="ml-support-summary">
        <div>
          <span>Total conversations</span>
          <strong>{conversations.length}</strong>
        </div>
        <div>
          <span>Open</span>
          <strong>
            {conversations.filter((item) => item.status === "open").length}
          </strong>
        </div>
        <div>
          <span>Awaiting support</span>
          <strong>
            {conversations.filter((item) => item.status === "pending").length}
          </strong>
        </div>
        <div>
          <span>Resolved</span>
          <strong>
            {conversations.filter((item) => item.status === "resolved").length}
          </strong>
        </div>
      </div>

      {error && <div className="ml-support-error">{error}</div>}
      {success && <div className="ml-support-success">{success}</div>}

      <div className="ml-support-layout">
        <aside className="ml-support-list">
          <div className="ml-support-list-heading">
            <h2>Inbox</h2>
            <span>{filteredConversations.length}</span>
          </div>

          <div className="ml-support-filters">
            {(["all", "open", "pending", "resolved"] as const).map((item) => (
              <button
                type="button"
                key={item}
                className={filter === item ? "active" : ""}
                onClick={() => setFilter(item)}
              >
                {item === "all" ? "All" : statusLabel(item)}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="ml-support-empty">Loading conversations...</div>
          ) : filteredConversations.length === 0 ? (
            <div className="ml-support-empty">
              <MessageCircle size={25} />
              <strong>No conversations</strong>
              <span>Support requests will appear here.</span>
            </div>
          ) : (
            <div className="ml-support-conversation-list">
              {filteredConversations.map((conversation) => (
                <button
                  type="button"
                  key={conversation.id}
                  className={`ml-support-conversation ${
                    selectedId === conversation.id ? "active" : ""
                  }`}
                  onClick={() => {
                    setSelectedId(conversation.id);
                    setError("");
                    setSuccess("");
                  }}
                >
                  <div className="ml-support-conversation-top">
                    <strong>
                      {conversation.requesterName || "MercaLoop user"}
                    </strong>
                    <span className={`ml-support-status ${conversation.status}`}>
                      {statusLabel(conversation.status)}
                    </span>
                  </div>

                  <span className="ml-support-subject">
                    {conversation.subject || "Customer support"}
                  </span>

                  <span className="ml-support-preview">
                    {conversation.lastMessage?.body || "No messages yet"}
                  </span>

                  <span className="ml-support-meta">
                    {conversation.requesterType === "reseller" ? "Reseller" : "Customer"}
                    {conversation.requesterUid
                      ? ` - UID ${conversation.requesterUid}`
                      : ""}
                    {" | "}
                    {formatDate(
                      conversation.lastMessageAt || conversation.updatedAt,
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}
        </aside>

        <div className="ml-support-chat">
          {!selectedConversation ? (
            <div className="ml-support-empty ml-support-chat-empty">
              <MessageCircle size={32} />
              <strong>Select a conversation</strong>
              <span>Choose a support request from the inbox.</span>
            </div>
          ) : (
            <>
              <div className="ml-support-chat-header">
                <div>
                  <span className="ml-section-eyebrow">SUPPORT REQUEST</span>
                  <h2>{selectedConversation.subject || "Customer support"}</h2>
                  <p>
                    <UserRound size={14} />
                    {selectedConversation.requesterName || "MercaLoop user"}
                    {selectedConversation.requesterUid
                      ? ` - UID ${selectedConversation.requesterUid}`
                      : ""}
                    {" | "}
                    {selectedConversation.requesterType === "reseller"
                      ? "Reseller"
                      : "Customer"}
                  </p>
                </div>

                <div className="ml-support-status-actions">
                  {selectedConversation.status !== "resolved" ? (
                    <button
                      type="button"
                      onClick={() => void changeStatus("resolved")}
                      disabled={updatingStatus}
                    >
                      <CheckCircle2 size={15} />
                      Resolve
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void changeStatus("open")}
                      disabled={updatingStatus}
                    >
                      <Clock3 size={15} />
                      Reopen
                    </button>
                  )}
                </div>
              </div>

              <div className="ml-support-messages">
                {messagesLoading && messages.length === 0 ? (
                  <div className="ml-support-empty">Loading messages...</div>
                ) : messages.length === 0 ? (
                  <div className="ml-support-empty">
                    No messages have been sent yet.
                  </div>
                ) : (
                  messages.map((message) => (
                    <div
                      key={message.id}
                      className={`ml-support-message ${
                        Boolean(adminUserId) && message.senderUserId === adminUserId
                          ? "admin"
                          : "participant"
                      }`}
                    >
                      <div className="ml-support-message-bubble">
                        <p>{message.body}</p>
                        <time>{formatDate(message.createdAt)}</time>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {selectedConversation.status === "resolved" ? (
                <div className="ml-support-resolved-note">
                  This conversation is resolved. Reopen it to send another reply.
                </div>
              ) : (
                <form className="ml-support-composer" onSubmit={sendReply}>
                  <textarea
                    value={messageBody}
                    onChange={(event) => setMessageBody(event.target.value)}
                    placeholder="Write a reply to the customer or reseller..."
                    maxLength={5000}
                    rows={3}
                  />
                  <div>
                    <span>{messageBody.length}/5000</span>
                    <button
                      type="submit"
                      disabled={!messageBody.trim() || sending}
                    >
                      <Send size={15} />
                      {sending ? "Sending..." : "Send reply"}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}