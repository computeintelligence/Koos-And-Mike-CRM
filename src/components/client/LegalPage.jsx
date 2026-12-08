import ClientLayout from "@/components/client/ClientLayout";

export default function LegalPage({ title, updated, intro, sections }) {
  return (
    <ClientLayout>
      <article style={{ maxWidth: 760, margin: "0 auto" }}>
        <div className="kc-eyebrow">Legal</div>
        <h1 style={{ margin: "9px 0 6px", fontSize: "clamp(26px, 3.2vw, 34px)", fontWeight: 650, letterSpacing: "-1px", color: "var(--ink)" }}>
          {title}
        </h1>
        <p style={{ margin: "0 0 26px", fontSize: 10, fontWeight: 600, letterSpacing: "1.8px", textTransform: "uppercase", color: "var(--gold)" }}>
          Last updated {updated}
        </p>

        {intro && (
          <p style={{ margin: "0 0 24px", fontSize: 14.5, lineHeight: 1.75, color: "var(--mut)" }}>{intro}</p>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          {sections.map(({ heading, body }) => (
            <section key={heading}>
              <h2 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 650, color: "var(--ink)" }}>{heading}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14, lineHeight: 1.75, color: "var(--mut)" }}>
                {body.map((paragraph, index) => (
                  <p key={index} style={{ margin: 0 }}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div style={{ marginTop: 30, paddingTop: 18, borderTop: "1px solid var(--line)", fontSize: 12.5, color: "var(--mut)" }}>
          Questions about this document? Message us on WhatsApp at{" "}
          <a
            href="https://wa.me/27640815974"
            target="_blank"
            rel="noreferrer"
            style={{ color: "var(--gold)", fontWeight: 600, textDecoration: "none" }}
          >
            064 081 5974
          </a>
          .
        </div>
      </article>
    </ClientLayout>
  );
}
