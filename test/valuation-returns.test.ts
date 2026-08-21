import { describe, it, expect } from "vitest";
import { record, pick } from "../src/domain/movements.ts";
import { averageCost } from "../src/domain/stock.ts";
import { tempStore, ROPE } from "./helpers/store.ts";

describe("a return after a price rise", () => {
  it("comes back at the cost it left at, not the current list cost", () => {
    // The item's list cost has risen from 300 to 450 since the stock was bought.
    const store = tempStore({ items: [{ ...structuredClone(ROPE), unitCost: 450 }] });

    record(store, { sku: "ROPE-12", kind: "receipt", quantity: 100, unitCost: 300,
                    at: "2026-03-04T09:00:00+13:00", reference: "PO-1" });
    pick(store, { sku: "ROPE-12", quantity: 60,
                  at: "2026-03-20T09:00:00+13:00", reference: "SO-1" });
    record(store, { sku: "ROPE-12", kind: "return", quantity: 10,
                    at: "2026-03-25T09:00:00+13:00", reference: "SO-1" });

    // 50 units on the shelf, all bought at 300.
    expect(averageCost(store.movementsFor("ROPE-12"))).toBe(300);
  });
});
