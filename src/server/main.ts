/**
 * A read-only HTTP view of the reports, on node:http.
 *
 * No framework. It serves six routes and returns JSON, and the day it needs
 * middleware is the day it should get a framework rather than the day it should
 * grow one here.
 */

import { createServer } from "node:http";
import { loadConfig } from "../config.ts";
import { JsonStore } from "../store/json-store.ts";
import { levels, onHand } from "../domain/stock.ts";
import { lowStock, valuation, variance, history, ageing } from "../reports/index.ts";

const config = loadConfig();

function json(body: unknown, status = 200) {
  return { status, body: JSON.stringify(body, null, 2) };
}

function route(store: JsonStore, url: URL): { status: number; body: string } {
  const path = url.pathname.replace(/\/$/, "") || "/";
  const page = Number(url.searchParams.get("page") ?? 1);

  if (path === "/" || path === "/health") {
    return json({ ok: true, items: store.items().length });
  }

  if (path === "/levels") {
    return json(levels(store, url.searchParams.get("asOf") ?? undefined));
  }

  if (path === "/low") {
    return json(lowStock(store, page));
  }

  if (path === "/value") {
    const result = valuation(store, url.searchParams.get("asOf") ?? undefined);
    return result ? json(result) : { status: 204, body: "" };
  }

  if (path === "/ageing") {
    return json(ageing(store));
  }

  const stocktake = path.match(/^\/stocktake\/([\w-]+)$/);
  if (stocktake) {
    const result = variance(store, stocktake[1]);
    return json(result, result.ok ? 200 : 404);
  }

  const sku = path.match(/^\/items\/([\w-]+)$/);
  if (sku) {
    const item = store.item(sku[1]);
    if (!item) return json({ error: "not found" }, 404);
    return json({ ...item, onHand: onHand(store, item.sku) });
  }

  const movements = path.match(/^\/items\/([\w-]+)\/history$/);
  if (movements) {
    return json(history(store, movements[1], page));
  }

  return json({ error: "not found" }, 404);
}

const store = new JsonStore(config.dataFile);

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

  try {
    const { status, body } = route(store, url);
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body);
  } catch (error) {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: String(error instanceof Error ? error.message : error) }));
  }
}).listen(config.port, () => {
  console.log(`stockroom on http://localhost:${config.port}`);
});
