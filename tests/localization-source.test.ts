import { API, documentURIToFileName } from "typescript/unstable/sync";
import {
  getTokenPosOfNode, isJSDoc, isRegularExpressionLiteral, isStringLiteral, isTemplateLiteralToken, visitEachChild, type Node,
} from "typescript/unstable/ast";
import { expect, it } from "vitest";

const files = Object.keys(import.meta.glob([
  "/src/**/*.ts", "!/src/i18n/locales/**", "!/src/**/tests/**", "!/src/**/*.{test,spec}.ts", "!/src/cheats.ts",
]));
const data = import.meta.glob(["/src/meta/**/*.json", "/src/levels/**/*.json", "/levels/**/*.json"], {
  eager: true, import: "default",
});
const menuArt = import.meta.glob<string>("/art/menu/*.svg", { eager: true, query: "?raw", import: "default" });
const cyrillic = /\p{Script=Cyrillic}/u;

it("keeps Cyrillic literals in the locale catalogs and developer cheats", () => {
  const api = new API();
  try {
    const config = documentURIToFileName(new URL("../tsconfig.json", import.meta.url).href);
    const program = api.updateSnapshot({ openProjects: [config] }).getProject(config)?.program;
    expect(program).toBeDefined();
    expect(files.length).toBeGreaterThan(0);
    expect(files).toContain("/src/meta/index.ts");
    expect(Object.keys(data)).toEqual(expect.arrayContaining(["/src/meta/economy.json", "/levels/level-13.json"]));

    const violations: string[] = [];
    for (const file of files) {
      const source = program!.getSourceFile({ uri: new URL(`..${file}`, import.meta.url).href });
      if (!source) throw new Error(`Could not parse ${file}`);
      function visit(node: Node): Node {
        if (isJSDoc(node)) return node;
        if ((isStringLiteral(node) || isTemplateLiteralToken(node) || isRegularExpressionLiteral(node))
          && cyrillic.test(node.text)) {
          const line = source!.text.slice(0, getTokenPosOfNode(node, source!)).split("\n").length;
          violations.push(`${file}:${line} ${node.text}`);
        }
        visitEachChild(node, visit);
        return node;
      }
      visit(source);
    }
    for (const [file, content] of Object.entries(data)) {
      if (cyrillic.test(JSON.stringify(content))) violations.push(file);
    }
    for (const [file, content] of Object.entries(menuArt)) {
      if (cyrillic.test(content)) violations.push(file);
    }

    expect(violations).toEqual([]);
  } finally {
    api.close();
  }
});
