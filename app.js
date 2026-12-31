'use strict';
const $ = id => document.getElementById(id);
const localAccount = typeof Workspace !== 'undefined';
const touring = !localAccount && new URLSearchParams(location.search).get('tour') === '1';
const storageKey = 'supportmind.demo.v1';
const initial = [
  ['Maya Singh', 'Charged twice for my order', 'Hi, I see two identical charges on my card for one order. I was charged twice and I’m frustrated. Can someone check this ASAP?'],
  ['Leo Kim', 'Can’t sign in', 'I forgot my password and the login link has expired. How can I reset it?'],
  ['Ava Lewis', 'My package is late', 'My parcel is late and the tracking link hasn’t changed for three days. Where is my package?'],
  ['Noah Klein', 'Team plan for a nonprofit', 'Do you offer a discount for nonprofit organizations?'],
  ['Elena Rossi', 'Blank dashboard', 'The dashboard is a blank screen. Our team is blocked and the page keeps loading.'],
  ['Sam Brooks', 'Return a damaged item', 'How do I return a damaged item and request a replacement?']
].map(([name, subject, body], index) => ({ id: 1048 - index, name, subject, body, done: index === 5 }));

let data = { tickets: initial, custom: [] };
const storageWarning = () => { $('storage').textContent = 'Session only · storage unavailable'; };
if (!localAccount && !touring) try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved?.tickets?.length && Array.isArray(saved.custom)) data = saved;
} catch { storageWarning(); }
function save() {
  if (touring) return;
  if (localAccount) return Workspace.schedule();
  try { localStorage.setItem(storageKey, JSON.stringify(data)); }
  catch { storageWarning(); }
}

let active = data.tickets[0].id;
let filter = 'Open';
let timer;
function notify(text) {
  $('toast').textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { $('toast').textContent = ''; }, 2500);
}
function el(tag, text, cls) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (cls) element.className = cls;
  return element;
}
function button(text, handler, cls) {
  const b = el('button', text, cls);
  b.type = 'button';
  b.onclick = handler;
  return b;
}
const library = () => [...data.custom, ...Support.articles];
const analyze = t => Support.analyze(t.subject + ' ' + t.body, library());
const row = (...items) => {
  const bar = el('div', undefined, 'bar');
  bar.append(...items);
  return bar;
};

