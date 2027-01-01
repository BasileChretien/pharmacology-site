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
file there, run the new file the same way: the site does not do it. They create seven tables
(`profiles`, `friend_codes`, `friendships`, `duels`, `friend_code_misses`, `progress`, `account_activity`), their
row-level security, the four functions the site calls (`add_friend`, `answer_duel`, `delete_account`,
`note_activity`), the daily job's `delete_unused_accounts`, and helpers for the access rules and triggers.

The files `20261210000000_progress_sync.sql` and
`20261211000000_progress_bounds.sql` are the optional account's: run them, in that order, before
the review page is built with the two public values, or signing in there ends on an error.

The file `20261225000000_unused_accounts.sql` deletes, every day at 03:17 UTC, the accounts
with no activity for two years. It adds the table `account_activity` (the date of the last
sign-out, because signing out erases the session that shows the visits) and turns on the extension `pg_cron`. After running it, check that
the job exists: `select jobname, schedule, active from cron.job;` must list
`delete-unused-accounts`. If the editor showed a warning about `pg_cron`, nothing is scheduled:
turn the extension on under Integrations > Cron, then run the last block of the file again. The
runs are listed in `cron.job_run_details`. Only then set `autoDeletion` to `true` in
`src/lib/privacy.ts`: until that day the privacy page says that nothing is deleted automatically.
Nothing warns a student before the deletion (the CNIL recommends a warning, without requiring it).

## 3. Sign-in by e-mail

Under Authentication:

- URL Configuration: set **Site URL** to the address of the site, and add to **Redirect
  URLs** the addresses of the duels page and of the review page, for example
  `https://<account>.github.io/<repository>/defis/`, `https://<account>.github.io/<repository>/revision/`,
  `http://localhost:4321/defis/` and `http://localhost:4321/revision/`. Without the review
  page's address, the link of the message does not come back to it, and the code works only
  once the template holds one (next point).
- Emails > Templates: they can be edited only once a custom SMTP provider is set (section 3a).
  Until the two templates of that section are in place, the message is Supabase's own, in English,
  with a link and no code, while the two pages ask for a code. The link still signs in.
- Keep "Confirm email" on. No password is ever asked.

## 3a. The e-mail provider: Scaleway

Chosen by Basile on 2026-12-27: Scaleway Transactional Email, which adds no tracking and rewrites
no link. Set up on 2026-12-28; a sign-in message reached a Gmail inbox that day, signed by the
domain. To do it again, or for another domain:

1. The domain: `pharmacocampus.app`, at Name.com, paid until 2027-12-27, automatic renewal on.
2. Scaleway: the project `pharmacocampus`, apart from the others of the organization, on the
   Essential plan, with the domain added under Transactional Email. The DNS is at Name.com, so the
   SPF, DKIM and DMARC records are copied there by hand from the console; keep a single SPF record.
   The MX record the console also lists is left out: it is not required, and it would take the
   mail sent to the domain's own addresses. Those go through Name.com's free e-mail forwarding,
   which sets its MX records itself: `contact@pharmacocampus.app`, since 2026-12-30. Adding a
   forwarding there also adds a second SPF record, `v=spf1 a mx ~all`, which makes both invalid:
   delete it at once, and keep Scaleway's.
