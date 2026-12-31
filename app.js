'use strict';
const $ = id => document.getElementById(id);
const localAccount = typeof Workspace !== 'undefined';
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
if (!localAccount) try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved?.tickets?.length && Array.isArray(saved.custom)) data = saved;
} catch { storageWarning(); }
function save() {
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

function renderInbox() {
  const query = $('search').value.toLowerCase().trim();
  const matches = data.tickets.filter(t =>
    [t.id, t.name, t.subject, t.body].join(' ').toLowerCase().includes(query));
  const groups = {
    Open: matches.filter(t => !t.done),
    Resolved: matches.filter(t => t.done),
    All: matches
  };
  $('filters').replaceChildren(...Object.entries(groups).map(([name, tickets]) =>
    button(name + ' ' + tickets.length, () => { filter = name; renderInbox(); },
      name === filter ? 'selected' : '')));
  const visible = groups[filter];
  const ticket = visible.find(t => t.id === active) || visible[0];
  active = ticket?.id;
  $('queue').replaceChildren();
  $('detail').replaceChildren();
  if (!ticket) {
    $('detail').append(el('p', 'No matching tickets. Change the filter or search.', 'pad'));
    return;
  }
  for (const t of visible) {
    const item = button('', () => {
      active = t.id;
      renderInbox();
      if (window.innerWidth < 761) $('detail').scrollIntoView();
    }, 'ticket');
    item.setAttribute('aria-pressed', String(t.id === active));
    const high = analyze(t).priority === 'High' && !t.done;
    const label = el('span', t.done ? 'Resolved' : high ? 'High' : '#' + t.id, high ? 'high' : 'meta');
    item.append(row(el('b', t.name), label), el('strong', t.subject), el('span', t.body, 'preview'));
    $('queue').append(item);
  }
  detail(ticket);
}

function detail(t) {
  const info = analyze(t);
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
  const avatar = el('span', t.name.split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase(), 'avatar');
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
    draft.append(el('p', 'No reliable FAQ match. Check the request before writing a reply.'));
  }
  const input = el('textarea');
  input.setAttribute('aria-label', 'Reply draft');
  input.placeholder = 'Write a reply for review…';
  input.rows = 6;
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
  draft.append(input, row(el('small', 'Review before sharing'), copy));
  if (localAccount && source) draft.append(...Workspace.drafting(t, source, input));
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
  const open = data.tickets.filter(t => !t.done).map(analyze);
  const stats = el('div', undefined, 'stats');
  for (const [label, value] of [
    ['Open', open.length], ['High priority', open.filter(i => i.priority === 'High').length],
    ['Without an FAQ', open.filter(i => !i.match).length], ['Resolved', data.tickets.length - open.length]
  ]) {
    const card = el('div');
    card.append(el('small', label), el('h2', value));
    stats.append(card);
  }
  const chart = el('article', undefined, 'pad');
  chart.append(el('h2', 'Open tickets by category'));
  const counts = new Map();
  open.forEach(i => counts.set(i.category, (counts.get(i.category) || 0) + 1));
  if (!open.length) chart.append(el('p', 'All tickets resolved.'));
  for (const [label, count] of counts) {
    const bar = el('progress');
    bar.setAttribute('aria-label', label);
    bar.max = open.length;
    bar.value = count;
    chart.append(row(el('b', label), el('span', String(count))), bar);
  }
  $('analytics').replaceChildren(stats, chart);
}

function navigate(page) {
  const titles = { inbox: 'Team inbox', knowledge: 'Knowledge base', reports: 'Analytics' };
  $('heading').textContent = titles[page];
  document.querySelectorAll('nav button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.page === page));
    $(b.dataset.page).hidden = b.dataset.page !== page;
  });
  ({ inbox: renderInbox, knowledge: renderKnowledge, reports: renderReports })[page]();
}

function openForm(kind) {
  const ticket = kind === 'ticket';
  $('entry').reset();
  $('entry').querySelectorAll('input, textarea').forEach(field => field.setCustomValidity(''));
  $('entry').dataset.kind = kind;
  $('modalTitle').textContent = ticket ? 'New ticket' : 'New FAQ';
  $('firstLabel').textContent = ticket ? 'Customer name' : 'Article title';
  $('secondLabel').textContent = ticket ? 'Subject' : 'Keywords or example question';
  $('thirdLabel').textContent = ticket ? 'Customer message' : 'Approved answer';
  $('save').textContent = ticket ? 'Create ticket' : 'Save FAQ';
  $('modal').showModal();
}
$('entry').onsubmit = event => {
  event.preventDefault();
  const form = event.target;
  const [a, b, c] = ['first', 'second', 'third'].map(k => form.elements[k].value.trim());
  if (!a || !b || !c) {
    const field = [...form.querySelectorAll('input, textarea')].find(item => !item.value.trim());
    field.setCustomValidity('Please enter more than spaces.');
    field.oninput = () => field.setCustomValidity('');
    field.reportValidity();
    return;
  }
  if (form.dataset.kind === 'ticket') {
    active = data.tickets[0].id + 1;
    data.tickets.unshift({ id: active, name: a, subject: b, body: c, done: false });
    filter = 'Open';
    $('search').value = '';
    navigate('inbox');
  } else {
    data.custom.unshift({ title: a, terms: b, answer: c });
    renderKnowledge();
  }
  save();
  $('modal').close();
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
  const help = el('details', undefined, 'demo-info');
  const link = el('a', 'View setup instructions');
  link.href = 'https://github.com/vedakoshiya/supportmind-ai#local-workspace';
  help.append(el('summary', 'Try the demo'), el('p',
    'Open a ticket and expand Source to check the reply. Try the nonprofit request to see how an unanswered question is handled. Add a matching FAQ in Knowledge base, then reopen the ticket.'),
    el('p', 'Sign-in, PDF import and model-assisted drafts run in the optional local workspace.'), link);
  document.querySelector('.heading').after(help);
}
