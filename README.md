# SupportMind AI

[Open the live demo](https://vedakoshiya.github.io/supportmind-ai/) · [Download the project](https://github.com/vedakoshiya/supportmind-ai/archive/refs/heads/main.zip)

SupportMind routes support tickets for a fictional store, finds relevant FAQ articles, and drafts replies for human review. Try the sample inbox immediately, or run the local workspace for accounts, PDF extraction and optional model-assisted drafting.

| Capability | Browser demo | Local workspace |
| --- | --- | --- |
| Ticket routing, priority, tone and analytics | Yes | Yes |
| FAQ lookup and editable suggested replies | Yes | Yes |
| Storage | Browser storage | Per-account SQLite |
| Sign-in and PDF import | — | Yes |
| Alternative replies with Ollama | — | Optional |

## A one-minute walkthrough

1. Select **Try a scenario** and choose **Investigate a duplicate charge**. See why the message is tagged Billing and High priority. Expand **Source** to compare the proposed reply with the FAQ and matching words.
2. Select **Needs review** and open **Team plan for a nonprofit**. The store has no policy on nonprofit discounts, so a person needs to review the ticket.
3. Go to **Knowledge base → Add FAQ**. Use the title *Nonprofit discounts*, the keywords *nonprofit organizations discount team plan*, and the sample answer *Please contact our partnerships team to check eligibility.*
4. Return to **Inbox**, select **All tickets** and search for `#1045`. Check the new suggestion, edit the draft, and select **Resolve**. In **Analytics**, the open count drops by one. Reopen the ticket from the Resolved filter.

Select a count to filter the inbox. High priority and Needs review can overlap. Search matches names, ticket IDs, categories, message text and FAQ titles. Use **Restore suggestion** to recover the source-based reply, or **Undo restore** to get your edits back.

You can also ask a standalone question in **Knowledge base**. Try “Can I download my invoice?” and compare it with “Where can I park my bicycle?”

## How the suggestions work

| Step | Method | Behavior |
| --- | --- | --- |
| Routing | Multinomial naive Bayes trained on 15 short examples | Predicts Billing, Access, Delivery, Returns or Technical. Weak or unknown inputs fall back to General. |
| FAQ lookup | Binary TF-IDF vectors and cosine similarity | Ranks article titles and keywords. Rejects weak scores, close ties and certain generic single-word matches. |
| Triage | English phrase and keyword rules | Flags urgency and estimates tone. Selected sensitive terms such as “hacked” suppress suggestions. |
| Reply | Greeting plus the matched article text | The agent can inspect the source, edit and copy the draft. The agent decides whether to use the reply. |

## Local workspace

Extract the ZIP, open a terminal in the folder containing `server.py` and use Python 3.11 or later. On Windows, run these commands.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe launch.py
```

Once dependencies are installed, Windows users can double-click **Start-SupportMind.cmd** instead. The launcher checks for a running Ollama service and can start a temporary local instance if the executable is installed. It never downloads a model.

On macOS or Linux, use `python3 -m venv .venv` and replace `.\.venv\Scripts\python.exe` with `.venv/bin/python`. Open the address printed in the terminal (normally [the local workspace](http://127.0.0.1:5078/)) and select **Create account**. Use a unique password with at least 12 characters. Accounts belong to this installation. Restarting the process signs users out and preserves saved records. Stop the server with Ctrl+C.

### Import a policy

Under **Knowledge base → Import PDF**, choose a trusted, unlocked text PDF up to 5 MB and 25 pages. Choose an excerpt, select **Review FAQ**, refine the keywords and answer, then save. Page and passage numbers are included in the proposed title. The original file is not retained by the application. Scanned pages require separate OCR.

### Generate an alternative

Install [Ollama](https://ollama.com/) and start it locally. If needed, download the default model once with `ollama pull qwen2.5:1.5b`. Open a ticket that has an FAQ match and select **Generate alternative**. Compare the result against the article before selecting **Use this version**. A failed request leaves the original draft intact. No messages are sent to customers.

The launcher first checks `127.0.0.1:11434` and uses an available loopback port if it starts its own service. To use another local port or installed model, set `SUPPORTMIND_PORT` or `SUPPORTMIND_MODEL` before starting the server. Use a local model. The request includes the ticket subject, body and matched answer. Treat every output as a suggestion that may contain errors.

### Troubleshooting

- If the local sign-in page does not load, check the terminal for a startup error. The server must remain running. Open the exact loopback URL printed there. If port 5078 is busy, use `.\.venv\Scripts\python.exe -m flask --app server:create_app run --host 127.0.0.1 --port 5080` and open [port 5080](http://127.0.0.1:5080/).
- If **Generate alternative** is unavailable, confirm that you are in the local workspace with an FAQ match. Check `ollama list` for the expected model. If the service is stopped, start the Ollama app. If a request times out, the source-based draft still works.
- If a second tab saves first, copy any unsaved text before refreshing. The older tab cannot overwrite the newer revision.

## Development

The HTML, CSS and JavaScript demo also runs by opening `index.html`. Flask serves the same interface with `workspace.js` enabled. The API validates workspace snapshots and rejects stale revisions to avoid overwriting changes from another tab.

Run the browser engine tests with Node.js 22+ and the backend suite in the Python environment above.

```powershell
node --test
.\.venv\Scripts\python.exe -m unittest -v
```

The Python tests create temporary databases and in-memory PDF samples. Ollama responses are simulated for repeatable tests. These checks cover known cases and do not estimate real-world accuracy.

### Live integration check

After installing the model, run `.\.venv\Scripts\python.exe smoke.py` from the project directory. It starts a temporary HTTP server and database, registers a disposable account, signs out and back in, imports a generated PDF, saves and reloads a ticket, and checks that a real model reply mentions the required invoice steps. It needs no personal data. This check is separate from the offline unit tests.

## Scope and privacy

Use fictional records only. Browser storage and the local SQLite database are unencrypted. Local account passwords are hashed with scrypt. The server binds to loopback for development and has no recovery service or production access controls. Keep the instance directory, credentials, PDFs and customer data out of source control. The model and keyword lists are small and English-only. Always review the source before sharing a reply.
