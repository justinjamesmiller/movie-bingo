# Movie/TV Trope Bingo

Jackbox-style multiplayer bingo for movie & TV tropes, spanning Horror, Comedy, Action, Sci-Fi,
Fantasy, Thriller/Crime, Romance, Drama, Documentary, Adventure, Animation, Biography, Family,
Holiday, History, Music, Musical, Sport, War, Western, and TV/Unscripted formats (a game can mix multiple
genres/sub-genres at once). The frontend is a static React site deployable for free on GitHub Pages.
Multiplayer uses Supabase Auth (anonymous players/guest hosts and optional email-link host accounts), private Realtime channels, a small room/membership database,
and an Edge Function that authenticates and authorizes every state/action relay.

## How it works

- Hosting is **account-optional**. Guests can create games without email, with or without an optional recovery
  password. Alternatively, use **Host Account → Email me a sign-in link or code** to sign up/sign in. Click the email
  link or enter its **Email sign-in code** in the page; both are one-time alternatives. Verified account hosts
  need no separate game password and can list and resume their unexpired games on another signed-in device.
- The first player **hosts** a game, picks one or more genres, and gets a 4-character code. They can also select a
  movie/TV show or enter a title manually. Optional setup controls include sub-genres, a free center space, custom
  genre/sub-genre ratios and custom tropes. Game difficulty selects a pool of 25, 30, 40 (Medium, the default), 50, or
  60 unique tropes; Reset Game offers the same choices for the next watch.
- Others **join** with that code. By default, everyone gets a random 5x5 board of movie/TV tropes, all spaces
  drawn from the same host-configured trope pool. Shared team board mode gives teammates identical boards and wagers.
- Before starting, each player can pick up to 5 **wagers** on spaces they think are extra likely, with no opt-in needed.
  Tapping a trope shows its description and an action to add or remove that wager. Expand **About wagering** beside the action to learn about
  wagering as a fun, money-free way to predict the movie or show; playing without wagers is still welcome.
- Trope windows separate the title, definition, and example into clearly labeled sections. The main action and
  expandable wagering help sit together, with swap/advanced actions below and a quiet Cancel/Close footer at the bottom.
- During the game, tapping a space shows the trope description, then lets the player claim that trope happened; other players vote to confirm.
- Voting windows can be closed with Close vote or by tapping outside, without voting or cancelling the proposal.
  Restore vote is available while that vote is still pending and before its deadline; hiding it does not pause time.
  Ordinary toasts and award notifications can also be closed or dismissed by tapping outside, without a restore action.
  A majority is required to mark it — and it marks that same trope on every board that has it.
  Submitting counts as your approval. Solo submissions resolve immediately; with two players, the other player's
  approval completes the majority.
- Advanced Options → Explore & Stats exposes accepted tropes, the claim queue, the full trope pool, everyone's wagers,
  activity history, game stats, and marathon history. My Tools contains Accessibility, wager management, custom
  submissions, whole-board swaps, and Board Focus. Unaccepted trope list items open the same
  description window and can be used to propose swapping a trope out.
- Mid-game changes such as custom trope submissions, wager changes, and whole-board swaps go through the same
  majority-vote flow, resolving immediately when playing alone. Wager changes can combine removals and additions,
  but the final set is still capped at five; new picks must be unmarked, non-free spaces.
- **Custom trope replacements:** Submit Custom Trope offers **Replace an existing trope**, with every trope in the
  game pool available, including accepted tropes and ones absent from your board. Approval replaces it on every
  affected board and in the pool, keeping the pool size unchanged. The new trope is **unmarked** and must be claimed
  later. The old trope's marks, wagers, and successful-call markers are removed, so existing bingos may be lost.
  During play, choose **Add without claiming it happened** to add an unmarked trope to the pool without changing
  existing boards. Otherwise, an approved non-replacement submission adds the trope as happened.
- **Lobby custom tropes:** After a game is created, players can use **Advanced Options → My Tools → Submit Custom
  Trope** before the host starts. Group-approved additions enter the pool unmarked without changing existing boards;
  choosing a replacement instead updates every affected board and clears wagers on the old trope. Solo changes apply
  immediately.
- **Permanent trope recommendations:** every player can open **Menu → Recommend Permanent Tropes** before, during,
  or after a watch. Paste as many names and optional genre/sub-genre notes, explanations, and examples as you like
  into one free-text field. A reply email is optional. Requests go privately to the maintainer through Discord for
  review; they do not change the current game. Long requests are sent in parts, and unsent text remains available
  after a delivery failure. The existing Discord webhook is used, with optional dedicated-thread routing; see
  [Security Operations](docs/security-operations.md) for setup and privacy details.
- **Report a problem:** the 🐞 header button sends a short description, with connection and error details you can
  review under **Details included**, to the maintainer through Discord, not other players. It also works before
  joining or reconnecting. Descriptions allow up to 1,500 characters; a reply email is optional. Failed delivery keeps
  the draft in the open modal for manual retry; closing discards it. Uncertain timeouts can cause duplicates on retry.
