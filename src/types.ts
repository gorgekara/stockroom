/** The shapes everything else agrees on. */

export type Unit = "each" | "kg" | "litre" | "metre";

export interface Item {
  sku: string;
  name: string;
  unit: Unit;
  /** Cents. Money is never a float in here. */
  unitCost: number;
  reorderLevel: number;
  tags: string[];
  /** Bin the item lives in, e.g. "A-04-2". */
  bin: string;
  discontinued: boolean;
}

export type MovementKind = "receipt" | "pick" | "adjustment" | "return";

export interface Movement {
  id: string;
  sku: string;
  kind: MovementKind;
  /** Signed. Receipts and returns are positive, picks are negative. */
  quantity: number;
  /** Cents per unit at the time of the movement. Picks carry the cost they consumed. */
  unitCost: number;
  /** ISO 8601 with an offset, e.g. "2026-03-04T09:12:00+13:00". */
  at: string;
  reference: string;
  note?: string;
}

export interface Database {
  items: Item[];
  movements: Movement[];
  stockTakes: never[];
}
