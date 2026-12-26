const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const inspection = require.resolve("../../spec/helpers/syntax-inspection");
const rootSummary = (editor, types = []) => editor.analyzeSyntax(inspection, "root", { types });
const scopesAt = (editor, position) => editor.analyzeSyntax(inspection, "scopes", { position });

const packagePath = (name) => {
  const sibling = path.resolve(__dirname, "../../..", name);
  return fs.existsSync(sibling) ? sibling : name;
};

describe("CoffeeScript Tree-sitter grammars", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-html");
    await lumine.packages.activatePackage("language-javascript");
    await lumine.packages.activatePackage("language-coffee-script");
  });

  async function openFixture(name) {
    const editor = await lumine.workspace.open(path.join(__dirname, "../../spec/fixtures", name));
    await editor.whenGrammarSettled();
    return editor;
  }

  it("parses and highlights CoffeeScript", async () => {
    const editor = await openFixture("sample.coffee");
    const root = await rootSummary(editor, ["class_definition"]);

    assert.equal(editor.getGrammar().scopeName, "source.coffee");
    assert.equal(root.nodes.class_definition.length, 2);
    assert.ok((await scopesAt(editor, [0, 2])).includes("comment.line.number-sign.coffee"));
    assert.ok((await scopesAt(editor, [20, 7])).includes("entity.name.type.class.coffee"));
  });

  it("parses Literate CoffeeScript and injects indented code", async () => {
    const editor = await openFixture("sample.litcoffee");

    assert.equal(editor.getGrammar().scopeName, "source.litcoffee");
    assert.equal((await rootSummary(editor)).hasError, false);
    assert.ok((await scopesAt(editor, [0, 1])).includes("markup.heading.litcoffee"));
    assert.ok((await scopesAt(editor, [4, 5])).includes("variable.other.coffee"));
  });

  it("keeps code after a short HTML comment in Literate CoffeeScript", async () => {
    const editor = await lumine.workspace.open();
    try {
      editor.setGrammar(lumine.grammars.grammarForScopeName("source.litcoffee"));
      editor.setText("<!-->\n\n    square = (x) -> x * x\n");
      await editor.whenGrammarSettled();
      const root = await rootSummary(editor, ["indented_code_block"]);
      assert.equal(root.hasError, false);
      assert.deepEqual(root.nodes.indented_code_block, ["    square = (x) -> x * x\n"]);
      assert.ok((await scopesAt(editor, [2, 5])).includes("variable.other.coffee"));
    } finally {
      editor.destroy();
    }
  });

  it("routes CoffeeScript aliases to the matching dialect", () => {
    for (const alias of ["coffee", "coffee-script", "coffeescript", "cson"]) {
      assert.equal(
        lumine.grammars.treeSitterGrammarForLanguageString(alias)?.scopeName,
        "source.coffee",
      );
    }
    assert.equal(
      lumine.grammars.treeSitterGrammarForLanguageString("litcoffee")?.scopeName,
      "source.litcoffee",
    );
  });

  it("injects canonical languages into embedded source", async () => {
    await lumine.packages.activatePackage(packagePath("language-regex"));
    const editor = await lumine.workspace.open();
    try {
      editor.setGrammar(lumine.grammars.grammarForScopeName("source.coffee"));
      editor.setText(
        "html = ```html\n<h1>Heading</h1>\n```\njs = `const value = 1;`\npattern = /a+/\n",
      );
      await editor.whenGrammarSettled();
      assert.deepEqual(await editor.analyzeSyntax(inspection, "injectionScopes"), [
        "source.js",
        "source.regexp",
        "text.html.basic",
      ]);
    } finally {
      editor.destroy();
    }
  });
});
