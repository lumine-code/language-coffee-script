const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

// A line-comment scope is also a promise that appending ordinary text at its
// end stays inside the comment. Closed blocks and comment-styled syntax must
// not make that promise to the editor's retained highlighting.
describe("language-coffee-script comment scope boundaries", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage(path.resolve(__dirname, "../.."));
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("source.coffee"));
  });

  afterEach(() => editor?.destroy());

  const samples = [
    ["### note ###", "note", "comment.block.number-sign.coffee"],
    ["# note", "note", "comment.line.number-sign.coffee"],
  ];
  for (const [text, token, expected, grammarScope] of samples) {
    it("classifies " + JSON.stringify(text) + " as " + expected, async () => {
      if (grammarScope) editor.setGrammar(lumine.grammars.grammarForScopeName(grammarScope));
      editor.setText(text);
      await editor.whenGrammarSettled();
      const position = editor.getBuffer().positionForCharacterIndex(text.indexOf(token));
      const scopes = editor.scopeDescriptorForBufferPosition(position).getScopesArray();
      assert.ok(scopes.includes(expected));
      if (!expected.startsWith("comment.line.")) {
        assert.equal(
          scopes.some((scope) => scope.startsWith("comment.line.")),
          false,
        );
      } else {
        assert.equal(
          scopes.some((scope) => scope.startsWith("comment.block.")),
          false,
        );
      }
    });
  }
});
