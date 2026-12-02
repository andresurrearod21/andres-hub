// "Ask your hub" and "Daily brief": sends the hub's data to Claude with your own Anthropic API key.
const requireUser = require('./_auth');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const user = await requireUser(req, res);
  if (!user) return;
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(501).json({ error: 'ANTHROPIC_API_KEY is not set' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const prompt = String((body && body.prompt) || '').slice(0, 60000);
  if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
      max_tokens: 700,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const status = r.status === 429 || r.status === 529 ? 429 : 502;
    return res.status(status).json({ error: (j.error && j.error.message) || 'Claude request failed' });
  }
  const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  res.status(200).json({ text });
};
