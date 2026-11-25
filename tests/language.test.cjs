const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname, '../language.js'), 'utf8');
function visit(path, language, saved, blocked = false) {
  const result = { saved };
  vm.runInNewContext(source, {
    URL, navigator: { languages: [language] },
    location: { href: 'http://localhost' + path, replace: href => result.redirect = href },
    localStorage: { getItem() { if (blocked) throw Error(); return result.saved; }, setItem(key, value) { if (blocked) throw Error(); result.saved = value; } },
    document: { addEventListener: (type, callback) => result.click = callback }
  });
  return result;
}
test('first visit follows browser language and preserves query and anchor', () => {
  for (const [browser, page] of [['zh-TW','zh'], ['fr-CA','fr'], ['es-MX','es'], ['ar-SA','ar']]) {
    assert.equal(visit('/?ref=test#contact', browser).redirect, `http://localhost/index-${page}.html?ref=test#contact`);
  }
  assert.equal(visit('/', 'de-DE').redirect, 'http://localhost/index.html');
});
test('manual selection is remembered and overrides the browser on return', () => {
  const result = visit('/index-zh.html', 'zh-CN');
  result.click({ target: { closest: () => ({ getAttribute: () => 'fr' }) } });
  assert.equal(visit('/', 'zh-CN', result.saved).redirect, 'http://localhost/index-fr.html');
  assert.equal(visit('/', 'zh-CN', 'en').redirect, 'http://localhost/index.html');
});
test('explicit language URLs stay unchanged; projects without a language follow preference', () => {
  assert.equal(visit('/index-es.html', 'zh-CN', 'fr').redirect, undefined);
  assert.equal(visit('/projects/example?lang=ar', 'zh-CN', 'fr').redirect, undefined);
  assert.equal(visit('/projects/example', 'zh-CN', 'fr').redirect, 'http://localhost/projects/example?lang=fr');
  assert.equal(visit('/privacy', 'zh-CN', 'fr').redirect, 'http://localhost/privacy?lang=fr');
  assert.equal(visit('/service-terms?lang=ar', 'zh-CN', 'fr').redirect, undefined);
});
test('unavailable storage and invalid preferences safely fall back', () => {
  assert.equal(visit('/', 'fr', null, true).redirect, 'http://localhost/index-fr.html');
  assert.equal(visit('/', 'de', 'invalid').redirect, 'http://localhost/index.html');
});
