import { createRequire } from "node:module";
import type { Node, VariableDeclaration } from "typescript";
const require = createRequire(import.meta.url);

// Inspect only the generated program. Never load a tsconfig, filesystem
// imports, ambient declarations or plugins from the project under test.
export function scopeProblem(
  source: string,
  line: (n: number) => number,
  requestGate?: boolean,
) {
  const routes =
    source.includes("playwright") &&
    source.includes(".unroute") &&
    source.includes(".route");
  if (
    source.length > 48000 ||
    (!routes &&
      !source.includes("armRequest") &&
      !source.includes("fs/promises") &&
      !source.includes("deliberatorChecks") &&
      !source.includes(".boundingBox(") &&
      !/\b(?:const|let)\s+\w+\s*=\s*await\b/.test(source) &&
      !/(?:\.launch\s*\(|\bnew\s+Promise\s*\()/.test(source))
  )
    return;
  try {
    const ts: typeof import("typescript") = require("typescript");
    const name = "verification.js";
    const file = ts.createSourceFile(
      name,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    const program = ts.createProgram(
      [name],
      {
        allowJs: true,
        checkJs: true,
        noResolve: true,
        noLib: true,
        noEmit: true,
        types: [],
      },
      {
        getSourceFile: (n) => (n === name ? file : undefined),
        getDefaultLibFileName: () => "",
        writeFile: () => {},
        getCurrentDirectory: () => "",
        getDirectories: () => [],
        getCanonicalFileName: (n) => n,
        useCaseSensitiveFileNames: () => true,
        getNewLine: () => "\n",
        fileExists: (n) => n === name,
        readFile: () => undefined,
      },
    );
    const declarations = new Map<string, VariableDeclaration[]>();
    let invalidComparison: number | undefined;
    let missingBox: { call: number; param: string; name: string } | undefined;
    let impossibleOverlap: { pos: number; edge: string } | undefined;
    let invalidMatcher: number | undefined;
    let missingField:
      | { pos: number; key: string; helper: string; fields: string[] }
      | undefined;
    let unboundGate: number | undefined;
    let invalidRelease: number | undefined;
    const firstRead = new Map<Node, Node>();
    let reread: { first: number; second: number } | undefined;
    function inspectBody(node: Node) {
      if (
        reread ||
        !ts.isAwaitExpression(node) ||
        !ts.isCallExpression(node.expression) ||
        !ts.isPropertyAccessExpression(node.expression.expression)
      )
        return;
      const access = node.expression.expression;
      if (access.name.text !== "json" || !ts.isIdentifier(access.expression))
        return;
      const checker = program.getTypeChecker();
      const decl = checker.getSymbolAtLocation(
        access.expression,
      )?.valueDeclaration;
      if (
        !decl ||
        !ts.isVariableDeclaration(decl) ||
        !(decl.parent.flags & ts.NodeFlags.Const) ||
        !decl.initializer ||
        !ts.isAwaitExpression(decl.initializer)
      )
        return;
      let init: Node = decl.initializer.expression;
      if (ts.isIdentifier(init)) {
        const promise = checker.getSymbolAtLocation(init)?.valueDeclaration;
        if (
          !promise ||
          !ts.isVariableDeclaration(promise) ||
          !(promise.parent.flags & ts.NodeFlags.Const) ||
          !promise.initializer
        )
          return;
        init = promise.initializer;
      }
      if (
        !ts.isCallExpression(init) ||
        !ts.isPropertyAccessExpression(init.expression) ||
        init.expression.name.text !== "waitForResponse"
      )
        return;
      let statement = node as Node;
      while (statement.parent && !ts.isStatement(statement)) {
        if (
          ts.isFunctionLike(statement) ||
          ts.isConditionalExpression(statement) ||
          ts.isBinaryExpression(statement)
        )
          return;
        statement = statement.parent;
      }
      if (
        !ts.isExpressionStatement(statement) &&
        !ts.isVariableStatement(statement)
      )
        return;
      const prior = firstRead.get(decl);
      if (!prior) firstRead.set(decl, statement);
      else if (
        prior.parent === statement.parent &&
        prior !== statement &&
        (ts.isBlock(statement.parent) || ts.isSourceFile(statement.parent))
      )
        reread = { first: prior.getStart(file), second: node.getStart(file) };
    }
    const hasResponses = source.includes("waitForResponse");
    let invalidSync: number | undefined;
    function collect(node: Node) {
      if (
        source.includes("fs/promises") &&
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression)
      ) {
        const decl = program
          .getTypeChecker()
          .getSymbolAtLocation(node.expression)?.valueDeclaration;
        if (
          decl &&
          ts.isVariableDeclaration(decl) &&
          ts.isVariableDeclarationList(decl.parent) &&
          decl.parent.flags & ts.NodeFlags.Const &&
          decl.initializer &&
          ts.isPropertyAccessExpression(decl.initializer) &&
          decl.initializer.name.text === "readFileSync" &&
          ts.isParenthesizedExpression(decl.initializer.expression) &&
          ts.isAwaitExpression(decl.initializer.expression.expression)
        ) {
          const call = decl.initializer.expression.expression.expression;
          if (
            ts.isCallExpression(call) &&
            call.expression.kind === ts.SyntaxKind.ImportKeyword &&
            call.arguments.length === 1 &&
            ts.isStringLiteral(call.arguments[0]) &&
            ["node:fs/promises", "fs/promises"].includes(call.arguments[0].text)
          )
            invalidSync = decl.getStart(file);
        }
      }
      if (hasResponses) inspectBody(node);
      if (
        requestGate === false &&
        unboundGate === undefined &&
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "armRequest" &&
        ts.isAwaitExpression(node.parent) &&
        !program.getTypeChecker().getSymbolAtLocation(node.expression) &&
        !/\b(?:globalThis|global|eval|require)\b/.test(source)
      )
        unboundGate = node.getStart(file);
      if (
        requestGate &&
        invalidRelease === undefined &&
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "release" &&
        ts.isIdentifier(node.expression.expression) &&
        node.arguments[0] &&
        (ts.isObjectLiteralExpression(node.arguments[0]) ||
          ts.isStringLiteral(node.arguments[0]))
      ) {
        const checker = program.getTypeChecker();
        const decl = checker.getSymbolAtLocation(
          node.expression.expression,
        )?.valueDeclaration;
        if (
          decl &&
          ts.isVariableDeclaration(decl) &&
          decl.parent.flags & ts.NodeFlags.Const &&
          decl.initializer
        ) {
          let init = decl.initializer;
          if (
            ts.isConditionalExpression(init) &&
            init.whenFalse.kind === ts.SyntaxKind.NullKeyword
          )
            init = init.whenTrue;
          if (
            ts.isAwaitExpression(init) &&
            ts.isCallExpression(init.expression)
          ) {
            const call = init.expression;
            // Resolve one transparent helper only. A computed mode, spread
            // or conditional wrapper needs runtime evidence.
            const gateMode = () => {
              if (
                !ts.isIdentifier(call.expression) ||
                call.arguments.some(ts.isSpreadElement)
              )
                return;
              const fn = checker.getSymbolAtLocation(
                call.expression,
              )?.valueDeclaration;
              if (!fn && call.expression.text === "armRequest")
                return call.arguments[3];
              if (
                !fn ||
                !ts.isFunctionDeclaration(fn) ||
                fn.body?.statements.length !== 1
              )
                return;
              const statement = fn.body.statements[0];
              if (!ts.isReturnStatement(statement) || !statement.expression)
                return;
              const inner = ts.isAwaitExpression(statement.expression)
                ? statement.expression.expression
                : statement.expression;
              if (
                !ts.isCallExpression(inner) ||
                !ts.isIdentifier(inner.expression) ||
                inner.expression.text !== "armRequest" ||
                checker.getSymbolAtLocation(inner.expression)
                  ?.valueDeclaration ||
                inner.arguments.some(ts.isSpreadElement)
              )
                return;
              const arg = inner.arguments[3];
              if (!arg || !ts.isIdentifier(arg)) return arg;
              const parameter =
                checker.getSymbolAtLocation(arg)?.valueDeclaration;
              if (
                !parameter ||
                !ts.isParameter(parameter) ||
                parameter.parent !== fn ||
                parameter.dotDotDotToken
              )
                return;
              return (
                call.arguments[fn.parameters.indexOf(parameter)] ??
                parameter.initializer
              );
            };
            const mode = gateMode();
            if (mode && ts.isStringLiteral(mode) && mode.text === "response")
              invalidRelease = node.getStart(file);
          }
        }
      }
      // Only a direct awaited local function with one fixed object result.
      // No project types, inferred API schemas or external dependencies.
      if (
        !missingField &&
        ts.isPropertyAccessExpression(node) &&
        !node.questionDotToken &&
        ts.isIdentifier(node.expression) &&
        ts.isCallExpression(node.parent) &&
        ((/^(?:check|compare)$/.test(node.parent.expression.getText(file)) &&
          node.parent.arguments[1] === node &&
          node.parent.arguments[2] &&
          ts.isLiteralExpression(node.parent.arguments[2])) ||
          (/^assert\.(?:strictEqual|equal)$/.test(
            node.parent.expression.getText(file),
          ) &&
            node.parent.arguments[0] === node &&
            node.parent.arguments[1] &&
            ts.isLiteralExpression(node.parent.arguments[1])))
      ) {
        const checker = program.getTypeChecker();
        const decl = checker.getSymbolAtLocation(
          node.expression,
        )?.valueDeclaration;
        if (
          decl &&
          ts.isVariableDeclaration(decl) &&
          decl.parent.flags & ts.NodeFlags.Const &&
          decl.initializer &&
          ts.isAwaitExpression(decl.initializer) &&
          ts.isCallExpression(decl.initializer.expression)
        ) {
          const call = decl.initializer.expression;
          const fn =
            ts.isIdentifier(call.expression) &&
            checker.getSymbolAtLocation(call.expression)?.valueDeclaration;
          if (
            fn &&
            ts.isFunctionDeclaration(fn) &&
            fn.body &&
            !fn.asteriskToken &&
            !fn.modifiers?.some(
              (m) => m.kind === ts.SyntaxKind.ExportKeyword,
            ) &&
            (fn.body.getText(file).match(/\breturn\b/g) ?? []).length === 1
          ) {
            const last = fn.body.statements.at(-1);
            const value =
              last && ts.isReturnStatement(last) ? last.expression : undefined;
            if (
              value &&
              ts.isObjectLiteralExpression(value) &&
              value.properties.length &&
              value.properties.every(
                (p) =>
                  (ts.isPropertyAssignment(p) ||
                    ts.isShorthandPropertyAssignment(p)) &&
                  ts.isIdentifier(p.name),
              )
            ) {
              const fields = value.properties.map((p) => p.name!.getText(file));
              const key = node.name.text;
              if (
                !fields.includes(key) &&
                !(key in Object.prototype) &&
                !fields.includes("__proto__") &&
                !source
                  .slice(decl.end, node.getStart())
                  .split(/[^\w$]+/)
                  .includes(node.expression.text)
              )
                missingField = {
                  pos: node.getStart(),
                  key,
                  helper: call.expression.getText(file),
                  fields,
                };
            }
          }
        }
      }
      // A strict intersection cannot have a common lower and upper
      // bound. Only inspect direct positive assertions on box edges.
      if (
        !impossibleOverlap &&
        source.includes(".boundingBox(") &&
        ts.isCallExpression(node) &&
        /^(?:assert|assert\.ok)$/.test(node.expression.getText(file))
      ) {
        const test = node.arguments[0];
        if (
          test &&
          ts.isBinaryExpression(test) &&
          test.operatorToken.kind === ts.SyntaxKind.LessThanToken &&
          ts.isCallExpression(test.left) &&
          ts.isCallExpression(test.right) &&
          test.left.expression.getText(file) === "Math.max" &&
          test.right.expression.getText(file) === "Math.min"
        ) {
          const lower = new Set(
            test.left.arguments.map((a) => a.getText(file)),
          );
          for (const arg of test.right.arguments) {
            const edge = arg.getText(file);
            if (/^\w+\.(x|y|left|top)$/.test(edge) && lower.has(edge)) {
              impossibleOverlap = { pos: arg.getStart(file), edge };
              break;
            }
          }
        }
      }
      // JavaScript allows missing parameters. Diagnose only a local
      // helper that immediately measures an omitted, unguarded locator.
      if (
        !missingBox &&
        source.includes(".boundingBox(") &&
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        !node.arguments.some((a) => ts.isSpreadElement(a))
      ) {
        const fn = program
          .getTypeChecker()
          .getSymbolAtLocation(node.expression)?.valueDeclaration;
        if (
          fn &&
          ts.isFunctionDeclaration(fn) &&
          fn.body &&
          node.arguments.length < fn.parameters.length
        ) {
          const first = fn.body.statements[0];
          if (first && ts.isVariableStatement(first))
            for (const d of first.declarationList.declarations) {
              const init = d.initializer;
              if (
                !init ||
                !ts.isAwaitExpression(init) ||
                !ts.isCallExpression(init.expression)
              )
                continue;
              const method = init.expression.expression;
              if (
                !ts.isPropertyAccessExpression(method) ||
                method.questionDotToken ||
                method.name.text !== "boundingBox" ||
                !ts.isIdentifier(method.expression)
              )
                continue;
              const param = program
                .getTypeChecker()
                .getSymbolAtLocation(method.expression)?.valueDeclaration;
              if (
                param &&
                ts.isParameter(param) &&
                !param.initializer &&
                !param.dotDotDotToken &&
                fn.parameters.indexOf(param) >= node.arguments.length
              )
                missingBox = {
                  call: node.getStart(file),
                  param: method.expression.text,
                  name: node.expression.text,
                };
            }
        }
      }
      // Playwright compares predicate objects by identity. Only diagnose
      // literal functions or a local const factory returning a fresh function.
      if (
        routes &&
        invalidMatcher === undefined &&
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "unroute" &&
        node.arguments.length
      ) {
        const matcher = node.arguments[0];
        let value: Node = matcher;
        if (
          ts.isCallExpression(matcher) &&
          ts.isIdentifier(matcher.expression)
        ) {
          const decl = program
            .getTypeChecker()
            .getSymbolAtLocation(matcher.expression)?.valueDeclaration;
          if (
            decl &&
            ts.isVariableDeclaration(decl) &&
            ts.isVariableDeclarationList(decl.parent) &&
            decl.parent.flags & ts.NodeFlags.Const &&
            decl.initializer &&
            ts.isArrowFunction(decl.initializer)
          )
            value = decl.initializer.body;
        }
        if (ts.isArrowFunction(value) || ts.isFunctionExpression(value))
          invalidMatcher = matcher.getStart(file);
      }
      if (
        source.includes("deliberatorChecks") &&
        invalidComparison === undefined &&
        ts.isCallExpression(node) &&
        node.arguments.length === 3
      ) {
        const [, a, b] = node.arguments;
        const literal = (v: Node) =>
          ts.isStringLiteralLike(v) ||
          ts.isNumericLiteral(v) ||
          [
            ts.SyntaxKind.TrueKeyword,
            ts.SyntaxKind.FalseKeyword,
            ts.SyntaxKind.NullKeyword,
          ].includes(v.kind);
        if (
          (literal(a) && literal(b)) ||
          (ts.isIdentifier(a) && ts.isIdentifier(b) && a.text === b.text)
        ) {
          const callee = node.expression;
          const binding =
            ts.isIdentifier(callee) &&
            program.getTypeChecker().getSymbolAtLocation(callee)
              ?.valueDeclaration;
          const helper =
            callee.getText(file) === "globalThis.deliberatorChecks.compare" ||
            (binding &&
              ts.isBindingElement(binding) &&
              (binding.propertyName ?? binding.name).getText(file) ===
                "compare" &&
              ts.isVariableDeclaration(binding.parent.parent) &&
              binding.parent.parent.initializer?.getText(file) ===
                "globalThis.deliberatorChecks");
          if (helper) invalidComparison = node.getStart(file);
        }
      }
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.initializer
      ) {
        const id = node.name.text;
        declarations.set(id, [...(declarations.get(id) ?? []), node]);
      }
      ts.forEachChild(node, collect);
    }
    collect(file);
    const at = (pos: number) =>
      line(file.getLineAndCharacterOfPosition(pos).line + 1);
    if (invalidSync !== undefined)
      return (
        "Line " +
        at(invalidSync) +
        ": readFileSync is not exported by fs/promises. Import it from node:fs or await readFile on the promises module. Preserve every file comparison."
      );
    if (reread)
      return (
        "Line " +
        at(reread.second) +
        ": This Playwright response was already read at line " +
        at(reread.first) +
        ". Cache the parsed JSON on the first read before navigation can discard the body. Keep every comparison and report field, using that same value for this response only."
      );
    if (unboundGate !== undefined)
      return (
        "Line " +
        at(unboundGate) +
        ": armRequest is not defined in this browser program. Include its definition before use. For authorized Python local_server checks import playwright_routes from deliberator_runner and prepend it to every affected Node program. Keep the existing browser setup and assertions."
      );
    if (invalidRelease !== undefined)
      return (
        "Line " +
        at(invalidRelease) +
        ": armRequest in response mode must deliver the real response with release(). For a separate simulated error or abort use before mode, wait for the request only and release the simulation. Check real status only in the real-response branch."
      );
    if (missingField)
      return (
        "Line " +
        at(missingField.pos) +
        ": " +
        missingField.helper +
        " returns fields " +
        missingField.fields.join(", ") +
        ", not " +
        missingField.key +
        ". Inspect the returned object and compare its actual reading. Preserve expectations and assertions."
      );
    if (impossibleOverlap)
      return (
        "Line " +
        at(impossibleOverlap.pos) +
        ": strict overlap is impossible because " +
        impossibleOverlap.edge +
        " appears in both Math.max and Math.min. Compare start edges against end edges on the same axis. Preserve the strict assertion."
      );
    if (missingBox)
      return (
        "Line " +
        at(missingBox.call) +
        ": " +
        missingBox.name +
        " omits " +
        missingBox.param +
        " used immediately for boundingBox(). Align the helper parameters with every call. Preserve both locators and all geometry assertions."
      );
    if (invalidMatcher !== undefined)
      return (
        "Line " +
        at(invalidMatcher) +
        ": Playwright unroute receives a new predicate. Save the matcher once before route and reuse that same object and handler in unroute. Preserve interception order and recovery assertions."
      );
    if (invalidComparison !== undefined)
      return (
        "Line " +
        at(invalidComparison) +
        ": comparison has no independent observation. Pass actual application readings and separately derived expectations, never two constants or the same variable. Retain the assertions and measured values."
      );
    for (const d of program.getSemanticDiagnostics(file)) {
      if (
        d.start === undefined ||
        !d.length ||
        ![2304, 2448, 2552].includes(d.code)
      )
        continue;
      const id = source.slice(d.start, d.start + d.length);
      const vars = declarations.get(id);
      if (!vars) continue;
      if (d.code === 2448) {
        const later =
          vars.find(
            (v) =>
              v.getStart() > d.start! &&
              d.relatedInformation?.some(
                (info) =>
                  info.file === file && info.start === v.name.getStart(file),
              ),
          ) ??
          (vars.length === 1 && vars[0].getStart() > d.start!
            ? vars[0]
            : undefined);
        if (later)
          return (
            "Line " +
            at(d.start) +
            ": " +
            id +
            " is used before its local declaration on line " +
            at(later.getStart()) +
            ". Give the later binding a distinct name and update its references. Preserve the earlier binding and all assertions."
          );
      } else if (
        vars.length === 1 &&
        d.start > vars[0].end &&
        ts.isAwaitExpression(vars[0].initializer!) &&
        !source.includes("globalThis") &&
        !source.includes("window.") &&
        ts.isBlock(vars[0].parent.parent.parent) &&
        ts.isTryStatement(vars[0].parent.parent.parent.parent) &&
        d.start >= vars[0].parent.parent.parent.end
      ) {
        return (
          "Line " +
          at(d.start) +
          ": " +
          id +
          " is out of scope after the try block on line " +
          at(vars[0].getStart()) +
          ". Declare a binding before try and assign the actual reading inside it. Preserve failure propagation, cleanup, assertions and output."
        );
      } else if (
        vars.length === 1 &&
        /\.launch\s*\(/.test(vars[0].initializer!.getText(file)) &&
        /^\s*\.\s*(newPage|newContext|contexts|close)\s*\(/.test(
          source.slice(d.start + d.length),
        ) &&
        !source.includes("globalThis")
      ) {
        return (
          "Line " +
          at(d.start) +
          ": " +
          id +
          " is out of scope. The browser is local to the launch block on line " +
          at(vars[0].getStart()) +
          ". Pass it into the helper or declare the binding in shared scope and assign at launch. Preserve cleanup and assertions."
        );
      }
    }
    const last = file.statements.at(-1);
    if (
      last &&
      ts.isFunctionDeclaration(last) &&
      last.body &&
      last.name &&
      ["run", "main"].includes(last.name.text) &&
      last.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword) &&
      !last.modifiers.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
      last.body.getText(file).includes("chromium.launch(") &&
      !new RegExp("\\b" + last.name.text + "\\b").test(
        source.slice(0, last.getStart(file)),
      )
    )
      return (
        "Line " +
        at(last.getStart(file)) +
        ": Browser entry " +
        last.name.text +
        " is only defined. Invoke it, propagate rejection to the process exit and require real observations."
      );
  } catch {
    // TypeScript is a development dependency. Runtime checks remain authoritative.
  }
}
