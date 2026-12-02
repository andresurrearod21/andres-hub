// Public settings the page needs to start. The anon key is safe to expose; your data is protected by row level security.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
    sheetId: process.env.SHEET_ID || '',
    requireLogin: process.env.REQUIRE_LOGIN === 'true',
    ownerId: process.env.HUB_OWNER_ID || ''
  });
};
