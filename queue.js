// Calculate categories and source matches once per ticket for each view.
const DeskQueue = (() => {
  function build(tickets, analyze, search = '') {
    const query = search.trim().toLowerCase().replace(/^#(?=\d)/, '');
    const views = {Open: [], Urgent: [], Review: [], Resolved: [], All: []};
    const info = new Map();
    const counts = {Open: 0, Urgent: 0, Review: 0, Resolved: 0, All: 0};
    for (const ticket of tickets) {
      const result = analyze(ticket);
      info.set(ticket.id, result);
      const searchable = [ticket.name, ticket.id, ticket.subject, ticket.body,
        result.category, result.tone, result.match?.article.title].join(' ').toLowerCase();
      const groups = ['All', ticket.done ? 'Resolved' : 'Open'];
      if (!ticket.done && result.priority === 'High') groups.push('Urgent');
      if (!ticket.done && !result.match) groups.push('Review');
      for (const group of groups) {
        counts[group]++;
        if (searchable.includes(query)) views[group].push(ticket);
      }
    }
    return {views, counts, info};
  }
  // Report against the whole inbox. A search should never change the denominator.
  function snapshot(tickets, analyze) {
    const { views, counts, info } = build(tickets, analyze);
    const categories = new Map();
    const reasons = { matched: 0, missing: 0, ambiguous: 0, vague: 0, sensitive: 0 };
    for (const ticket of views.Open) {
      const {category, reason} = info.get(ticket.id);
      reasons[reason]++;
      const bucket = categories.get(category) || {name: category, total: 0, review: 0, high: 0};
      bucket.total++;
      if (reason !== 'matched') bucket.review++;
      if (info.get(ticket.id).priority === 'High') bucket.high++;
      categories.set(category, bucket);
    }
    const coverage = counts.Open ? Math.round(100 * reasons.matched / counts.Open) : null;
    return {
      counts, reasons, coverage, info,
      categories: [...categories.values()].sort((a,b) => b.total - a.total || a.name.localeCompare(b.name)),
      review: [...views.Review].sort((a,b) =>
        Number(info.get(b.id).priority === 'High') - Number(info.get(a.id).priority === 'High'))
    };
  }

  // Export only fixed labels and aggregate counts. No customer fields or draft text.
  function summaryCsv({counts, categories, reasons}) {
    const rows = [
      ['Group', 'Label', 'Tickets'],
      ...Object.entries(counts).map(([key, n]) => ['Inbox', key, n]),
      ...Object.entries(reasons).map(([key, n]) => ['Open by decision', key, n])
    ];
    for (const {name, total, high, review} of categories) {
      rows.push(['Open by category', name, total], ['High priority by category', name, high],
        ['Needs review by category', name, review]);
    }
    return rows.map(row => row.join(',')).join('\r\n') + '\r\n';
  }

  return { build, snapshot, summaryCsv };
})();
if (typeof module !== 'undefined') module.exports = DeskQueue;
