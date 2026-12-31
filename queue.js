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
  return { build };
})();
if (typeof module !== 'undefined') module.exports = DeskQueue;
