const test = require('node:test');
const assert = require('node:assert/strict');
const { analyze, classify, retrieve, articles } = require('./engine');

for (const [message, category, source] of [
  ['I was charged twice for one order', 'Billing', 'Duplicate card charges'],
  ['Can I download my invoice?', 'Billing', 'Download an invoice'],
  ['Forgot my password, locked out!', 'Access', 'Reset a password'],
  ['My parcel is late, where is the tracking link?', 'Delivery', 'Track a shipment'],
  ['How do I return a damaged item?', 'Returns', 'Return an item'],
  ['My dashboard shows a blank screen', 'Technical', 'Troubleshoot a blank dashboard']
]) {
  test(message, () => {
    const result = analyze(message);
    assert.equal(result.category, category);
    assert.equal(result.match?.article.title, source);
  });
}

test('unknown, empty and vague inputs require review', () => {
  for (const text of ['', 'Can I bring a bicycle?', 'my order', 'PAYMENT', 'constructor __proto__']) {
    assert.equal(retrieve(text), null);
  }
  assert.equal(classify('!!!'), 'General');
});
test('high-risk access problems bypass FAQ suggestions', () => {
  const result = analyze('My account was hacked. Reset my password ASAP.');
  assert.equal(result.priority, 'High');
  assert.equal(result.match, null);
});
test('negative cues take precedence', () => {
  assert.equal(analyze('Great, but I am not happy').tone, 'Frustrated');
});
test('custom entries work without modifying defaults', () => {
  const article = {title: 'Rent a bicycle', terms: 'bicycle rentals', answer: 'Ask at reception.'};
  assert.equal(retrieve('bicycle rentals', [...articles, article]).article, article);
  assert.equal(retrieve('bicycle rentals'), null);
});
test('tied matches and an empty index are rejected', () => {
  assert.equal(retrieve('invoice', [articles[1], articles[1]]), null);
  assert.equal(retrieve('invoice', []), null);
});
