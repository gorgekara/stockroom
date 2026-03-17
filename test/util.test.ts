import { describe, it, expect } from "vitest";
import { paginate } from "../src/util/paginate.ts";
import { formatMoney, roundCents } from "../src/util/money.ts";
import { dayKey, daysBetween, atOrBefore, byTime } from "../src/util/dates.ts";

const rows = Array.from({ length: 25 }, (_, i) => i + 1);

describe("paginate", () => {
  it("gives the first ten rows for page one", () => {
    expect(paginate(rows, 1, 10).rows).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("gives the second ten for page two", () => {
    expect(paginate(rows, 2, 10).rows).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it("gives the short last page", () => {
    expect(paginate(rows, 3, 10).rows).toEqual([21, 22, 23, 24, 25]);
  });

  it("reports the totals", () => {
    expect(paginate(rows, 1, 10)).toMatchObject({ total: 25, totalPages: 3, pageSize: 10 });
  });

  it("clamps a page below one", () => {
    expect(paginate(rows, 0, 10).page).toBe(1);
  });

  it("clamps a page past the end", () => {
    expect(paginate(rows, 99, 10).page).toBe(3);
  });

  it("says one page for an empty list", () => {
    expect(paginate([], 1, 10)).toMatchObject({ rows: [], totalPages: 1, total: 0 });
  });
});

