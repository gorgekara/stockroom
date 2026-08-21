import { describe, it, expect, beforeEach } from "vitest";
import { onHand, averageCost, levels, belowReorder } from "../src/domain/stock.ts";
import { record, pick, resetIds } from "../src/domain/movements.ts";
import { storeWithItems } from "./helpers/store.ts";

beforeEach(resetIds);

const at = (day: string) => `2026-0${day}T09:00:00+13:00`;

describe("onHand", () => {
  it("is zero for a sku that has never moved", () => {
    expect(onHand(storeWithItems(), "BOLT-M8")).toBe(0);
  });

  it("sums the movements", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 400, at: at("3-04"), reference: "PO-1" });
    pick(store, { sku: "BOLT-M8", quantity: 120, at: at("3-09"), reference: "SO-1" });
    expect(onHand(store, "BOLT-M8")).toBe(280);
  });

  it("respects an as-of cutoff", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 400, at: at("3-04"), reference: "PO-1" });
    pick(store, { sku: "BOLT-M8", quantity: 120, at: at("3-09"), reference: "SO-1" });
    expect(onHand(store, "BOLT-M8", at("3-05"))).toBe(400);
  });
});

describe("averageCost", () => {
  it("is the price paid when there has only been one receipt", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 100, unitCost: 40, at: at("3-04"), reference: "PO-1" });
    expect(averageCost(store.movementsFor("BOLT-M8"))).toBe(40);
  });

  it("weights two receipts by quantity", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 100, unitCost: 40, at: at("3-04"), reference: "PO-1" });
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 300, unitCost: 60, at: at("3-11"), reference: "PO-2" });
    expect(averageCost(store.movementsFor("BOLT-M8"))).toBe(55);
  });

  it("is not moved by a pick", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 100, unitCost: 40, at: at("3-04"), reference: "PO-1" });
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 300, unitCost: 60, at: at("3-11"), reference: "PO-2" });
    pick(store, { sku: "BOLT-M8", quantity: 200, at: at("3-14"), reference: "SO-1" });
    expect(averageCost(store.movementsFor("BOLT-M8"))).toBe(55);
  });

  it("resets to zero once everything has left", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 100, unitCost: 40, at: at("3-04"), reference: "PO-1" });
    pick(store, { sku: "BOLT-M8", quantity: 100, at: at("3-14"), reference: "SO-1" });
    expect(averageCost(store.movementsFor("BOLT-M8"))).toBe(0);
  });

  it("is zero for a sku that has never moved", () => {
    expect(averageCost([])).toBe(0);
  });
});

describe("levels", () => {
  it("returns a row per item, in sku order", () => {
    expect(levels(storeWithItems()).map((l) => l.sku)).toEqual(["BOLT-M8", "ROPE-12"]);
  });

  it("carries the balance and the average cost", () => {
    const store = storeWithItems();
    record(store, { sku: "ROPE-12", kind: "receipt", quantity: 200, unitCost: 300, at: at("3-04"), reference: "PO-1" });
    const rope = levels(store).find((l) => l.sku === "ROPE-12")!;
    expect(rope).toMatchObject({ onHand: 200, averageCost: 300 });
  });
});

describe("belowReorder", () => {
  it("includes a sku sitting on its reorder level", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 100, at: at("3-04"), reference: "PO-1" });
    expect(belowReorder(store).map((l) => l.sku)).toContain("BOLT-M8");
  });

  it("excludes a sku above its reorder level", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 101, at: at("3-04"), reference: "PO-1" });
    expect(belowReorder(store).map((l) => l.sku)).not.toContain("BOLT-M8");
  });

  it("leaves discontinued items out", () => {
    const store = storeWithItems();
    store.item("BOLT-M8")!.discontinued = true;
    expect(belowReorder(store).map((l) => l.sku)).toEqual(["ROPE-12"]);
  });

  it("puts the worst shortfall first", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 90, at: at("3-04"), reference: "PO-1" });
    record(store, { sku: "ROPE-12", kind: "receipt", quantity: 10, at: at("3-04"), reference: "PO-1" });
    expect(belowReorder(store).map((l) => l.sku)).toEqual(["ROPE-12", "BOLT-M8"]);
  });
});

describe("writing stock off", () => {
  it("reduces the units and leaves the average cost alone", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 100, unitCost: 300, at: at("3-04"), reference: "PO-1" });
    record(store, { sku: "BOLT-M8", kind: "adjustment", quantity: -10, at: at("3-20"), reference: "damaged" });

    expect(onHand(store, "BOLT-M8")).toBe(90);
    expect(averageCost(store.movementsFor("BOLT-M8"))).toBe(300);
  });

  it("does not raise the valuation when the list cost has moved", () => {
    const store = storeWithItems();
    store.item("BOLT-M8")!.unitCost = 450;
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 100, unitCost: 300, at: at("3-04"), reference: "PO-1" });
    record(store, { sku: "BOLT-M8", kind: "adjustment", quantity: -10, at: at("3-20"), reference: "damaged" });

    expect(averageCost(store.movementsFor("BOLT-M8"))).toBe(300);
  });
});
