// Checks the Supabase session token sent by the hub, so only you can use the API routes.
module.exports = async function requireUser(req, res) {
  // No-login mode (default for now). Set REQUIRE_LOGIN=true in Vercel to require sign-in again.
  if (process.env.REQUIRE_LOGIN !== 'true') return { id: process.env.HUB_OWNER_ID || 'owner', open: true };
  const url = process.env.SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY;
  if (!url || !anon) {
    res.status(500).json({ error: 'SUPABASE_URL and SUPABASE_ANON_KEY are not set' });
    return null;
  }
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) {
    res.status(401).json({ error: 'Not signed in' });
    return null;
  }
  const r = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: anon } });
  if (!r.ok) {
    res.status(401).json({ error: 'Session expired' });
    return null;
  }
  const user = await r.json();
  const allowed = (process.env.ALLOWED_EMAIL || '').trim().toLowerCase();
  if (allowed && String(user.email || '').toLowerCase() !== allowed) {
    res.status(403).json({ error: 'This account is not allowed' });
    return null;
  }
  return user;
};
