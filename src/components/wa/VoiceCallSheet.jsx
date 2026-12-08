import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/api/supabaseClient";
import Avatar from "@/components/premium/Avatar";
import { Info, Loader2, Mic, MicOff, Phone, PhoneOff, X } from "lucide-react";

// Business-initiated voice call over the WhatsApp Business Calling API.
// The browser holds the WebRTC audio; Meta answers our SDP offer through the
// "calls" webhook, which lands in whatsapp_calls and is polled back here.
const ICE = [{ urls: "stun:stun.l.google.com:19302" }];
const LIVE_PHASES = ["dialing", "ringing", "connected"];
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export default function VoiceCallSheet({ open, phone, lead, onClose }) {
  const [phase, setPhase] = useState("checking");
  const [note, setNote] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const pcRef = useRef(null);
  const streamRef = useRef(null);
  const audioRef = useRef(null);
  const callIdRef = useRef(null);
  const pollRef = useRef(null);

  const teardown = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (pcRef.current) {
      pcRef.current.ontrack = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    callIdRef.current = null;
  }, []);

  const finish = useCallback(
    (message) => {
      teardown();
      setPhase("ended");
      setNote(message);
    },
    [teardown],
  );

  // Check calling availability and the contact's permission before offering to dial.
  useEffect(() => {
    if (!open || !phone) return;
    let cancelled = false;
    setPhase("checking");
    setNote("");
    setSeconds(0);
    setMuted(false);
    // Reading the permission fails while calling is off, so try switching it on
    // with the messaging token and check again before giving up.
    const checkCalling = async () => {
      const { data } = await api.functions.invoke("whatsappCall", { action: "permissions", to: phone });
      if (data?.available) return data;
      const { data: enabled } = await api.functions.invoke("whatsappCall", { action: "enable" });
      if (!enabled?.ok) return { ...data, available: false, reason: enabled?.reason || data?.reason };
      const retry = await api.functions.invoke("whatsappCall", { action: "permissions", to: phone });
      return retry.data ?? data;
    };
    checkCalling()
      .then((data) => {
        if (cancelled) return;
        if (!data?.available) {
          setPhase("unavailable");
          setNote(data?.reason || "WhatsApp calling is not available for this number.");
          return;
        }
        if (data.can_start) {
          setPhase("ready");
          return;
        }
        setPhase("permission");
        setNote(
          data.permission === "pending"
            ? "A call request is waiting for this contact to approve."
            : "This contact has not allowed calls from us yet.",
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setPhase("unavailable");
        setNote(err.message || "Could not check WhatsApp calling.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, phone]);

  useEffect(() => {
    if (!open) teardown();
    return () => teardown();
  }, [open, teardown]);

  useEffect(() => {
    if (phase !== "connected") return;
    const id = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  // Escape closes the sheet, but never abandons an active call.
  useEffect(() => {
    if (!open) return;
    const onKey = (event) => {
      if (event.key === "Escape" && !LIVE_PHASES.includes(phase)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, phase, onClose]);

  const watchCall = (callId) => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const rows = await api.entities.WhatsAppCall.filter({ call_id: callId }, null, 1);
        const row = rows?.[0];
        if (!row) return;
        const pc = pcRef.current;
        if (row.sdp_answer && pc && !pc.remoteDescription) {
          await pc.setRemoteDescription({ type: "answer", sdp: row.sdp_answer });
        }
        const status = String(row.status || "").toLowerCase();
        if (status === "accepted" || status === "connected") {
          setPhase((current) => (current === "connected" ? current : "connected"));
        } else if (status === "ringing") {
          setPhase((current) => (current === "connected" ? current : "ringing"));
        } else if (["rejected", "terminated", "failed", "completed"].includes(status)) {
          finish(status === "rejected" ? "The contact declined the call." : row.error || "Call ended.");
        }
      } catch {
        // transient read error — keep polling until the call settles
      }
    }, 1500);
  };

  const startCall = async () => {
    setPhase("dialing");
    setNote("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const pc = new RTCPeerConnection({ iceServers: ICE });
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.ontrack = (event) => {
        if (audioRef.current) audioRef.current.srcObject = event.streams[0];
      };
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      const { data } = await api.functions.invoke("whatsappCall", {
        action: "start",
        to: phone,
        lead_id: lead?.id ?? null,
        sdp: offer.sdp,
      });
      if (!data?.ok) {
        teardown();
        setPhase("unavailable");
        setNote(data?.reason || "Could not start the call.");
        return;
      }
      callIdRef.current = data.call_id;
      setPhase("ringing");
      watchCall(data.call_id);
    } catch (err) {
      teardown();
      setPhase("unavailable");
      setNote(
        err?.name === "NotAllowedError"
          ? "Microphone access is needed to place a call."
          : err.message || "Could not start the call.",
      );
    }
  };

  const endCall = () => {
    const callId = callIdRef.current;
    finish("Call ended.");
    if (callId) api.functions.invoke("whatsappCall", { action: "terminate", call_id: callId }).catch(() => {});
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
  };

  if (!open) return null;

  const inCall = LIVE_PHASES.includes(phase);
  const name = lead?.lead_name || `+${phone}`;
  const status =
    phase === "checking"
      ? "Checking WhatsApp calling…"
      : phase === "ready"
        ? "Ready to call on WhatsApp"
        : phase === "dialing"
          ? "Connecting…"
          : phase === "ringing"
            ? "Ringing…"
            : phase === "connected"
              ? "In call"
              : note;

  return (
    <div className={`wa-call-overlay ${inCall ? "live" : ""}`} onClick={inCall ? undefined : onClose} role="presentation">
      <div
        className={`wa-call-sheet ${phase}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Call ${name}`}
      >
        <div className="wa-call-top">
          <span className="wa-call-eyebrow">
            <Phone style={{ width: 11, height: 11 }} />
            WhatsApp voice call
          </span>
          {!inCall && (
            <button type="button" className="wa-call-close" onClick={onClose} aria-label="Close call">
              <X style={{ width: 15, height: 15 }} />
            </button>
          )}
        </div>

        <div className={`wa-call-avatar ${inCall ? "pulse" : ""}`}>
          <span className="wa-call-ring" />
          <span className="wa-call-ring second" />
          <Avatar name={name} size={78} />
        </div>

        <div className="wa-call-name">{name}</div>
        <div className="wa-call-number">+{phone}</div>

        <div className={`wa-call-status ${phase}`}>
          {phase === "checking" && <Loader2 className="wa-call-spin" />}
          {phase === "connected" ? (
            <>
              <span className="wa-call-timer">{clock(seconds)}</span>
              <span className="wa-call-live">In call</span>
            </>
          ) : (
            <span>{status}</span>
          )}
        </div>

        {phase === "connected" && (
          <div className="wa-call-wave" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((bar) => (
              <span key={bar} style={{ animationDelay: `${bar * 0.11}s` }} />
            ))}
          </div>
        )}

        <div className="wa-call-actions">
          {inCall ? (
            <>
              <div className="wa-call-action">
                <button
                  type="button"
                  className={`wa-call-round ${muted ? "muted" : ""}`}
                  onClick={toggleMute}
                  aria-label={muted ? "Unmute" : "Mute"}
                >
                  {muted ? <MicOff /> : <Mic />}
                </button>
                <span>{muted ? "Unmute" : "Mute"}</span>
              </div>
              <div className="wa-call-action">
                <button type="button" className="wa-call-round end" onClick={endCall} aria-label="End call">
                  <PhoneOff />
                </button>
                <span>End</span>
              </div>
            </>
          ) : (
            <div className="wa-call-action">
              <button
                type="button"
                className="wa-call-round start"
                onClick={startCall}
                disabled={phase === "checking" || phase === "unavailable" || phase === "permission"}
                aria-label="Start WhatsApp call"
              >
                <Phone />
              </button>
              <span>Call</span>
            </div>
          )}
        </div>

        {(phase === "unavailable" || phase === "permission") && (
          <div className="wa-call-hint">
            <div className="wa-call-hint-text">
              <Info style={{ width: 14, height: 14 }} />
              <span>
                {phase === "unavailable"
                  ? "WhatsApp calling isn't available for this number yet."
                  : "This contact needs to allow WhatsApp calls from this number first."}
              </span>
            </div>
            <a href={`tel:+${phone}`}>
              <Phone style={{ width: 13, height: 13 }} />
              Call on this phone instead
            </a>
          </div>
        )}

        <audio ref={audioRef} autoPlay />
      </div>
    </div>
  );
}
