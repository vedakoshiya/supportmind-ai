// Shared by the browser and the Node test suite. No network or storage access.
const Support = (() => {
  const training = {
    Billing: [
      'charged twice duplicate payment card debit bill',
      'invoice receipt subscription renewal pricing plan download invoice',
      'payment declined credit card billing charged fee'
    ],
    Access: [
      'forgot password login reset access account',
      'locked out verification code email sign in',
      'login password expired account authentication'
    ],
    Delivery: [
      'package missing delivery shipping late tracking',
      'parcel order shipped courier tracking delayed',
      'delivery address arrived shipment order status'
    ],
    Returns: [
      'return exchange refund damaged item',
      'wrong size product return label replacement',
      'refund policy broken item send back'
    ],
    Technical: [
      'app crash error freezes loading page',
      'bug dashboard blank screen website broken',
      'export failed download file error outage'
    ]
  };

  const articles = [
    { title: 'Duplicate card charges', terms: 'charged twice duplicate double billing payment debited twice',
      answer: 'Please check whether both transactions have settled. If both have posted, share the order number and dates so we can investigate. Please leave out card details.' },
    { title: 'Download an invoice', terms: 'invoice invoices receipt tax bill billing history',
      answer: 'Open Settings → Billing → Invoices. Choose the billing period and select Download PDF. Only workspace owners can access invoices.' },
    { title: 'Reset a password', terms: 'forgot password login reset locked out sign in access account',
      answer: 'Select Forgot password on the sign-in page and enter your account email. Use the newest link in your inbox. If it has expired, request a fresh link.' },
    { title: 'Track a shipment', terms: 'tracking track shipment delivery shipping parcel where order package late courier',
      answer: 'Open Orders, select your order and choose Track shipment. If the tracking page has not updated for 48 hours, share the order number so we can check with the courier.' },
    { title: 'Return an item', terms: 'return returns refund exchange damaged wrong size replacement',
      answer: 'Open Orders → Request return within 30 days of delivery. Select the item and reason. For damaged items, attach a photo so the team can review the request.' },
    { title: 'Troubleshoot a blank dashboard', terms: 'blank screen dashboard loading freezes frozen page',
      answer: 'Try opening the dashboard in a private window. If it stays blank, share the browser version and any error text, with personal details removed.' }
  ];

  const skip = new Set('a an and are as at be been but by can could did do does for from get has have help how i in is it its me my of on or please so that the this to was we what when will with you your'.split(' '));
  const tokens = text => (text.toLowerCase().match(/[a-z0-9]+/g) || [])
    .filter(word => word.length > 1 && !skip.has(word));
  const counts = words => {
    const map = new Map();
    for (const word of words) map.set(word, (map.get(word) || 0) + 1);
    return map;
  };

  const vocabulary = new Set();
  const model = Object.entries(training).map(([label, examples]) => {
    const words = tokens(examples.join(' '));
    words.forEach(word => vocabulary.add(word));
    return { label, size: words.length, frequencies: counts(words) };
  });

  // Multinomial naive Bayes with equal class priors and Laplace smoothing.
  function classify(text) {
    const known = tokens(text).filter(word => vocabulary.has(word));
    if (!known.length) return 'General';
    const scores = model.map(({ label, size, frequencies }) => ({
      label,
      score: known.reduce((sum, word) =>
        sum + Math.log(((frequencies.get(word) || 0) + 1) / (size + vocabulary.size)), 0)
    })).sort((a, b) => b.score - a.score);
    return scores[0].score - scores[1].score < 0.15 ? 'General' : scores[0].label;
  }

  // Rank FAQ titles and keywords with binary TF-IDF cosine similarity.
  function lookup(text, library) {
    const query = new Set(tokens(text));
    const docs = library.map(a => new Set(tokens(a.title + ' ' + a.terms)));
    const df = counts(docs.flatMap(doc => [...doc]));
    const weight = word => (1 + Math.log((1 + docs.length) / (1 + (df.get(word) || 0)))) ** 2;
    const length = set => Math.sqrt([...set].reduce((n, w) => n + weight(w), 0));
    const qLength = length(query);
    if (!qLength) return { reason: 'missing', match: null };
    const ranked = docs.map((doc, index) => {
      const hits = [...doc].filter(w => query.has(w));
      const dot = hits.reduce((n, w) => n + weight(w), 0);
      return { article: library[index], hits, score: dot / (qLength * length(doc) || 1) };
    }).sort((a, b) => b.score - a.score);
    const top = ranked[0];
    if (!top || top.score < 0.17) return { reason: 'missing', match: null };
    if (top.score - (ranked[1]?.score || 0) < 0.045) return { reason: 'ambiguous', match: null };
    const generic = ['order','account','card','payment','billing','download','page','item','screen','access','where'];
    if (top.hits.length === 1 && generic.includes(top.hits[0])) return { reason: 'vague', match: null };
    return { reason: 'matched', match: top };
  }

  function retrieve(text, library = articles) {
    return lookup(text, library).match;
  }

  function analyze(text, library = articles) {
    const urgent = /\b(urgent|asap|outage|immediately|blocked)\b/i.test(text);
    const negative = /\b(frustrated|angry|terrible|worst|upset|unhappy|disappointed|frustrating)\b|not happy/i.test(text);
    const positive = /\b(love|happy|excellent|great|amazing)\b/i.test(text);
    const sensitive = /\b(fraud|hacked|unauthori[sz]ed|stolen|compromised|account takeover)\b/i.test(text);
    return {
      category: classify(text),
      tone: negative ? 'Frustrated' : positive ? 'Positive' : 'Neutral',
      priority: urgent || sensitive ? 'High' : 'Normal',
      ...(sensitive ? { reason: 'sensitive', match: null } : lookup(text, library))
    };
  }
  return { articles, classify, retrieve, analyze };
})();
if (typeof module !== 'undefined') module.exports = Support;
