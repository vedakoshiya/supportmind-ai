# SupportMind AI

A support inbox for a fictional online store. It routes incoming tickets, finds relevant FAQ articles, and gives an agent a draft to review. When the evidence is weak, it leaves the reply blank.

> **Try it locally** · [Download the project](https://github.com/vedakoshiya/supportmind-ai/archive/refs/heads/main.zip), extract the ZIP, and open `index.html` in Chrome. No install, account, or API key is required.

## A one-minute walkthrough

1. Open **Charged twice for my order**. See why the message is tagged Billing and High priority. Expand **Source** to compare the proposed reply with the FAQ and matching words.
2. Select **Team plan for a nonprofit**. The store has no policy on nonprofit discounts, so a person needs to review the ticket.
3. Go to **Knowledge base → Add FAQ**. Use the title *Nonprofit discounts*, the keywords *nonprofit organizations discount team plan*, and the sample answer *Please contact our partnerships team to check eligibility.*
4. Return to the nonprofit ticket. Check the new suggestion, edit the draft, and select **Resolve**. In **Analytics**, the open count drops by one. Reopen the ticket from the Resolved filter.

You can also ask a standalone question in **Knowledge base**. Try “Can I download my invoice?” and compare it with “Where can I park my bicycle?”

## How the suggestions work

| Step | Method | Behavior |
| --- | --- | --- |
| Routing | Multinomial naive Bayes trained on 15 short examples | Predicts Billing, Access, Delivery, Returns or Technical. Weak or unknown inputs fall back to General. |
| FAQ lookup | Binary TF-IDF vectors and cosine similarity | Ranks article titles and keywords. Rejects weak scores, close ties and certain generic single-word matches. |
| Triage | English phrase and keyword rules | Flags urgency and estimates tone. Selected sensitive terms such as “hacked” suppress suggestions. |
| Reply | Greeting plus the matched article text | The agent can inspect the source, edit and copy the draft. The app never sends a message. |

## Development

The UI uses HTML, CSS and browser JavaScript. The same `engine.js` runs in the browser and in Node.js. To run the regression suite with Node.js 22 or later, use the following command from the project directory.

```sh
node --test engine.test.js
```

The tests cover all six example articles, unfamiliar queries, sensitive requests, competing matches and custom FAQs. They check specific cases and do not measure real-world accuracy.

## Scope and privacy

This is a single-browser prototype with six fictional tickets. Use sample data only. Tickets, edits and custom FAQs are stored unencrypted in local browser storage when available. They do not sync across devices. The app makes no API calls. The small English vocabulary can miss paraphrases or misread tone, so review every suggestion.

Future work includes PDF text ingestion, evaluation on a larger labeled dataset and shared queues with authenticated access.
