# HifdhHabit app

Helps Muslims who are memorizing the Quran stay consistent in reviewing what they have memorized. People say what they've memorized and when they can revise, and get a daily plan that adjusts when they miss a day.

The waitlist page is in [hifdhhabit](https://github.com/not-TheCodingMaster/hifdhhabit).

## Files

There is no build step and nothing to install.

- `index.html`, `app.css`, `app.mjs`: the screens
- `quran.mjs`: juz and surah page numbers
- `setup.mjs`: the user's setup and the sums based on it
- `schedule.mjs`: turns the setup, and what has been revised, into sessions
- `progress.mjs`: records what has been revised each day
- `merge.mjs`: combines changes made on two devices
- `account.mjs`: signing in, and keeping the device and the account in step
- `supabase/progress.sql`: the Supabase table for people who sign in

## Working on it

Needs Node 22 or later. Start it, then open http://localhost:3000:

```bash
npm start
```

Run the tests:

```bash
npm test
```

After changing any `.mjs` file or `app.css`, run this so browsers pick up the new files straight away:

```bash
npm run stamp
```

Add `?ahead=3` to the address to preview the app 3 days from now without saving anything.

## Accounts

The setup and progress are saved in the browser, and also in Supabase for people who sign in. Every address the app is served from must be listed in Supabase under Authentication > URL Configuration > Redirect URLs.
