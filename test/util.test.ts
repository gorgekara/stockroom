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

describe("formatMoney", () => {
  it("puts the cents after the point", () => {
    expect(formatMoney(1234)).toBe("$12.34");
  });

  it("pads a single cent", () => {
    expect(formatMoney(1205)).toBe("$12.05");
  });

  it("handles zero", () => {
    expect(formatMoney(0)).toBe("$0.00");
  });

  it("puts the sign in front of the dollar", () => {
    expect(formatMoney(-1234)).toBe("-$12.34");
  });
});

describe("roundCents", () => {
  it("rounds half away from zero", () => {
    expect(roundCents(2.5)).toBe(3);
    expect(roundCents(-2.5)).toBe(-3);
  });
});

describe("dates", () => {
  it("counts whole days between two moments", () => {
    expect(daysBetween("2026-03-01T00:00:00Z", "2026-03-11T06:00:00Z")).toBe(10);
  });

  it("never counts backwards", () => {
    expect(daysBetween("2026-03-11T00:00:00Z", "2026-03-01T00:00:00Z")).toBe(0);
  });

  it("treats the cutoff itself as included", () => {
    expect(atOrBefore("2026-03-04T09:00:00+13:00", "2026-03-04T09:00:00+13:00")).toBe(true);
  });

  it("sorts oldest first", () => {
    const sorted = [{ at: "2026-03-09T00:00:00Z" }, { at: "2026-03-04T00:00:00Z" }].sort(byTime);
    expect(sorted[0].at).toBe("2026-03-04T00:00:00Z");
  });

  it("gives the day a local timestamp falls on", () => {
    expect(dayKey("2026-03-04T09:12:00+13:00")).toBe("2026-03-04");
  });

  it("gives the day for a late-evening local timestamp", () => {
    expect(dayKey("2026-03-04T23:40:00+13:00")).toBe("2026-03-04");
  });
});
