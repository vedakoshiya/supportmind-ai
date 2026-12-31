// Loaded by the local server only. Static hosting keeps the guest experience.
const Workspace = (() => {
  let profile, pending, saving, failed;
  async function api(path, method = 'GET', value) {
    const headers = { 'X-SupportMind': 'workspace' };
    let body;
    if (value instanceof FormData) body = value;
    else if (value) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(value);
    }
    const response = await fetch('/api/' + path, { method, headers, body });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Request failed. Please try again.');
    return result;
  }

  function account() {
    const header = $('storage');
    const status = el('span', profile.username + ' · Local');
    status.id = 'sync';
    const logout = button('Sign out', async () => {
      if (pending || saving || failed) {
        if (!confirm('Some edits may be unsaved. Leave this workspace?')) return;
      }
      try {
        await api('logout', 'POST');
        location.reload();
      } catch (e) { notify(e.message); }
    });
    header.replaceChildren(status, logout);
    document.querySelector('footer').textContent =
      'Local account · Saved in SQLite on this computer. Review replies before sharing.';
    document.querySelector('#entry p').textContent = 'Saved in your local workspace.';
    document.querySelector('#entry p').setAttribute('role', 'status');
    window.addEventListener('beforeunload', event => {
      if (saving || pending || failed) {
        event.preventDefault();
        event.returnValue = true;
      }
    });
  }

  function signIn() {
    const modal = el('dialog');
    modal.setAttribute('aria-label', 'Local account');
    const form = el('form');
    const username = el('input');
    const password = el('input');
    username.required = password.required = true;
    username.autocomplete = 'username';
    username.pattern = '[A-Za-z0-9_\\-]{3,32}';
    username.maxLength = 32;
    password.type = 'password';
    password.minLength = 12;
    password.maxLength = 128;
    password.autocomplete = 'current-password';
    const userLabel = el('label', 'Username');
    const passLabel = el('label', 'Password · 12 characters minimum');
    userLabel.append(username);
    passLabel.append(password);
    const error = el('p');
    error.setAttribute('role', 'alert');
    const submit = el('button', 'Sign in', 'primary');
    let register = false;
    const change = button('Create account', () => {
      register = !register;
      password.autocomplete = register ? 'new-password' : 'current-password';
      submit.textContent = register ? 'Create account' : 'Sign in';
      change.textContent = register ? 'Use existing account' : 'Create account';
      error.textContent = '';
    });
    form.append(el('h2', 'SupportMind workspace'),
      el('p', 'Sign in or create a local account on this computer. Use a unique password.'),
      userLabel, passLabel, error, row(submit, change));
    modal.append(form);
    document.body.append(modal);
    modal.oncancel = e => e.preventDefault();
    modal.showModal();
    return new Promise(resolve => {
      form.onsubmit = async e => {
        e.preventDefault();
        submit.disabled = change.disabled = true;
        try {
          const user = await api(register ? 'register' : 'login', 'POST',
            { username: username.value, password: password.value });
          modal.close();
          modal.remove();
          resolve(user);
        } catch (e) {
          error.textContent = e.message;
          submit.disabled = change.disabled = false;
        }
      };
    });
  }

  async function start() {
    document.querySelector('main').hidden = true;
    document.querySelector('nav').hidden = true;
    try { profile = await api('workspace'); }
    catch { profile = await signIn(); }
    data = profile.data || { tickets: initial, custom: [] };
    active = data.tickets[0].id;
    account();
    document.querySelector('main').hidden = false;
    document.querySelector('nav').hidden = false;
    const importButton = button('Import PDF', importPdf);
    $('add').parentNode.after(importButton);
    navigate('inbox');
  }

  async function flush() {
    if (saving || !pending) return;
    saving = true;
    const snapshot = pending;
    pending = null;
    $('sync').textContent = 'Saving…';
    try {
      const result = await api('workspace', 'PUT', {
        revision: profile.revision, username: profile.username, data: snapshot
      });
      profile.revision = result.revision;
      failed = false;
      $('sync').textContent = profile.username + ' · Saved';
    } catch (e) {
      failed = true;
      $('sync').textContent = 'Unsaved · ' + e.message;
    } finally {
      saving = false;
      if (pending) flush();
    }
  }
  let timeout;
  function schedule() {
    pending = data;
    clearTimeout(timeout);
    timeout = setTimeout(flush, 250);
  }

  function importPdf() {
    const dialog = el('dialog');
    const file = el('input');
    file.type = 'file';
    file.accept = 'application/pdf';
    file.setAttribute('aria-label', 'Select a PDF');
    const status = el('p', 'Choose a text PDF up to 5 MB and 25 pages. Review a passage to turn it into an FAQ.');
    status.setAttribute('role', 'status');
    const results = el('div');
    dialog.append(row(el('h2', 'Import PDF'), button('Close', () => dialog.close())), status, file, results);
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    file.onchange = async () => {
      results.replaceChildren();
      if (!file.files.length) return;
      const form = new FormData();
      form.append('document', file.files[0]);
      status.textContent = 'Reading PDF…';
      file.disabled = true;
      try {
        const { passages } = await api('pdf', 'POST', form);
        status.textContent = 'Choose a passage. Only the FAQ you save will be stored.';
        for (const p of passages) {
          const section = el('details');
          section.open = passages.length === 1;
          section.append(el('summary', p.title), el('p', p.answer), button('Review FAQ', () => {
            dialog.close();
            openForm('faq');
            const fields = $('entry').elements;
            fields.first.value = p.title;
            fields.second.value = p.terms;
            fields.third.value = p.answer;
          }));
          results.append(section);
        }
      } catch (e) { status.textContent = e.message; }
      finally { file.disabled = false; file.value = ''; }
    };
  }

  function drafting(t, source, input) {
    const result = el('div');
    result.setAttribute('aria-live', 'polite');
    const make = button('Generate alternative', async () => {
      make.disabled = true;
      result.replaceChildren(el('p', 'Drafting with the local model…'));
      try {
        const { reply } = await api('draft', 'POST', {
          question: t.subject + '\n' + t.body, answer: source.answer
        });
        result.replaceChildren(el('p', reply), button('Use this version', () => {
          input.value = reply;
          input.dispatchEvent(new Event('input'));
          result.replaceChildren();
        }));
      } catch (e) { result.replaceChildren(el('p', e.message)); }
      finally { make.disabled = false; }
    });
    return [make, result];
  }
  return { start, schedule, drafting };
})();
