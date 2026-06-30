/*
 * Regenerates data/seed.json.
 *
 * Deterministic on purpose: same output every run, so a diff on the seed file
 * means somebody changed this script rather than that the clock moved. The
 * generator is a plain LCG for the same reason.
 */

import { writeFileSync } from "node:fs";

let state = 20260304;
const rand = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

const CATALOGUE = [
  ["BOLT-M8", "M8 hex bolt, 40mm", "each", 42, 400, "A-04-2", ["fasteners", "steel"]],
  ["BOLT-M10", "M10 hex bolt, 60mm", "each", 78, 250, "A-04-3", ["fasteners", "steel"]],
  ["NUT-M8", "M8 nylock nut", "each", 18, 600, "A-05-1", ["fasteners", "steel"]],
  ["WASH-M8", "M8 flat washer", "each", 6, 900, "A-05-2", ["fasteners"]],
  ["SCREW-4X40", "4x40 countersunk screw", "each", 11, 1200, "A-06-1", ["fasteners"]],
  ["ROPE-12", "12mm polyester rope", "metre", 315, 50, "C-01-1", ["rigging"]],
  ["ROPE-16", "16mm polyester rope", "metre", 480, 40, "C-01-2", ["rigging"]],
  ["SHACK-8", "8mm bow shackle", "each", 1240, 30, "C-02-1", ["rigging", "steel"]],
  ["THIMB-12", "12mm rope thimble", "each", 340, 40, "C-02-2", ["rigging"]],
  ["TAPE-DUCT", "Duct tape, 50mm x 30m", "each", 890, 24, "B-01-1", ["consumables"]],
  ["TAPE-MASK", "Masking tape, 24mm", "each", 310, 40, "B-01-2", ["consumables"]],
  ["GLOVE-L", "Riggers gloves, large", "each", 1850, 20, "B-02-1", ["ppe"]],
  ["GLOVE-XL", "Riggers gloves, XL", "each", 1850, 20, "B-02-2", ["ppe"]],
  ["HELM-WHT", "Hard hat, white", "each", 3400, 12, "B-03-1", ["ppe"]],
  ["VEST-HV", "Hi-vis vest", "each", 1200, 30, "B-03-2", ["ppe"]],
  ["OIL-CHAIN", "Chain oil, 1L", "litre", 1450, 12, "D-01-1", ["lubricants"]],
  ["GREASE-EP", "EP2 grease, 500g", "each", 980, 15, "D-01-2", ["lubricants"]],
  ["SOLV-DEG", "Degreaser, 5L", "litre", 2600, 8, "D-02-1", ["chemicals"]],
  ["PAINT-PRIM", "Zinc primer, 4L", "litre", 5200, 6, "D-02-2", ["chemicals"]],
  ["BLADE-SAW", "Reciprocating saw blade", "each", 640, 25, "E-01-1", ["tools"]],
  ["DRILL-6", "6mm HSS drill bit", "each", 380, 30, "E-01-2", ["tools"]],
  ["DRILL-8", "8mm HSS drill bit", "each", 460, 30, "E-01-3", ["tools"]],
  ["STRAP-25", "25mm ratchet strap, 4m", "each", 1690, 20, "C-03-1", ["rigging"]],
  ["CHAIN-6", "6mm short link chain", "metre", 720, 60, "C-03-2", ["rigging", "steel"]],
  ["PADLK-40", "40mm brass padlock", "each", 1580, 10, "E-02-1", ["security"]],
];

const items = CATALOGUE.map(([sku, name, unit, unitCost, reorderLevel, bin, tags]) => ({
  sku,
  name,
  unit,
  unitCost,
  reorderLevel,
  tags,
  bin,
  discontinued: sku === "GLOVE-XL",
}));

/* Auckland, so +13:00 through daylight saving and +12:00 after 5 April. */
const offset = (month) => (month <= 4 ? "+13:00" : "+12:00");
const stamp = (month, day, hour, minute) =>
  `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T` +
  `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00${offset(month)}`;

const movements = [];
let counter = 0;
const push = (m) => {
  counter += 1;
  movements.push({
    id: `MV-${m.at.slice(0, 10).replace(/-/g, "")}-${String(counter).padStart(4, "0")}`,
    ...m,
  });
};

/* Opening receipts, first week of March. */
for (const item of items) {
  const day = between(2, 6);
  push({
    sku: item.sku,
    kind: "receipt",
    quantity: item.reorderLevel * between(2, 5),
    unitCost: item.unitCost,
    at: stamp(3, day, between(8, 11), between(0, 59)),
    reference: `PO-${1000 + between(1, 9)}`,
  });
}

/* Five months of picking, with the occasional top-up and return. */
for (let month = 3; month <= 7; month += 1) {
  for (let day = 7; day <= 27; day += 2) {
    const howMany = between(2, 5);
    for (let n = 0; n < howMany; n += 1) {
      const item = pick(items.filter((i) => !i.discontinued));
      push({
        sku: item.sku,
        kind: "pick",
        quantity: -between(1, Math.max(2, Math.floor(item.reorderLevel / 4))),
        unitCost: item.unitCost,
        at: stamp(month, day, between(7, 16), between(0, 59)),
        reference: `SO-${2000 + between(1, 400)}`,
      });
    }

    if (rand() < 0.25) {
      const item = pick(items);
      push({
        sku: item.sku,
        kind: "receipt",
        quantity: item.reorderLevel * between(1, 3),
        unitCost: Math.round(item.unitCost * (0.94 + rand() * 0.18)),
        at: stamp(month, day, between(8, 12), between(0, 59)),
        reference: `PO-${1000 + between(10, 90)}`,
      });
    }

    if (rand() < 0.08) {
      const item = pick(items);
      push({
        sku: item.sku,
        kind: "return",
        quantity: between(1, 4),
        unitCost: item.unitCost,
        at: stamp(month, day, between(13, 16), between(0, 59)),
        reference: `SO-${2000 + between(1, 400)}`,
        note: "customer return, unopened",
      });
    }
  }
}

movements.sort((a, b) => new Date(a.at) - new Date(b.at));

/* Two counts. The March one was clean; the June one is why STK-118 exists. */
const stockTakes = [
  {
    id: "ST-2026-03",
    at: stamp(3, 31, 16, 30),
    countedBy: "dana",
    lines: items.slice(0, 12).map((item) => ({
      sku: item.sku,
      counted: balanceAt(item.sku, stamp(3, 31, 16, 30)),
    })),
  },
  {
    id: "ST-2026-06",
    at: stamp(6, 30, 17, 0),
    countedBy: "priya",
    lines: items.map((item) => {
      const truth = balanceAt(item.sku, stamp(6, 30, 17, 0));
      const drift = rand() < 0.3 ? between(-6, 4) : 0;
      return { sku: item.sku, counted: Math.max(0, truth + drift) };
    }),
  },
];

function balanceAt(sku, at) {
  const cutoff = new Date(at).getTime();
  return movements
    .filter((m) => m.sku === sku && new Date(m.at).getTime() <= cutoff)
    .reduce((sum, m) => sum + m.quantity, 0);
}

writeFileSync(
  "data/seed.json",
  JSON.stringify({ items, movements, stockTakes }, null, 2) + "\n",
);

console.log(`${items.length} items, ${movements.length} movements, ${stockTakes.length} stock takes`);
