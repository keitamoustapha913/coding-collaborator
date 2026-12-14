import { createRequire } from "node:module";
import type { RuleClue } from "./understanding.ts";

const compare = new Map([
  ["<", "below"],
  ["<=", "at most"],
  [">", "above"],
  [">=", "at least"],
  ["===", "equal to"],
  ["!==", "different from"],
]);
const require = createRequire(import.meta.url);

// Read simple guards from syntax only. Never run application code, copy
// arbitrary literals or infer what a true/false return means to its caller.
export function guardClues(path: string, body: string): RuleClue[] {
  if (
    !/\.[cm]?[jt]sx?$/i.test(path) ||
    !/\bif\s*\(\s*[\w.]+\s*(?:[<>]=?|===|!==)\s*-?\d/.test(body)
  )
    return [];
  let ts: typeof import("typescript");
  try {
    ts = require("typescript");
  } catch {
    return [];
  }
  const clues: RuleClue[] = [];
  try {
    const file = ts.createSourceFile(path, body, ts.ScriptTarget.Latest);
    const visit = (node: import("typescript").Node) => {
      if (clues.length >= 12) return;
      if (ts.isIfStatement(node) && ts.isBinaryExpression(node.expression)) {
        const { left, right, operatorToken } = node.expression;
        const op = compare.get(operatorToken.getText(file));
        const name = left.getText(file),
          value = right.getText(file);
        const first = ts.isBlock(node.thenStatement)
          ? node.thenStatement.statements[0]
          : node.thenStatement;
        const out =
          first && ts.isReturnStatement(first)
            ? first.expression?.getText(file)
            : undefined;
        const effect =
          first && ts.isThrowStatement(first)
            ? "raises an error"
            : out === "false" || out === "true"
              ? "returns " + out
              : out?.match(/^\w+\.status\((4\d\d)\)(?:\.|$)/)
                ? "returns a client error"
                : "";
        if (
          effect &&
          op &&
          /^[a-zA-Z_]\w{1,28}(?:\.\w{1,28}){0,2}$/.test(name) &&
          !/password|secret|token|key|auth|pin|credential|\d{5}/i.test(name) &&
          /^-?\d{1,4}(?:\.\d{1,4})?$/.test(value)
        ) {
          const words = name
            .replace(/([a-z])([A-Z])/g, "$1 $2")
            .replace(/[._]/g, " ")
            .toLowerCase();
          clues.push({
            text:
              "If " +
              words +
              " is " +
              op +
              " " +
              value +
              ", the code " +
              effect +
              ".",
            source:
              path +
              "#L" +
              (file.getLineAndCharacterOfPosition(node.getStart(file)).line +
                1),
          });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  } catch {
    return [];
  }
  return clues;
}
