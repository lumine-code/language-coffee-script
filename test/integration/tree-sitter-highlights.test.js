const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const inspection = require.resolve("../../spec/helpers/syntax-inspection");

const HIGHLIGHTS_PATH = path.join(__dirname, "../..", "grammars", "coffeescript-highlights.scm");

describe("CoffeeScript Tree-sitter highlights", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-coffee-script");
  });

  afterEach(() => editor?.destroy());

  async function setUp(text) {
    editor = await lumine.workspace.open("parameters.coffee");
    editor.setText(text);
    await editor.whenGrammarSettled();
  }

  async function rawCaptures(startRow, endRow) {
    return editor.analyzeSyntax(inspection, "rawHighlights", { startRow, endRow });
  }

  it("preserves direct and instance parameter scopes", async () => {
    const source = "fn = (direct, @member) -> null";
    await setUp(source);

    const scopesAt = async (needle) => {
      const column = source.indexOf(needle);
      return editor.analyzeSyntax(inspection, "scopes", { position: [0, column] });
    };
    assert.ok((await scopesAt("direct")).includes("variable.parameter.coffee"));
    assert.ok((await scopesAt("member")).includes("variable.parameter.coffee"));
  });

  it("keeps a 6000-parameter parent leaf-rooted with local tile captures", async () => {
    const parameters = Array.from(
      { length: 6000 },
      (_, index) => `parameter_${index} = """\r\nvalue_${index}\r\n"""`,
    );
    await setUp(`generated = (${parameters.join(", ")}) -> null`);
    assert.equal(editor.getLastBufferRow(), 12000);
    assert.equal((await editor.analyzeSyntax(inspection, "root")).hasError, false);

    const captures = await rawCaptures(5997, 6003);
    const parameterCaptures = captures.filter(
      (capture) => capture.name === "variable.parameter.coffee",
    );
    assert.ok(captures.length <= 20);
    assert.equal(new Set(parameterCaptures.map((capture) => capture.node.id)).size, 3);
    assert.equal(
      parameterCaptures.every(
        (capture) =>
          capture.node.startPosition.row >= 5997 && capture.node.startPosition.row < 6003,
      ),
      true,
    );

    const query = fs.readFileSync(HIGHLIGHTS_PATH, "utf8");
    assert.ok(query.includes('(#is? test.typeAt "parent.parent parameter")'));
    assert.ok(query.includes('(#is? test.typeAt "parent.parent.parent parameter")'));
    assert.doesNotMatch(query, /\(parameters\s+\(parameter/);
  });
});
