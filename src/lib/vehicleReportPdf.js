import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { BRAND, DEFAULT_LOGO_URL, fetchLogoBase64 } from "./vehicleBrand.js";
import { stockSummary } from "./vehicleStock.js";

const PAGE_W = 297;
const PAGE_H = 210;
const MARGIN = 10;

const hex = (argb) => `#${String(argb).slice(-6)}`;
const num = (value) => Number(value || 0).toLocaleString("en-ZA").replace(/\u00a0/g, " ");
const money = (value) => (value === null || value === undefined || value === "" ? "" : `R ${num(value)}`);
const asText = (value) => (value === null || value === undefined ? "" : String(value));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (value) => {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(value);
  return `${match[3]} ${MONTHS[Number(match[2]) - 1]} ${match[1].slice(2)}`;
};

const STATUS_THEME = {
  Available: { text: "#8A5A00", fill: "#FFF1D6" },
  Reserved: { text: "#9A5B00", fill: "#FDE7C8" },
  "In Prep": { text: "#6F5A2E", fill: "#F4ECDD" },
  Sold: { text: "#1F7A43", fill: "#E7F4EA" },
  Removed: { text: "#6B6B6B", fill: "#EDEDED" },
};

const drawCover = (doc, summary, generatedLabel, logo) => {
  // Brand band
  doc.setFillColor(hex(BRAND.charcoal));
  doc.rect(0, 0, PAGE_W, 42, "F");
  doc.setFillColor(hex(BRAND.gold));
  doc.rect(0, 42, PAGE_W, 1.4, "F");

  let logoPlaced = false;
  if (logo) {
    try {
      doc.addImage(logo, "PNG", 14, 7, 28, 28);
      logoPlaced = true;
    } catch {
      logoPlaced = false;
    }
  }
  if (!logoPlaced) {
    doc.setTextColor(hex(BRAND.goldLight));
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text("K&M", 14, 26);
  }

  doc.setTextColor("#FFFFFF");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("KOOS & MIKE CARS", 50, 20);

  doc.setTextColor(hex(BRAND.goldLight));
  doc.setFontSize(9);
  doc.setCharSpace(0.6);
  doc.text("VEHICLE STOCK REGISTER", 50, 28);
  doc.setCharSpace(0);

  doc.setTextColor(hex(BRAND.goldLight));
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("INTERNAL STOCK CONTROL", PAGE_W - 14, 24, { align: "right" });

  doc.setTextColor(hex(BRAND.muted));
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Generated ${generatedLabel}   ·   ${summary.total} ${summary.total === 1 ? "vehicle" : "vehicles"} on record`, 14, 54);

  const kpis = [
    ["Total vehicles", num(summary.total)],
    ["Available", num(summary.available)],
    ["Reserved", num(summary.reserved)],
    ["In prep", num(summary.inPrep)],
    ["Sold", num(summary.sold)],
    ["60+ days in stock", num(summary.aged60), true],
    ["Needs attention", num(summary.attention), true],
    ["Available asking value", money(summary.askingValue), false, true],
    ["Available cost value", money(summary.costValue), false, true],
  ];

  const cardW = 84;
  const cardH = 26;
  const gapX = 6;
  const gapY = 8;
  const startX = (PAGE_W - (cardW * 3 + gapX * 2)) / 2;
  const startY = 64;

  kpis.forEach(([label, value, accent, isMoney], index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = startX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    doc.setFillColor(hex(BRAND.cream));
    doc.setDrawColor(hex(BRAND.line));
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardW, cardH, 2, 2, "FD");

    doc.setFillColor(hex(accent ? BRAND.gold : BRAND.goldDeep));
    doc.rect(x + 1.5, y + 4, 1.1, cardH - 8, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(hex(BRAND.muted));
    doc.text(label.toUpperCase(), x + 6, y + 9);

    doc.setFontSize(isMoney ? 12 : 16);
    doc.setTextColor(hex(accent ? BRAND.goldDeep : BRAND.ink));
    doc.text(value, x + 6, y + 20);
  });

  doc.setDrawColor(hex(BRAND.gold));
  doc.setLineWidth(0.5);
  doc.line(14, 188, PAGE_W - 14, 188);

  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(hex(BRAND.muted));
  doc.text("Figures reflect the live inventory register at the moment of export.", 14, 194);

  doc.setFont("helvetica", "bold");
  doc.text("KOOS & MIKE CARS   ·   CONFIDENTIAL", PAGE_W - 14, 194, { align: "right" });
};

const drawRegister = (doc, vehicles, generatedLabel) => {
  doc.addPage("a4", "landscape");

  const costTotal = vehicles.reduce((total, vehicle) => total + (Number(vehicle.cost_price) || 0), 0);
  const askingTotal = vehicles.reduce((total, vehicle) => total + (Number(vehicle.price) || 0), 0);

  const body = vehicles.map((vehicle) => [
    asText(vehicle.stock_no),
    shortDate(vehicle.date_in_stock),
    asText(vehicle.year),
    asText(vehicle.make),
    asText(vehicle.model),
    vehicle.mileage == null ? "" : num(vehicle.mileage),
    asText(vehicle.colour),
    asText(vehicle.transmission),
    asText(vehicle.fuel),
    asText(vehicle.registration),
    asText(vehicle.status),
    money(vehicle.cost_price),
    money(vehicle.price),
  ]);

  const chrome = () => {
    doc.setFillColor(hex(BRAND.charcoal));
    doc.rect(0, 0, PAGE_W, 18, "F");
    doc.setFillColor(hex(BRAND.gold));
    doc.rect(0, 18, PAGE_W, 1.1, "F");

    doc.setTextColor("#FFFFFF");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("VEHICLE REGISTER", MARGIN, 11.5);

    doc.setTextColor(hex(BRAND.goldLight));
    doc.setFontSize(8);
    doc.text("KOOS & MIKE CARS", PAGE_W - MARGIN, 11.5, { align: "right" });

    doc.setDrawColor(hex(BRAND.gold));
    doc.setLineWidth(0.4);
    doc.line(MARGIN, PAGE_H - 12, PAGE_W - MARGIN, PAGE_H - 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(hex(BRAND.muted));
    doc.text(
      `Generated ${generatedLabel}   ·   Koos & Mike Cars   ·   Internal stock control · Confidential`,
      MARGIN,
      PAGE_H - 7,
    );
  };

  if (body.length === 0) {
    chrome();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(hex(BRAND.muted));
    doc.text("No vehicles on record.", PAGE_W / 2, 60, { align: "center" });
    return;
  }

  autoTable(doc, {
    startY: 26,
    margin: { top: 26, right: MARGIN, bottom: 18, left: MARGIN },
    head: [[
      "Stock No.", "Date in", "Year", "Make", "Model / derivative", "Mileage",
      "Colour", "Trans.", "Fuel", "Reg.", "Status", "Cost (R)", "Asking (R)",
    ]],
    body,
    // Totals band — gold band with dark ink so the label and figures stay
    // readable in every viewer and in greyscale print.
    foot: [[
      {
        content: "TOTALS",
        colSpan: 11,
        styles: { halign: "left", fontStyle: "bold", textColor: hex(BRAND.ink), fillColor: hex(BRAND.gold) },
      },
      { content: money(costTotal), styles: { halign: "right", fontStyle: "bold", textColor: hex(BRAND.ink), fillColor: hex(BRAND.gold) } },
      { content: money(askingTotal), styles: { halign: "right", fontStyle: "bold", textColor: hex(BRAND.ink), fillColor: hex(BRAND.gold) } },
    ]],
    showFoot: "lastPage",
    theme: "plain",
    styles: {
      font: "helvetica",
      fontSize: 7,
      textColor: hex(BRAND.ink),
      cellPadding: { top: 1.6, bottom: 1.6, left: 1.8, right: 1.8 },
      lineColor: hex(BRAND.line),
      lineWidth: 0.15,
      overflow: "linebreak",
      valign: "middle",
      minCellHeight: 6.5,
    },
    headStyles: {
      fillColor: hex(BRAND.gold),
      textColor: hex(BRAND.ink),
      fontStyle: "bold",
      fontSize: 7,
      halign: "center",
      minCellHeight: 9,
      lineColor: hex(BRAND.charcoal),
      lineWidth: 0.3,
    },
    alternateRowStyles: { fillColor: hex(BRAND.warm) },
    columnStyles: {
      0: { cellWidth: 17, fontStyle: "bold" },
      1: { cellWidth: 19, halign: "center" },
      2: { cellWidth: 11, halign: "center" },
      3: { cellWidth: 21 },
      4: { cellWidth: 68 },
      5: { cellWidth: 17, halign: "right" },
      6: { cellWidth: 17 },
      7: { cellWidth: 15 },
      8: { cellWidth: 15 },
      9: { cellWidth: 18, halign: "center" },
      10: { cellWidth: 19, halign: "center", fontStyle: "bold" },
      11: { cellWidth: 20, halign: "right" },
      12: { cellWidth: 20, halign: "right", fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 10) {
        const theme = STATUS_THEME[String(data.cell.raw)];
        if (theme) {
          data.cell.styles.textColor = theme.text;
          data.cell.styles.fillColor = theme.fill;
        }
      }
    },
    didDrawPage: chrome,
  });

  const totalPages = doc.getNumberOfPages();
  for (let page = 2; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(hex(BRAND.muted));
    doc.text(`Page ${page - 1} of ${totalPages - 1}`, PAGE_W - MARGIN, PAGE_H - 7, { align: "right" });
  }
};

export const buildVehicleReportPdf = async (vehicles, { logoUrl = DEFAULT_LOGO_URL } = {}) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setProperties({
    title: "K&M Vehicle Register",
    subject: "Inventory stock register",
    creator: "Koos & Mike Cars",
    author: "Koos & Mike Cars",
  });

  const summary = stockSummary(vehicles);
  const generatedLabel = new Date().toISOString().slice(0, 10);
  const logo = await fetchLogoBase64(logoUrl);

  drawCover(doc, summary, generatedLabel, logo);
  drawRegister(doc, vehicles, generatedLabel);

  return doc;
};

export const downloadVehicleReportPdf = async (vehicles) => {
  const doc = await buildVehicleReportPdf(vehicles);
  doc.save(`K&M Vehicle Register ${new Date().toISOString().slice(0, 10)}.pdf`);
};
