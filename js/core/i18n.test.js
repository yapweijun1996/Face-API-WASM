const test = require('node:test');
const assert = require('node:assert');
const { translate, pickLang, entries } = require('../ui/i18n.js');

test('every entry has all five translations', () => {
    for (const [key, values] of entries.exact) assert.strictEqual(values.filter(Boolean).length, 5, key);
    for (const { regex, values } of entries.patterns) assert.strictEqual(values.filter(Boolean).length, 5, String(regex));
});

test('translate: exact, pattern, unknown and English', () => {
    assert.strictEqual(translate(' Home ', 'zh'), ' 首页 ');
    assert.strictEqual(translate('Checking 2 of 9', 'zh'), '正在检查 2 / 9');
    assert.strictEqual(translate('IMG_001.png', 'ja'), 'IMG_001.png');
    assert.strictEqual(translate('Home', 'en'), 'Home');
});

test('pickLang: saved, then browser, then English', () => {
    assert.strictEqual(pickLang('ko', ['ja']), 'ko');
    assert.strictEqual(pickLang(null, ['fr-FR', 'vi-VN']), 'vi');
    assert.strictEqual(pickLang('xx', ['fr']), 'en');
});