3. The IAM application `pharmacocampus-smtp`, with the policy `pharmacocampus-smtp-send`: the
   permission set `TransactionalEmailEmailSmtpCreate`, on that project only. Its API key's secret
   is the SMTP password: it goes into Supabase only, never into the site, the repository or a chat.
   **The key expires around 2027-12-28** (one year is the organization's limit): replace it before
   then, or no sign-in message leaves.
4. Supabase, Authentication > Emails > SMTP Settings: host `smtp.tem.scaleway.com`, port `465`,
   user = the ID of the Scaleway project, password = the secret, sender
   `no-reply@pharmacocampus.app`, name `PharmacoCampus`.
5. Authentication > Rate Limits: the e-mails an hour went from 30 to 200 on 2026-12-30, for a
   class signing in together. Scaleway allows 10,000 a month, without an hourly limit; 300 a month
   are free. Sign-in requests and code checks keep their own limit, 30 in 5 minutes for each network
   address: a class behind one campus connection shares it.
6. The two templates below, once the pages that ask for a code are online. Then sign in with a new
   address and with a known one, and try a university mailbox.

"Magic link" goes to a known address, "Confirm sign up" to a new one. Both get the same text, with
the code and **no link**: mail filters such as Safe Links (Microsoft Defender) open the link
before the student and use it up. Supabase's documentation advises the code for that reason. The
code stays out of the subject, which Scaleway keeps as long as the domain is active.

Subject: `Votre code de connexion`

```html
<p>Bonjour,</p>
<p>Voici votre code pour vous connecter au site de pharmacologie :</p>
<p style="font-size: 24px"><strong>{{ .Token }}</strong></p>
<p>Saisissez-le sur la page où vous l'avez demandé. Il ne sert qu'une fois.</p>
<p>Vous n'avez rien demandé ? Ignorez ce message, et ne donnez ce code à personne.</p>
```

What Scaleway keeps is on the privacy page, from `mailProvider` in `src/lib/privacy.ts`. Scaleway
plans to shorten that period in 2027: read its page again then.

Sources: Scaleway documentation, Transactional Email (`data-privacy`, read in full on 2026-12-28
in the `scaleway/docs-content` repository; `smtp-configuration` and
`generate-api-keys-for-tem-with-iam`, from search extracts); Supabase guides `auth-smtp` and
`auth-email-templates`.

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
how often it is rewritten, nor check the content of a card, which only its owner can read. « Tout effacer », on a device
that is signed in and synced, empties that row and keeps it, with its version and the date, until the next sync fills it again or
the account is deleted; that date counts as a use of the account. For a student who has
signed out at least once: the date of the last sign-out (`account_activity`). `delete_account` removes all of it for the
student who calls it.

Supabase itself also keeps, for each signed-in device, the IP address and the browser
(`auth.sessions`, erased with the account), and a log of sign-ins. When "Write audit logs to the
database" is on (Authentication > Audit Logs), that log is the table `auth.audit_log_entries`: it
holds the e-mail address and the date of each sign-in, and `delete_account` does not erase it. Turning it off avoids that; the
entries already written stay.

## Privacy notice

The page `/confidentialite/` is the notice. What it says about decisions and storage is in
`src/lib/privacy.ts`; `tests/privacy.test.ts` fails when the page does not describe a table, or a
storage key written as a `KEY` constant or passed as text to the storage.

Decided by Basile on 2026-12-25: controller Basile Chrétien, in his own name; legal basis, the
contract (GDPR article 6(1)(b)); accounts from 15 years of age, stated and not checked; an unused
account deleted after two years, automatically; a duel kept as long as both accounts exist. On 2026-12-30:
messages sent to the contact address deleted at the latest one year after the last exchange. Nothing
does it automatically: delete them by hand in the mailbox.

Sources read on 2026-12-25: GDPR articles 6, 8, 12, 13 and 15 to 22 (cnil.fr, chapters 2 and 3 of the
regulation); CNIL pages on informing people, on the contract as a legal basis, on complaints, on
trackers (questions and answers, question 18), on parental consent under 15, and its questions
and answers on commercial management (two years for an unused account); the Supabase processing
addendum and the GitHub Pages documentation. Not read: the French rules on the legal notices of
a site (LCEN, "mentions légales"), a separate duty.

## Still to do before students use it

For the privacy page, each point has its field in `src/lib/privacy.ts`, and the page lists it as open
until then: none is left. Elsewhere, still to do: the publisher's legal notices and the statement of
interests (`src/lib/about.ts`), a first sign-in completed with a brand-new address (step 6), a
look at the first nightly run of the deletion job, and the switch of
`.github/workflows/deploy.yml` to `npm run build`, without the drafts. The trial with a university
mailbox (step 6) was given up on 2026-12-30: whether such a filter lets the code through is unknown.

Done: `contact`, `contact@pharmacocampus.app`. A sign-in message sent to it on 2026-12-30 arrived
through the forwarding. The address only receives: a reply leaves from the mailbox behind it.

Done: `processingAgreement`, read on 2026-12-30 in the version that applies to existing accounts
from 2027-01-01: do not publish the page's change before that date. Supabase's terms of service incorporate its data
processing addendum, which says that it takes effect with them and that accepting the terms has the
effect of signing the standard contractual clauses. The one exclusion, the free tier of Turso, is
another product. Supabase can revise the addendum: using the service afterwards accepts the revision.
Checked again on 2027-01-01 (version 2.1, of 2026-12-07): the page needs no change for it. The addendum
says that projects are backed up daily by default, and Supabase's documentation gives no retention period for
the Free plan: the page therefore says that a copy of anything deleted or replaced (an account, a duel,
progress) can stay in the backups, whoever or whatever deleted it: a duel also goes when the other player
leaves, and progress can be erased while the account stays.
The page also says that the publisher cannot modify these backups. Basis, read on 2027-01-01 in
https://supabase.com/docs/guides/platform/backups: access to daily backups is listed from the Pro plan up
(7, 14 or 30 days), Free plan projects are told to export their data themselves, and what is described for a
backup is restoring or downloading it, never editing it. On a change of plan, read that page again: a period
is then published, and `/confidentialite/` must give it instead of naming the free offer.

Done: `autoDeletion`. The migration was run on the live project on 2026-12-27, and its daily job seen
there, active. A new project needs both again.
