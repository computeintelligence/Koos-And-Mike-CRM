import * as XLSX from "xlsx";
import { STATUSES } from "./vehicleOptions.js";
import { daysInStock, estimatedGross, buildVehicleIssueIndex, vehicleIssues, stockSummary } from "./vehicleStock.js";
import { BRAND, DEFAULT_LOGO_URL, fetchLogoBase64 } from "./vehicleBrand.js";

const pad = (value) => String(value).padStart(2, "0");
const normalize = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const cleanText = (value) => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text || null;
};

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const cleaned = String(value).replace(/[^0-9.-]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
};

const toISODate = (value) => {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  if (typeof value === "string") {
    const text = value.trim();
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
    }
  }
  return null;
};

const COLUMN_ALIASES = {
  stock_no: ["stockno"],
  date_in_stock: ["dateinstock"],
  year: ["year"],
  make: ["make"],
  model: ["modelderivative", "model"],
  mileage: ["mileagekm", "mileage"],
  colour: ["colour", "color"],
  transmission: ["transmission"],
  fuel: ["fuel"],
  registration: ["registration"],
  vin: ["vin"],
  cost_price: ["costpricer", "costprice"],
  price: ["askingpricer", "askingprice", "price"],
  status: ["status"],
  date_sold: ["datesold"],
  sold_price: ["soldpricer", "soldprice"],
  notes: ["noteslocation", "notes"],
};

export const REGISTER_HEADERS = [
  "Stock No.", "Date in stock", "Year", "Make", "Model / derivative", "Mileage (km)",
  "Colour", "Transmission", "Fuel", "Registration", "VIN", "Cost price (R)",
  "Asking price (R)", "Status", "Date sold", "Sold price (R)", "Notes / location",
  "Days in stock", "Est. gross (R)", "Data check", "Available sequence",
];

export const buildVehicleTitle = (record) => {
  const parts = [record.year, record.make, record.model].filter(Boolean);
  if (record.mileage !== null && record.mileage !== undefined) parts.push(`${Number(record.mileage).toLocaleString()} km`);
  return parts.join(" | ") || record.stock_no || "Vehicle";
};

export const parseVehicleWorkbook = async (file) => {
  const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const sheetName = workbook.SheetNames.find((name) => /vehicle\s*register/i.test(name)) || workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true });

  const headerRowIndex = rows.findIndex((row) => row.some((cell) => normalize(cell) === "stockno"));
  if (headerRowIndex === -1) throw new Error("Could not find the Vehicle Register headers — the file needs a Stock No. column.");

  const fieldAt = {};
  rows[headerRowIndex].forEach((cell, index) => {
    const key = normalize(cell);
    const field = Object.entries(COLUMN_ALIASES).find(([, aliases]) => aliases.includes(key))?.[0];
    if (field && fieldAt[field] === undefined) fieldAt[field] = index;
  });

  const records = [];
  const errors = [];
  const seenStock = new Set();

  for (let rowIndex = headerRowIndex + 1; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const raw = {};
    Object.entries(fieldAt).forEach(([field, index]) => { raw[field] = row[index]; });
    if (!Object.values(raw).some((value) => String(value ?? "").trim() !== "")) continue;

    const stockNo = cleanText(raw.stock_no);
    if (!stockNo) {
      errors.push(`Row ${rowIndex + 1}: missing Stock No. — skipped.`);
      continue;
    }
    // Ignore the branded totals band and footer added by the workbook export.
    const normalizedStock = normalize(stockNo);
    if (normalizedStock === "totals" || normalizedStock.startsWith("koosmikecars")) continue;
    const key = stockNo.toLowerCase();
    if (seenStock.has(key)) {
      errors.push(`Row ${rowIndex + 1}: duplicate Stock No. “${stockNo}” in the file — skipped.`);
      continue;
    }
    seenStock.add(key);

    const status = cleanText(raw.status);
    records.push({
      stock_no: stockNo,
      date_in_stock: toISODate(raw.date_in_stock),
      year: toNumber(raw.year),
      make: cleanText(raw.make),
      model: cleanText(raw.model),
      mileage: toNumber(raw.mileage),
      colour: cleanText(raw.colour),
      transmission: cleanText(raw.transmission),
      fuel: cleanText(raw.fuel),
      registration: cleanText(raw.registration),
      vin: cleanText(raw.vin),
      cost_price: toNumber(raw.cost_price),
      price: toNumber(raw.price),
      status: status && STATUSES.includes(status) ? status : null,
      date_sold: toISODate(raw.date_sold),
      sold_price: toNumber(raw.sold_price),
      notes: cleanText(raw.notes),
    });
  }

  return { records, errors, sheetName };
};

