# Andres Hub

Your personal hub: Home dashboard, Goals, Finances, Time, Working Out, Habits and Learning. One page (`index.html`) plus four small server routes in `api/`. It runs on Vercel, with Supabase for login, data and photos.

## What runs where

| Piece | Where | What it needs |
| --- | --- | --- |
| The app (`index.html`) | Vercel, static | Nothing; it reads its settings from `/api/config` |
| Your data and live sync | Supabase table `hub_state` | `supabase/schema.sql` |
| Photos | Supabase Storage bucket `hub-photos` | `supabase/schema.sql` |
| Calendar on Today and Time | `api/calendar.js` | `ICAL_URL` |
| Finances dashboard | `api/sheet.js` | `SHEET_ID` (plus `GOOGLE_SERVICE_ACCOUNT_JSON` to keep the sheet private) |
| Ask and Daily brief | `api/ask.js` | `ANTHROPIC_API_KEY` |

**Login is off for now** (`REQUIRE_LOGIN=false`). The hub opens straight to your data, which is stored under `HUB_OWNER_ID`. To require sign-in again, set `REQUIRE_LOGIN=true` in Vercel and redeploy. After that, every `api/` route checks that you are signed in.

## 1. Supabase (about 5 minutes)

1. Create a project, or use your personal one.
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql`, then click **Run**.
3. Go to **Authentication → Users → Add user**, enter your email and a password, and tick "Auto confirm".
4. Go to **Authentication → Sign In / Providers** and turn off **Allow new users to sign up**, so nobody else can make an account.
5. Go to **Project Settings → API** and copy the **Project URL** and the **anon public** key.

## 2. Vercel

1. Go to **Add New → Project** and import this GitHub repo. Leave the framework preset as **Other** and the build settings empty.
2. Under **Settings → Environment Variables**, add:

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | Project URL from step 1.5 |
| `SUPABASE_ANON_KEY` | anon public key from step 1.5 |
| `ALLOWED_EMAIL` | The email you signed up with. Only this account can use the API routes. |
| `SHEET_ID` | `1WKk2JWu3tTC0ZcwnUIdo6gna3r8P3XGHQumPKTVw2jE` (your "Andres — Personal Finances (Hub)" sheet) |
| `ICAL_URL` | Google Calendar → Settings → your calendar → **Secret address in iCal format** |
| `ANTHROPIC_API_KEY` | From console.anthropic.com → API keys |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Optional; see below |
| `ANTHROPIC_MODEL` | Optional. Default `claude-sonnet-5-5` |

3. Deploy. Open the site, sign in, and you are in.

## 3. Let the hub read your finance spreadsheet

Choose one of these:

- **Private (recommended).** In Google Cloud Console, create a project and enable the **Google Sheets API**. Create a **service account**, add a key in JSON format, and paste the whole JSON file into `GOOGLE_SERVICE_ACCOUNT_JSON`. Then share the spreadsheet with the service account's email (it ends in `iam.gserviceaccount.com`) as **Viewer**. The sheet stays private.
- **Quick.** Set the sheet's sharing to **Anyone with the link → Viewer** and leave `GOOGLE_SERVICE_ACCOUNT_JSON` empty. Anyone who has the link could see the sheet, so use the private route for real money data.

The hub reads three tabs: **Transactions** (Date, Description, Amount, Type, Category), **Bills** (Bill, Amount, Due day, Category, Autopay) and **Accounts** (Account, Type, Balance). Keep the tab names and column order as they are.

## Moving your data over from the Claude version

In the Claude version, open **Goals → Backup → Copy backup to clipboard**. In the deployed hub, open **Goals → Backup → Restore from a backup**, paste it in and confirm. Photos uploaded in the Claude version do not carry over, so upload them again here.

## Routines and your calendar

**Add to calendar** on a routine downloads a `.ics` file. Opening it on your phone, or importing it in Google Calendar, adds the routine as a repeating all-day event.

## Notes

- The anon key is meant to be public. Row level security means each signed-in user can only read and write their own row and their own photo folder.
- Photos are stored in a public bucket under random file names. Anyone with an exact photo URL can open it, but the URLs can't be guessed.
- Your data lives in one JSON row. Time sessions older than 120 days are rolled into daily totals so the row stays small.

## Calendar → Time

The Time tab shows today's timed calendar events as **Today's plan**. Each event gets an activity (picked once per event name, then remembered). When a block ends you can mark it **Did it**, **Partly** (enter minutes) or **Didn't**. At the nightly check-in time (default 9 PM, set under Target) a **Close out your day** card appears on Home and Time with every unanswered block from the last few days. Only confirmed time counts toward your hours, and time a timer already tracked inside a block is never counted twice. Events picked as "Not work" are never asked about. Auto-assign rules (Time → Target) send events by name to an activity: morning routine, lunch, wind down, sleep and meal break go to Routines; cold call and AG Growth go to Deep work. Add or remove rules there.
