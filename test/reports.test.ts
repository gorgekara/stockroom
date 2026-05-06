import { describe, it, expect, beforeEach } from "vitest";
import { lowStock, valuation, variance, history, ageing, toCsv } from "../src/reports/index.ts";
import { record, pick, resetIds } from "../src/domain/movements.ts";
import { tempStore, BOLT, ROPE } from "./helpers/store.ts";

beforeEach(resetIds);

const at = (day: string) => `2026-0${day}T09:00:00+13:00`;

function stocked() {
  const store = tempStore({ items: [structuredClone(BOLT), structuredClone(ROPE)] });
  record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 400, unitCost: 40, at: at("3-04"), reference: "PO-1" });
  record(store, { sku: "ROPE-12", kind: "receipt", quantity: 30, unitCost: 300, at: at("3-04"), reference: "PO-1" });
  pick(store, { sku: "BOLT-M8", quantity: 350, at: at("3-19"), reference: "SO-7" });
  return store;
}

describe("lowStock", () => {
  it("lists what is below its reorder level", () => {
    expect(lowStock(stocked()).rows.map((r) => r.sku)).toEqual(["ROPE-12", "BOLT-M8"]);
  });

  it("says how short each one is", () => {
    const rope = lowStock(stocked()).rows.find((r) => r.sku === "ROPE-12")!;
    expect(rope).toMatchObject({ onHand: 30, reorderLevel: 50, shortBy: 20 });
  });

  it("carries the last receipt", () => {
    expect(lowStock(stocked()).rows[0].lastReceived).toBe(at("3-04"));
  });

  it("is empty when everything is stocked", () => {
    const store = tempStore({ items: [structuredClone(BOLT)] });
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 9000, at: at("3-04"), reference: "PO-1" });
    expect(lowStock(store).rows).toEqual([]);
  });
});

describe("valuation", () => {
  it("values each sku at its average cost", () => {
    const bolt = valuation(stocked())!.rows.find((r) => r.sku === "BOLT-M8")!;
    expect(bolt).toMatchObject({ onHand: 50, unitValue: 40, totalValue: 2000 });
  });

  it("totals the rows", () => {
    expect(valuation(stocked())!.total).toBe(2000 + 9000);
  });

  it("leaves out anything with no stock", () => {
    const store = stocked();
    pick(store, { sku: "BOLT-M8", quantity: 50, at: at("3-20"), reference: "SO-8" });
    expect(valuation(store)!.rows.map((r) => r.sku)).toEqual(["ROPE-12"]);
  });

  it("returns null when there is nothing on any shelf", () => {
    expect(valuation(tempStore({ items: [structuredClone(BOLT)] }))).toBeNull();
  });

  it("respects an as-of date", () => {
    expect(valuation(stocked(), at("3-10"))!.rows.find((r) => r.sku === "BOLT-M8")!.onHand).toBe(400);
  });
});

describe("variance", () => {
  function counted(lines: { sku: string; counted: number }[]) {
    const store = stocked();
    store.addStockTake({
      id: "ST-2026-03",
      at: "2026-03-31T16:30:00+13:00",
      countedBy: "dana",
      lines,
    });
    return store;
  }

  it("reports the drift against the ledger", () => {
    const result = variance(counted([{ sku: "BOLT-M8", counted: 46 }]), "ST-2026-03");
    expect(result.rows).toEqual([
      expect.objectContaining({ sku: "BOLT-M8", expected: 50, counted: 46, variance: -4 }),
    ]);
  });

  it("prices the drift at the average cost", () => {
    const result = variance(counted([{ sku: "BOLT-M8", counted: 46 }]), "ST-2026-03");
    expect(result.rows![0].valueAtRisk).toBe(-160);
  });

  it("leaves out the skus that counted right", () => {
    const result = variance(
      counted([{ sku: "BOLT-M8", counted: 50 }, { sku: "ROPE-12", counted: 28 }]),
      "ST-2026-03",
    );
    expect(result.rows!.map((r) => r.sku)).toEqual(["ROPE-12"]);
  });

  it("puts the biggest money first", () => {
    const result = variance(
      counted([{ sku: "BOLT-M8", counted: 40 }, { sku: "ROPE-12", counted: 28 }]),
      "ST-2026-03",
    );
    expect(result.rows!.map((r) => r.sku)).toEqual(["ROPE-12", "BOLT-M8"]);
  });

  it("reports the day the count was taken", () => {
    const result = variance(counted([{ sku: "BOLT-M8", counted: 46 }]), "ST-2026-03");
    expect(result.day).toBe("2026-03-31");
  });

  it("refuses an unknown take rather than throwing", () => {
    expect(variance(stocked(), "ST-NOPE")).toMatchObject({ ok: false });
  });

  it("refuses a take that counted an unknown sku", () => {
    const result = variance(counted([{ sku: "GHOST", counted: 1 }]), "ST-2026-03");
    expect(result.error).toMatch(/unknown sku GHOST/);
  });
});

describe("history", () => {
  it("runs the balance forward", () => {
    expect(history(stocked(), "BOLT-M8").rows.map((r) => r.balance)).toEqual([400, 50]);
  });

  it("throws on an unknown sku", () => {
    expect(() => history(stocked(), "GHOST")).toThrow(/no such sku/);
  });
});

describe("ageing", () => {
  it("buckets by how long since the last movement", () => {
    const rows = ageing(stocked(), "2026-04-20T09:00:00+12:00");
    expect(rows.find((r) => r.sku === "ROPE-12")!.bucket).toBe("31-90");
  });

  it("puts the stalest first", () => {
    expect(ageing(stocked(), "2026-04-20T09:00:00+12:00")[0].sku).toBe("ROPE-12");
  });
});

describe("toCsv", () => {
  it("writes a header from the first row", () => {
    expect(toCsv([{ sku: "A", qty: 1 }])).toBe("sku,qty\nA,1\n");
  });

  it("quotes a cell with a comma in it", () => {
    expect(toCsv([{ name: "bolt, hex" }])).toBe('name\n"bolt, hex"\n');
  });

  it("doubles an embedded quote", () => {
    expect(toCsv([{ name: 'the "good" rope' }])).toBe('name\n"the ""good"" rope"\n');
  });

  it("is empty for no rows", () => {
    expect(toCsv([])).toBe("");
  });
});
