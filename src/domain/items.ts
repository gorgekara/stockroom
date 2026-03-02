import type { Item, Unit } from "../types.ts";
import type { JsonStore } from "../store/json-store.ts";

const UNITS: Unit[] = ["each", "kg", "litre", "metre"];

/** Bins are aisle-bay-shelf, e.g. "A-04-2". */
const BIN = /^[A-Z]-\d{2}-\d$/;

export interface NewItem {
  sku: string;
  name: string;
  unit: string;
  unitCost: number;
  reorderLevel?: number;
  tags?: string[];
  bin: string;
}

export class ValidationError extends Error {
  readonly field: string;

  constructor(message: string, field: string) {
    super(message);
    this.name = "ValidationError";
    this.field = field;
  }
}

export function createItem(store: JsonStore, input: NewItem): Item {
  const sku = input.sku.trim().toUpperCase();

  if (!/^[A-Z0-9-]{3,20}$/.test(sku)) {
    throw new ValidationError(
      "sku must be 3 to 20 characters of A-Z, 0-9 and hyphen",
      "sku",
    );
  }
  if (!input.name.trim()) {
    throw new ValidationError("name is required", "name");
  }
  if (!UNITS.includes(input.unit as Unit)) {
    throw new ValidationError(`unit must be one of ${UNITS.join(", ")}`, "unit");
  }
  if (!Number.isInteger(input.unitCost) || input.unitCost < 0) {
    throw new ValidationError("unitCost must be a whole number of cents", "unitCost");
  }
  if (!BIN.test(input.bin)) {
    throw new ValidationError("bin must look like A-04-2", "bin");
  }

  const item: Item = {
    sku,
    name: input.name.trim(),
    unit: input.unit as Unit,
    unitCost: input.unitCost,
    reorderLevel: input.reorderLevel ?? 0,
    tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
    bin: input.bin,
    discontinued: false,
  };

  store.addItem(item);
  return item;
}

export function discontinue(store: JsonStore, sku: string): Item {
  const item = store.item(sku);
  if (!item) throw new ValidationError(`no such sku: ${sku}`, "sku");
  item.discontinued = true;
  return item;
}

/** Free-text search over sku, name and tags. Case-insensitive, substring. */
export function searchItems(store: JsonStore, query: string): Item[] {
  const q = query.trim().toLowerCase();
  if (!q) return store.items();

  return store.items().filter(
    (item) =>
      item.sku.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q) ||
      item.tags.some((tag) => tag.includes(q)),
  );
}
