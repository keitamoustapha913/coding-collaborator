import { isDeepStrictEqual } from "node:util";
import type { Check, Observation } from "./workspace.ts";

// Loaded only by generated scripts opting into the local runner API.
// No new dependencies, files, browser contexts or permissions.
const prefix = "@@deliberator.compare ";
const javascript = `
globalThis.deliberatorChecks=Object.freeze({
  compare(label,actual,expected){
    console.log("${prefix}"+JSON.stringify([label,actual,expected],(_,v)=>{
      if(typeof v==="undefined"||typeof v==="function"||typeof v==="symbol"||
        (typeof v==="number"&&!Number.isFinite(v)))throw Error("Use JSON readings");
      if(v&&typeof v==="object"&&!Array.isArray(v)&&![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error("Compare plain JSON values, awaiting async readings first");
      return v;
    }));
  },
  async until(read,ready,ms=5000){
    const end=Date.now()+Math.min(ms,30000);
    do{
      const value=await read();
      if(await ready(value))return value;
      await new Promise(resolve=>setTimeout(resolve,50));
    }while(Date.now()<end);
    throw Error("Readiness condition timed out");
  }
});
`;
const python = `
import json,time
def compare(label,actual,expected):
    print("${prefix}"+json.dumps([label,actual,expected],allow_nan=False,separators=(',',':')),flush=True)
def until(read,ready,ms=5000):
    end=time.monotonic()+min(ms,30000)/1000
    while True:
        value=read()
        if ready(value): return value
        if time.monotonic()>=end: raise TimeoutError("Readiness condition timed out")
        time.sleep(.05)
`;
export function usesLibrary(c: Check) {
  return c.runtime === "node"
    ? /\bglobalThis\.deliberatorChecks\b/.test(c.script)
    : c.runtime === "python" &&
        /^\s*(?:from\s+deliberator_checks\s+import|import\s+deliberator_checks\b)/m.test(
          c.script,
        );
}
// A shared import opts every isolated process into comparison reporting.
// Only flag simple, unaliased imports with no reference left in that process.
// Dynamic dispatch and the actual observations still need runtime validation.
export function missingComparison(check: Check) {
  if (!usesLibrary(check)) return false;
  const declaration =
    check.runtime === "python"
      ? /^[ \t]*from[ \t]+deliberator_checks[ \t]+import[ \t]+(?:until[ \t]*,[ \t]*)?compare(?:[ \t]*,[ \t]*until)?[ \t]*$/m
      : /\b(?:const|let|var)\s*\{\s*(?:until\s*,\s*)?compare(?:\s*,\s*until)?\s*\}\s*=\s*globalThis\.deliberatorChecks\b/;
  if (!declaration.test(check.script)) return false;
  return !/\bcompare\b/.test(check.script.replace(declaration, ""));
}

export function withLibrary(check: Check, script: string) {
  if (!usesLibrary(check)) return script;
  if (check.runtime === "node") return javascript + script;
  return (
    "import types,sys\nm=types.ModuleType('deliberator_checks')\nexec(" +
    JSON.stringify(python) +
    ",m.__dict__)\nsys.modules[m.__name__]=m\nexec(compile(" +
    JSON.stringify(script) +
    ",'<verification>','exec'),{'__name__':'__main__'})"
  );
}

// The runner compares values itself. A printed "passed" or zero exit cannot
// overwrite a mismatch. Review must still verify the source and expectation.
// Python serializes arbitrary-size integers exactly. Node 24 exposes the
// source literal to the reviver, before a Number can round adjacent IDs.
const display = (value: unknown) =>
  JSON.stringify(value, (_, v) =>
    typeof v === "bigint" ? v.toString() + " (integer)" : v,
  );
// Only live, parsed comparisons can authorize a fixture diagnosis.
// Keep these labels out of persistent evidence and model handoffs.
// Only a live, parsed mismatch can identify a possible representation error.
// Values still fail strict comparison. Never infer this from printed text.
const numericFlags = new WeakMap<Observation, Map<number, number>>();
export function flagMismatches(o: Observation) {
  return numericFlags.get(o);
}
const comparisonLabels = new WeakMap<Observation, string[]>();
export function liveComparisons(observation: Observation) {
  return comparisonLabels.get(observation);
}
const emptyReports = new WeakSet<Observation>();
export function emptyReport(o: Observation) {
  return emptyReports.has(o);
}
export function compareReadings(
  o: Observation,
  runtime?: Check["runtime"],
): Observation {
  if (!o.ok || o.exit !== 0) return o;
  const labels: string[] = [];
  // Compare every pair before deduplicating the display. Preserve each
  // label and position, and always show a mismatch in full.
  const seen = new Map<string, { index: number; value: unknown }>();
  const compact = o.output.length > 16000;
  const flags = new Map<number, number>();
  let otherMismatch = false;
  let malformed = false;
  let count = 0,
    failed = false;
  const repeated = new Map<string, { line: number; index: number }>();
  const references = new Map<number, number>();
  const lines = o.output.split("\n").map((line, position) => {
    if (!line.includes(prefix)) return line;
    try {
      if (!line.startsWith(prefix)) throw Error();
      const row = JSON.parse(
        line.slice(prefix.length),
        (_, v, context?: { source?: string }) => {
          if (
            typeof v === "number" &&
            (!Number.isFinite(v) ||
              (Number.isInteger(v) && !Number.isSafeInteger(v)))
          ) {
            if (
              runtime === "python" &&
              context?.source &&
              /^-?\d+$/.test(context.source)
            )
              return BigInt(context.source);
            throw Error();
          }
          return v;
        },
      );
      if (
        !Array.isArray(row) ||
        row.length !== 3 ||
        typeof row[0] !== "string" ||
        !row[0].trim() ||
        row[0].length > 160
      )
        throw Error();
      const [label, actual, expected] = row;
      const match = isDeepStrictEqual(actual, expected);
      labels.push(label);
      count++;
      if (!match) {
        failed = true;
        if (
          typeof expected === "boolean" &&
          Object.is(actual, Number(expected))
        )
          flags.set(count - 1, actual);
        else otherMismatch = true;
      }
      if (compact && match) {
        const first = repeated.get(line);
        if (first) {
          references.set(first.line, first.index);
          return "= #" + first.index;
        }
        repeated.set(line, { line: position, index: count });
      }
      const value = display(actual);
      if (compact && match && value.length >= 120) {
        const prior = seen.get(value);
        if (prior && isDeepStrictEqual(prior.value, actual))
          return (
            JSON.stringify(label) +
            " actual same as comparison " +
            prior.index +
            " = expected"
          );
        seen.set(value, { index: count, value: actual });
        return (
          JSON.stringify(label) +
          " actual (comparison " +
          count +
          ") " +
          value +
          " = expected"
        );
      }
      return (
        JSON.stringify(label) +
        " actual " +
        value +
        (match ? " = expected" : " != expected " + display(expected))
      );
    } catch {
      malformed = true;
      failed = true;
      return "Invalid comparison record";
    }
  });
  for (const [line, index] of references)
    lines[line] = "#" + index + " " + lines[line];
  const output = lines.join("\n");
  const observation =
    !count || failed
      ? {
          ...o,
          ok: false,
          exit: 1,
          output: !count ? "No valid comparison records. " + output : output,
        }
      : { ...o, output, comparisonsChecked: count };
  if (!count && !malformed) emptyReports.add(observation);
  if (count && !malformed) comparisonLabels.set(observation, labels);
  if (!malformed && !otherMismatch && flags.size)
    numericFlags.set(observation, flags);
  return observation;
}
