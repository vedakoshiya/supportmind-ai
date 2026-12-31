const test = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('./queue');
const { analyze } = require('./engine');

const tickets = [
  {id: 54, name: 'Jo', subject: 'Urgent', body: 'I was charged twice', done: false},
  {id: 53, name: 'Alex', subject: 'Partners', body: 'Can you sponsor our club?', done: false},
  {id: 52, name: 'Pia', subject: 'Urgent', body: 'I need help', done: true}
];
const classify = t => analyze(t.subject + ' ' + t.body);

test('completed work does not inflate active priority or review counts', () => {
  const { counts, views } = build(tickets, classify);
  assert.deepEqual(counts, {Open: 2, Urgent: 1, Review: 1, Resolved: 1, All: 3});
  assert.equal(views.Urgent[0].id, 54);
  assert.equal(views.Review[0].id, 53);
});
test('search accepts references, subject, topic and article title', () => {
  for (const query of ['#54', 'charged', 'BILLING', 'duplicate card']) {
    const { counts, views } = build(tickets, classify, query);
    assert.deepEqual(views.Open.map(t => t.id), [54]);
    assert.equal(counts.Open, 2);
  }
});
test('the same ticket can require review and immediate attention', () => {
  const { views } = build([{...tickets[1], subject: 'Urgent'}], classify);
  assert.equal(views.Review.length, 1);
  assert.equal(views.Urgent.length, 1);
  assert.equal(views.Open.length, 1);
});
test('empty queues and empty searches are safe', () => {
  assert.deepEqual(build([], classify).views.All, []);
  assert.deepEqual(build(tickets, classify, 'nonexistent').views.All, []);
});
test('analysis runs once for each ticket regardless of group overlap', () => {
  let calls = 0;
  build(tickets, t => { calls++; return classify(t); });
  assert.equal(calls, tickets.length);
});
