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

