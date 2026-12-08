// Detects which lead platform an enquiry came from by inspecting the stored email notes.
export const getPlatformFromNotes = (notes) => {
  if (!notes) return null;
  const fromMatch = notes.match(/From: .+?<([^>]+)>/);
  const fromEmail = fromMatch ? fromMatch[1].toLowerCase() : "";
  const subjectMatch = notes.match(/Subject: (.+)/);
  const subject = subjectMatch ? subjectMatch[1].toLowerCase() : "";
  if (fromEmail.includes("autotrader")) return { name: "AutoTrader", color: "#e8261a" };
  if (fromEmail.includes("cars.co.za")) return { name: "Cars.co.za", color: "#005bbb" };
  if (fromEmail.includes("carfind")) return { name: "Carfind.co.za", color: "#f97316" };
  if (fromEmail.includes("changecars") || subject.includes("changecars")) return { name: "ChangeCars", color: "#16a34a" };
  if (fromEmail.includes("gumtree")) return { name: "Gumtree", color: "#00a650" };
  if (fromEmail.includes("facebook")) return { name: "Facebook", color: "#1877f2" };
  return null;
};
