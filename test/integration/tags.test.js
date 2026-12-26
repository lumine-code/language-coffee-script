const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const fs = require("fs");
const { Range } = require("lumine");
const inspection = require.resolve("../../spec/helpers/syntax-inspection");

async function tagGroups(editor) {
  const groups = await editor.analyzeSyntax(inspection, "tags");
  return groups.map((group) => ({
    ...group,
    captures: group.captures.map((capture) => ({
      ...capture,
      node: { ...capture.node, range: Range.fromObject(capture.node.range) },
    })),
  }));
}

const packagePath = (name) => {
  const sibling = path.resolve(__dirname, "../../..", name);
  return fs.existsSync(sibling) ? sibling : name;
};
const fixtures = require("../../spec/fixtures/symbols.json");

describe("language-coffee-script buffer symbol queries", () => {
  let grammars;
  let editor;

  beforeEach(async () => {
    const pack = await lumine.packages.activatePackage(path.resolve(__dirname, "../.."));
    grammars = pack.grammars;
  });

  afterEach(() => editor?.destroy());

  async function captures(scopeName, text) {
    const grammar = grammars.find((candidate) => candidate.scopeName === scopeName);
    assert.notEqual(grammar, undefined);
    editor = await lumine.workspace.open();
    editor.setGrammar(grammar);
    editor.setText(text);
    assert.equal(editor.getPath(), undefined);
    assert.equal(await editor.whenGrammarSettled(), true);
    const groups = await tagGroups(editor);
    if (fixtures[scopeName]?.noSymbols) {
      assert.equal(editor.hasGrammarQuery("tagsQuery"), false);
      assert.deepEqual(groups, []);
      return [];
    }
    const scopes = fixtures[scopeName]?.injectedScopes ?? [scopeName];
    const matching = groups.filter(({ grammar }) => scopes.includes(grammar.scopeName));
    assert.equal(matching.length, scopes.length);
    return matching.flatMap(({ captures }) => captures);
  }

  function expectSymbol(result, symbol) {
    const candidates = result
      .filter(
        (capture) =>
          capture.name === "name" && capture.node.text === (symbol.captureText ?? symbol.name),
      )
      .map((capture) => ({
        capture,
        definition: result.find(
          (candidate) =>
            candidate.name === `definition.${symbol.tag}` &&
            candidate.node.range.containsRange(capture.node.range),
        ),
      }))
      .filter(
        ({ capture, definition }) =>
          definition || capture.setProperties?.["symbol.tag"] === symbol.tag,
      );
    assert.ok(candidates.length > 0, `${symbol.name} (${symbol.tag})`);
    for (const { capture, definition } of candidates) {
      assert.equal(capture.node.range.isEmpty(), false);
      if (definition) {
        assert.equal(definition.node.range.isEmpty(), false);
        assert.ok(definition.node.startPosition.row <= capture.node.startPosition.row);
      }
    }
  }

  for (const [scopeName, fixture] of Object.entries(fixtures)) {
    it(`finds useful ${scopeName} declarations without calls, comments or arguments`, async () => {
      const result = await captures(scopeName, fixture.text);
      for (const symbol of fixture.symbols) expectSymbol(result, symbol);
      const names = result
        .filter((capture) => capture.name === "name")
        .map(({ node }) => node.text);
      for (const absent of fixture.absent ?? []) assert.ok(!names.includes(absent));
    });

    if (fixture.noSymbols) continue;

    it(`updates ${scopeName} symbols and positions in an unsaved buffer`, async () => {
      const result = await captures(scopeName, fixture.text);
      const symbol = fixture.symbols[0];
      const original = result.find(
        (capture) =>
          capture.name === "name" && capture.node.text === (symbol.captureText ?? symbol.name),
      );
      const before = { ...original.node.startPosition };
      const renamed = `${symbol.name}Updated`;
      editor.setText(`\n${fixture.text.split(symbol.name).join(renamed)}`);
      assert.equal(await editor.whenGrammarSettled(), true);
      const groups = await tagGroups(editor);
      const scopes = fixture.injectedScopes ?? [scopeName];
      const current = groups
        .filter(({ grammar }) => scopes.includes(grammar.scopeName))
        .flatMap(({ captures }) => captures);
      const renamedSymbol = {
        ...symbol,
        name: renamed,
        captureText: symbol.captureText?.split(symbol.name).join(renamed),
      };
      expectSymbol(current, renamedSymbol);
      const next = current.find(
        (capture) =>
          capture.name === "name" && capture.node.text === (renamedSymbol.captureText ?? renamed),
      );
      assert.equal(next.node.startPosition.row, before.row + 1);
      assert.equal(next.node.startPosition.column, before.column);
      assert.equal(
        current.some(
          (capture) =>
            capture.name === "name" && capture.node.text === (symbol.captureText ?? symbol.name),
        ),
        false,
      );
    });
  }
  it("classifies named arrows once and omits calls and anonymous arrows", async () => {
    const result = await captures("source.coffee", "formatter = (value) -> value");
    expectSymbol(result, { name: "formatter", tag: "function" });
    assert.deepEqual(
      result.filter(({ name }) => name === "name").map(({ node }) => node.text),
      ["formatter"],
    );
    editor.destroy();
    const anonymous = await captures("source.coffee", "items.map (value) -> value");
    assert.deepEqual(
      anonymous.filter(({ name }) => name === "name"),
      [],
    );
  });

  it("includes injected CoffeeScript declarations in a literate buffer", async () => {
    await lumine.packages.activatePackage(packagePath("language-html"));
    const grammar = grammars.find(({ scopeName }) => scopeName === "source.litcoffee");
    editor = await lumine.workspace.open();
    editor.setGrammar(grammar);
    editor.setText("A literate example.\n\n    greet = (name) -> name\n");
    assert.equal(await editor.whenGrammarSettled(), true);
    const groups = await tagGroups(editor);
    const coffee = groups.find(({ grammar }) => grammar.scopeName === "source.coffee");
    assert.notEqual(coffee, undefined);
    expectSymbol(coffee.captures, { name: "greet", tag: "function" });
    assert.equal(coffee.captures.find(({ name }) => name === "name").node.startPosition.row, 2);
  });
});
