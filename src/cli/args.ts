/**
 * Argument parsing, hand-rolled.
 *
 * A dependency was the obvious call and it is still the obvious call, but this
 * is forty lines and the alternative was arguing about which one for a week.
 */

export interface Parsed {
  command: string;
  positional: string[];
  flags: Record<string, string | boolean>;
}

export function parseArgs(argv: string[]): Parsed {
  const [command = "help", ...rest] = argv;
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];

    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }

    const name = arg.slice(2);
    const next = rest[i + 1];

    if (next === undefined || next.startsWith("--")) {
      flags[name] = true;
    } else {
      flags[name] = next;
      i += 1;
    }
  }

  return { command, positional, flags };
}

export function flagNumber(
  flags: Parsed["flags"],
  name: string,
  fallback: number,
): number {
  const value = flags[name];
  if (typeof value !== "string") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
