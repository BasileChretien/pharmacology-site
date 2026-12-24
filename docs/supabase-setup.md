# Friends, duels and the optional account: setting up the database

The page `/defis/` and the optional account of `/revision/` need a Supabase project. Without
one the site builds, the duels page says that duels are not open yet, and the review page
shows no account. Everything below is done once, by the owner of the project.

## 1. Create the project

- On supabase.com, create a project in the region **West EU (Paris)**.
- Free plan limits to know: the project is paused after a week of low activity (a warning
  e-mail comes first), and the built-in e-mail sender is for testing only (a few messages
  an hour). Before students use the page, set a custom SMTP provider under
  Authentication > Emails.
- Against the pause, the workflow `.github/workflows/supabase-keepalive.yml` calls the project
  twice a day with its public key (step 4). It keeps any other free project of yours awake as
  well: add a line `<project URL> <publishable key>` to the repository variable
  `SUPABASE_KEEPALIVE_PROJECTS`. GitHub e-mails a failed run: it names either a project that
  did not answer or a configuration error (then no project was called). GitHub turns off the schedule of a public repository after 60 days without
  activity: a push, or `gh workflow enable supabase-keepalive.yml`, turns it back on.

## 2. Create the tables

Run the files of `supabase/migrations/` in order, in the SQL editor of the project (or with
`npx supabase db push` once the CLI is linked to the project). When a later change adds a
file there, run the new file the same way: the site does not do it. They create six tables
(`profiles`, `friend_codes`, `friendships`, `duels`, `friend_code_misses`, `progress`), their row-level security, and four
functions (`add_friend`, `answer_duel`, `delete_account`, `are_friends`).

The last two files, `20261210000000_progress_sync.sql` and
`20261211000000_progress_bounds.sql`, are the optional account's: run them, in that order, before
the review page is built with the two public values, or signing in there ends on an error.

## 3. Sign-in by e-mail

Under Authentication:

- URL Configuration: set **Site URL** to the address of the site, and add to **Redirect
  URLs** the addresses of the duels page and of the review page, for example
  `https://<account>.github.io/<repository>/defis/`, `https://<account>.github.io/<repository>/revision/`,
  `http://localhost:4321/defis/` and `http://localhost:4321/revision/`. Without the review
  page's address, the link of the message does not come back to it, and the code works only
  once the template holds one (next point).
- Emails > Templates: they can be edited only once a custom SMTP provider is set. Until then
  the message is Supabase's own, in English, with a link and no code: the two pages tell the
  student to use the link, and keep the code field folded. With a provider, translate the
  "Magic link" and "Confirm sign up" templates (the second is sent to a new address), keep the
  link, and add the code, for example `Votre code : {{ .Token }}`.
- Keep "Confirm email" on. No password is ever asked.

## 4. Give the site its two public values

- Locally: copy `.env.example` to `.env` and fill in the project URL and the publishable
  (or "anon") key.
- On GitHub: Settings > Secrets and variables > Actions > Variables, add
  `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_KEY`.

Both values are public by design: the row-level security decides what a visitor can do.
The `service_role` (or "secret") key must never be put in the site or in the repository.

## What is stored

An e-mail address (for sign-in only), a pseudonym as two numbers, a friend code, the pairs
of friends, and for each duel: the lesson, the track, the ids of the questions and one
right-or-wrong mark per question and per player, with the dates of creation and of answer,
and the number of unknown friend codes typed in the current hour. No free text there. For a
student who types the sign-in code on the review page or switches syncing on there: one row with, for each review card started, its id, its
dates and its scheduling numbers. The server bounds the size of that row and its number of cards; it does not bound
how often it is rewritten, nor check the content of a card, which only its owner can read. `delete_account` removes all of it for the
student who calls it.

## Still to decide before students use it

- The privacy notice of the site (controller, legal basis, retention, contact).
- A data processing agreement with Supabase, and the custom SMTP provider.
- How long a duel and an unused account are kept.