- **Host verification:** optional operator-enabled Turnstile protects game creation and sign-in emails without
  challenging joining players. Verified hosts reuse a server-signed receipt for up to 12 hours. A separate
  `PLAYER_CAPTCHA_ENABLED` setting (off by default) can also challenge new players if abuse appears.
  See [Security Operations](docs/security-operations.md#host-only-captcha) for setup and rollout.
- Bingos are detected automatically. Everyone sees the celebration banner, and the player list/final recap show each
  player's bingo count. A bingo that lands while the app is hidden is celebrated when the player returns.
- Calls, claims, and votes show as sending right away. If one does not save, it is undone and the player is told.
- The app reconnects automatically and shows a banner only if a drop lasts a few seconds.
- Players subscribe to an authenticated private Realtime channel named after the game code. An Edge
  Function binds every message to its Supabase Auth membership and executes ordinary player actions against
  the stored room snapshot with transactional revision checks. Claims, votes, calls, and player tools continue
  if every host disconnects; host-only controls and approval of new mid-game players still require a host.

## Player features

- **Player board viewer:** selecting a player's name, then **View Board**, opens a live, read-only modal with their name, marks,
  wagers, calls, successful callers, and completed bingo lines. Switch players with the dropdown or the left/right
  arrows, which wrap through seat order. Disconnected players' saved boards remain viewable. Viewing never submits a
  claim, vote, or wager change.
- **Win patterns:** lines (default), four corners, X, and blackout, in any combination. Each completed pattern
  counts as one bingo. Hosts choose them in Advanced Host Setup or Reset Game, or later from Menu → Advanced Options
  → Host Settings → **Win patterns & teams**. After the game starts, a change goes to a player vote.
- **Teams:** 2–5 teams, configured alongside win patterns. **Shared team board** gives teammates identical boards
  and wager picks, and counts each team bingo once; **Own boards, team total** keeps personal boards and wagers and
  adds up each team's bingos. Assignment
  is random and balanced or chosen by the host; only hosts can change a player's team. Hosts can
  rename any team and players can rename their own (up to 24 characters; blank restores the default). Each
  person still gets one vote. Switching a running game to shared boards, or changing its team count, deals fresh team
  boards with accepted tropes already marked and releases wagers so players can choose again.
- **Difficulty presets:** host setup offers Simplest (25 unique tropes), Easy (30), Medium (40, default), Hard (50),
  and Extreme (60). Smaller pools mean more board overlap and generally quicker bingos; boards remain 25 spaces.
  Game difficulty is the only pool-size selector in both simple and advanced setup. Reset Game offers the same
  presets for the next watch and preserves existing custom sizes such as 35 until a different difficulty is chosen.
  Existing custom tropes are added on top, and genre availability can limit the pool.
- **Pre-game ready check:** choose **I'm ready** after reviewing your board and optional wagers, or **Not ready** to
  change your mind. Everyone sees individual status and the ready count; disconnected players do not count as
  ready. Wager changes, pre-game board changes, and resets clear readiness; selecting a different movie before play
  clears everyone's readiness. Readiness is separate from having five wagers and never blocks the host from starting.
  The host's **Start Game** button sits below the ready button and asks for confirmation, showing who has joined,
  who is not ready, and who is disconnected. A host playing alone has no ready button.
- **Game catch-up:** reconnecting after new activity shows **While you were away**. A completed vote you did not vote
  on also triggers a catch-up notice while connected, including votes declined or resolved early by a majority.
  The notice shows the first three updates (board changes, vote outcomes, then recent activity after reconnecting),
  with **View more** for the rest. It stays inline without interrupting active votes, combines unread updates, and can
  be dismissed.
  Initial joins do not replay old votes; refresh/rejoin compares the saved snapshot when available. History is
  limited to the retained 100 completed votes and 30 activity entries, with a notice if older entries may be missing.
  The updated `game-relay` Edge Function must be served/deployed alongside the client for readiness actions and
  voter-participation history. No database migration is needed.
- **Claim queue:** trope claims, challenges, swaps, and custom submissions wait in order while another vote or
  replacement choice is active. Matching proposals merge and co-proposers automatically agree when their vote starts.
  The proposal/voting dialog's Advanced options button reveals Queue another trope and View waiting proposals.
  That reveal button disappears after selection; each new proposal starts collapsed again.
  Open Advanced Options → Explore & Stats → Claim Queue, or expand those options in a vote, to withdraw your own participation. Limits are
  30 waiting entries per game and five new waiting entries per player. Disconnected proposals wait for a proposer to
  return; obsolete proposals are skipped. Ending or resetting clears the queue.
- **Scene context:** optionally add a note (240 characters) and a free-form movie timestamp (up to 120 characters) to a
  trope proposal (swap proposals don't ask for it). Context appears with the vote and is retained in its activity entry and recap history. Accepted trope
  details show the original proposal's context as read-only.
- **Trope search:** All Tropes and Accepted Tropes support case-insensitive search combined with filters for accepted
  status, your board, your wagers, and active or successful calls.
- **Accessibility:** Advanced Options → My Tools → Accessibility offers larger text, a readable single-column board, visible space-state labels, and
  reduced animations. Board spaces support Enter/Space. These preferences stay on your device in
  `bingo-accessibility` localStorage and do not change other players' views.
  Pop-up dialogs keep keyboard focus inside, wrap Tab/Shift+Tab, and return focus to their opener when it is still
  available (or the game menu when that opener was removed). Escape uses the same close action as tapping outside,
  when dismissal is allowed; it does not submit a vote or approve a destructive action. Existing explicit input
  autofocus is preserved, but other dialogs do not automatically open the mobile keyboard.
- **Holiday movies:** choose Holiday as a genre and mix Christmas, Halloween, Valentine's Day, New Year's Eve / Day,
  Thanksgiving, Easter, St. Patrick's Day, Hanukkah, Independence Day, or Lunar New Year tropes into a board.
  IMDb-linked Wikidata genre labels or explicit holiday context in a plot summary can suggest a matching holiday
  sub-genre. Confirm or adjust suggestions in host setup. Holiday tropes are curated for the selected holiday, with
  general holiday-movie beats
  available across all holiday sub-genres.
- **Optional trope presets:** Advanced Host Setup and Reset Game include checkboxes in the custom-trope editor for
  subjective film-making and visual-effects judgments, continuity/period errors, implausible explosions or plot armor,
  heavy-handed foreshadowing, product placement, substance use, and language-sensitive dialogue. These documented
  tropes retain genre tags but are excluded from automatic game and replacement draws. Selecting a preset adds it
  through the existing custom pool and respects its 20-entry cap.
- **Guided tutorial:** a spotlight overlay starts after hosting, joining, or reconnecting, adapting to host/player
  role and pre-game/live play. Tips are deliberately one or two short sentences; detail belongs in Help. They cover
  sound, the board, wagers, inviting, readiness, claims, votes, and catch-up. The optional advanced-tools branch
  points to host or player tools and Call it next. Its actions open real controls, and it yields to
  votes, modals, menus, and bingo/game-ending celebrations. Pause with the close control or Escape; skip disables
  automatic guidance on that device
  (`bingo-tutorial-enabled` in localStorage). Menu's Start tutorial re-enables it. Sound is only enabled explicitly.
- **Appearance:** every fresh app load starts in dark mode, ignoring older saved preferences. There is no header
  theme shortcut. Menu → Advanced Options → My Tools → Light mode overrides it only for the current app session;
  reloading returns to dark mode.
- **Reconnect:** use the Reconnect card in the tab that has the saved session to restore that player ID with its
  authenticated identity. If a game has disconnected seats, Join Game may offer them: only the matching authenticated
  identity can reclaim its old seat, restoring that board, marks, and wagers. Otherwise choose to join as a new player;
  new seats require host approval after play starts. The home-page card appears only while the server confirms that
  the room and seat are still active; it is hidden after expiry or game end. It is unavailable after a player
  deliberately leaves.
- **Host accounts:** email-link/code sign-up/sign-in is optional. For an installed Home Screen app on iPhone or Android,
  request the email, copy its code, return to the app, and choose **Sign in with code** under Host Account. Email links
  can open a separate browser and sign in there instead. Code entry is available after reopening the app; enter the
  same email address again if needed. Invalid or expired codes keep the entered text for retry; request a new email
  when needed and use the latest one. Verification occurs in the current app/browser context without another CAPTCHA
  challenge, while requesting each email still uses the existing host-verification gate.
  The **Your games** list belongs only to the signed-in
  original host and restores their existing seat, board, votes, and watch state without a recovery password or a
  disconnect wait. Finished but unexpired watches remain available for their recap and in-game Resume Game.
  Resigning or losing the host seat does not grant it back. Signing out affects this browser; authentication changes
  in another tab stop the current local game rather than continuing under the wrong identity. Existing guest games
  are not automatically linked to a new account.
- **Delete Game:** any current host, including a guest, can permanently delete a game from Menu → Advanced Options →
  Host Settings. The signed-in owner can also delete it from **Your games**. Both ask for confirmation; everyone still
  connected returns to the home screen. This uses the relay's `delete-game` operation, so redeploy `game-relay`.
- **Guest host recovery password:** the original guest host can optionally enter a password of 2 to 128 characters during game
  setup, or set/replace it later in Menu → Advanced Options → Host Settings. On a new device, open **Join a Game**,
  select **Are you a Host?**, and enter the game code and recovery password to restore the original host seat, board,
  and permissions. If the old device still appears connected,
  wait up to about a minute after its last heartbeat and retry.
  Only a PBKDF2 verifier is stored; recovery attempts are rate-limited. A successful recovery replaces the old
  device's Auth membership.
- **Recover a player after changing devices:** have the player join as a new player and approve any pending join.
  The host opens the receiving player's options → Recover player from and selects the old non-host seat, whether
  or not it still appears connected. Choose Immediate, 10 seconds, 30 seconds, or 5 minutes and confirm. Timed
  recovery shows the same deadline-based countdown to the host and challenged player; "I'm still playing" or the
  host's Cancel recovery stops it. On expiry, the receiving session inherits the old name, avatar, board, marks,
  wagers, calls, stats, and marathon history; its temporary progress is replaced and the old seat is retired.
  Immediate skips the prompt. Finish votes/replacements/queued claims first; board-changing proposals pause during
  the check. The receiving session retains its own authenticated identity; the retired membership can no longer
  perform relay actions or reconnect. A live non-cooperative test confirmed that an already-open Realtime
  subscription can still receive broadcasts until it sends a new JWT or its current JWT expires. The linked project
  used a 300-second JWT lifetime at the last recorded live verification; confirm the project's current Auth settings.
  Tokens already issued keep their original expiry. Immediate server-side revocation is not guaranteed. Host seats
  remain protected and use the host recovery password path.
- **Invite sharing:** the in-game menu can copy a join link with the code pre-filled or show the same link as a QR
  code. Both reflect the current code after a rotation.
- **Movie details:** any player can tap the selected title to view its saved poster, year, director, cast, genres,
  and IMDb link. Details from IMDb selection are shared with the game and saved in reconnect snapshots. Hosts can
  edit the selection; manual entry starts empty and requires a nonblank title before confirmation. During host
  setup, Manual title → Use manual title sets the title before game creation, even when lookup is unavailable.
- **Activity feed:** game starts, ends and resets; player joins, removals and recoveries; approved trope and wager
  changes; and unaccepted trope proposals are logged for anyone who looked away. Unaccepted proposals include anonymous
  decline-reason totals, or state that no reasons were provided. Player names include their avatars, preserved as they
  appeared when the event was logged. The feed is available in the lobby as well as during play.
- **Whole-board swaps:** players can request a re-deal before or during a game. The group votes, or it applies
  immediately when playing alone. A lobby re-deal clears the player's wagers and ready status for review.
- **Reactions:** quick emoji reactions broadcast briefly to everyone without starting a vote.
- **Recap:** the host can end the game to show everyone final marked counts, bingo counts, and wager hits. Leader markers
  are shown only for untied, nonzero totals. Highlights include successful callers, recorded multi-line bingo moments,
  and the latest ten debated outcomes with optional scene context and anonymous reason totals. The watch retains up to
  100 trope-vote outcomes; older snapshots cannot reconstruct highlights that were not recorded.
  Hosts also get **Play another**, which opens the Reset Game options.
- **Keep screen awake:** on by default in browsers that support screen wake lock, requesting a lock while the game
  is visible. Turn it off per device in Advanced Options → My Tools. Browsers may deny or release the lock on low
  battery or when backgrounded; the app requests it again on return. It cannot guarantee that the device stays awake.
- **Stats:** Advanced Options includes a shared current-game dashboard. Players can tap another player's name to
  view their current metrics; hosts get the same read-only view from player management. Tapping your own name opens
  player options with Badge Progress, View Stats, and Edit Name & Avatar, available to hosts and non-hosts alike.
- **Player distinctions:** explanation opens, trope proposals, outcomes, approval votes, and first-event milestones
  are tracked in replicated game state. All players see the same evidence-based awards: 34 shareable badges and 20
  exclusive superlatives. Explanation views do not grant awards or badge progress, so browsing tropes does not
  trigger achievements. Multiple players can earn a badge such as Blackout Bound or Pattern Hunter at once, and
  badges from different tracks can coexist on one player. Within a badge progression, only the highest earned tier
  is shown, such as Team Player → Consensus Builder → Watch Party MVP → Consensus Captain or Bingo Buddy → Double
  Feature → Trophy Hunter. Wager Architect and Pattern Hunter can still appear alongside those awards.
  Superlatives such as First Trope Accepted have at most one holder for the watch; simultaneous firsts are not
  singled out. Competitive superlatives such as Most Almost-Bingos require a sole leader and can
  change holders as evidence changes. Ties have no holder. There is no blanket first-acceptance unlock or
  participation fallback; every award requires its own evidence. Full House can appear after five wagers during setup;
  setup-only awards are shown without sending announcement notifications, and end-of-watch badges wait until the
  watch ends. Successful calls can earn
  Right on Cue, Prediction Pro, and Crystal Ball; failed or merely attempted predictions do not count. Your own name
  → Badge Progress is available before earning a badge and shows up to three upcoming badge milestones with live
  evidence counts. Each player row and recap shows their latest currently-held badge and latest superlative; opening
  either shows the player's full current award list and badge progress. Newly earned badges and changed
  superlatives are announced to every connected viewer in grouped, queued notifications that wait behind menus,
  modals, toasts, tutorials, and celebrations. Award notifications show at most two lines; the `...` button opens
  the complete list and pauses dismissal while it is open. Initial/reconnected snapshots are silent; repeated snapshots and
  previously earned badges do not replay announcements. Resetting a watch clears old notifications and starts fresh
  achievement tracking.
- **Calls:** during a game, a trope's `Advanced actions` menu lets any player call one trope they expect next. A
  player's score appears only after making a call. Live player-list and final recap scores are clickable, explaining
  correct calls / calls made (including changed or withdrawn predictions) and how to make a call from a board trope.
  The score popup also lists that player's individual predictions and whether each scored, is still waiting, was
  changed/withdrawn, or had its trope replaced. Call history is shared, saved for reconnects, and cleared on reset.
  Older watches show only recoverable active/successful calls with a notice for unrecorded history.
  The called space is outlined on their own board, while caller avatars appear on matching spaces for everyone. Narrow spaces
  show fewer avatars and `...` for additional callers. Tap a space to see caller avatars below its buttons, then tap
  any avatar to reveal all caller names. Each newly opened trope starts with avatars only. If a different trope is
  accepted first, each affected caller is asked whether to keep or drop their call. Accepted calls are tracked as a
  metric, and a call can also be withdrawn through Advanced actions.
  Accepted spaces celebrate briefly with a green ring; called hits use a distinct gold pulse/spark and retain a small
  target marker and inset outline. Successful callers are shared and saved for reconnects, and their avatars/names
  remain available from the trope details. Undoing acceptance, replacing the trope, or resetting clears the marker.
  Reduced-motion preferences disable the animated effects while preserving the success marking.
- **Vote reasons:** choosing Disagree opens an optional, anonymous set of preset reasons. The group sees only the
  aggregate reasons, never which player selected one. Reasons for unaccepted trope proposals are retained in the activity feed.
- **Marathon history:** always on — whenever the host resets a started game, that watch's metrics are retained. The
  Marathon History view tracks each player's completed watches, accepted tropes, bingos, and wager hits without
  assigning points or a winner.
- **Co-hosts:** a host can add other connected players as hosts. Every host has the same host controls, can add more
  hosts, and can resign once another host remains, except that recovery-password configuration is exclusive to the
  original host.
- **Session lifetime:** Menu → Advanced Options → Host Settings → Session Lifetime offers 1 hour, 12 hours (the default),
  24 hours, 1 week, 30 days, or 90 days. **Restart countdown** sets the expiry to the selected duration from now.
  This is a fixed expiry, not an inactivity timer: it continues while playing as well as while disconnected.
- **PWA support:** the site includes a web app manifest and service worker so it can be installed via "Add to Home Screen" / browser install prompts. The app still needs network access for live multiplayer relay traffic.
- **Notifications:** sound can be muted from the speaker button in the header. The app does not request vibration;
  visible vote prompts and a tab-title alert still notify players when an answer is needed.

## Testing

The multiplayer engine and trope catalogue load when hosting, joining, or checking a saved game, rather than blocking
the landing screen. Setup controls import lightweight settings without constructing the catalogue.
Focusing a host/join name or game code warms the engine while the player finishes setup.
Optional trope presets load only when expanded, rather than pulling shared trope content into initial setup.
Board cells skip unchanged renders while retaining current click handlers; award calculations reuse each
player's metrics and static lookup tables. Keep these optimizations compatible with mutable legacy relay snapshots.

`npm test` runs unit/component tests, real Edge entrypoint tests with a mocked SDK/Deno boundary, and PGlite
tests that execute the database migrations. `npm run coverage` includes frontend and Supabase function code;
untested entrypoint lines stay visible instead of being excluded from the headline percentage.
Coverage checks enforce overall minimums of 85% statements, 80% branches, 80% functions, and 88% lines, with
additional baselines for relay coordination and catch-up logic. CI, Pages builds, and release verification run
the full suite with these checks instead of running the same tests twice. Keep thresholds meaningful when behavior
changes; do not exclude difficult paths or add redundant tests merely to satisfy a percentage.

Prioritize observable behavior and failure recovery over a 100% coverage target. Entrypoint regressions cover room
creation rollback, join admission and delivery cleanup, host recovery outcomes, and authoritative state conflicts.
Movie lookup tests cover shared anonymous sign-in and retry after authentication failure; broadcast tests verify
subscription errors/timeouts release channels without sending later messages. Coverage reports measure automated
Node/component tests, not the separate browser suite or live deployment smoke tests.
App integration tests exercise the lazy CAPTCHA flow and report delivery/retries from landing, saved-seat, and
active-game screens. Browser API regressions cover wake-lock denial and late acquisition after unmount, plus
service-worker offline page fallback and leaving cross-origin/non-GET requests untouched.
Host-account regressions cover copied-code verification, invalid/expired-code retry, confirmed-session validation,
duplicate-request blocking, and preserving the CAPTCHA receipt without requesting another challenge.

For browser regression, install Chromium once and run:

```sh
npx playwright install chromium
npm run test:browser
```

The browser command starts the real app with an isolated local backend, uses ten independent Chromium contexts,
and exercises desktop/mobile email-code sign-in and retry after reload, gameplay, menus, voting, badges,
reconnect-related behavior, and recovery. It requires
no cloud credentials and does not load local environment files or access production Supabase.
Reports/screenshots go to `test-results/browser`
(override with `BROWSER_TEST_OUTPUT`). CI and Pages builds run this command and upload its results even on failure.
These tests complement, rather than replace, the separately authorized live Supabase smoke/revocation checks.

For a representative slow-device profile, run `CI=true BROWSER_CPU_THROTTLE=4 npm run test:browser`.
This throttles the first desktop and mobile sessions while the other eight participants run normally; it is not
a ten-device throttling benchmark or a measurement of production network latency.

## Supabase setup (required)

1. Create a project at <https://supabase.com/dashboard> on a plan that fits your expected usage; check Supabase's current pricing and resource limits.
2. In your project's **Settings → API**, copy the **Project URL** and the **anon public key**
   (this key is designed to be public/embedded in client-side code — that's expected here).
3. In **Authentication → Sign In / Providers**, enable **Anonymous Sign-Ins** for guests and **Email** sign-up
   with email confirmation for optional host accounts. Configure reliable custom SMTP before offering email links
   broadly; Supabase's built-in sender has restrictions and is not a production delivery guarantee. Guest hosting
   remains usable when email delivery is unavailable. Set **Authentication → URL Configuration** to the exact
   app URL (including its GitHub Pages subpath), and allow that URL plus the local development URLs as redirects.
4. In **Realtime Settings**, disable **Allow public access**. Room channels must remain private.
5. For local dev against a hosted project, copy `.env.example` to `.env` and fill in that project's
   `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`. To use an isolated local Supabase stack instead, follow the
   instructions below; its `.env.local` settings override `.env`.
6. For the GitHub Pages deploy: add two **repository secrets** (Settings → Secrets and variables →
   Actions) named `SUPABASE_URL` and `SUPABASE_ANON_KEY` — the deploy workflow passes them through
   as build-time env vars automatically.

### Host sign-in emails

The shared [host sign-in email template](supabase/functions/send-auth-email/host-sign-in.html) is configured for both new-account
confirmation and returning-user magic links/codes in local Supabase. Restart the local Supabase stack after changing its
configuration or template. For a hosted project, copy the template HTML into both **Authentication → Email Templates →
Confirm sign up** and **Magic link or OTP**, and set each subject to `Your Movie Bingo sign-in link`. Preserve
both `{{ .ConfirmationURL }}` and `{{ .Token }}` exactly; Supabase replaces them with the single-use link and
code (6 to 10 digits, per the project's **Email OTP Length** setting). Both templates must include both placeholders so
first-time and returning hosts can use either option. Repository changes do not automatically update hosted email
templates.
If you enable the [sign-in email hook](docs/security-operations.md#sign-in-email-hook), the `send-auth-email` function
sends this template instead, the dashboard templates are no longer used, and redeploying the function publishes edits.
Send test emails for a new account and an
existing account after updating, and test the link and code separately with fresh emails. Do not share or log codes,
links, or tokens. This code-entry feature needs no new database migration or relay operation.

### Fully local Supabase development

The local auth configuration enables anonymous users and confirmed email sign-up. Local email links are captured by
Supabase's development mail inbox (typically `http://127.0.0.1:54324`); they are not sent to real recipients. Open the
link on the device where you want to host. Production setup needs the migration, updated relay, and the email/redirect
settings above; these repository changes do not alter hosted Supabase settings.

This keeps app requests and database changes on your machine rather than sending them to the hosted project.
Install the Supabase CLI and Docker-compatible runtime, then run these from the repository root:

```sh
supabase start --exclude studio,logflare,vector
supabase functions serve --env-file supabase/functions/.env
```

Keep the function-serving command running in its own terminal. Excluding Studio and Analytics reduces local resource
use; neither is required by the game. `supabase start` starts the local services and applies the repository's
migrations to the **local** database. It does not deploy or migrate the hosted project. Copy the local API URL and
anon key shown by `supabase status` into an ignored root `.env.local` file:

```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<local-anon-key>
```

Restart the Vite dev server after changing `.env.local`, and verify browser requests go to `127.0.0.1:54321`.
Anonymous sign-ins are enabled for the local stack in `supabase/config.toml`. The local movie lookup also needs
`OMDB_API_KEY` in the ignored `supabase/functions/.env` file; never put the service-role key or OMDb key in a `VITE_`
variable. Create that ignored function environment file before using the command above; an empty file is enough if
no optional integrations are enabled. If you only need to test game creation, manual movie titles avoid the OMDb
lookup. Local Discord webhook settings still send real messages to Discord; omit them for isolated manual testing.
For host CAPTCHA, use the separate real development widget and matching local function settings described in
[Host-only CAPTCHA](docs/security-operations.md#host-only-captcha); do not use production secrets or Cloudflare dummy
keys for this app's manual local tests.

### Secure relay deployment

The Edge Function service key must stay in Supabase and must never be added to `.env`, GitHub Pages
secrets, or browser code. Supabase provides `SUPABASE_SERVICE_ROLE_KEY` to deployed Edge Functions.

1. Install/use the Supabase CLI and link this repository to your project:

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

Find the project reference in Supabase **Project Settings → General → Reference ID**, or in the dashboard URL
`https://supabase.com/dashboard/project/<project-ref>`. It is not the project name or an API key.

2. Apply all pending migrations for private rooms/memberships, action receipts, abuse limits, Realtime RLS, and
   optional host accounts before deploying the matching relay:

```sh
npx supabase db push --remote --skip-vault
npx supabase functions deploy game-relay
```

The current Supabase CLI defaults `db push` to the **local** database. Use `--remote` for the linked hosted project;
linking alone does not change that default. `--skip-vault` keeps this schema-only operation from updating Vault
secrets. Check `npx supabase migration list --remote` to compare local and hosted migration history, or preview with
`npx supabase db push --remote --dry-run --skip-vault` before applying. Confirm the printed target matches the project
used by the deployed frontend.

3. For a host-verification rollout, deploy the updated relay with `HOST_CAPTCHA_ENABLED=false` before publishing the
   matching frontend: the client checks the new `verify-host` operation even while enforcement is disabled. Configure
   the frontend's Turnstile site key, then enable/redeploy the relay only after both are ready.
   See [Host-only CAPTCHA](docs/security-operations.md#host-only-captcha) for the full settings and smoke checks.
   GitHub Pages and release workflows publish only the frontend; they do not migrate or deploy Supabase functions.
   Coordinate reloads when upgrading legacy clients so incompatible relay protocols are not mixed.

The relay validates genre and sub-genre IDs against the shared app taxonomy in `src/data/tropes.js`. Deploy
`game-relay` whenever that taxonomy changes and publish the matching frontend; cache-busting the frontend does not
update the Edge Function. An older relay can reject newly added genre IDs with `Invalid relay payload.`.
The relay's npm dependencies are configured in `supabase/functions/game-relay/deno.json`; keep its shared library
versions aligned with `package.json`.
For local testing, restart the local `game-relay` function process after changing relay schemas or genre data. The
error response identifies rejected field paths without including submitted values, which helps distinguish stale
function code from a client payload mismatch.

The frontend sends a server revision with each full-state publish; the Edge
Function commits state and membership changes atomically and rejects stale snapshots. After deploying the
function, ask players with an already-open tab or installed app to reload so it uses the revision-aware
protocol. The migration stores authoritative room snapshots and Auth-bound memberships with an expiry.
Realtime read access is limited to active members; direct client broadcast writes are not allowed. Pending
mid-game joiners remain off the room channel until the host approves them.

### Relay Abuse Limits and Payload Validation

Authenticated relay requests use database-backed counters shared across function instances. Defaults:

| Scope                                            | Limit                                     |
| ------------------------------------------------ | ----------------------------------------- |
| Per user, all relay requests                     | 600 per minute                            |
| Per user, room creation attempts                 | 6 per 10 minutes                          |
| Per user, joins                                  | 20 per minute                             |
| Per user, host recovery/password configuration   | 10 per 15 minutes                         |
| Per user, gameplay/state publishes               | 480 per minute                            |
| Per user, status polling and heartbeats combined | 180 per minute                            |
| Per user, other/control requests                 | 30 per minute                             |
| Project, all relay requests                      | 6,000 per minute and 120,000 per 24 hours |
| Project, room creation attempts                  | 500 per 24 hours                          |

Join-form recovery passwords use the recovery bucket; the existing per-room five-attempt lockout remains.
Denied operation attempts still consume aggregate allowances. Project-wide caps also bound rotating-identity
traffic, but can stop service for all users when exhausted; they do not replace Auth signup protections.
Expired user counters are cleaned after two days. Browser roles cannot read or alter counters or invoke their RPC.
Exhausted budgets return HTTP 429 with `Retry-After` and `retryAfterSeconds`; budget failures return HTTP 503
without executing an operation.

Bodies are read through a bounded stream before JSON parsing: at most 1,100,000 bytes, regardless of claimed
Content-Length. Malformed JSON, excessive nesting/complexity, prototype-like keys, unknown operations/messages/
actions, and invalid field sizes/types are rejected. Zod schemas validate indexes, votes, identity envelopes,
board shapes, pending claims/recovery, and snapshot roster/revision consistency. Invalid requests return HTTP 400;
oversized bodies return HTTP 413. Rejected authenticated payloads still count toward abuse budgets. Sender identity
remains server-derived and role checks still apply after validation; this is not a redesign of host privileges.

Apply `202610080002_relay_abuse_limits.sql` with the other pending migrations **before deploying the revised
game-relay function**. The function fails closed if its budget RPC is missing. Room codes, password length,
admission rules, and gameplay behavior are unchanged by these safeguards.

### Live Security Smoke Test

The relay also bounds body-read time to eight seconds, preserves saved-action acknowledgements after broadcast
failure, and supports replay-safe UUID action IDs through atomic receipts retained for 24 hours. Seat reclamation
uses a single database transaction. Apply `202610080003_reliable_game_actions.sql` after the earlier migrations
before deploying this function revision. Updated clients reuse IDs for uncertain retries; older clients without
IDs remain compatible but do not receive deduplication. See [Security Operations](docs/security-operations.md)
for privacy-safe log events, quota/signup monitoring, and the confirmed non-cooperative revocation limitation.

After deployment, run `node scripts/supabase-smoke.js` from the repository root against an explicitly chosen
**hosted test project**, with its `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` configured and your deployment login
(macOS CLI keychain, or `SUPABASE_ACCESS_TOKEN` on other systems). This script obtains cleanup credentials through
the Supabase Management API, so it does not support the fully local Docker stack. An ignored `.env.local` can
override `.env`; check the target before running, or supply the intended project's values as environment variables.
Credentials are used only in memory and are not printed. This is a live test: it creates temporary anonymous
users and a room, checks private Realtime access, forged identity/state denial, membership permissions,
pending joins, active/expired reconnect status, no-op receipt replay, concurrent co-host snapshot conflicts, code
rotation, and password lockout/recovery, then deletes its own room and users. It also tests stale Realtime
subscriptions; the known continued-delivery behavior is reported as a security failure, not a passing revocation.
It also verifies the authenticated movie lookup proxy with a real search and IMDb detail request.

The test requires a deployment account with access to project API keys for cleanup. Run it only against
the project you intend to test; it does not deploy the static frontend. The current script does not obtain a
Turnstile proof or receipt, so its direct room-creation checks require CAPTCHA enforcement disabled on that
**isolated hosted test project**. Never disable production CAPTCHA just to run it. Separately verify enabled
CAPTCHA through the app as described in Security Operations.

## Movie/TV lookup (optional)

Hosting a game lets you search for a movie or TV show by title and auto-select its genres, using the
[OMDb API](https://www.omdbapi.com/) (which sources its data from IMDb). This is entirely optional —
without it, genres/sub-genres are just picked manually via checkboxes.

1. Get a free API key at <https://www.omdbapi.com/apikey.aspx>.
2. Store it as the **`OMDB_API_KEY` Supabase Edge Function secret**, not a `VITE_` variable or GitHub Pages build secret.
3. Apply hosted migrations (`npx supabase db push --remote --skip-vault`) and deploy `movie-lookup`
   (`npx supabase functions deploy movie-lookup`).

The browser sends authenticated search requests to the proxy; only the server contacts OMDb with the key.
Title searches can return up to 50 matches, and each OMDb result page counts against the database-backed request limits.
Searching for `Title (YYYY)` filters results to that release year; movie and series results are searched separately.
If the year-filtered search misses an exact title, the proxy also tries OMDb's exact-title lookup.
The proxy accepts title searches, exact-title lookups, and IMDb details only. Database-backed limits are 30
requests per authenticated user per minute and 900 across the project per UTC day. If the secret is absent,
lookup reports that it is not configured and manual genre selection remains available. Keys previously
embedded in public browser builds should be rotated through OMDb, then updated in Supabase secrets.

Note: OMDb reports broad genres (e.g. "Horror, Comedy", "Animation", "Western", "Reality-TV"), not
this app's finer sub-genres — see below for how those get suggested automatically.

### Sub-genre suggestions via Wikidata (automatic, no setup needed)

[Wikidata](https://www.wikidata.org/) tags films with a "genre" property that's often much more
specific than OMDb's broad genres (e.g. "slasher film", "zombie film", "heist film"). When available,
the OMDb plot summary is also checked for matching genre keywords, including holiday-specific phrases.
Whenever you pick a movie, those signals are matched against a hand-picked list to suggest (and
pre-check) specific sub-genres, including TV formats such as Cooking, Dating, Game Show, Medical,
Talk Show, News Magazine, Home Renovation, Talent Competition, Travel, Lifestyle, and Docuseries.
This is inherently best-effort, since Wikidata's genre labels are free text, not a fixed list, and not
every film/show has this data. No API key, signup, or configuration is required for this — it just
works alongside the configured movie lookup proxy (see above). Plot-based suggestions are approximate
and may need adjustment.
Optional Wikidata lookups wait at most 2.5 seconds per attempt. After a timeout, the app shows a retry notice and a
Cancel retry button, then retries once. Cancelling or exhausting the retry keeps the selected movie and uses
plot-based suggestions; you can adjust sub-genres manually. Successful genre-label results are reused for up to 100
titles while the page remains open; unavailable responses are not cached.

## Development

Use Node.js 26 with npm, as CI does (`nvm use` reads `.nvmrc`).

```sh
npm install
npm run dev
```

Open the printed local URL in multiple browser tabs/devices (or over the internet) to test
multiplayer — everyone just needs to reach the same Supabase project.
For other devices on your local network, run `npm run dev -- --host 0.0.0.0` and use the printed network URL.
If using local Supabase, those devices also need a reachable local API URL rather than `127.0.0.1`, matching Auth
redirect URLs, and any required CAPTCHA hostname configuration. A LAN dev URL is not automatically a secure
context, so browser features such as wake lock can be unavailable. Do not expose the dev server to the public internet.
If Vite reports another dev process for this project, reuse its URL or stop it with Ctrl+C in its terminal before
starting a second one; do not bypass the lock as the normal fix.

Useful checks before shipping changes:

```sh
npm run format:check
npm run coverage
npm run test:browser
npm run lint
npm audit --audit-level=high
npm run build
```

Use `npm run format` to apply formatting before `npm run format:check` if needed.

`npm run coverage` runs the tests and enforces frontend/backend coverage baselines; `npm test` runs the same suite
without enforcing those baselines. Install Chromium before the first browser run with
`npx playwright install chromium`; generated browser results are ignored by Git and formatting checks.
After upgrading Playwright, run that install command again for its matching Chromium version. When updating
dependencies, use `npm outdated` and `npm audit`, keep the shared Supabase SDK and Zod versions aligned between
`package.json` and Edge Function imports/configuration, and rerun the automated and browser regressions.

## Build & deploy (GitHub Pages)

```sh
npm run build
```

This outputs a static site to `dist/`. Since `vite.config.js` uses relative asset paths
(`base: './'`), the built site works when hosted from any subpath, including a GitHub Pages
project site (`https://<user>.github.io/<repo>/`). This repository's `Deploy to GitHub Pages`
workflow builds and publishes automatically whenever changes are pushed to `main`.

## Versions & official releases

Release versions remain in `package.json`, but are not shown in the app UI. Release Please updates that file,
`package-lock.json`, `.release-please-manifest.json`, and `CHANGELOG.md` together in a reviewable release PR.
Normal feature commits do not directly change the release version; merging the release PR does.
GitHub Pages builds display only their UTC build date in the home and game headers, such as
`Built Oct 13, 2026`. The label's tooltip includes the exact UTC timestamp and source commit.
The Pages workflow injects this metadata at build time; it does not use the player's clock. Local builds and
downloadable releases omit the label unless build metadata is explicitly supplied.
The generated changelog is excluded from Prettier checks because Release Please owns its formatting; source,
configuration, and handwritten documentation remain checked normally.

### One-time GitHub setup

Enable GitHub Actions for this repository. Under **Settings → Secrets and variables → Actions**, configure the
same repository secrets used by Pages: `SUPABASE_URL` and `SUPABASE_ANON_KEY` are required; `OMDB_API_KEY` is
not a GitHub Actions secret. Store it only as a Supabase Edge Function secret. Only use Supabase's public
client/anon key in frontend build configuration, never a service-role key: frontend configuration is included
in the downloadable app.

Under **Settings → Actions → General → Workflow permissions**, enable **Allow GitHub Actions to create and approve
pull requests** if repository/organization policy permits it. The workflow grants Release Please scoped
`contents: write`, `issues: write`, and `pull-requests: write` permissions. It creates PRs, but does not approve or
merge them for you. If policy prevents enabling that setting, configure a fine-grained token with repository
`contents`, `issues`, and `pull requests` write access as the `RELEASE_PLEASE_TOKEN` Actions secret; Release Please
uses it instead of `GITHUB_TOKEN`. Otherwise, no personal token or local GitHub CLI is required.

### How automatic versioning works

Pushes to `main` first run formatting, lint, tests, and a configured production build. If those succeed, Release
Please examines Conventional Commits and creates or updates a release PR. Review and merge that PR when you want
an official release. On the merge's push to `main`, Release Please creates the matching `v...` tag and GitHub
Release using its generated changelog notes.

Use Conventional Commit messages for changes merged into `main` (when squash-merging, use this style for the PR
title/squash commit):

| Commit                                                                 | Version effect after the first release                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------ |
| `fix: restore double-bingo celebrations`                               | Patch, e.g. `0.1.0` → `0.1.1`                          |
| `feat: add tutorial overlays`                                          | Minor, e.g. `0.1.0` → `0.2.0`                          |
| `feat!: change the game-state protocol` or a `BREAKING CHANGE:` footer | Minor while below `1.0.0`; major once at/above `1.0.0` |
| `docs:`, `chore:`, or `test:` without a breaking change                | Does not normally cause a release by itself            |

The pre-1.0 policy is explicit in `release-please-config.json`: features retain minor bumps, and breaking changes
use minor bumps while the app is still evolving. Moving to `1.0.0` is a deliberate release decision; after that,
breaking changes use major bumps. Do not manually bump package versions or create release tags as part of the
normal managed process, and do not move/reuse published tags.

### Publishing managed releases

The initial `0.1.0` release is recorded in `CHANGELOG.md` and `.release-please-manifest.json`.
Release Please owns subsequent manifest and changelog updates through release PRs.

1. Review/stage the intended app changes and these release files, run `npm run format:check`, `npm run lint`,
   `npm run coverage`, `npm run test:browser`, and `npm run build`, then commit using a meaningful `feat:` or `fix:` message and push to `main`.
   No staged/uncommitted work is included in a release until you commit and push it.
2. Watch **Actions → Release Please**. If no release PR appears, check that there is an eligible Conventional Commit
   and that the repository permits the bot to create PRs. The workflow can also be run manually on `main`.
3. Review the release PR's package/lock versions, manifest, and changelog. Merge it only after reviewing/testing it.
4. Watch the subsequent **Release Please** run: its `publish-asset` job checks out the exact new tag, validates the
   tag/package/lock agreement, checks/tests/builds that code, and attaches `movie-tv-trope-bingo-v<version>.zip` to the
   GitHub Release.
5. Review the notes and artifact at <https://github.com/justinjamesmiller/movie-bingo/releases>. To try the ZIP,
   extract it and serve the contents with a local/static web server rather than opening its HTML through `file://`.

### Bot-token checks and artifact recovery

GitHub's default `GITHUB_TOKEN` does not trigger other workflows for bot-created PRs or tags. That is why the ZIP
build/upload is in this same workflow, rather than depending on a separate tag event. Release Please PRs also do
not automatically start the usual PR CI checks: run **Actions → CI → Run workflow**, selecting the release PR's
branch, before merging. This is especially important if branch protection requires the `verify` check. An
approved GitHub App token or suitable fine-grained token can be configured later if you want automatic PR events;
it is not required for the current process.

The GitHub Release may appear before its ZIP finishes building. If `publish-asset` fails, use **Re-run failed jobs**
so the successful Release Please job's tag output is retained; **Re-run all jobs** may find the release already
created and skip the asset job. The packaged ZIP is also retained as an Actions artifact before upload, so it can
be attached manually from the release page if needed. Existing release assets are never overwritten.

Pages still deploys pushes to `main` as before; the generated release tag does not drive Pages deployment.
The downloadable release follows the tagged package version; the app displays build metadata, not a version number.

## Notes & limitations

Before a production release, separately verify the intended Supabase project's migrations and Edge Function
deployments (`game-relay`, `movie-lookup`, and `send-auth-email` if its hook is enabled), anonymous Auth settings, private Realtime/RLS policies, server-only secrets, JWT expiry, and monitoring.
Use an authorized hosted test project for live smoke checks and a real phone group for background/resume and
Wi-Fi/cellular transitions. Repository checks do not configure or verify those hosted settings automatically.

- Secondary tools are loaded on demand with a cancellable loading state; board rendering and claim/vote controls
  remain eager. Server-mode explanation views piggyback on the next action, or are sent together after 15 seconds
  or when the app is hidden, with deduped batch IDs preserving shared browsing state. Explanation views do not earn
  awards or badge progress.
  State/outcome broadcasts share a private acknowledged subscription
  within each request. Gameplay replies don't wait for that broadcast, which finishes in the background; other
  players recover a failed one from their next heartbeat. The frequent `publish` and `heartbeat` requests verify the
  signed token locally when the project uses asymmetric JWT signing keys (with legacy shared-secret keys they still
  ask the auth server), so a signed-out or banned account keeps working there until its token expires. Room
  membership checks are unaffected. No-op actions retain retry receipts without advancing the room revision or
  broadcasting.
  Apply `202610090001_noop_action_receipts.sql` after the earlier action-receipt migration before deploying this
  optimized relay. Local bundle/CPU-throttled tests do not establish production latency improvements.
- Browsers already keep a live local copy of game state for rendering. Reactions and result notifications do not
  block the ordered gameplay/state-save queue. The server reuses a room snapshot only within its current request,
  overlaps independent room/membership reads, and reloads after revision conflicts. Membership and expiry checks
  remain active; cached client state is not a substitute for an authoritative Supabase save.
- Gameplay runs on the relay, so it requires the current `game-relay` function and migrations. Host-only actions
  such as starting, removing players and approving joins still run in the host's browser and need a connected host.
- No peer-to-peer networking, so no NAT/firewall connectivity issues — everyone just needs a normal
  internet connection to reach Supabase.
- Supabase stores the authoritative room snapshot and memberships until the room expires; connected browsers also
  hold a live copy. Ordinary player actions continue without a connected host. The server enforces vote deadlines;
  connected clients request settlement at the deadline and on periodic heartbeats. If everyone disconnects, due
  votes settle on the next authenticated request. Presence retains a short grace period for backgrounded phones.
- Routine presence recovery uses heartbeats rather than publishing client snapshots,
  avoiding unnecessary contention with votes and claims. A rejected snapshot is replaced by the committed state;
  only its writer receives a retry notice, not uninvolved players. Conflicting snapshots are never blindly replayed.
  Heartbeats send the revision the player already has, so an unchanged game is not downloaded again.
- Host permissions can be held by multiple players. Ordinary players do not become hosts when all designated hosts
  disconnect. A host who deliberately leaves while others remain can add a host before departing.
- Ending a game hides the saved-seat Reconnect card. Account hosts can still reopen unexpired finished watches from
  Your games if they retain their original host seat, then use Resume Game. Deliberately leaving clears that player's
  reconnect data, so a game cannot be restored after every player has chosen Leave Game.
- Mobile browsers and installed web apps can suspend realtime connections when backgrounded. On returning,
  the app checks both channel membership and the Realtime socket: a healthy connection is kept, while an unhealthy
  one triggers authenticated server-state recovery and subscription replacement. Existing players can reconnect from
  server state without a connected host. Recovery requests have a 20-second network timeout; temporary failures
  preserve the saved seat for another attempt. A live game still depends on Supabase Realtime being reachable.
- Multiplayer requires a Supabase project (see setup above). Optional movie lookup uses the OMDb proxy, and optional
  sub-genre suggestions query Wikidata.
- Supabase quotas depend on the current plan and workload. Review Realtime connections/messages, database storage,
  Edge invocations, and anonymous Auth growth on the dashboard and current pricing page; local ten-player tests do
  not establish production capacity or guarantee the free tier is sufficient.
