import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JsonStore } from "../src/store/json-store.ts";
import { tempStore, BOLT } from "./helpers/store.ts";

function fileWith(contents: string): string {
  const file = join(mkdtempSync(join(tmpdir(), "stockroom-")), "db.json");
  writeFileSync(file, contents, "utf8");
  return file;
}

describe("JsonStore", () => {
  it("starts empty when the file does not exist", () => {
    const store = new JsonStore(join(mkdtempSync(join(tmpdir(), "stockroom-")), "nope.json"));
    expect(store.items()).toEqual([]);
  });

  it("fills in the fields an older file did not have", () => {
    const file = fileWith(
      JSON.stringify({ items: [{ sku: "A-1", name: "a", unit: "each", unitCost: 1, bin: "A-01-1" }], movements: [] }),
    );
    expect(new JsonStore(file).item("A-1")).toMatchObject({ reorderLevel: 0, tags: [], discontinued: false });
  });

  it("round-trips through save", () => {
    const file = join(mkdtempSync(join(tmpdir(), "stockroom-")), "db.json");
    const store = new JsonStore(file);
    store.addItem(structuredClone(BOLT));
    store.save();
    expect(new JsonStore(file).item("BOLT-M8")!.name).toBe(BOLT.name);
  });

  it("writes the file with a trailing newline", () => {
    const file = join(mkdtempSync(join(tmpdir(), "stockroom-")), "db.json");
    const store = new JsonStore(file);
    store.save();
    expect(readFileSync(file, "utf8").endsWith("\n")).toBe(true);
  });

  it("refuses a duplicate sku", () => {
    const store = tempStore({ items: [structuredClone(BOLT)] });
    expect(() => store.addItem(structuredClone(BOLT))).toThrow(/already exists/);
  });

  it("names the file when the database is malformed", () => {
    const file = fileWith('{"movements": []}');
    expect(() => new JsonStore(file)).toThrow(new RegExp(file.replace(/[.]/g, "\\.")));
  });
});
