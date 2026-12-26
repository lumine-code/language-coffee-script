const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("Conservative coffee-script indentation", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-coffee-script");
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.coffee"));
    editor.update({ tabLength: 4, softTabs: true });
    await editor.whenGrammarSettled();
  });

  afterEach(() => editor?.destroy());

  for (const [name, source, row, columns] of [
    ["an open array", "values = [\n]", 0, 4],
    ["a complete expression", "values = [1, 2]", 0, 0],
    ["interpolation in an open array", 'values = ["#{value}",\n]', 0, 4],
    ["a literal", 'value = "([{"', 0, 0],
    ["a comment", "# ([{", 0, 0],
    ["a nested body", "values = [\n    1\n]", 1, 4],
  ]) {
    it(`keeps the intended level after ${name}`, async () => {
      editor.setText(source);
      await editor.whenGrammarSettled();
      editor.setCursorBufferPosition([row, Infinity]);
      editor.insertText("\n", { autoIndent: true, autoIndentNewline: true });
      await editor.whenGrammarSettled();
      assert.equal(editor.lineTextForBufferRow(row + 1), " ".repeat(columns));
      assert.equal(editor.getCursorBufferPosition().column, columns);
    });
  }

  it("dedents a closing delimiter only when it is typed at the start of a row", async () => {
    editor.setText("values = [" + "\n    ");
    await editor.whenGrammarSettled();
    editor.setCursorBufferPosition([1, Infinity]);
    editor.insertText("]", { autoIndent: true, autoDecreaseIndent: true });
    await editor.whenGrammarSettled();
    assert.equal(editor.lineTextForBufferRow(1), "]");
  });

  it("preserves multiline literal contents during explicit reindent", async () => {
    const source = 'text = """first\n\tkeep this tab\n  keep these spaces\n"""\n';
    editor.setText(source);
    await editor.whenGrammarSettled();
    editor.getBuffer().clearUndoStack();
    editor.autoIndentBufferRows(0, editor.getLastBufferRow() - 1);
    await editor.whenGrammarSettled();
    assert.equal(editor.getText(), source);
    editor.autoIndentBufferRows(0, editor.getLastBufferRow() - 1);
    assert.equal(editor.getText(), source);
  });
});
