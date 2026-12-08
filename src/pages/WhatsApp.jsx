import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/supabaseClient";
import GlassCard from "@/components/premium/GlassCard";
import EmptyState from "@/components/premium/EmptyState";
import Avatar from "@/components/premium/Avatar";
import VoiceCallSheet from "@/components/wa/VoiceCallSheet";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Check, CheckCheck, ChevronLeft, Clock, Inbox, MessageCircle, Mic, Phone, Search, Send, Smile, Trash2, Users, Video } from "lucide-react";
import moment from "moment";

const BATCH = 25;
const digits = (value) => (value || "").replace(/\D/g, "");
const QUICK_REPLIES = ["Thanks for your enquiry!", "Are you still interested?", "When can we call you?"];
const EMOJIS = ["😀", "😁", "😂", "🤣", "😊", "🙂", "😉", "😍", "😎", "🤝", "👍", "👏", "🙏", "💪", "🔥", "✅", "❌", "⭐", "🎉", "🚗", "💰", "📞", "📅", "⏰", "❤️", "💯", "👋", "🤔", "😢", "🙌"];

export default function WhatsApp() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("inbox");
  const [audience, setAudience] = useState("new");
  const [message, setMessage] = useState(
    "Hi there, this is Koos & Mike Cars. We received your enquiry — are you still looking for a vehicle? Reply here and a consultant will assist you.",
  );
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(null);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [activePhone, setActivePhone] = useState("");
  const [threadOpen, setThreadOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [reply, setReply] = useState("");
  const [replying, setReplying] = useState(false);
  const [notice, setNotice] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingMs, setRecordingMs] = useState(0);
  const [sendingAudio, setSendingAudio] = useState(false);
  const messagesRef = useRef(null);
  const threadRef = useRef(null);
  const inputRef = useRef(null);
  const searchRef = useRef(null);
  const focusPending = useRef(false);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);

  const { data: leads = [] } = useQuery({
    queryKey: ["leads", "whatsapp"],
    queryFn: () => api.entities.Lead.listAll("-created_date"),
  });

  const { data: messages = [] } = useQuery({
    queryKey: ["whatsapp-messages"],
    queryFn: () => api.entities.WhatsAppMessage.list("-created_at", 500),
    // Realtime pushes new messages instantly; the poll keeps the inbox fresh
    // if the socket drops (mobile browsers do this aggressively).
    refetchInterval: 15000,
  });

  useEffect(() => {
    const unsubscribe = api.entities.WhatsAppMessage.subscribe(() => qc.invalidateQueries(["whatsapp-messages"]));
    return unsubscribe;
  }, [qc]);

  const recipients = useMemo(
    () => leads.filter((lead) => digits(lead.phone) && (audience === "all" || lead.status === "New")),
    [leads, audience],
  );

  const conversations = useMemo(() => {
    const groups = new Map();
    for (const item of messages) {
      if (!groups.has(item.phone)) groups.set(item.phone, []);
      groups.get(item.phone).push(item);
    }
    return [...groups.entries()]
      .map(([phone, items]) => {
        const thread = [...items].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        const lead = leads.find((l) => digits(l.phone).slice(-9) === phone.slice(-9));
        return { phone, thread, lead, last: thread[thread.length - 1] };
      })
      .sort((a, b) => new Date(b.last.created_at) - new Date(a.last.created_at));
  }, [messages, leads]);

  const visibleConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      (c.lead?.lead_name || "").toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      (c.last.body || "").toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const active = conversations.find((c) => c.phone === activePhone) || conversations[0] || null;
  const threadLength = active?.thread?.length || 0;

  // WhatsApp only accepts free-form text within 24 hours of the customer's last
  // message; a reply after that goes out as the approved welcome template.
  const windowClosed = useMemo(() => {
    const lastIn = [...(active?.thread ?? [])].reverse().find((item) => item.direction === "in");
    return !lastIn || Date.now() - new Date(lastIn.created_at).getTime() > 24 * 60 * 60 * 1000;
  }, [active]);

  useEffect(() => { setNotice(""); }, [active?.phone]);

  useEffect(() => {
    if (messagesRef.current) messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
  }, [active?.phone, threadLength, threadOpen]);

  // Keep the chat sized to the visible area so the composer stays above the mobile keyboard
  useEffect(() => {
    const thread = threadRef.current;
    const vv = window.visualViewport;
    if (!threadOpen || !thread || !vv) return;
    const apply = () => {
      if (window.innerWidth > 900) {
        thread.style.height = "";
        thread.style.top = "";
        return;
      }
      thread.style.height = `${vv.height}px`;
      thread.style.top = `${vv.offsetTop}px`;
      const box = messagesRef.current;
      if (box) box.scrollTop = box.scrollHeight;
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      thread.style.height = "";
      thread.style.top = "";
    };
  }, [threadOpen, active?.phone]);

  // Focus the message box as the chat opens, like WhatsApp
  useEffect(() => {
    if (!threadOpen || !focusPending.current) return;
    focusPending.current = false;
    inputRef.current?.focus();
  }, [threadOpen, active?.phone]);

  const sendBroadcast = async () => {
    const text = message.trim();
    if (!text || !recipients.length) return;
    setError("");
    setSummary(null);
    setSending(true);
    setProgress({ done: 0, total: recipients.length });
    const totals = { sent: 0, failed: 0, errors: [] };
    try {
      for (let i = 0; i < recipients.length; i += BATCH) {
        const ids = recipients.slice(i, i + BATCH).map((lead) => lead.id);
        const { data } = await api.functions.invoke("whatsappSend", { lead_ids: ids, text });
        totals.sent += data.sent || 0;
        totals.failed += data.failed || 0;
        for (const result of data.results || []) {
          if (!result.ok && totals.errors.length < 5) totals.errors.push(`${result.phone}: ${result.error}`);
        }
        setProgress({ done: Math.min(i + BATCH, recipients.length), total: recipients.length });
      }
      setSummary(totals);
      qc.invalidateQueries(["whatsapp-messages"]);
    } catch (err) {
      setError(err.message || "Could not send WhatsApp messages");
    } finally {
      setSending(false);
    }
  };

  // Optimistic cache writes: the bubble shows up the moment you hit send,
  // then the server copy replaces it once the request settles.
  const pushOptimistic = (item) =>
    qc.setQueryData(["whatsapp-messages"], (old = []) => [...(old || []), item]);
  const dropOptimistic = (id) =>
    qc.setQueryData(["whatsapp-messages"], (old = []) => (old || []).filter((m) => m.id !== id));

  const sendReply = async () => {
    const text = reply.trim();
    if (!text || !active) return;
    const tempId = `tmp-${Date.now()}`;
    setError("");
    setNotice("");
    setReply("");
    setEmojiOpen(false);
    setReplying(true);
    pushOptimistic({
      id: tempId,
      phone: active.phone,
      lead_id: active.lead?.id ?? null,
      direction: "out",
      body: text,
      status: "sending",
      created_at: new Date().toISOString(),
    });
    try {
      const { data } = await api.functions.invoke("whatsappSend", { to: active.phone, lead_id: active.lead?.id ?? null, text });
      const failed = (data?.results || []).find((result) => !result.ok);
      if (failed) throw new Error(failed.error || "Could not send the reply");
      // WhatsApp replaces free-form text with the approved template once the
      // 24-hour window is closed; say so instead of letting it look delivered.
      if ((data?.results || []).some((result) => result.mode === "template")) {
        setNotice("Your text wasn't delivered — WhatsApp only allows approved templates after 24 hours, so the welcome template was sent instead.");
      }
    } catch (err) {
      setError(err.message || "Could not send the reply");
    } finally {
      await qc.refetchQueries(["whatsapp-messages"]).catch(() => {});
      dropOptimistic(tempId);
      setReplying(false);
    }
  };

  const releaseStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice notes are not supported in this browser.");
      return;
    }
    setError("");
    setEmojiOpen(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = ["audio/mp4", "audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm"].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => releaseStream();
      recorder.start();
      recorderRef.current = recorder;
      setRecordingMs(0);
      setRecording(true);
    } catch {
      releaseStream();
      setError("Microphone access is needed to record a voice note.");
    }
  };

  const cancelRecording = () => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    releaseStream();
    setRecording(false);
    setRecordingMs(0);
  };

  const stopRecording = () =>
    new Promise((resolve) => {
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (!recorder) return resolve(null);
      const mime = recorder.mimeType || "audio/webm";
      recorder.onstop = () => {
        releaseStream();
        resolve(new Blob(chunksRef.current, { type: mime }));
      };
      recorder.stop();
    });

  const blobToBase64 = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

  const sendVoiceNote = async () => {
    if (!active) return;
    const seconds = Math.max(1, Math.round(recordingMs / 1000));
    const blob = await stopRecording();
    setRecording(false);
    setRecordingMs(0);
    if (!blob || !blob.size) return;
    const tempId = `tmp-${Date.now()}`;
    setError("");
    setSendingAudio(true);
    pushOptimistic({
      id: tempId,
      phone: active.phone,
      lead_id: active.lead?.id ?? null,
      direction: "out",
      body: `🎤 Voice message (${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")})`,
      status: "sending",
      created_at: new Date().toISOString(),
    });
    try {
      const audio_base64 = await blobToBase64(blob);
      const { data } = await api.functions.invoke("whatsappSend", {
        to: active.phone,
        lead_id: active.lead?.id ?? null,
        audio_base64,
        audio_mime: blob.type || "audio/webm",
        audio_seconds: seconds,
      });
      const failed = (data?.results || []).find((result) => !result.ok);
      if (failed) throw new Error(failed.error || "Could not send the voice note");
    } catch (err) {
      setError(err.message || "Could not send the voice note");
    } finally {
      await qc.refetchQueries(["whatsapp-messages"]).catch(() => {});
      dropOptimistic(tempId);
      setSendingAudio(false);
    }
  };

  const startVideoCall = () => {
    if (!active) return;
    const key = `km-video-${active.phone}`;
    let room = sessionStorage.getItem(key);
    if (!room) {
      room = `KoosMike-${active.phone.slice(-9)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(key, room);
    }
    window.open(`https://meet.jit.si/${room}`, "_blank", "noopener,noreferrer");
  };

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setRecordingMs((ms) => ms + 1000), 1000);
    return () => clearInterval(id);
  }, [recording]);

  return (
    <div className={`wa-page ${tab === "inbox" && conversations.length > 0 ? "wa-bleed" : ""} ${threadOpen ? "wa-thread-open" : ""}`}>
      {tab !== "inbox" && (
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <span className={`km-chip ${tab === "broadcast" ? "active" : ""}`} onClick={() => { setTab("broadcast"); setThreadOpen(false); }}>
            <Users style={{ width: 14, height: 14 }} /> Send to leads
          </span>
          <span className={`km-chip ${tab === "inbox" ? "active" : ""}`} onClick={() => { setTab("inbox"); setThreadOpen(false); }}>
            <Inbox style={{ width: 14, height: 14 }} /> Conversations
          </span>
        </div>
      )}

      {error && (
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "10px 14px", marginBottom: 14, borderRadius: 12, background: "#dc26261a", border: "1px solid #dc262655", color: "var(--ink)", fontSize: 12.5 }}>
          <AlertTriangle style={{ width: 15, height: 15, marginTop: 1, color: "#dc2626", flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {tab === "broadcast" ? (
        <GlassCard>
          <div style={{ display: "grid", gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, color: "var(--mut)", marginBottom: 6 }}>Send to</div>
              <Select value={audience} onValueChange={setAudience}>
                <SelectTrigger style={{ width: "100%", maxWidth: 260, background: "var(--glass)", border: "1px solid var(--glass-border)", borderRadius: 30, height: 40 }}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">New leads only</SelectItem>
                  <SelectItem value="all">All leads with a phone number</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <div style={{ fontSize: 12, color: "var(--mut)", marginBottom: 6 }}>Message</div>
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                style={{ background: "var(--glass)", border: "1px solid var(--glass-border)", borderRadius: 12, color: "var(--ink)" }}
              />
            </div>

            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <button className="km-btn-primary" onClick={sendBroadcast} disabled={sending || !recipients.length || !message.trim()}>
                <Send style={{ width: 16, height: 16 }} /> {sending ? "Sending…" : `Send to ${recipients.length} lead${recipients.length === 1 ? "" : "s"}`}
              </button>
              <span style={{ fontSize: 11.5, color: "var(--mut)" }}>
                Leads who have not messaged us in the last 24 hours receive your approved message template.
              </span>
            </div>

            {progress && sending && (
              <div style={{ fontSize: 12, color: "var(--mut)" }}>Sending {progress.done} of {progress.total}…</div>
            )}

            {summary && (
              <div style={{ display: "grid", gap: 4, fontSize: 12.5 }}>
                <div style={{ color: "var(--ink)" }}>Sent {summary.sent} · Failed {summary.failed}</div>
                {summary.errors.map((line) => (
                  <div key={line} style={{ color: "#dc2626" }}>{line}</div>
                ))}
              </div>
            )}
          </div>
        </GlassCard>
      ) : conversations.length === 0 ? (
        <EmptyState icon={<MessageCircle style={{ width: 20, height: 20 }} />} message="No WhatsApp conversations yet. Messages you send and replies from leads appear here." />
      ) : (
        <div className="wa-inbox">
          <div className="wa-list">
            <div className="wa-list-head">
              <div className="wa-head-top">
                <div className="wa-head-actions">
                  <button type="button" className="wa-glass-btn active" title="Conversations" aria-label="Conversations">
                    <Inbox />
                  </button>
                  <button type="button" className="wa-glass-btn wa-glass-green" title="Send to leads" aria-label="Send to leads" onClick={() => { setTab("broadcast"); setThreadOpen(false); }}>
                    <Users />
                  </button>
                </div>
              </div>
              <div className="wa-list-title">Chats <span>{conversations.length}</span></div>
            </div>
            <div className="wa-search" onClick={() => searchRef.current?.focus()}>
              <Search style={{ width: 14, height: 14 }} />
              <input
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations"
              />
            </div>
            <div className="wa-list-scroll">
              {visibleConversations.length === 0 ? (
                <div className="wa-empty">No conversations match “{search}”.</div>
              ) : visibleConversations.map((conversation) => (
                <button
                  key={conversation.phone}
                  type="button"
                  className={`wa-row ${active?.phone === conversation.phone ? "active" : ""}`}
                  onClick={() => { focusPending.current = true; setActivePhone(conversation.phone); setThreadOpen(true); }}
                >
                  <Avatar name={conversation.lead?.lead_name || conversation.phone} size={48} />
                  <div className="wa-row-body">
                    <div className="wa-row-top">
                      <span className="wa-row-name">{conversation.lead?.lead_name || `+${conversation.phone}`}</span>
                      <span className="wa-row-time">
                        {conversation.last.direction === "out" && conversation.last.status !== "failed" && (
                          conversation.last.status === "delivered" || conversation.last.status === "read"
                            ? <CheckCheck className={`wa-tick ${conversation.last.status === "read" ? "read" : ""}`} />
                            : <Check className="wa-tick" />
                        )}
                        {moment(conversation.last.created_at).format("HH:mm")}
                      </span>
                    </div>
                    <div className="wa-row-msg">
                      {conversation.last.direction === "out" ? "You: " : ""}{conversation.last.body}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {active && (
            <div ref={threadRef} className={`wa-thread ${threadOpen ? "wa-open" : ""}`}>
              <div className="wa-thread-head">
                <button type="button" className="wa-back" onClick={() => setThreadOpen(false)} aria-label="Back to conversations">
                  <ChevronLeft style={{ width: 22, height: 22 }} />
                </button>
                <Avatar name={active.lead?.lead_name || active.phone} size={36} />
                <div className="wa-thread-id">
                  <b>{active.lead?.lead_name || `+${active.phone}`}</b>
                  <span>+{active.phone}</span>
                </div>
                <div className="wa-thread-actions">
                  <button type="button" className="wa-glass-btn" title="Voice call" aria-label="Voice call" onClick={() => setCallOpen(true)}>
                    <Phone />
                  </button>
                  <button type="button" className="wa-glass-btn" title="Video call" aria-label="Video call" onClick={startVideoCall}>
                    <Video />
                  </button>
                </div>
              </div>

              <div className="wa-messages" ref={messagesRef}>
                {active.thread.map((item, index) => {
                  const day = moment(item.created_at).format("DD MMM YYYY");
                  const prevDay = index > 0 ? moment(active.thread[index - 1].created_at).format("DD MMM YYYY") : null;
                  const bubble = (
                    <div className={`wa-bubble ${item.direction === "out" ? "out" : "in"}`}>
                      {item.body}
                      <span className="wa-time">
                        {moment(item.created_at).format("HH:mm")}
                        {item.direction === "out" && item.status !== "failed" && (
                          item.status === "sending"
                            ? <Clock className="wa-tick" />
                            : item.status === "delivered" || item.status === "read"
                              ? <CheckCheck className={`wa-tick ${item.status === "read" ? "read" : ""}`} />
                              : <Check className="wa-tick" />
                        )}
                      </span>
                      {item.status === "failed" && item.error && (
                        <span className="wa-fail">{item.error}</span>
                      )}
                    </div>
                  );
                  return (
                    <Fragment key={item.id}>
                      {day !== prevDay && (
                        <div className="wa-day">
                          {moment(item.created_at).calendar(null, { sameDay: "[Today]", lastDay: "[Yesterday]", lastWeek: "dddd", sameElse: "DD MMM YYYY" })}
                        </div>
                      )}
                      {item.direction === "out" ? bubble : (
                        <div className="wa-line in">
                          <Avatar name={active.lead?.lead_name || active.phone} size={26} />
                          {bubble}
                        </div>
                      )}
                    </Fragment>
                  );
                })}
              </div>

              <div className="wa-quick">
                {QUICK_REPLIES.map((text) => (
                  <button key={text} type="button" className="wa-quick-chip" onClick={() => { setReply(text); inputRef.current?.focus(); }}>{text}</button>
                ))}
              </div>
              {windowClosed && (
                <div className="wa-window-note">
                  Outside WhatsApp's 24-hour window — your typed text can't be delivered. Sending uses the approved welcome template.
                </div>
              )}
              {notice && <div className="wa-window-note">{notice}</div>}
              <div className="wa-composer" onClick={(e) => { if (!e.target.closest("button")) inputRef.current?.focus(); }}>
                {emojiOpen && (
                  <div className="wa-emoji">
                    {EMOJIS.map((emoji) => (
                      <button key={emoji} type="button" onClick={() => { setReply((prev) => prev + emoji); inputRef.current?.focus(); }}>{emoji}</button>
                    ))}
                  </div>
                )}
                {recording ? (
                  <>
                    <div className="wa-recording">
                      <span className="wa-rec-dot" />
                      <span className="wa-rec-time">
                        {Math.floor(recordingMs / 60000)}:{String(Math.floor((recordingMs % 60000) / 1000)).padStart(2, "0")}
                      </span>
                    </div>
                    <button type="button" className="wa-emoji-btn" onClick={cancelRecording} aria-label="Cancel voice note">
                      <Trash2 style={{ width: 18, height: 18 }} />
                    </button>
                    <button type="button" className="wa-send" onClick={sendVoiceNote} disabled={sendingAudio} aria-label="Send voice note">
                      <Send style={{ width: 18, height: 18 }} />
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="wa-emoji-btn" onClick={() => setEmojiOpen((open) => !open)} aria-label="Emoji">
                      <Smile style={{ width: 20, height: 20 }} />
                    </button>
                    <textarea
                      ref={inputRef}
                      className="wa-input"
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
                      onFocus={() => { const box = messagesRef.current; if (box) box.scrollTop = box.scrollHeight; }}
                      rows={1}
                      enterKeyHint="send"
                      autoComplete="off"
                      disabled={sendingAudio}
                      placeholder="Message"
                    />
                    {reply.trim() ? (
                      <button
                        type="button"
                        className="wa-send"
                        onClick={sendReply}
                        disabled={replying}
                        aria-label={windowClosed ? "Send approved welcome template" : "Send message"}
                        title={windowClosed ? "Sends the approved welcome template" : "Send message"}
                      >
                        <Send style={{ width: 18, height: 18 }} />
                      </button>
                    ) : (
                      <button type="button" className="wa-send" onClick={startRecording} disabled={sendingAudio} aria-label="Record voice note">
                        <Mic style={{ width: 18, height: 18 }} />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {active && (
        <VoiceCallSheet open={callOpen} phone={active.phone} lead={active.lead} onClose={() => setCallOpen(false)} />
      )}
    </div>
  );
}
