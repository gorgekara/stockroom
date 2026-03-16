/**
 * Runtime configuration, from the environment with defaults that work.
 */

export interface Config {
  /** Where the JSON database lives. */
  dataFile: string;
  /** Port for `npm run serve`. */
  port: number;
  /** Rows per page in the reports. */
  pageSize: number;
  /**
   * Write every movement to an audit log as well as the database.
   *
   * TODO: the audit log itself. See STK-118.
   */
  enableAuditLog: boolean;
  /** Value stock at weighted average cost rather than at the item's list cost. */
  valuationMethod: "weighted-average" | "list";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    dataFile: env.STOCKROOM_DATA ?? "data/stockroom.json",
    port: Number(env.PORT ?? 8080),
    pageSize: Number(env.STOCKROOM_PAGE_SIZE ?? 20),
    enableAuditLog: env.STOCKROOM_AUDIT === "1",
    valuationMethod:
      env.STOCKROOM_VALUATION === "list" ? "list" : "weighted-average",
  };
}