/* ------------------------------------------------------------------ */
/* Branded workbook export                                             */
/* ------------------------------------------------------------------ */

const MONEY_FORMAT = '"R" #,##0';
const DATE_FORMAT = "yyyy-mm-dd";

const solid = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const thin = (argb = BRAND.line) => ({ style: "thin", color: { argb } });
const medium = (argb) => ({ style: "medium", color: { argb } });

const asDate = (value) => {
  if (!value) return "";
  const parsed = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed;
};

const buildCover = (workbook, summary, generatedLabel, logo) => {
  const cover = workbook.addWorksheet("Overview", {
    properties: { tabColor: { argb: BRAND.gold } },
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      horizontalCentered: true,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });
  cover.columns = [{ width: 3 }, { width: 27 }, { width: 17 }, { width: 27 }, { width: 17 }, { width: 3 }];
  cover.pageSetup.printArea = "A1:F18";

  // Gold spine down the left edge.
  for (let row = 1; row <= 18; row++) cover.getCell(row, 1).fill = solid(BRAND.gold);

  let logoPlaced = false;
  if (logo) {
    try {
      const imageId = workbook.addImage({ base64: logo, extension: "png" });
      cover.addImage(imageId, { tl: { col: 1, row: 0 }, ext: { width: 82, height: 82 } });
      logoPlaced = true;
    } catch {
      logoPlaced = false;
    }
  }
  if (!logoPlaced) {
    cover.getCell("B1").value = "K&M";
    cover.getCell("B1").font = { name: "Calibri", size: 26, bold: true, color: { argb: BRAND.goldDeep } };
    cover.getCell("B1").alignment = { vertical: "middle" };
  }
  cover.getRow(1).height = 27;
  cover.getRow(2).height = 27;
  cover.getRow(3).height = 27;

  cover.mergeCells("B5:E5");
  const title = cover.getCell("B5");
  title.value = "KOOS & MIKE CARS";
  title.font = { name: "Calibri", size: 26, bold: true, color: { argb: BRAND.ink } };
  title.alignment = { vertical: "middle" };
  cover.getRow(5).height = 38;

  cover.mergeCells("B6:E6");
  const subtitle = cover.getCell("B6");
  subtitle.value = "VEHICLE STOCK REGISTER";
  subtitle.font = { name: "Calibri", size: 11, bold: true, color: { argb: BRAND.goldDeep } };
  subtitle.alignment = { vertical: "middle" };
  cover.getRow(6).height = 20;

  cover.mergeCells("B7:E7");
  const rule = cover.getCell("B7");
  rule.border = { bottom: medium(BRAND.gold) };
  cover.getRow(7).height = 8;

  cover.mergeCells("B8:E8");
  const prepared = cover.getCell("B8");
  prepared.value = `Generated ${generatedLabel}   ·   ${summary.total} vehicles on record`;
  prepared.font = { name: "Calibri", size: 9, color: { argb: BRAND.muted } };
  prepared.alignment = { vertical: "middle" };
  cover.getRow(8).height = 18;

  const kpis = [
    ["Total vehicles", summary.total, false, "Available", summary.available, false],
    ["Reserved", summary.reserved, false, "In prep", summary.inPrep, false],
    ["Sold", summary.sold, false, "60+ days", summary.aged60, summary.aged60 > 0],
    ["Needs attention", summary.attention, summary.attention > 0, "Available asking value", summary.askingValue, false],
    ["Available cost value", summary.costValue, false, "Est. gross", summary.estGross, false],
  ];

  kpis.forEach(([labelA, valueA, accentA, labelB, valueB, accentB], index) => {
    const row = 10 + index;
    [
      ["B", "C", labelA, valueA, accentA, false],
      ["D", "E", labelB, valueB, accentB, ["Available asking value", "Available cost value", "Est. gross"].includes(labelB)],
    ].forEach(([labelCol, valueCol, label, value, accent, money]) => {
      const labelCell = cover.getCell(`${labelCol}${row}`);
      labelCell.value = label;
      labelCell.font = { name: "Calibri", size: 8, bold: true, color: { argb: BRAND.muted } };
      labelCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
      labelCell.fill = solid(BRAND.cream);
      labelCell.border = { top: thin(), bottom: thin(), left: thin(), right: thin() };

      const valueCell = cover.getCell(`${valueCol}${row}`);
      valueCell.value = value;
      valueCell.numFmt = money ? MONEY_FORMAT : "#,##0";
      valueCell.font = {
        name: "Calibri",
        size: money ? 12 : 16,
        bold: true,
        color: { argb: accent ? BRAND.goldDeep : BRAND.ink },
      };
      valueCell.alignment = { vertical: "middle", horizontal: "right", indent: 1 };
      valueCell.fill = solid(BRAND.cream);
      valueCell.border = { top: thin(), bottom: thin(), left: thin(), right: thin() };
    });
    cover.getRow(row).height = 30;
  });

  cover.mergeCells("B16:E16");
  const note = cover.getCell("B16");
  note.value = "Figures reflect the live inventory register at the moment of export.";
  note.font = { name: "Calibri", size: 8, italic: true, color: { argb: BRAND.muted } };
  note.alignment = { vertical: "middle" };

  cover.mergeCells("B18:E18");
  const footer = cover.getCell("B18");
  footer.value = "KOOS & MIKE CARS   ·   INTERNAL STOCK CONTROL   ·   CONFIDENTIAL";
  footer.font = { name: "Calibri", size: 8, bold: true, color: { argb: BRAND.muted } };
  footer.alignment = { vertical: "middle", horizontal: "center" };
  footer.border = { top: medium(BRAND.gold) };
  cover.getRow(18).height = 22;
};

