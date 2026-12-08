import { useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "@/api/supabaseClient";
import Avatar from "@/components/premium/Avatar";
import StatusPill from "@/components/premium/StatusPill";
import GlassCard from "@/components/premium/GlassCard";
import CallDialog from "@/components/leads/CallDialog";
import WhatsAppDialog from "@/components/leads/WhatsAppDialog";
import LeadFollowUpDialog from "@/components/leads/LeadFollowUpDialog";
import { ArrowLeft, Phone, Mail, Car, Edit, ClipboardList, MessageCircle } from "lucide-react";
import { getPlatformFromNotes } from "@/lib/leadPlatform";
import moment from "moment";

export default function LeadDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [calling, setCalling] = useState(false);
  const [whatsapp, setWhatsapp] = useState(false);
  const [followUp, setFollowUp] = useState(false);

  const loadLead = () =>
    api.entities.Lead.get(id)
      .then((data) => { setLead(data); setError(""); })
      .catch(() => setError("This lead could not be found."));

  useEffect(() => {
    setLoading(true);
    loadLead().finally(() => setLoading(false));
  }, [id]);

  const backLink = (
    <Link to="/Leads" className="km-chip" style={{ textDecoration: "none" }}>
      <ArrowLeft style={{ width: 16, height: 16 }} /> Back to Leads
    </Link>
  );

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400 }}>
        <div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !lead) {
    return (
      <div>
        <div style={{ marginBottom: 14 }}>{backLink}</div>
        <GlassCard><div style={{ padding: 24, textAlign: "center", color: "var(--mut)" }}>{error || "This lead could not be found."}</div></GlassCard>
      </div>
    );
  }

  const platform = getPlatformFromNotes(lead.notes);
  const created = lead.created_date ? moment(lead.created_date) : null;
  const age = created && created.isValid() ? created.fromNow() : null;
  const added = created && created.isValid() ? created.format("DD MMM YYYY, HH:mm") : "—";
  const hasResponseTime = lead.response_time_minutes !== null && lead.response_time_minutes !== undefined && lead.response_time_minutes !== "";
  const notesAreLong = (lead.notes || "").length > 110;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>{backLink}</div>

      <div className="km-hero" style={{ marginTop: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <Avatar name={lead.lead_name || "?"} size={48} />
          <div style={{ minWidth: 0 }}>
            <h1 className="km-h1" style={{ fontSize: "clamp(20px, 3vw, 28px)" }}>{lead.lead_name || "Unnamed lead"}</h1>
            <div className="km-sub" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <StatusPill status={lead.status} />
              {lead.phone && <span>{lead.phone}</span>}
              {age && <span>· Added {age}</span>}
            </div>
          </div>
        </div>
        <button className="km-btn-primary" onClick={() => navigate(`/Leads?edit=${lead.id}`)}>
          <Edit style={{ width: 16, height: 16 }} /> Edit Lead
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="lead-sheet-facts">
              <div><span>Date added</span><b>{added}</b></div>
              <div><span>Source</span><b>{lead.source || "—"}</b></div>
              <div><span>Consultant</span><b>{lead.assigned_consultant || "Unassigned"}</b></div>
              {hasResponseTime && <div><span>Response</span><b>{lead.response_time_minutes} min</b></div>}
            </div>

            {lead.car_interested && (
              <div className="lead-sheet-interest">
                <span>Interested in</span>
                <div>
                  <Car />
                  <b>{lead.car_interested}</b>
                  {platform && <em style={{ background: platform.color + "22", color: platform.color }}>{platform.name}</em>}
                </div>
              </div>
            )}

            {(lead.phone || lead.email) && (
              <div className="lead-sheet-contact">
                <span className="lead-sheet-label">Contact</span>
                {lead.phone && <a href={`tel:${lead.phone}`}><Phone /> <span>{lead.phone}</span></a>}
                {lead.email && <a href={`mailto:${lead.email}`}><Mail /> <span>{lead.email}</span></a>}
              </div>
            )}

            {lead.notes && (
              <div className="lead-sheet-notes-wrap">
                <span className="lead-sheet-label">Notes</span>
                <div className={`lead-sheet-notes ${notesExpanded ? "expanded" : ""}`}>{lead.notes}</div>
                {notesAreLong && (
                  <button type="button" className="lead-sheet-notes-toggle" onClick={() => setNotesExpanded((v) => !v)}>
                    {notesExpanded ? "Show less" : "Show more"}
                  </button>
                )}
              </div>
            )}
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--mut)" }}>Actions</div>
            <div className="lead-sheet-actions" style={{ gridAutoFlow: "row", gridAutoColumns: "auto", gridTemplateColumns: "1fr 1fr" }}>
              <button type="button" className="lead-sheet-action primary" onClick={() => setCalling(true)}>
                <Phone /><span>Log call</span>
              </button>
              {lead.phone && (
                <button type="button" className="lead-sheet-action" onClick={() => setWhatsapp(true)}>
                  <MessageCircle /><span>WhatsApp</span>
                </button>
              )}
              <button type="button" className="lead-sheet-action" onClick={() => setFollowUp(true)}>
                <ClipboardList /><span>Follow-up</span>
              </button>
              <button type="button" className="lead-sheet-action" onClick={() => navigate(`/Leads?edit=${lead.id}`)}>
                <Edit /><span>Edit</span>
              </button>
            </div>
          </div>
        </GlassCard>
      </div>

      {calling && (
        <CallDialog
          lead={lead}
          open={calling}
          onClose={() => setCalling(false)}
          onSaved={() => { setCalling(false); loadLead(); }}
          onOptimisticUpdate={(leadId, newStatus) => setLead((l) => (l && l.id === leadId ? { ...l, status: newStatus } : l))}
        />
      )}
      {whatsapp && <WhatsAppDialog lead={lead} open={whatsapp} onClose={() => setWhatsapp(false)} onSaved={() => { setWhatsapp(false); loadLead(); }} />}
      {followUp && <LeadFollowUpDialog lead={lead} open={followUp} onClose={() => { setFollowUp(false); loadLead(); }} />}
    </div>
  );
}
