import type { Movement, MovementKind } from "../types.ts";
import type { JsonStore } from "../store/json-store.ts";
import { ValidationError } from "./items.ts";

export interface NewMovement {
  sku: string;
  kind: MovementKind;
  /**
   * Positive for every kind except `adjustment`, where the caller supplies the
   * sign because only the caller knows which way the correction goes. A
   * write-off is negative; a found-on-the-shelf correction is positive.
   */
  quantity: number;
  unitCost?: number;
  at?: string;
  reference: string;
  note?: string;
}

/**
 * Picks leave the warehouse. Receipts and returns come in. An adjustment goes
 * whichever way the caller said, which is why it is in neither list.
 */
const NEGATIVE: MovementKind[] = ["pick"];
const SIGNED: MovementKind[] = ["adjustment"];

let counter = 0;

function nextId(at: string): string {
  counter += 1;
  return `MV-${at.slice(0, 10).replace(/-/g, "")}-${String(counter).padStart(4, "0")}`;
}

/** Only used by the tests, so two runs cannot see each other's ids. */
export function resetIds(): void {
  counter = 0;
}

export function record(store: JsonStore, input: NewMovement): Movement {
  const item = store.item(input.sku);
  if (!item) throw new ValidationError(`no such sku: ${input.sku}`, "sku");

  /*
   * Two rules rather than one, because an adjustment is the only kind whose
   * direction the caller decides. Everything else keeps the check it always
   * had, message included: a pick of zero or less is still an error and still
   * says so the same way.
   */
  if (SIGNED.includes(input.kind)) {
    if (!Number.isFinite(input.quantity) || input.quantity === 0) {
      throw new ValidationError("adjustment quantity must not be zero", "quantity");
    }
  } else if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new ValidationError("quantity must be greater than zero", "quantity");
  }

  const at = input.at ?? new Date().toISOString();
  const signed = NEGATIVE.includes(input.kind) ? -input.quantity : input.quantity;

  const movement: Movement = {
    id: nextId(at),
    sku: item.sku,
    kind: input.kind,
    quantity: signed,
    unitCost: input.unitCost ?? item.unitCost,
    at,
    reference: input.reference,
    note: input.note,
  };

  store.addMovement(movement);
  return movement;
}

/**
 * A pick that would take the balance below zero is refused. The warehouse can
 * be wrong about what is on the shelf, but it cannot be wrong in that
 * direction without somebody noticing, so this is a real error rather than a
 * warning.
 */
export function pick(store: JsonStore, input: Omit<NewMovement, "kind">): Movement {
  const onHand = store
    .movementsFor(input.sku)
    .reduce((sum, m) => sum + m.quantity, 0);

  if (onHand < input.quantity) {
    throw new ValidationError(
      `cannot pick ${input.quantity} of ${input.sku}: ${onHand} on hand`,
      "quantity",
    );
  }

  return record(store, { ...input, kind: "pick" });
}
