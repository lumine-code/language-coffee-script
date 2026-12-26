const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

// A line-comment scope is also a promise that appending ordinary text at its
// end stays inside the comment. Closed blocks and comment-styled syntax must
// not make that promise to the editor's retained highlighting.
describe("language-coffee-script comment scope boundaries", () => {
  const samples = [
    ["### note ###", "note", "comment.block.number-sign.coffee"],
    ["# note", "note", "comment.line.number-sign.coffee"],
  ];
  for (const [text, token, expected, grammarScope = "source.coffee"] of samples) {
    it("classifies " + JSON.stringify(text) + " as " + expected, async (t) => {
      const editor = await globalThis.grammarFixtures.open(
        t,
        "language-coffee-script",
        grammarScope,
      );
      editor.setText(text);
      await editor.whenGrammarSettled();
      const position = editor.getBuffer().positionForCharacterIndex(text.indexOf(token));
      const scopes = editor.scopeDescriptorForBufferPosition(position).getScopesArray();
      assert.ok(scopes.includes(expected));
      const opposite = expected.startsWith("comment.line.") ? "comment.block." : "comment.line.";
      assert.equal(
        scopes.some((scope) => scope.startsWith(opposite)),
        false,
      );
    });
  }
});
