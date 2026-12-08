import { useEffect, useState } from "react";
import { Loader2, MessageSquare, Send, Trash2 } from "lucide-react";
import GlassCard from "@/components/premium/GlassCard";
import { api } from "@/api/supabaseClient";

// Comments on one Auto Trader upload, so the team can talk about a vehicle's
// paperwork next to its files.
const when = (value) => {
  if (!value) return "";
  return new Date(value).toLocaleString("en-ZA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

const initialsOf = (name) => (name || "?")
  .split(" ")
  .filter(Boolean)
  .map((part) => part[0])
  .join("")
  .slice(0, 2)
  .toUpperCase();

export default function CommentSection({ uploadId }) {
  const [comments, setComments] = useState([]);
  const [user, setUser] = useState(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.auth.me().then(setUser).catch(() => {});
  }, []);

  // Each vehicle keeps its own thread, so switching cars reloads the list.
  useEffect(() => {
    let alive = true;
    setComments([]);
    setDraft("");
    setError("");
    setLoading(true);
    api.entities.AutoTraderComment.filter({ upload_id: uploadId }, "created_date")
      .then((rows) => { if (alive) setComments(rows); })
      .catch((err) => { if (alive) setError(err.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [uploadId]);

  const addComment = async () => {
    const body = draft.trim();
    if (!body || posting) return;
    setPosting(true);
    setError("");
    try {
      const saved = await api.entities.AutoTraderComment.create({
        upload_id: uploadId,
        body,
        author_id: user?.id || null,
        author_name: user?.full_name || user?.email || "Team member",
      });
      setComments((prev) => [...prev, saved]);
      setDraft("");
    } catch (err) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  };

  const removeComment = async (comment) => {
    if (!window.confirm("Delete this comment?")) return;
    setError("");
    try {
      await api.entities.AutoTraderComment.delete(comment.id);
      setComments((prev) => prev.filter((row) => row.id !== comment.id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <GlassCard>
      <div className="at-section-head">
        <span className="at-section-icon"><MessageSquare /></span>
        <div className="at-section-body">
          <div className="at-section-title">Comments</div>
          <div className="at-section-hint">Notes for this vehicle — visible to the whole team</div>
        </div>
        <span className="at-count">{comments.length}</span>
      </div>

      {loading ? (
        <div className="at-comments-empty">Loading comments…</div>
      ) : comments.length === 0 ? (
        <div className="at-comments-empty">No comments yet — add the first one below.</div>
      ) : (
        <div className="at-comments">
          {comments.map((comment) => (
            <div key={comment.id} className="at-comment">
              <span className="at-comment-avatar">{initialsOf(comment.author_name)}</span>
              <div className="at-comment-body">
                <div className="at-comment-head">
                  <b>{comment.author_name || "Team member"}</b>
                  <span>{when(comment.created_date)}</span>
                  {user && comment.author_id === user.id && (
                    <button
                      type="button"
                      className="at-comment-remove"
                      onClick={() => removeComment(comment)}
                      title="Delete comment"
                      aria-label="Delete comment"
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
                <p className="at-comment-text">{comment.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="at-comment-form">
        <textarea
          className="at-specs"
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) addComment();
          }}
          placeholder="Write a comment… (Ctrl+Enter to post)"
          aria-label="New comment"
        />
        <button type="button" className="km-btn-primary at-add" onClick={addComment} disabled={posting || !draft.trim()}>
          {posting ? <Loader2 className="at-spin" /> : <Send />} Comment
        </button>
      </div>
      {error && <div className="at-comments-error">{error}</div>}
    </GlassCard>
  );
}
