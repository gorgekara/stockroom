/*
 * The importer for the old system's CSV exports.
 *
 * It is JavaScript because it was written before the rest of this was
 * TypeScript, and it has not been converted because the only thing that calls
 * it is a script somebody runs twice a year and nobody wants to be the person
 * who broke the twice-a-year script. checkJs is off in tsconfig, so nothing in
 * here is checked at all.
 */

import { readFileSync } from "node:fs";

export function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = lines[0].split(",").map((h) => h.trim());

  return lines.slice(1).map((line) => {
    const cells = splitLine(line);
    const row = {};
    headers.forEach((header, i) => {
      row[header] = cells[i] === undefined ? "" : cells[i];
    });
    return row;
  });
}

function splitLine(line) {
  const cells = [];
  let current = "";
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }

  cells.push(current);
  return cells;
}

/* Old system money is "12.34" or "$12.34" or occasionally "12.34 " with a tab. */
export function centsFromLegacy(value) {
  const cleaned = String(value).replace(/[^0-9.-]/g, "").trim();
  if (cleaned === "") return 0;
  return Math.round(parseFloat(cleaned) * 100);
}

export function itemsFromFile(path) {
  const rows = parseCsv(readFileSync(path, "utf8"));

  return rows.map((row) => ({
    sku: (row.SKU || row.Code || "").trim().toUpperCase(),
    name: (row.Description || row.Name || "").trim(),
    unit: (row.UOM || "each").toLowerCase(),
    unitCost: centsFromLegacy(row.Cost || row.UnitCost),
    reorderLevel: parseInt(row.ReorderLevel || "0", 10) || 0,
    bin: (row.Bin || row.Location || "").trim().toUpperCase(),
    tags: (row.Category || "")
      .split("/")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  }));
}
