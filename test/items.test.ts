import { describe, it, expect } from "vitest";
import { createItem, discontinue, searchItems, ValidationError } from "../src/domain/items.ts";
import { tempStore, storeWithItems } from "./helpers/store.ts";

const valid = {
  sku: "nut-m8",
  name: "  M8 nylock nut  ",
  unit: "each",
  unitCost: 18,
  bin: "A-04-3",
};

describe("createItem", () => {
  it("upper-cases the sku and trims the name", () => {
    const store = tempStore();
    const item = createItem(store, valid);
    expect(item.sku).toBe("NUT-M8");
    expect(item.name).toBe("M8 nylock nut");
  });

  it("lower-cases and de-blanks tags", () => {
    const store = tempStore();
    const item = createItem(store, { ...valid, tags: [" Fasteners ", "", "STEEL"] });
    expect(item.tags).toEqual(["fasteners", "steel"]);
  });

  it("defaults the reorder level to zero", () => {
    const store = tempStore();
    expect(createItem(store, valid).reorderLevel).toBe(0);
  });

  it("rejects a sku with a space in it", () => {
    const store = tempStore();
    expect(() => createItem(store, { ...valid, sku: "NUT M8" })).toThrow(ValidationError);
  });

  it("rejects a unit it does not know", () => {
    const store = tempStore();
    expect(() => createItem(store, { ...valid, unit: "pallet" })).toThrow(/unit must be one of/);
  });

  it("rejects a cost that is not whole cents", () => {
    const store = tempStore();
    expect(() => createItem(store, { ...valid, unitCost: 18.5 })).toThrow(/whole number of cents/);
  });

  it("rejects a bin that is not aisle-bay-shelf", () => {
    const store = tempStore();
    expect(() => createItem(store, { ...valid, bin: "shelf 3" })).toThrow(/A-04-2/);
  });

  it("refuses a duplicate sku", () => {
    const store = tempStore();
    createItem(store, valid);
    expect(() => createItem(store, valid)).toThrow(/already exists/);
  });
});

describe("discontinue", () => {
  it("flags the item", () => {
    const store = storeWithItems();
    expect(discontinue(store, "BOLT-M8").discontinued).toBe(true);
  });

  it("complains about an unknown sku", () => {
    const store = storeWithItems();
    expect(() => discontinue(store, "NOPE")).toThrow(/no such sku/);
  });
});

describe("searchItems", () => {
  it("returns everything for an empty query", () => {
    expect(searchItems(storeWithItems(), "  ")).toHaveLength(2);
  });

  it("matches on a substring of the name, case-insensitively", () => {
    const found = searchItems(storeWithItems(), "POLYESTER");
    expect(found.map((i) => i.sku)).toEqual(["ROPE-12"]);
  });

  it("matches on a tag", () => {
    const found = searchItems(storeWithItems(), "rigging");
    expect(found.map((i) => i.sku)).toEqual(["ROPE-12"]);
  });

  it("matches on a substring of the sku", () => {
    const found = searchItems(storeWithItems(), "bolt");
    expect(found.map((i) => i.sku)).toEqual(["BOLT-M8"]);
  });
});
