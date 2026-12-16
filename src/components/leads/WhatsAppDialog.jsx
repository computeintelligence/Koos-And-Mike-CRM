import { useState } from "react";
import { api } from "@/api/supabaseClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import moment from "moment";

const CONSULTANTS = ["Koos", "Bongani", "Leandri"];

export default function WhatsAppDialog({ lead, open, onClose, onSaved }) {
  const [consultant, setConsultant] = useState("");
  const [message, setMessage] = useState(
    `Hi ${lead?.lead_name || "there"}, this is Koos & Mike Cars. I'm reaching out regarding your enquiry about the ${lead?.car_interested || "vehicle"}. How can I assist you?`
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    if (!consultant || !message.trim()) return;
    setSaving(true);
    setError("");

    try {
      // Sent from the business WhatsApp number (whatsappSend), not from a
      // personal phone through wa.me — so it really goes out from the app.
      const { data } = await api.functions.invoke("whatsappSend", {
        to: lead.phone,
        lead_id: lead.id,
        text: message,
      });
      const result = data?.results?.[0];
      if (!result?.ok) throw new Error(result?.error || "Could not send the WhatsApp message");

      // Log the WhatsApp message as a follow-up
      await api.entities.LeadFollowUp.create({
        lead_id: lead.id,
        lead_name: lead.lead_name,
        update_date: moment().format("YYYY-MM-DD"),
        contact_method: "WhatsApp Messaged",
        lead_response: "No Response",
        pipeline_stage: "Initial Contact",
        reported_by: consultant,
        notes: `[WhatsApp sent at ${moment().format("HH:mm DD MMM YYYY")} by ${consultant}]\n\n${message}`
      });

      if (result.mode === "template") {
        // Outside WhatsApp's 24-hour window free-form text is not allowed, so
        // the approved welcome template went out instead of this message.
        setNotice("Sent — but WhatsApp only allows free-form messages within 24 hours of the customer's last message, so the approved welcome template was delivered instead of your text.");
        setSent(true);
      } else {
        onSaved();
        onClose();
      }
    } catch (err) {
      setError(err.message || "Could not send the WhatsApp message");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-sm bg-white/90 backdrop-blur-xl border border-amber-200/60 text-gray-900">
        <DialogHeader>
          <DialogTitle className="text-gray-900 flex items-center gap-2">
            <span className="text-2xl">💬</span>
            WhatsApp {lead?.lead_name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-gray-500 text-xs">
            Sends from the Koos &amp; Mike WhatsApp number. The message will be logged in the follow-up history visible to the whole team.
          </p>

          <div>
            <Label className="text-gray-700 text-xs mb-1 block">Sending as (Consultant) *</Label>
            <Select value={consultant} onValueChange={(v) => {
              setConsultant(v);
              setMessage(`Hi ${lead?.lead_name || "there"}, this is ${v} from Koos & Mike Cars. I'm reaching out regarding your enquiry about the ${lead?.car_interested || "vehicle"}. How can I assist you?`);
            }}>
              <SelectTrigger className="bg-white/70 border-amber-200/60 text-gray-900">
                <SelectValue placeholder="Select consultant..." />
              </SelectTrigger>
              <SelectContent>
                {CONSULTANTS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-gray-700 text-xs mb-1 block">Message to send</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              className="bg-white/70 border-amber-200/60 text-gray-900 placeholder:text-gray-400 text-sm"
            />
          </div>

          <div className="bg-green-900/20 border border-green-600/30 rounded-lg px-3 py-2 text-xs">
            <p className="text-green-400 font-semibold">✅ Sending TO (lead):</p>
            <p className="text-gray-900 font-bold text-sm mt-0.5">{lead?.phone}</p>
          </div>

          {error && (
            <p className="text-xs text-red-600">{error}</p>
          )}

          {notice && (
            <p className="text-xs text-amber-700">{notice}</p>
          )}

          {sent ? (
            <Button onClick={onClose} className="w-full bg-gray-900 hover:bg-gray-800 text-white font-semibold">
              Close
            </Button>
          ) : (
            <Button
              onClick={handleSend}
              disabled={saving || !consultant || !message.trim()}
              className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold"
            >
              {saving ? "Sending..." : "Send WhatsApp & Log"}
            </Button>
          )}

          {!sent && (
            <Button variant="ghost" onClick={onClose} className="w-full text-gray-400 text-xs">
              Cancel
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
