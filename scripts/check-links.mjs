import ts from "typescript";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
const errors = [];
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(file);
      continue;
    }
    if (!/\.[tj]sx?$/.test(file)) continue;
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    function check(n) {
      if (ts.isJsxAttribute(n)) {
        const key = n.name.getText(source),
          value = n.initializer;
        if (key === "target" && value?.getText(source).includes("_blank"))
          errors.push(file + ": external target");
        if (key === "href") {
          let v = value && ts.isJsxExpression(value) ? value.expression : value;
          while (
            v &&
            ts.isBinaryExpression(v) &&
            v.operatorToken.kind === ts.SyntaxKind.PlusToken
          )
            v = v.left;
          if (!v || !ts.isStringLiteralLike(v) || !/^\/(?![\/\\])/.test(v.text))
            errors.push(
              file + ": href must start with a literal internal path",
            );
        }
      }
      if (
        ts.isCallExpression(n) &&
        ["open", "window.open", "globalThis.open"].includes(
          n.expression.getText(source),
        )
      )
        errors.push(file + ": window.open is disabled");
      ts.forEachChild(n, check);
    }
    check(source);
  }
}
walk("frontend/src");
if (errors.length) throw Error(errors.join("\n"));
