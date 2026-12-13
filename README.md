# Chess Academy app

## 1. Try it first (demo mode)
In a terminal inside the `www` folder: `python -m http.server 8000`, then open http://localhost:8000
Logins: admin, coach, student, student2. Password: demo123.
Demo data stays only on that one device.

## 2. Make it live with Supabase (free plan)
1. Create a project at supabase.com.
2. SQL Editor > New query: paste all of `supabase/schema.sql` and Run (once only).
3. Authentication > Sign In / Providers > Email: keep sign-ups ON and turn "Confirm email" OFF.
4. Authentication > Users > Add user: `admin@mychessacademy.app` with a strong password (tick auto confirm).
5. SQL Editor, run:
   update public.profiles set role = 'admin', active = true, name = 'Admin' where username = 'admin';
6. Project Settings > API: copy the Project URL and the anon (publishable) key into `www/config.js`,
   and change `academyName`. NEVER put the service_role or secret key in the app.
7. Log in as `admin`, then Academy > Batches, then Academy > Users to create coaches and students.

If Supabase rejects the login domain, change `loginDomain` in config.js to a domain you own
and use the same domain in step 4.

## 3. Website and APK through GitHub
1. Upload everything in this folder (including the hidden `.github` folder) to a new repository, branch `main`.
2. For the website: Settings > Pages > Source: GitHub Actions. Free accounts need a public repository for Pages.
3. Actions tab > "Build APK and website" > Run workflow.
4. APK: open the finished run and download `chess-academy-apk`.
5. Website: the link appears in the `web` job. On a phone use "Add to Home screen".

When installing a newer APK, uninstall the old one first (each build is signed with a new test key).
In live mode your data is in Supabase, so nothing is lost.

## What each role can do
- Admin: logins, batches, fees, plus everything a coach can do.
- Coach: puzzles (type or PGN import), homework, live classroom, tournaments, studies, openings, schedule, attendance.
- Student: solve homework, join class, play, register for tournaments, study, drill openings, see attendance and fees.

## Limits of this first version
- Video and voice use your Google Meet / Zoom / Jitsi link; they are not built into the app.
- No online fee payment, no automatic WhatsApp/SMS reminders, no push notifications.
- Tournaments are Swiss and round robin (no arena). Pairing is basic, not FIDE Dutch: do not use it for rated events.
- Game moves, clocks and puzzle answers are checked on the student's device, so a technical student could cheat.
- Studies show the main line only (PGN side variations are skipped).
- Keep the Supabase free project active: it pauses after a period without use.

Stockfish (GPLv3, see www/lib/stockfish-LICENSE.txt) is included for analysis.
