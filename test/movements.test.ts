import { describe, it, expect, beforeEach } from "vitest";
import { record, pick, resetIds } from "../src/domain/movements.ts";
import { ValidationError } from "../src/domain/items.ts";
import { storeWithItems } from "./helpers/store.ts";

beforeEach(resetIds);

const ref = { reference: "PO-1001", at: "2026-03-04T09:12:00+13:00" };

describe("record", () => {
  it("stores a receipt as a positive quantity", () => {
    const store = storeWithItems();
    expect(record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 500, ...ref }).quantity).toBe(500);
  });

  it("stores a pick as a negative quantity", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 500, ...ref });
    expect(record(store, { sku: "BOLT-M8", kind: "pick", quantity: 20, ...ref }).quantity).toBe(-20);
  });

  it("falls back to the item's cost when none is given", () => {
    const store = storeWithItems();
    expect(record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 10, ...ref }).unitCost).toBe(42);
  });

  it("keeps the cost it was given", () => {
    const store = storeWithItems();
    const m = record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 10, unitCost: 39, ...ref });
    expect(m.unitCost).toBe(39);
  });

  it("builds an id from the date and a counter", () => {
    const store = storeWithItems();
    expect(record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 1, ...ref }).id)
      .toBe("MV-20260304-0001");
  });

  it("refuses an unknown sku", () => {
    const store = storeWithItems();
    expect(() => record(store, { sku: "NOPE", kind: "receipt", quantity: 1, ...ref }))
      .toThrow(ValidationError);
  });

  it("refuses a quantity of zero", () => {
    const store = storeWithItems();
    expect(() => record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 0, ...ref }))
      .toThrow(/greater than zero/);
  });
});

describe("pick", () => {
  it("takes stock off the balance", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 500, ...ref });
    pick(store, { sku: "BOLT-M8", quantity: 30, ...ref });
    expect(store.movementsFor("BOLT-M8").reduce((s, m) => s + m.quantity, 0)).toBe(470);
  });

  it("refuses to go below zero", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 10, ...ref });
    expect(() => pick(store, { sku: "BOLT-M8", quantity: 11, ...ref })).toThrow(/10 on hand/);
  });

  it("allows a pick that takes it to exactly zero", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 10, ...ref });
    expect(pick(store, { sku: "BOLT-M8", quantity: 10, ...ref }).quantity).toBe(-10);
  });
});

describe("adjustments", () => {
  it("carries the sign the caller gave it", () => {
    const store = storeWithItems();
    record(store, { sku: "BOLT-M8", kind: "receipt", quantity: 100, ...ref });
    const off = record(store, { sku: "BOLT-M8", kind: "adjustment", quantity: -10, ...ref });
    expect(off.quantity).toBe(-10);
  });

  it("refuses a quantity of zero", () => {
    const store = storeWithItems();
    expect(() => record(store, { sku: "BOLT-M8", kind: "adjustment", quantity: 0, ...ref }))
      .toThrow(/must not be zero/);
  });

  it("still refuses a negative pick", () => {
    const store = storeWithItems();
    expect(() => record(store, { sku: "BOLT-M8", kind: "pick", quantity: -5, ...ref }))
      .toThrow(/greater than zero/);
  });
});
