// Reads the Transactions, Bills and Accounts tabs of your finance spreadsheet.
// Private option (recommended): a Google service account (GOOGLE_SERVICE_ACCOUNT_JSON) that the sheet is shared with.
// Simple option: link sharing "Anyone with the link can view" and no service account.
const requireUser = require('./_auth');

const RANGES = { transactions: 'Transactions!A2:G', bills: 'Bills!A2:F', accounts: 'Accounts!A2:D' };
const TABS = { transactions: 'Transactions', bills: 'Bills', accounts: 'Accounts' };

function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function viaServiceAccount(id) {
  const { JWT } = require('google-auth-library');
  const creds = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const client = new JWT({ email: creds.client_email, key: creds.private_key, scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] });
  const { token } = await client.getAccessToken();
  const qs = Object.values(RANGES).map(r => 'ranges=' + encodeURIComponent(r)).join('&');
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchGet?${qs}`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 403 || r.status === 404) throw { status: 403 };
  if (!r.ok) throw { status: 502 };
  const j = await r.json();
  const vr = j.valueRanges || [];
  return { transactions: vr[0]?.values || [], bills: vr[1]?.values || [], accounts: vr[2]?.values || [] };
}

async function viaLink(id) {
  const out = {};
  for (const [k, tab] of Object.entries(TABS)) {
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`);
    const text = await r.text();
    if (!r.ok || /^\s*<(!doctype|html)/i.test(text)) throw { status: 403 };
    out[k] = parseCSV(text).slice(1);
  }
  return out;
}

module.exports = async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  const id = process.env.SHEET_ID;
  if (!id) return res.status(501).json({ error: 'SHEET_ID is not set' });
  try {
    const data = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ? await viaServiceAccount(id) : await viaLink(id);
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json(data);
  } catch (e) {
    res.status(e && e.status ? e.status : 502).json({ error: 'Could not read the spreadsheet' });
  }
};
module.exports.parseCSV = parseCSV;
