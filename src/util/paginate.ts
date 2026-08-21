/**
 * Paging for the report commands and the HTTP endpoints.
 *
 * Pages are 1-based everywhere they are visible: the CLI takes `--page 2`, the
 * API takes `?page=2`, and the JSON says `page: 2`. Nobody outside this file
 * should be doing arithmetic on a page number.
 */

export interface Page<T> {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function paginate<T>(rows: T[], page: number, pageSize: number): Page<T> {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const clamped = Math.min(Math.max(1, Math.trunc(page)), totalPages);
  const start = (clamped - 1) * pageSize;

  return {
    rows: rows.slice(start, start + pageSize),
    page: clamped,
    pageSize,
    total: rows.length,
    totalPages,
  };
}