const buildRegister = (workbook, vehicles, summary, generatedLabel) => {
  const index = buildVehicleIssueIndex(vehicles);
  let availableSequence = 0;
  const dataRows = vehicles.map((vehicle) => {
    const isAvailable = vehicle.status === "Available";
    if (isAvailable) availableSequence += 1;
    return [
      vehicle.stock_no || "",
      asDate(vehicle.date_in_stock),
      vehicle.year ?? "",
      vehicle.make || "",
      vehicle.model || "",
      vehicle.mileage ?? "",
      vehicle.colour || "",
      vehicle.transmission || "",
      vehicle.fuel || "",
      vehicle.registration || "",
      vehicle.vin || "",
      vehicle.cost_price ?? "",
      vehicle.price ?? "",
      vehicle.status || "",
      asDate(vehicle.date_sold),
      vehicle.sold_price ?? "",
      vehicle.notes || "",
      daysInStock(vehicle) ?? "",
      estimatedGross(vehicle) ?? "",
      vehicleIssues(vehicle, index).join(" · ") || "OK",
      isAvailable ? availableSequence : "",
    ];
  });

  const sheet = workbook.addWorksheet("Vehicle Register", {
    properties: { tabColor: { argb: BRAND.charcoal } },
    views: [{ state: "frozen", xSplit: 1, ySplit: 5, topLeftCell: "B6", activeCell: "B6", showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
    },
    headerFooter: {
      oddHeader: '&L&"Calibri,Bold"&10K&&M Vehicle Register&R&"Calibri"&9Koos && Mike Cars',
      oddFooter: `&L&"Calibri"&8Generated ${generatedLabel}&C&"Calibri"&8Confidential&R&"Calibri"&8Page &P of &N`,
    },
  });

  sheet.columns = [
    { width: 12 }, { width: 13 }, { width: 7 }, { width: 14 }, { width: 34 }, { width: 12 },
    { width: 11 }, { width: 13 }, { width: 10 }, { width: 13 }, { width: 20 }, { width: 13 },
    { width: 15 }, { width: 11 }, { width: 12 }, { width: 13 }, { width: 28 },
    { width: 12 }, { width: 13 }, { width: 20 }, { width: 16 },
  ];

  // Brand band
  sheet.mergeCells("A1:U1");
  const title = sheet.getCell("A1");
  title.value = "KOOS & MIKE CARS";
  title.font = { name: "Calibri", size: 18, bold: true, color: { argb: BRAND.white } };
  title.fill = solid(BRAND.charcoal);
  title.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 34;

  sheet.mergeCells("A2:U2");
  const subtitle = sheet.getCell("A2");
  subtitle.value = "VEHICLE REGISTER   ·   MASTER DATA";
  subtitle.font = { name: "Calibri", size: 10, bold: true, color: { argb: BRAND.goldLight } };
  subtitle.fill = solid(BRAND.charcoal);
  subtitle.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  subtitle.border = { bottom: medium(BRAND.gold) };
  sheet.getRow(2).height = 22;

  sheet.mergeCells("A3:U3");
  const meta = sheet.getCell("A3");
  meta.value = `Generated ${generatedLabel}   ·   ${summary.total} vehicles   ·   ${summary.available} available   ·   ${summary.reserved} reserved   ·   ${summary.inPrep} in prep   ·   Asking value R ${Number(summary.askingValue || 0).toLocaleString()}`;
  meta.font = { name: "Calibri", size: 9, color: { argb: BRAND.muted } };
  meta.fill = solid(BRAND.cream);
  meta.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  meta.border = { bottom: thin() };
  sheet.getRow(3).height = 20;
  sheet.getRow(4).height = 6;

  // Header row
  const headerRow = 5;
  REGISTER_HEADERS.forEach((header, index) => {
    const cell = sheet.getCell(headerRow, index + 1);
    cell.value = header;
    cell.font = { name: "Calibri", size: 9, bold: true, color: { argb: BRAND.ink } };
    cell.fill = solid(BRAND.gold);
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { top: medium(BRAND.charcoal), bottom: medium(BRAND.charcoal) };
  });
  sheet.getRow(headerRow).height = 34;

  const centered = new Set([1, 2, 3, 14, 15, 21]);
  const rightAligned = new Set([6, 12, 13, 16, 18, 19]);
  const moneyColumns = new Set([12, 13, 16, 19]);
  const dateColumns = new Set([2, 15]);

  dataRows.forEach((values, rowIndex) => {
    const rowNumber = headerRow + 1 + rowIndex;
    const fill = solid(rowIndex % 2 === 0 ? BRAND.white : BRAND.warm);
    values.forEach((value, columnIndex) => {
      const cell = sheet.getCell(rowNumber, columnIndex + 1);
      cell.value = value;
      cell.fill = fill;
      cell.font = { name: "Calibri", size: 9, bold: columnIndex === 0 || columnIndex === 13, color: { argb: BRAND.ink } };
      cell.alignment = {
        vertical: "middle",
        horizontal: centered.has(columnIndex + 1) ? "center" : rightAligned.has(columnIndex + 1) ? "right" : "left",
        indent: centered.has(columnIndex + 1) || rightAligned.has(columnIndex + 1) ? 0 : 1,
      };
      cell.border = { top: thin(), bottom: thin(), left: thin(), right: thin() };
      if (moneyColumns.has(columnIndex + 1)) cell.numFmt = MONEY_FORMAT;
      else if (dateColumns.has(columnIndex + 1)) cell.numFmt = DATE_FORMAT;
      else if ([6, 18, 21].includes(columnIndex + 1)) cell.numFmt = "#,##0";
    });
    sheet.getRow(rowNumber).height = 18;
  });

  const lastRow = Math.max(headerRow + 1, headerRow + dataRows.length);

  sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: lastRow, column: REGISTER_HEADERS.length } };

  sheet.addConditionalFormatting({
    ref: `N${headerRow + 1}:N${lastRow}`,
    rules: [
      { type: "expression", formulae: ['$N6="Available"'], style: { fill: solid("FFFFF1D6"), font: { color: { argb: "FF8A5A00" }, bold: true } } },
      { type: "expression", formulae: ['$N6="Reserved"'], style: { fill: solid("FFFDE7C8"), font: { color: { argb: "FF9A5B00" }, bold: true } } },
      { type: "expression", formulae: ['$N6="In Prep"'], style: { fill: solid("FFF4ECDD"), font: { color: { argb: "FF6F5A2E" }, bold: true } } },
      { type: "expression", formulae: ['$N6="Sold"'], style: { fill: solid("FFE7F4EA"), font: { color: { argb: "FF1F7A43" }, bold: true } } },
      { type: "expression", formulae: ['$N6="Removed"'], style: { fill: solid("FFEDEDED"), font: { color: { argb: "FF6B6B6B" }, bold: true } } },
    ],
  });

  sheet.addConditionalFormatting({
    ref: `T${headerRow + 1}:T${lastRow}`,
    rules: [
      { type: "expression", formulae: ['$T6="OK"'], style: { font: { color: { argb: "FF1F7A43" } } } },
      { type: "expression", formulae: ['$T6<>"OK"'], style: { fill: solid("FFFDECEC"), font: { color: { argb: "FFB3261E" }, bold: true } } },
    ],
  });

  // Totals band — gold band with dark ink so the label and figures stay
  // readable in every viewer and in greyscale print.
  const totalsRow = lastRow + 1;
  for (let column = 1; column <= REGISTER_HEADERS.length; column++) {
    const cell = sheet.getCell(totalsRow, column);
    cell.fill = solid(BRAND.gold);
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: BRAND.ink } };
    cell.border = { top: medium(BRAND.charcoal), bottom: medium(BRAND.charcoal) };
  }
  const totalsLabel = sheet.getCell(totalsRow, 1);
  totalsLabel.value = "TOTALS";
  totalsLabel.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  const sumColumn = (dataIndex) =>
    dataRows.reduce((total, row) => total + (Number(row[dataIndex]) || 0), 0);

  [[12, "L", 11], [13, "M", 12], [16, "P", 15], [19, "S", 18]].forEach(([column, letter, dataIndex]) => {
    const cell = sheet.getCell(totalsRow, column);
    // Cached result so the figures show even in viewers that do not recalculate.
    cell.value = {
      formula: `SUBTOTAL(109,${letter}${headerRow + 1}:${letter}${lastRow})`,
      result: sumColumn(dataIndex),
    };
    cell.numFmt = MONEY_FORMAT;
    cell.alignment = { vertical: "middle", horizontal: "right", indent: 1 };
  });
  sheet.getRow(totalsRow).height = 24;

  const footerRow = totalsRow + 2;
  sheet.mergeCells(`A${footerRow}:U${footerRow}`);
  const footer = sheet.getCell(`A${footerRow}`);
  footer.value = "Koos & Mike Cars   ·   Internal stock control   ·   Confidential";
  footer.font = { name: "Calibri", size: 8, color: { argb: BRAND.muted } };
  footer.alignment = { vertical: "middle", horizontal: "center" };
  footer.border = { top: thin() };
  sheet.getRow(footerRow).height = 20;

  sheet.pageSetup.printArea = `A1:U${footerRow}`;
};

export const buildVehicleWorkbook = async (vehicles, { logoUrl = DEFAULT_LOGO_URL } = {}) => {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Koos & Mike Cars";
  workbook.lastModifiedBy = "Koos & Mike Cars";
  workbook.company = "Koos & Mike Cars";
  workbook.title = "K&M Vehicle Register";
  workbook.subject = "Inventory stock register";
  workbook.created = new Date();
  workbook.modified = new Date();

  const summary = stockSummary(vehicles);
  const generatedLabel = new Date().toISOString().slice(0, 10);
  const logo = await fetchLogoBase64(logoUrl);

  // The register is the first sheet so the workbook opens on the full stock
  // list; the overview cover follows as a summary tab.
  buildRegister(workbook, vehicles, summary, generatedLabel);
  buildCover(workbook, summary, generatedLabel, logo);

  return workbook;
};

export const downloadVehicleWorkbook = async (vehicles) => {
  const workbook = await buildVehicleWorkbook(vehicles);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `K&M Vehicle Register ${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