const metrics = {
  Open: ['Open tickets', 'M3 13 6 4h12l3 9v7H3z M3 13h5l2 3h4l2-3h5'],
  Urgent: ['High priority', 'M12 3 2 20h20L12 3z M12 9v4m0 3v.5'],
  Review: ['Needs review', 'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M8 9h8m-8 4h5'],
  Resolved: ['Resolved', 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9Z M8 12l3 3 5-6']
};

function initials(t) {
  const avatar = el('span', t.name.trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase(), 'avatar');
  avatar.dataset.color = t.id % 5;
  avatar.setAttribute('aria-hidden', 'true');
  return avatar;
}

function filterBy(view) {
  filter = view;
  $('search').value = '';
  navigate('inbox');
}

function metric(key, count) {
  const [label, path] = metrics[key];
  const control = button('', () => filterBy(key), 'metric');
  control.dataset.key = key;
  control.setAttribute('aria-pressed', String(filter === key));
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(icon.namespaceURI, 'path');
  line.setAttribute('d', path);
  icon.append(line);
  control.append(icon, el('span', label), el('strong', String(count)));
  return control;
}

function renderInbox() {
  const { views, counts, info } = DeskQueue.build(data.tickets, analyze, $('search').value);
  $('metrics').replaceChildren(...Object.keys(metrics).map(key => metric(key, counts[key])));
  const visible = views[filter];
  const label = (metrics[filter]?.[0] || 'All tickets') + ' · ' + visible.length;
  $('filters').replaceChildren(el('b', label),
    button('All tickets', () => filterBy('All'), 'link-button'));
  const ticket = visible.find(t => t.id === active) || visible[0];
  active = ticket?.id;
  $('queue').replaceChildren();
  $('detail').replaceChildren();
  if (!ticket) {
    const empty = el('div', undefined, 'pad');
    empty.append(el('h2', 'No tickets here'), el('p', 'Try another queue or clear the search.'),
      button('Show all tickets', () => filterBy('All')));
    $('detail').append(empty);
    return;
  }
  for (const t of visible) {
    const item = button('', () => {
      active = t.id;
      renderInbox();
      if (window.innerWidth < 761) $('detail').scrollIntoView();
    }, 'ticket');
    item.setAttribute('aria-pressed', String(t.id === active));
    const high = info.get(t.id).priority === 'High' && !t.done;
    const label = el('span', t.done ? 'Resolved' : high ? 'High' : '#' + t.id, high ? 'high' : 'meta');
    const summary = el('div', undefined, 'summary');
    summary.append(row(el('b', t.name), label), el('strong', t.subject), el('span', t.body, 'preview'));
    item.append(initials(t), summary);
    $('queue').append(item);
  }
  detail(ticket, info.get(ticket.id));
}

const reviewReasons = {
  missing: ['Missing guidance', 'No reliable FAQ match. Ask a policy owner for the answer before adding guidance.'],
  sensitive: ['Sensitive request', 'Route this to a specialist. Suggested replies are paused for this request.'],
  vague: ['More detail needed', 'Ask a clarifying question before choosing a policy.'],
  ambiguous: ['Overlapping answers', 'Several FAQs scored similarly. Check the articles before writing a reply.']
};

function focusTicket(id) {
  active = id;
  filterBy('All');
  $('detail').focus({preventScroll: true});
  if (window.innerWidth < 761) $('detail').scrollIntoView();
}

function detail(t, info) {
  const title = el('div', undefined, 'title');
  const toggle = button(t.done ? 'Reopen' : '✓  Resolve', () => {
    t.done = !t.done;
    save();
    renderInbox();
    notify('Ticket #' + t.id + (t.done ? ' resolved' : ' reopened'));
  });
  title.append(row(el('small', 'TICKET  #' + t.id + (t.done ? '   /   RESOLVED' : '   /   OPEN')), toggle),
    el('h2', t.subject));
  const tags = el('div', undefined, 'tags');
  tags.append(el('span', info.category), el('span', info.priority + ' priority',
    info.priority === 'High' ? 'high' : ''), el('span', info.tone));
  title.append(tags);
  const message = el('div', undefined, 'message');
  const avatar = initials(t);
  const text = el('div');
  text.append(el('b', t.name), el('p', t.body));
  message.append(avatar, text);
  const draft = el('div', undefined, 'draft');
  const source = info.match?.article;
  draft.append(el('strong', source ? '✦  Suggested reply' : '✦  Human review needed'));
  if (source) {
    const reference = el('details');
    reference.append(el('summary', 'Source · ' + source.title), el('p', source.answer),
      el('small', 'Matched words · ' + info.match.hits.join(', ')));
    draft.append(reference);
  } else {
    const [label, guidance] = reviewReasons[info.reason];
    draft.classList.add('review');
    draft.append(el('p', label + ' · ' + guidance));
    if (!touring && info.reason === 'missing' && !t.done) {
      draft.append(button('Create FAQ from ticket', () => openForm('faq', t), 'add-policy'));
    }
  }
  const input = el('textarea');
  input.setAttribute('aria-label', 'Reply draft');
  input.placeholder = 'Write a reply for review…';
  input.rows = 5;
  input.maxLength = 8000;
  input.value = t.draft ?? (source ? 'Hi ' + t.name.split(' ')[0] + ',\n\n' + source.answer : '');
  input.oninput = () => { t.draft = input.value; save(); };
  const copy = button('Copy reply', async () => {
    if (!input.value.trim()) return notify('Write a reply first');
    try {
      await navigator.clipboard.writeText(input.value);
      notify('Reply copied');
    } catch {
      input.select();
      notify('Text selected · use Ctrl+C or ⌘C');
    }
  }, 'primary');
  const status = el('small', 'Review before sharing');
  const actions = row(status, copy);
  if (source) {
    const original = 'Hi ' + t.name.split(' ')[0] + ',\n\n' + source.answer;
    const restore = button('Restore suggestion', () => {
      const previous = input.value;
      input.value = original;
      input.dispatchEvent(new Event('input'));
      status.replaceChildren(button('Undo restore', () => {
        input.value = previous;
        input.dispatchEvent(new Event('input'));
      }, 'link-button'));
    }, 'link-button');
    const changed = () => {
      status.replaceChildren(input.value === original ? 'Review before sharing' : restore);
    };
    input.addEventListener('input', changed);
    changed();
  }
  draft.append(input, actions);
  if (localAccount && source) draft.append(...Workspace.drafting(t, source, input));
  if (touring) toggle.hidden = true;
  $('detail').append(title, message, draft);
}

function renderKnowledge() {
  $('articles').replaceChildren(...library().map(a => {
    const item = el('details');
    item.append(el('summary', a.title), el('p', a.answer), el('small', 'Keywords · ' + a.terms));
    return item;
  }));
}
$('ask').onsubmit = event => {
  event.preventDefault();
  const field = event.target.elements.question;
  if (!field.value.trim()) return;
  const source = Support.analyze(field.value, library()).match?.article;
  const reply = el('div', undefined, 'answer');
  reply.append(el('b', field.value), el('p', source?.answer || 'I couldn’t match this to an FAQ. Please ask the support team.'));
  if (source) reply.append(el('small', 'Source · ' + source.title));
  $('chat').append(reply);
  $('chat').scrollTop = $('chat').scrollHeight;
  field.value = '';
};
function renderReports() {
  const report = DeskQueue.snapshot(data.tickets, analyze);
  const { counts, categories, reasons, coverage, review, info } = report;
  const stats = el('div', undefined, 'stats');
  for (const [key, [label]] of Object.entries(metrics)) {
    const control = button('', () => filterBy(key));
    control.append(el('span', label), el('strong', counts[key]));
    if (touring) control.disabled = true;
    stats.append(control);
  }

  const overview = el('div', undefined, 'overview');
  const panel = el('article', undefined, 'coverage');
  const ring = el('div', undefined, 'ring');
  const ns = 'http://www.w3.org/2000/svg';
  const dial = document.createElementNS(ns, 'svg');
  dial.setAttribute('viewBox', '0 0 120 120');
  dial.setAttribute('aria-hidden', 'true');
  for (const value of [100, coverage ?? 0]) {
    const circle = document.createElementNS(ns, 'circle');
    for (const [name, attr] of Object.entries({cx:60, cy:60, r:53, pathLength:100, 'stroke-dasharray':value + ' 100'})) {
      circle.setAttribute(name, attr);
    }
    dial.append(circle);
  }
  ring.append(dial, el('strong', coverage === null ? '—' : coverage + '%'));
  const desc = el('div');
  desc.append(el('small', 'FAQ COVERAGE'), el('h2', counts.Open
    ? reasons.matched + ' of ' + counts.Open + ' open tickets have a source' : 'No open tickets'),
    el('p', 'A match gives the agent a draft to check. Every reply still needs approval.'));
  panel.append(ring, desc);
  const chart = el('article', undefined, 'pad workload');
  chart.append(el('h2', 'Open tickets by category'));
  if (!counts.Open) chart.append(el('p', 'All tickets resolved.'));
  for (const bucket of categories) {
    const bar = el('progress');
    bar.setAttribute('aria-label', bucket.name);
    bar.max = counts.Open;
    bar.value = bucket.total;
    const group = el('div', undefined, 'bucket');
    group.append(el('span', bucket.name), bar, el('b', bucket.total));
    chart.append(group);
  }
  overview.append(panel, chart);

  const tasks = el('article', undefined, 'pad followup');
  tasks.append(el('h2', 'Needs a human decision'), el('p',
    review.length ? 'These open tickets have no usable source. High priority comes first.' : 'No open tickets need a source check.'));
  for (const ticket of review) {
    const result = info.get(ticket.id);
    const task = button('', () => focusTicket(ticket.id));
    task.append(el('span', '#' + ticket.id, 'meta'), el('strong', ticket.subject),
      el('span', reviewReasons[result.reason][0], 'reason'), el('span', 'Review →'));
    tasks.append(task);
  }
  const download = button('Export summary CSV', () => {
    const csv = DeskQueue.summaryCsv(report);
    const link = el('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'supportmind-summary.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  });
  const tools = row(el('small', 'All tickets · Counts only, no customer details'), download);
  tools.classList.add('report-tools');
  $('analytics').replaceChildren(stats, overview, tasks, tools);
}
function navigate(page) {
  const titles = { inbox: 'Team inbox', knowledge: 'Knowledge base', reports: 'Analytics' };
  $('heading').textContent = titles[page];
  $('metrics').hidden = touring || page !== 'inbox';
  document.querySelectorAll('nav button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.page === page));
    $(b.dataset.page).hidden = b.dataset.page !== page;
  });
  ({ inbox: renderInbox, knowledge: renderKnowledge, reports: renderReports })[page]();
}

function openForm(kind, origin = null) {
  const ticket = kind === 'ticket';
  $('entry').reset();
  notifyForm('');
  $('entry').querySelectorAll('input, textarea').forEach(field => field.setCustomValidity(''));
  $('entry').dataset.kind = kind;
  $('modalTitle').textContent = ticket ? 'New ticket' : 'New FAQ';
  $('firstLabel').textContent = ticket ? 'Customer name' : 'Article title';
  $('secondLabel').textContent = ticket ? 'Subject' : 'Keywords or example question';
  $('thirdLabel').textContent = ticket ? 'Customer message' : 'Approved answer';
  $('save').textContent = ticket ? 'Create ticket' : 'Save FAQ';
  const fields = $('entry').elements;
  fields.first.placeholder = fields.second.placeholder = '';
  fields.first.maxLength = ticket ? 60 : 100;
  fields.second.maxLength = ticket ? 120 : 240;
  $('entry').dataset.origin = origin ? String(origin.id) : '';
  const preview = $('preview');
  preview.hidden = !origin;
  $('sample').hidden = !origin || localAccount || origin.id !== 1045;
  $('sample').onclick = null;
  if (origin) {
    // Keep private ticket wording out of shared guidance unless the reviewer types it.
    fields.first.placeholder = 'Short policy name';
    fields.second.placeholder = 'Only general keywords, without customer details';
    const refresh = () => {
      const proposed = {title: fields.first.value, terms: fields.second.value};
      const result = Support.analyze(origin.subject + ' ' + origin.body, [proposed, ...library()]);
      const matched = result.match?.article === proposed;
      notifyForm('');
      preview.textContent = 'Ticket #' + origin.id + (matched
        ? ' matches this FAQ. Remove personal details and use approved policy text only.'
        : ' still needs review. Try more specific keywords.');
    };
    fields.first.oninput = fields.second.oninput = refresh;
    $('sample').onclick = () => {
      fields.first.value = 'Nonprofit discounts';
      fields.second.value = 'nonprofit organizations discount team plan';
      fields.third.value = 'Please contact our partnerships team to check eligibility.';
      for (const field of [fields.first, fields.second, fields.third]) field.setCustomValidity('');
      refresh();
    };
    refresh();
  } else {
    fields.first.oninput = fields.second.oninput = null;
  }
  $('modal').showModal();
}
function notifyForm(message) { $('form-error').textContent = message; }
$('entry').onsubmit = event => {
  event.preventDefault();
  const form = event.target;
  const [a, b, c] = ['first', 'second', 'third'].map(k => form.elements[k].value.trim());
  if (!a || !b || !c) {
    const field = [...form.querySelectorAll('input, textarea')].find(item => !item.value.trim());
    field.setCustomValidity('Please enter more than spaces.');
    field.addEventListener('input', () => field.setCustomValidity(''), { once: true });
    field.reportValidity();
    return;
  }
  if (form.dataset.kind === 'ticket') {
    if (data.tickets.length >= 500) return notifyForm('This workspace holds up to 500 tickets.');
    active = Math.max(...data.tickets.map(t => t.id)) + 1;
    data.tickets.unshift({ id: active, name: a, subject: b, body: c, done: false });
    filter = 'Open';
    $('search').value = '';
    navigate('inbox');
  } else {
    if (data.custom.length >= 200) return notifyForm('This workspace holds up to 200 custom FAQs.');
    const origin = data.tickets.find(t => t.id === Number(form.dataset.origin));
    const article = { title: a, terms: b, answer: c };
    if (origin) {
      const next = Support.analyze(origin.subject + ' ' + origin.body, [article, ...library()]);
      if (next.match?.article !== article) return notifyForm('Use wording that matches the original question.');
    }
    const before = DeskQueue.snapshot(data.tickets, analyze).reasons.matched;
    data.custom.unshift(article);
    if (origin) {
      $('modal').close();
      focusTicket(origin.id);
      const after = DeskQueue.snapshot(data.tickets, analyze).reasons.matched;
      notify('FAQ matches · Open tickets with sources ' + before + ' → ' + after);
    } else renderKnowledge();
  }
  save();
  if ($('modal').open) $('modal').close();
  if (touring && form.dataset.origin === '1045') tourStep(2);
};
$('create').onclick = () => openForm('ticket');
$('add').onclick = () => openForm('faq');
$('close').onclick = () => $('modal').close();
$('search').oninput = renderInbox;
document.querySelectorAll('nav button').forEach(b => { b.onclick = () => navigate(b.dataset.page); });
if (localAccount) {
  Workspace.start();
} else {
  navigate('inbox');
  $('guide').hidden = touring;
  $('tour-start').hidden = touring;
  $('tour-start').onclick = () => { location.search = '?tour=1'; };
  if (touring) beginTour();
  $('guide').onclick = showScenarios;
}

function showScenarios() {
  const panel = el('dialog');
  panel.className = 'scenarios';
  panel.setAttribute('aria-label', 'Try a scenario');
  panel.append(row(el('h2', 'Try a scenario'), button('Close', () => panel.close())));
  const options = [
    [1048, 'Investigate a duplicate charge', 'Compare the suggested reply with the FAQ in Source. Edit the draft, then try restoring it.'],
    [1045, 'Handle an unanswered question', 'See what happens when the store has no approved policy on nonprofit discounts.'],
    [1046, 'Find a delayed parcel', 'Inspect the delivery guidance, then resolve or reopen the ticket.']
  ];
  for (const [id, title, description] of options) {
    if (!data.tickets.some(t => t.id === id)) continue;
    const item = button('', () => {
      panel.close();
      focusTicket(id);
    });
    item.append(el('strong', title), el('p', description));
    panel.append(item);
  }
  const link = el('a', 'Set up the local workspace');
  link.href = 'https://github.com/vedakoshiya/supportmind-ai#local-workspace';
  panel.append(el('p', 'For sign-in, PDF import and generated alternatives, run the local workspace.'), link);
  panel.onclose = () => panel.remove();
  document.body.append(panel);
  panel.showModal();
}

// A disposable walkthrough uses its own in-memory data. The saved inbox is never loaded here.
function beginTour() {
  $('storage').textContent = '●  Guided demo';
  document.querySelector('footer').textContent = 'Fictional store · Tour changes disappear when you leave.';
  document.querySelector('#entry p').textContent = 'Temporary example. Nothing is sent or saved.';
  $('create').hidden = true;
  document.querySelector('nav').hidden = true;
  $('add').hidden = true;
  $('inbox').querySelector('aside').hidden = true;
  $('inbox').classList.add('solo');
  $('tour').hidden = false;
  tourStep(0);
}

function tourStep(index) {
  const scenes = [
    ['Check a billing reply', 'Maya was charged twice. Compare her draft with the approved article and the words that matched.', 'Find a policy gap'],
    ['Handle a missing policy', 'Noah asks for a discount. Review the fictional policy before saving it as an FAQ.', 'Review sample FAQ'],
    ['Check the new draft', 'The same ticket now has an answer. Edit the wording if needed. No message goes out.', 'See coverage'],
    ['Measure the change', 'Compare the live coverage below with the starting point of 4 out of 5 open tickets. These are sample records.', 'Finish tour']
  ];
  const [title, description, next] = scenes[index];
  const exit = () => { location.replace(location.pathname); };
  const advance = () => {
    if (index === 3) return exit();
    if (index === 1) {
      openForm('faq', data.tickets.find(t => t.id === 1045));
      $('sample').click();
      return;
    }
    tourStep(index + 1);
  };
  if (index === 3) navigate('reports');
  else {
    active = index === 0 ? 1048 : 1045;
    filterBy('All');
    const source = $('detail').querySelector('details');
    if (source) source.open = true;
  }
  const copy = el('div');
  copy.append(el('small', 'GUIDED DEMO  /  ' + (index + 1) + ' OF 4'), el('h2', title), el('p', description));
  const controls = row(button(next, advance, 'primary'));
  if (index !== 3) controls.append(button('Exit tour', exit, 'link-button'));
  $('tour').replaceChildren(copy, controls);
  $('tour').tabIndex = -1;
  if (index) $('tour').focus({preventScroll: true});
  if (index) $('tour').scrollIntoView({block: 'start'});
}
