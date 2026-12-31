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

const { snapshot } = require('./queue');

test('coverage counts only open tickets and keeps urgent reviews in both queues', () => {
  const report = snapshot([...tickets, {...tickets[2], id: 51, done: false, body: 'Stolen card'}], classify);
  assert.equal(report.coverage, 33);
  assert.equal(report.reasons.sensitive, 1);
  assert.equal(report.reasons.matched, 1);
  assert.deepEqual(report.review.map(t => t.id), [51, 53]);
  assert.equal(report.categories.reduce((n, item) => n + item.review, 0), 2);
  assert.equal(report.categories.reduce((n, item) => n + item.high, 0), 2);
});

test('coverage is undefined for an empty backlog, including a fully resolved inbox', () => {
  assert.equal(snapshot([], classify).coverage, null);
  assert.equal(snapshot([tickets[2]], classify).coverage, null);
  assert.equal(snapshot([tickets[1]], classify).coverage, 0);
});

test('adding a matching policy updates coverage without closing the ticket', () => {
  const { articles } = require('./engine');
  const added = {title: 'Club sponsorship', terms: 'sponsor club', answer: 'Ask partnerships.'};
  const after = snapshot(tickets, t => analyze(t.subject + ' ' + t.body, [added, ...articles]));
  assert.equal(after.coverage, 100);
  assert.equal(after.counts.Open, 2);
  assert.equal(after.review.length, 0);
});

test('report export contains aggregate counts and excludes customer fields', () => {
  const csv = require('./queue').summaryCsv(snapshot(tickets, classify));
  assert.match(csv, /Inbox,Open,2/);
  assert.match(csv, /Open by decision,matched,1/);
  assert.match(csv, /High priority by category,Billing,1/);
  assert.doesNotMatch(csv, /Alex|Jo,|Pia|club|charged|Partners|54/);
});
