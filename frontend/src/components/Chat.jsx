import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../AuthContext.jsx";

// A single chat thread for one ride + one channel ('parent_child' or
// 'parent_driver'). Polls like the rest of this MVP's real-time bits.
export default function Chat({ rideId, channel, title }) {
  const { session } = useAuth();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(false);
  const bottomRef = useRef(null);

  async function refresh() {
    try {
      const data = await api.getMessages(rideId, channel);
      setMessages(data);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    if (!open) return;
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, open]);

  async function send(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    setError(null);
    try {
      await api.sendMessage(rideId, channel, draft.trim());
      setDraft("");
      refresh();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!open) {
    return (
      <button className="chat-toggle" onClick={() => setOpen(true)}>
        💬 {title}
      </button>
    );
  }

  return (
    <div className="chat">
      <div className="chat-header">
        <span>💬 {title}</span>
        <button className="chat-close" onClick={() => setOpen(false)}>
          ✕
        </button>
      </div>

      <div className="chat-messages">
        {messages.length === 0 && <p className="muted">No messages yet.</p>}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`chat-bubble ${m.senderId === session.user.id ? "chat-mine" : "chat-theirs"}`}
          >
            {m.body}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {error && <div className="error">{error}</div>}

      <form className="chat-input-row" onSubmit={send}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message…"
        />
        <button type="submit">Send</button>
      </form>
    </div>
  );
}
