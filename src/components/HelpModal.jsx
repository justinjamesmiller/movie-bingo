import ModalShell from './ModalShell.jsx';

export default function HelpModal({ onClose }) {
  return (
    <ModalShell onClose={onClose}>
      <div className="modal-content help-modal-content">
        <h3>❓ How to Play</h3>

        <details className="help-section">
          <summary>Getting Started</summary>
          <h4>📖 Guided tutorial</h4>
          <p className="hint">
            Short tips start when you enter a game, with different ones for hosts and players. They cover the basics:
            sound, your board, wagers or voting, and where to find more. Explore advanced options adds host or player
            tools and Call it next. Pause it with the close button or Escape, or choose Skip tutorial on this device to
            turn automatic guidance off. Menu's Start tutorial turns it back on. Guidance pauses for votes, modals,
            menus, and celebrations.
          </p>
          <h4>🎯 Objective</h4>
          <p className="hint">
            Everyone plays on a 5x5 board of movie/TV tropes. When a trope happens on screen, claim it for group
            approval; accepted tropes mark matching spaces on every board. Lines (five in a row, column, or diagonal)
            are the default win pattern. Hosts can also choose four corners, X (both diagonals), or blackout (every
            space), in any combination. Each completed pattern counts as one bingo and is detected automatically —
            you'll get a celebration banner, a sound if enabled, and a highlight around the winning pattern. If a bingo
            happens while the app is hidden or your screen is off, the celebration shows when you return.
          </p>

          <h4>🎬 Hosting &amp; Joining</h4>
          <p className="hint">
            The host chooses one or more genres and can look up a movie or TV show, or enter a title manually. Choose
            Sub-genres to reveal specific categories, including Holiday sub-genres for Christmas, Halloween, Valentine's
            Day, New Year's Eve / Day, Thanksgiving, Easter, St. Patrick's Day, Hanukkah, Independence Day, and Lunar
            New Year. IMDb-linked Wikidata labels or explicit holiday context in a plot summary may suggest a matching
            holiday sub-genre for a selected title; adjust the suggestions as needed. If Wikidata times out, a notice
            appears while suggestions retry once. Cancel retry keeps the movie and uses plot-based suggestions. Advanced
            Host Setup includes a free center space, optional custom genre/sub-genre ratios, and custom tropes with
            optional presets. Game difficulty selects the trope pool size in both simple and advanced setup; Reset Game
            offers these settings for the next watch. Guest hosting needs no account or email. The host setup page also
            offers an optional recovery password when creating the game, or you can set/replace it later in Menu →
            Advanced Options → Host Settings. Movie search results show 🎬/📺 so you can tell them apart. Everyone else
            enters their name and the 4-character game code to join — or uses the menu's invite link or QR code. If
            lookup is unavailable or cannot find the title, enter Manual title and choose Use manual title before
            hosting. Your selected genres remain unchanged.
          </p>
          <p className="hint">
            Optionally use Host Account → Email me a sign-in link or code to sign up or sign in. Click the link or enter
            the Email sign-in code and choose Sign in with code. In an installed Home Screen app on iPhone or Android,
            return to the app and enter the code there; an email link may open a separate browser instead. Use the same
            email address, even after reopening the app. The link and code are one-time alternatives; use the latest
            email, and request another if it expires. Failed code checks keep your code for retry. Verified account
            hosts create games without a separate recovery password. Your games lists that account's unexpired hosted
            watches; choose Resume to restore the original host seat, board, and progress on a signed-in device.
            Existing guest games keep their password/session recovery method and are not automatically added to the
            account. If email delivery is unavailable, you can still host as a guest with or without an optional
            password.
          </p>
          <h4>Quick host verification</h4>
          <p className="hint">
            When enabled, human verification is required before creating a game or requesting an email sign-in link or
            code. A valid verified session skips another challenge for up to 12 hours; refreshing or creating another
            game does not restart that expiry. Open your email link in the same browser and profile to reuse
            verification. Signing out, using a new session or device, or an expired verification can require a new
            challenge. Reconnecting and recovering an existing game do not require this challenge, and neither does
            joining unless the maintainer has turned on player verification; then new players verify once when they
            join. If verification fails or expires, use Retry; Cancel returns to setup without creating a game or
            sending a link. Check your connection or content blocker if the widget cannot load. Entering an already
            emailed code does not require another challenge or send another email.
          </p>
          <p className="hint">
            The original guest host can set a unique recovery password of 2 to 128 characters in Advanced Options → Host
            Settings. On a new device, open Join a Game, select Are you a Host?, and enter the recovery password with
            the game code to restore that host seat after the old device has disconnected. If it still appears
            connected, wait up to about a minute and try again.
          </p>
          <p className="hint">
            The menu begins with simple details. Tap Genres to view selected sub-genres and their general mix, or use
            Advanced Options to reveal the less-common game controls.
          </p>
          <h4>Recommend permanent tropes</h4>
          <p className="hint">
            Anyone can choose Menu → Recommend Permanent Tropes before, during, or after play. Use one free-text field
            for as many recommendations as you like: names alone are enough, and genres, sub-genres, explanations, and
            examples are optional. Add a reply email only if you want a response. Your text, player name, game code, and
            optional email go to the maintainer through Discord, not to other players. Requests are reviewed for the
            permanent library and do not add tropes to the current game. Long submissions are sent in parts; if delivery
            fails, acknowledged parts stay sent and unsent text is kept so you can retry it.
          </p>
          <p className="hint">
            Hosts can update the movie or TV show by tapping its title during a game. An IMDb-selected title refreshes
            the visual theme and poster treatment, while the current board and trope pool stay unchanged. Everyone can
            tap the title to see its saved poster and IMDb details; only hosts can search for a different title or enter
            a new manual title.
          </p>

          <h4>Pre-game ready check</h4>
          <p className="hint">
            Review your board and optional wagers, then choose I'm ready in Players. Everyone sees each player's status
            and the ready count. Choose Not ready to change your mind. Wager or board changes clear your readiness;
            changing the movie before play and resetting the game clear everyone's readiness. Disconnected players do
            not count as ready. The host can still start without waiting for everyone. The host's Start Game button sits
            below the ready button and asks for confirmation first. A host playing alone has no ready button.
          </p>
          <h4>Game difficulty</h4>
          <p className="hint">
            Host setup offers Simplest (25 tropes), Easy (30), Medium (40, the default), Hard (50), and Extreme (60).
            Fewer unique tropes means more overlap between boards and generally quicker bingos. Boards remain 5x5. Game
            difficulty is the only pool-size selector in both simple and advanced setup. Reset Game lets you choose a
            difficulty for the next watch and preserves an existing custom size, such as 35, until you choose another
            difficulty. Custom tropes are added on top; a smaller available genre pool can limit the total.
          </p>
          <h4>💰 Wagering (before the game starts)</h4>
          <p className="hint">
            Before the game starts, tap a trope on your board and choose Wager this trope to predict it will happen.
            Pick up to 5, or play without any. Expand About wagering beside the wager action to learn about this fun,
            money-free way to make predictions. The free center cannot be wagered. Your picks lock once the host starts
            the game; later changes need approval through Manage Wagers.
          </p>
        </details>

        <details className="help-section">
          <summary>Claiming Tropes &amp; Voting</summary>
          <h4>👆 Tapping a space (once the game has started)</h4>
          <p className="hint">
            Calls, claims, and votes show they are sending right away. If one does not save, it is undone and you are
            told.
          </p>
          <ul className="help-list">
            <li>
              Tapping a space shows its title, a labeled definition, and a separate example, then lets you{' '}
              <strong>claim it just happened</strong>. Everyone votes 👍/👎; majority wins. Submitting a claim
              automatically counts as your approval. With two players, the other player's approval completes the
              majority; playing alone, submitting accepts the trope immediately.
            </li>
            <li>
              The main action comes first, with optional swap or advanced actions below. Cancel or Close is at the
              bottom of the trope window.
            </li>
            <li>
              Close vote or tap outside the voting window to navigate without voting or cancelling the proposal. Restore
              vote returns to the same pending vote until its deadline or resolution. Closing does not pause the
              deadline. Notifications also have a close button and dismiss when you tap outside; dismissed notifications
              do not have a restore button.
            </li>
            <li>
              During play, open <strong>⋯ Advanced actions</strong>, then choose{' '}
              <strong>🔁 Propose swapping it out</strong>. Pick the replacement genre/sub-genre; the group votes on the
              proposal, then you choose the replacement from the offered candidates. Any available genre/sub-genre can
              be used, not just the game's selected genres. Before play starts, the trope description offers the swap
              action directly.
            </li>
            <li>
              <strong>⋯ Advanced actions</strong> keeps the window tidy while offering a personal{' '}
              <strong>📣 Call it next</strong>
              prediction or a trope-swap proposal. Every player can use it during a game. A call can be withdrawn and is
              tracked as correct only if that trope is later accepted. If a different trope is accepted first, you can
              keep your call or drop it. Caller avatars appear on matching spaces for everyone, with "..." for extra
              callers. Tap the space, then any caller avatar below the buttons to see every caller's name. Accepted
              spaces get a short green ring. A called trope that is accepted gets a distinct gold celebration and keeps
              a small target marker and inset outline. Its saved caller avatars show who called it correctly. Call
              scores appear only after a player makes a call. Tap the score in the player list or recap for an
              explanation: correct calls / calls made, including changed or withdrawn predictions. The same window lists
              the player's predictions and labels which scored, are waiting, were changed or withdrawn, or had their
              trope replaced. After the watch ends, a waiting call is shown as not scored.
            </li>
          </ul>

          <h4>📋 Accepted Tropes &amp; 📖 All Tropes lists</h4>
          <p className="hint">
            Search either list by trope name and combine it with filters for your board, wagers, or calls. All Tropes
            also filters accepted and unaccepted spaces.
          </p>
          <ul className="help-list">
            <li>
              <strong>Accepted Tropes</strong> under Advanced Options → Explore &amp; Stats shows everything approved so
              far. Tap one to challenge/undo it.
            </li>
            <li>
              <strong>All Tropes</strong> button shows the entire pool for this game. Tap one to propose it happened
              (even if it&apos;s not on your own board), or to propose replacing it while it has not been accepted.
            </li>
          </ul>

          <h4>Claim Queue &amp; Scene Context</h4>
          <p className="hint">
            If another vote is open, its Advanced options button reveals Queue another trope and View waiting proposals.
            The reveal button disappears after selection; each new proposal starts with those controls hidden. Queue
            another trope lets you submit without interrupting the vote. Claim Queue under Advanced Options → Explore
            &amp; Stats, or View waiting proposals, shows waiting proposals and lets you withdraw your own. Matching
            proposals merge; connected proposers vote automatically when their turn starts. Replacement choices finish
            before the next vote. A game allows 30 waiting entries, with five new entries per player. You can optionally
            add a scene note and a free-form movie timestamp to a trope proposal, except a swap. Accepted trope details
            show the original proposal context without allowing edits.
          </p>
          <h4>Catch-up after reconnecting or missing a vote</h4>
          <p className="hint">
            If activity occurred while you were disconnected, While you were away appears when you reconnect. You also
            get a catch-up notice if a vote finishes without your vote, even if you stayed connected. It shows the first
            three updates, covering changes to your board, completed votes and outcomes, and recent activity after
            reconnecting; tap View more to see the rest. Your board updates automatically. The notice does not open a
            modal or interrupt an active vote; Dismiss catch-up clears it, and already reported events are not repeated.
            Only retained recent history is available after a long absence.
          </p>
          <h4>👎 Vote Reasons</h4>
          <p className="hint">
            After choosing Disagree, you can optionally say whether the trope was not on screen, not clear enough, or
            needs more context. Reasons are anonymous and shown to everyone as group totals in the declined-claim toast
            and the Activity Feed.
          </p>
        </details>

        <details className="help-section">
          <summary>Advanced Tools &amp; Stats</summary>
          <h4>⚙️ Advanced Options</h4>
          <p className="hint">
            The menu begins in Simple Options mode. Open Advanced Options when you want access to tools such as all
            tropes, wager management, activity history, board swapping, and session lifetime. Those tools are grouped
            into Explore &amp; Stats, My Tools, and Host Settings so only one group is open at a time. Choose Hide
            Advanced Options to collapse those tools again. Dark mode starts on every app load. Advanced Options → My
            Tools → Light mode overrides it for the current app session only; saved preferences are ignored and
            reloading returns to dark mode.
          </p>

          <h4>🎯 Managing wagers mid-game</h4>
          <p className="hint">
            Advanced Options → My Tools → Manage Wagers lets you stage removals and additions together, keeping at most
            5 wagers in the final set. New picks must be unmarked, non-free spaces on your board. Submit the changes as
            a single group vote; when playing alone, they apply immediately.
          </p>

          <h4>🔀 Swapping your whole board</h4>
          <p className="hint">
            Stuck with a board you can't do anything with? Advanced Options → My Tools → Swap My Whole Board asks the
            group to re-deal your 5x5 board from the same trope pool, keeping the free center if enabled. Some tropes
            may appear again. If approved, anything the group has already accepted stays marked, and your wagers are
            cleared. Before the game starts, you can also request a re-deal; it clears your ready status, and you can
            choose new wagers by tapping spaces. After starting, use Manage Wagers to propose new picks. When playing
            alone, the re-deal applies immediately.
          </p>

          <h4>🎯 All Wagers</h4>
          <p className="hint">
            See every player's wagered tropes in one place. Anything the group has already accepted is outlined in
            green.
          </p>

          <h4>📜 Activity Feed</h4>
          <p className="hint">
            A running log of game starts, ends and resets; player joins, removals and recoveries; approved trope and
            wager changes; and trope proposals that were not accepted. Entries include timestamps. Unaccepted proposals
            include anonymous decline-reason totals, or say when no reasons were provided — handy for catching up if you
            looked away from the app for a bit. The feed is also available in the lobby.
          </p>

          <h4>📊 Player &amp; Game Stats</h4>
          <p className="hint">
            Select a player’s name, then View Board, to open their live, read-only board. It shows their name, accepted
            tropes, wagers, calls, successful callers, and completed bingo lines. Use the Player selector or the arrows
            on either side of the board to switch players, including disconnected players. Viewing another board never
            submits claims, votes, or wager changes. The arrows wrap through seat order, not alphabetical order.
          </p>
          <p className="hint">
            In Advanced Options, Game Stats summarizes the current watch for everyone. Tap another player's name to see
            their current tropes, bingos, and wager hits without adding extra numbers to the player list. Tap your own
            name for player options and choose View Stats to see your own record. Player distinctions use shared
            activity and board data, so everyone sees the same awards: 34 shareable badges and 20 exclusive
            superlatives. Each superlative has at most one holder at a time, but a player may hold several different
            superlatives. Multiple players can earn a badge such as Blackout Bound or Pattern Hunter, and different
            badge tracks can coexist on one player. Within a progression track, the highest earned tier replaces its
            earlier tiers: Team Player grows into Consensus Builder, Watch Party MVP, and Consensus Captain; Bingo Buddy
            grows into Double Feature and Trophy Hunter. Wager Architect can appear alongside Pattern Hunter and a
            superlative. First Trope Accepted is an exclusive first-event superlative; simultaneous firsts are not
            singled out. Competitive superlatives such as Most Almost-Bingos require a sole leader, may change holders
            as the game progresses, and are hidden on ties. Every award needs its own evidence; no first-acceptance or
            participation fallback exists. Browsing trope explanations does not award badges or progress. One accepted
            proposal can earn Trope Scout, and helping approve another player's claim can earn Team Player. Full House
            can be earned before play after filling five wager slots; setup-only awards are shown without announcement
            notifications. Trophy Hunter needs three bingos; successful predictions can earn Right on Cue, Prediction
            Pro, and Crystal Ball, while failed predictions do not count. Other live-play superlatives include Most
            Helpful, Comeback Captain, Most Correct Calls, Call Accuracy Ace, Wager Winner, Best Wager Rate, Most
            Accepted Proposals, Most Rejected Proposals, Row Captain, Diagonal Dazzler, and Corner Collector. Tap your
            own name → Badge Progress to see up to three upcoming badge milestones with current counts, even before
            earning one. Player rows and recaps show the latest currently-held badge and latest superlative; open either
            to browse all of that player's current awards. New badges and changed superlatives are announced to the
            group without interrupting votes or replaying awards on reconnect.
          </p>

          <h4>🎬 Marathon History</h4>
          <p className="hint">
            Marathon tracking is always on. Whenever the host resets after a started watch, that watch's tropes, bingos,
            and wager hits are saved in Marathon History, so a multi-movie night just works with Reset Game between
            movies. It keeps shared totals without assigning points or declaring a winner.
          </p>
        </details>

        <details className="help-section">
          <summary>Ending &amp; Resuming a Game</summary>
          <h4>🏁 Ending the game &amp; recap</h4>
          <p className="hint">
            Once the game has started, the host can hit "End Game" from the menu. Everyone gets a recap showing each
            player's tropes marked, bingos, and wagers hit, with 🏆 for the most tropes marked, 🎉 for the most bingos,
            and 🎯 for the most wagers hit. These markers appear only for a sole leader, not tied totals. You can reopen
            the recap later from the menu's "View Recap" option. If an after-credits scene adds more tropes, the host
            can use "Resume Game" to reopen play. Ended watches do not appear in the saved-seat Reconnect card. Account
            hosts can still open their unexpired finished watches from Host Account → Your games if they retain their
            original host seat, then use Resume Game.
          </p>
          <p className="hint">
            Highlights also show successful callers, multi-line bingo moments, and the latest ten debated outcomes,
            including scene context and anonymous reason totals. Ending or resetting clears waiting proposals.
          </p>
          <p className="hint">Hosts can choose "Play another" to open the Reset Game options for the next watch.</p>
        </details>

        <details className="help-section">
          <summary>Personal Tools &amp; Reactions</summary>
          <h4>Accessibility</h4>
          <p className="hint">
            Advanced Options → My Tools → Accessibility includes larger text, a readable list instead of the grid,
            visible space-state labels, and reduced animations. Settings are saved only on your device. Focus a board
            space and press Enter or Space to open it. Pop-up windows keep keyboard focus inside; Tab and Shift+Tab wrap
            through available controls. Escape closes a dismissible window without confirming an action or voting.
            Closing returns focus to the opener when available, or to the game menu if it was removed.
          </p>
          <h4>📱 Keep screen awake</h4>
          <p className="hint">
            Keep screen awake is on by default when supported and requests a screen wake lock while the game is visible.
            You can turn this off in Advanced Options → My Tools. Your browser may deny or release the lock, for example
            on low battery or when you switch apps; it is requested again when you return. The game still works without
            a wake lock, so check your device's screen timeout if it keeps sleeping.
          </p>
          <h4>🧑‍🎤 Avatars</h4>
          <p className="hint">
            Tap your own name in the Players list to open player options, then choose Edit Name &amp; Avatar. Scroll the
            list to browse avatars grouped by genre and holiday. Your avatar shows up in claim prompts and the final
            recap so everyone can tell you apart at a glance.
          </p>

          <h4>🎉 Quick Reactions</h4>
          <p className="hint">
            A row of emoji buttons (👏😂😱🔥❤️) lets you react instantly without starting a vote — your reaction briefly
            floats up on everyone's screen with your name attached.
          </p>

          <h4>📝 Custom Trope Submissions</h4>
          <p className="hint">
            When hosting or resetting, you can type in your own custom trope(s) to mix into the pool. Use the optional
            trope presets in Advanced Host Setup or Reset Game to include subjective production judgments, continuity or
            period errors, implausible plot armor, product placement, substance use, or language-sensitive tropes; they
            are never drawn automatically. In the lobby, use Advanced Options → My Tools → Submit Custom Trope to
            propose an unmarked addition to the pool or a replacement on affected boards. The group votes, or it applies
            immediately when playing alone. A pool addition does not change existing boards. Replacing a trope clears
            wagers on it. Mid-game, use the same tool to propose a brand-new one on the spot. Choose Add without
            claiming it happened to add it unmarked to the pool, without changing existing boards. Otherwise it is a
            claim that the trope happened. Either choice is voted on.
          </p>

          <p className="hint">
            Select Replace an existing trope to swap your custom trope for any trope in the entire game pool, even an
            accepted trope or one not on your board. The group approves the full swap (immediately when playing alone).
            Approval replaces the old trope on every affected board and in the pool without changing its size. The new
            trope starts unmarked and must be claimed later. Existing marks, wagers, and successful-call markers for the
            old trope are removed, and bingos may be lost. An ordinary custom claim adds the new trope as happened; the
            unmarked option adds it only to the pool.
          </p>

          <h4>🧰 Other buttons</h4>
          <ul className="help-list">
            <li>
              🔍 <strong>Board Focus</strong> — collapse everything down to just your board.
            </li>
            <li>
              ✏️ <strong>Your name in the Players list</strong> — view badge progress, stats, or edit your name and
              avatar.
            </li>
            <li>
              🎬 <strong>Marathon History</strong> — view totals from every completed watch in this session.
            </li>
            <li>
              🔗 <strong>Copy Invite Link</strong> / <strong>QR Code</strong> — share the game with others.
            </li>
            <li>
              🚪 <strong>Leave Game</strong> — asks you to confirm, then heads back to the home screen. A host leaving
              while others are connected can add a host first.
            </li>
          </ul>
          <p className="hint">Most pop-up windows can also be closed by tapping outside the window.</p>
        </details>

        <details className="help-section">
          <summary>Host Controls</summary>
          <h4>👑 Host-only</h4>
          <ul className="help-list">
            <li>
              <strong>Win patterns &amp; teams</strong> — in Advanced Options → Host Settings (also in Advanced Host
              Setup and Reset Game). Choose any mix of lines, four corners, X, and blackout; each completed pattern is a
              bingo. Choose 2 to 5 teams. Shared team board gives teammates the same board and wager picks, with each
              team bingo counted once. Own boards, team total keeps personal boards and wagers and adds up teammates'
              bingos. Everyone still votes individually. Random &amp; balanced shuffles players into even teams; with
              Host assigns, the host picks. Only hosts can change a player's team. The host can rename any team, and
              players can rename their own with ✏️ in the team list. After the game starts, rule changes need a player
              vote; switching to shared boards or changing their team count deals fresh team boards, keeps accepted
              tropes marked, and releases wagers.
            </li>
            <li>
              <strong>Start Game</strong> — in Players. After you confirm, wagers lock and play begins.
            </li>
            <li>
              <strong>End Game</strong> — ends play and shows the recap to everyone.
            </li>
            <li>
              <strong>Resume Game</strong> — reopens an ended game for extra late tropes.
            </li>
            <li>
              <strong>Reset Game</strong> — deals fresh boards, lets you re-pick genres/settings.
            </li>
            <li>
              <strong>Delete Game</strong> — in Advanced Options → Host Settings. After you confirm, the game is
              permanently removed and everyone returns to the home screen. It can't be undone. Signed-in owners can also
              delete from Host Account → Your games. Leave Game and End Game do not delete a game.
            </li>
            <li>
              <strong>Session Lifetime</strong> — in Advanced Options → Host Settings, choose 1 hour, 12 hours (the
              default), 24 hours, 1 week, 30 days, or 90 days. Restart countdown applies the selected duration from now.
              This is a fixed expiry, not an inactivity timer; playing does not pause it.
            </li>
            <li>
              <strong>Add Host</strong> — give another connected player host permissions while you remain in the game.
              They receive a notice explaining their new controls. Hosts have the same controls, can add more hosts, and
              can resign as host once another host remains. Recovery password settings remain exclusive to the original
              guest host; account-hosted games use account recovery instead.
            </li>
            <li>
              <strong>Manage a player</strong> — click another player&apos;s name or avatar to add them as a host or
              propose a new name and avatar. They must accept a profile proposal before it takes effect. During a watch,
              a host can open the new session's options and choose Recover player from, even when the old non-host seat
              still appears connected. Choose Immediate, 10 seconds, 30 seconds, or 5 minutes. Timed recovery shows a
              countdown to both the host and old player; "I'm still playing" cancels the transfer, and the host can also
              cancel. If nobody responds, the new session inherits the old name, avatar, board, wagers, stats, and
              history, replacing its temporary progress. The old seat is removed. Immediate recovery skips the prompt
              after confirmation. Finish active votes, replacements, queued proposals, and joins first; board-changing
              proposals pause during the check. Host seats use host recovery instead.
            </li>
            <li>
              <strong>Remove</strong> (in the Players list) — kicks a player and rotates the game code for security.
              Connected players stay connected automatically.
            </li>
            <li>
              <strong>Join requests</strong> — new players CAN still join after the game has started, but you'll get a
              prompt to approve them first. Denying one also offers the option to rotate the game code.
            </li>
          </ul>
        </details>

        <details className="help-section">
          <summary>App, Sound &amp; Connection</summary>
          <h4>🔊 Sound &amp; 🔌 Connection</h4>
          <p className="hint">
            Use the speaker button in the header to mute or unmute sound. Haptic feedback is currently disabled. A
            visible prompt and browser-tab alert still appear when the group needs your answer. If your connection
            drops, a red banner appears at the top of the screen so you know to check your network.
          </p>

          <h4>🐞 Report a problem</h4>
          <p className="hint">
            Use the bug button beside sound and help in the header, even before joining or reconnecting. Describe what
            happened in up to 1,500 characters and optionally add a reply email. Expand Details included to review the
            build, browser, screen, connection, and recent events from this tab before sending. Your report and optional
            email go to the maintainer through Discord, not to other players; verified game-seat details may also be
            attached. If delivery fails, your text stays in the open window for manual retry. Closing the window
            discards the draft, and uncertain network timeouts can cause duplicates if you retry.
          </p>

          <h4>📲 Install as an app</h4>
          <p className="hint">
            Most browsers let you "Add to Home Screen" or "Install" this page for a more app-like experience on movie
            night — look for that option in your browser's menu. Cached pages do not make the game playable offline:
            hosting, joining, and live multiplayer still need a network connection.
          </p>

          <h4>🔌 Disconnects</h4>
          <p className="hint">
            Claims, votes, calls, and player tools continue if every host disconnects. Host-only controls and approval
            of new mid-game players still require a host. The app tries to reconnect automatically while preserving your
            board. A red banner appears only if the drop lasts a few seconds. Check your network first. Before the game
            starts, you can also choose Cancel reconnect and later use Reconnect to retry; pausing does not erase
            progress. Disconnected seats retain a short presence grace period. If you get disconnected (including the
            host), reopening the app offers a "Reconnect" option to resume your same board and progress from its saved
            player seat. If the game has disconnected seats, the join flow offers them as reclaim options; only the
            matching authenticated identity can reclaim a seat, restoring its board, marks, and wagers. Otherwise choose
            to join as a new player, which still needs host approval after play starts. The home-page option appears
            only while the server confirms the saved game and seat are active; it disappears after expiry or game end.
            Reconnect is unavailable after deliberately leaving a game. If you change devices as a guest, join as a new
            player and ask the host to restore your old board; original hosts can recover with their recovery password.
          </p>
        </details>

        <button className="btn cancel-claim-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </ModalShell>
  );
}
