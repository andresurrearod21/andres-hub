// Reads your Google Calendar through its private iCal address and returns events between ?start and ?end.
process.env.TZ = 'UTC'; // recurring-event math assumes UTC (Vercel's default)
const ical = require('node-ical');
const requireUser = require('./_auth');

const dateOnly = d => d.toISOString().slice(0, 10);

function toItem(ev, start, end) {
  const allDay = ev.datetype === 'date' || (ev.start && ev.start.dateOnly);
  return {
    summary: typeof ev.summary === 'object' ? ev.summary.val : (ev.summary || ''),
    status: ev.status === 'CANCELLED' ? 'cancelled' : 'confirmed',
    start: allDay ? { date: dateOnly(start) } : { dateTime: start.toISOString() },
    end: allDay ? { date: dateOnly(end) } : { dateTime: end.toISOString() }
  };
}

function expand(data, from, to) {
  const out = [];
  for (const k of Object.keys(data)) {
    const ev = data[k];
    if (!ev || ev.type !== 'VEVENT' || !ev.start) continue;
    const dur = (ev.end ? +ev.end : +ev.start) - +ev.start;
    if (ev.rrule) {
      const exdates = new Set(Object.values(ev.exdate || {}).map(d => +new Date(d)));
      const overrides = ev.recurrences || {};
      const occ = ev.rrule.between(new Date(+from - Math.max(dur, 0)), to, true);
      for (const o of occ) {
        if (exdates.has(+o)) continue;
        const key = dateOnly(o);
        const over = overrides[key];
        const s = over ? over.start : o;
        const e = over ? (over.end || new Date(+over.start + dur)) : new Date(+o + dur);
        if (e > from && s < to) out.push(toItem(over || ev, s, e));
      }
    } else {
      const s = ev.start, e = ev.end || new Date(+ev.start + 1);
      if (e > from && s < to) out.push(toItem(ev, s, e));
    }
  }
  return out
    .filter(x => x.status !== 'cancelled')
    .sort((a, b) => (a.start.dateTime || a.start.date) < (b.start.dateTime || b.start.date) ? -1 : 1);
}

module.exports = async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  const url = process.env.ICAL_URL;
  if (!url) return res.status(501).json({ error: 'ICAL_URL is not set' });
  const from = new Date(req.query.start || Date.now());
  const to = new Date(req.query.end || Date.now() + 7 * 864e5);
  if (isNaN(from) || isNaN(to) || to - from > 62 * 864e5) return res.status(400).json({ error: 'Bad range' });
  try {
    const r = await fetch(url);
    if (!r.ok) return res.status(502).json({ error: `Calendar returned ${r.status}` });
    const data = ical.sync.parseICS(await r.text());
    res.setHeader('Cache-Control', 'private, max-age=120');
    res.status(200).json({ items: expand(data, from, to) });
  } catch (e) {
    res.status(502).json({ error: 'Could not read the calendar' });
  }
};
module.exports.expand = expand;
