const test = require('node:test'), assert = require('node:assert/strict'); const xml = require('../src/core/xml.js');
test('parses nested, strips namespace prefixes, decodes entities', () => {
  const r = xml.parse('<?xml version="1.0"?><a:root xmlns:a="x"><a:t k="v&amp;w">1 &lt; 2 &#65;&#x42;</a:t><e/></a:root>');
  assert.equal(r.name, 'root'); assert.equal(xml.text(r, 't'), '1 < 2 AB'); assert.equal(xml.find(r, 't').attrs.k, 'v&w'); assert.ok(xml.find(r, 'e'));
});
test('CDATA and comments', () => { const r = xml.parse('<r><!-- c --><x><![CDATA[<b>&amp;</b>]]></x></r>'); assert.equal(xml.text(r, 'x'), '<b>&amp;</b>'); });
test('attribute containing > is handled', () => { const r = xml.parse('<r><x a="1>2"/></r>'); assert.equal(xml.find(r, 'x').attrs.a, '1>2'); });
test('malformed input throws', () => {
  for (const bad of ['<a><b></a>', '<a>', '', '<a', '<a><!-- x </a>', '<a><![CDATA[x</a>']) assert.throws(() => xml.parse(bad), bad);
  assert.throws(() => xml.parse(null));
});
test('depth limit', () => { assert.throws(() => xml.parse('<a>'.repeat(100) + '</a>'.repeat(100)), /too deep/); });
test('esc round-trips through parse', () => { const s = `<>&"'`; assert.equal(xml.text(xml.parse('<r>' + xml.esc(s) + '</r>')), s); });
