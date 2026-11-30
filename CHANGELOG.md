# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). The version is the one
in `manifest.json`.

## [Unreleased]

### Changed
- The popup's severity counters now hide the severities below the "Minimum
  severity" setting, since those can never count anything, and the remaining
  counters stretch to fill the row (GitHub #31). With the default minimum
  (High) the row shows only DIS and HIGH. A counter that still has problems
  in the list is never hidden, and a saved severity filter on a counter that
  disappeared is cleared instead of leaving the list filtered with no way to
  undo it.

## [0.6.0]

### Added
- Timed mute: the mute button now offers 15 min, 1 h, 4 h, "until end of
  shift" (when the server's working time is readable) or "until I unmute".
  A timed mute turns itself off and says so with a notification, and the
  popup shows a banner with how long is left, so a forgotten mute can no
  longer silence the NOC for a whole weekend. Picking "until end of
  shift" after the shift already ended does nothing, instead of muting until
  you remember to unmute.
  When a timed mute ends, problems that arrived during it (or whose snooze
  ended during it) and are still open and unacknowledged alert once, so
  nothing is lost while muted even with the re-alarm off.
- The trigger's operational data ("CPU 97%", "free 4%") is shown on each row
  of the popup and in the notification text, so you can triage on the value
  instead of only the trigger name.
- Act straight from the notification: every problem notification (new,
  snooze ended, re-alarm) has "ACK" and "Snooze 15 min" buttons, so you can
  react without opening the popup. A failed ACK shows the Zabbix error in a
  notification instead of failing silently.
- Blind-spot alert (on by default): when the extension cannot read an
  instance for 2 minutes (configurable) - session lost, invalid token, Zabbix
  down, no network - it warns once with a notification that stays on screen
  and its own sound, and again when the instance is back. A Zabbix the
  extension cannot see used to look exactly like a quiet one. The blind-spot
  notification closes when the instance is fixed in Options, disabled or
  removed, and an old one left over after the browser restarted the
  extension closes as soon as the instance answers.
- Tags: each row shows up to 3 of the problem's tags as chips (click one to
  filter the list by it; the text filter also matches tags), and each instance
  accepts a tag filter pushed to the server like the host groups:
  `service:web` (contains), `env=prod` (equals), `team` (tag exists).
- New "Display" section in Options. Tags get the same three settings as the
  Problems page in Zabbix: how many to show per problem (none to 3), the tag
  name (full, shortened to 3 letters, or value only) and a display priority
  (for example `service, team` first, so template tags like
  `class`/`component`/`scope` stop taking up the row). Clicking a chip still
  filters by the full `tag:value`, and the text filter still matches every
  tag, shown or not. The trigger's operational data also gets the Zabbix
  choices: on its own line, with the problem name (in parentheses) or not
  shown. Each part of the row can be turned off: the ACK message, the
  SNZ/ACK buttons (for users without ACK permission; a snoozed problem
  still shows a "SNZ 10m" badge) and the per-severity counters, plus a
  compact mode with one line per problem. Notifications can leave out the
  trigger value or the ACK/Snooze buttons. The defaults keep the popup and
  the notifications looking exactly as before.
- "Newest" sort option in the popup, next to "Age" (oldest first) (GitHub #28).
- Problems that appeared since the popup was last opened get a "NEW" tag in the
  list, independent of the "unseen" badge option (GitHub #28).

### Fixed
- A problem name, host or tag value containing double quotes (`Disk "C:"
  full`) no longer breaks the popup row: the quotes cut the hover text short
  and leaked the rest into the row's markup, and a tag chip with quotes
  filtered by the wrong value.
- A long ACK error shown in the popup is cut at 80 characters before it is
  escaped, so it no longer ends in a broken entity like `&quo`.
- A settings file with a value an Options list does not know (hand-edited,
  or from a newer version) no longer leaves that list blank so the next Save
  stores an empty value (for the tag count, that hid every tag); the list
  falls back to its default.
- Problems from a disabled host no longer stay in the list; Zabbix does not
  close them on its own and already hides them in its own UI (GitHub #27).
- A problem that only stops being shown (its host or trigger got disabled, it
  was acknowledged with "ignore acknowledged" on, it entered maintenance with
  "ignore maintenance" on) no longer fires a false "Resolved" notification;
  only a problem that actually closed in Zabbix does.
- Importing a settings file no longer wipes the API token or password of your
  instances (the exported file never carries them, by design). A local secret
  is kept only for an instance with the same URL (and the same username, for
  password mode), so a file can never point your token at another server;
  several instances on the same URL each keep their own credential. The
  0.3.0 notes already promised tokens were "never overwritten on import"; that
  only held for the legacy single-instance token until now.
- The popup now says when an instance stopped answering. With one instance a
  lost session showed only "(session)" in green while the list kept the last
  known problems; with several, "2/3 OK" never said which one failed. The
  status bar now turns amber/red and names the instance and the reason.
- No more burst of alerts for problems that already existed when an instance
  answers for the first time: adding an instance before logging into that
  Zabbix, or starting the browser before the network is up, used to treat
  every open problem there as new once it finally responded. The silent
  baseline is now per instance and only taken on a successful poll, and a
  filter change saved while a check was in flight no longer turns the
  problems it just made visible into "new" alerts.
- Clicking a notification (or its buttons) after the browser put the
  extension to sleep now works for every notification of a batch, not only
  the last one: concurrent writes of the notification targets overwrote each
  other.
- A snooze ending in the same poll as a new problem no longer plays two
  sounds on top of each other: one sound plays, the one of the highest
  severity.
- Removing an instance in Options no longer renumbers the others. Instance ids
  used to follow the card position, so after removing #1 a snoozed problem,
  the known-problems state or an "ACK" button on an older notification could
  point at a different Zabbix. Ids are now stable, and the notification buttons
  also check the instance URL before acting.
- Pointing an instance at a different Zabbix URL no longer keeps showing (and
  re-alarming) the old server's problems under it while the new one is not
  readable yet; the new server's existing problems are adopted silently.

### Changed
- Zabbix 8.0 LTS is supported: validated live (browser session, API token,
  username/password, problems, operational data, tags, acknowledge, working
  time) next to 6.0. On Zabbix 7.2+ and 8.0, which no longer accept the
  credential in the request body, a failing instance now shows the real
  credential error instead of mixing in an "unexpected parameter auth"
  message, and no longer spends an extra request per call on it.

### Internal
- Every silencing rule (mute, working hours, meeting mode, snooze, maintenance,
  the sound/notification options) is now decided in one place for new
  problems, snooze expiry, the re-alarm and the resolved notification, instead
  of being checked separately in each path.
- The test suite now also loads the real `popup.js` (with a minimal fake DOM),
  so the popup row rendering and the display options have automated tests.

## [0.5.0]

### Added
- Per-instance authentication mode: browser session (default, unchanged), API
  token, or username and password (the extension logs in via `user.login`,
  caches the session and renews it once automatically when it expires). The
  choice is explicit per instance; a mode with an empty credential is an error,
  it does not silently fall back to another mode.

### Fixed
- The severity counts in the popup header could contradict the visible list
  (for example "42 average" while the list showed none) when there were
  enough disaster/high problems to fill the internal list cap before lower
  severities were considered (GitHub #26).
- Problems from a disabled trigger no longer stay in the list forever; Zabbix
  does not close them on its own when the trigger is disabled (GitHub #25).
- The popup's text filter, severity filter, sort and grouping are now
  remembered between openings, instead of resetting every time (GitHub #25).
- Resolved-problem notifications now respect mute and meeting mode, not only
  working hours.
- A session or credential outage recovering (cookie renewed, token fixed) no
  longer fires a false alert for every problem that was already known before
  the outage started.
- Saving an option unrelated to filtering (volume, language, sounds, ...) no
  longer risks silently adopting a problem that appeared at that exact moment
  as "already known", which used to mean it never alerted.
- The re-alarm could occasionally send a duplicate notification for a
  just-arrived problem when the sound was turned off.
- The "unseen" popup badge could undercount a problem that was detected late
  (for example after a network hiccup), since it compared against the
  problem's own Zabbix timestamp instead of when the extension actually saw it.
- `PRIVACY.md` now documents the `tabs` permission and the username/password
  mode; a CI check keeps it in sync with `manifest.json` going forward.

### Changed
- A failing Zabbix instance now backs off (30s, doubling up to 5 min) instead
  of being retried every poll forever; it keeps showing its last known state
  while backing off, and a config change (fixing the URL or credential)
  retries right away instead of waiting out the backoff.
- `trigger.get` failing, or returning an incomplete response, now shows as a
  visible "host names unavailable" state in the popup instead of silently
  leaving every row without a host name.
- "Alert only during working hours" failing to read the schedule from the
  server is now shown in the popup status bar, not only discoverable by
  opening Options.
- A notification batch larger than the per-poll limit now says "and N more"
  on the last toast instead of the rest silently disappearing.

## [0.4.0]

### Added
- Meeting mode (Google Meet): silence sounds and/or notifications while a Meet call tab is open. Both sub-options now default to on, so enabling the mode actually silences alerts.
- "Alert only during working hours" option: reads the `work_period` from the Zabbix server (`settings.get`) and keeps sounds and notifications silent outside it; the list, badge and status keep updating. With multiple instances, all readable schedules are shown in the options and alerts fire when inside any of them. Fail-open: if the API cannot read the setting (permissions, Zabbix < 5.4), alerts work normally, and the options page disables the checkbox showing the reason.

### Fixed
- Volume at 0% is now truly mute; it used to fall back to 80% because 0 was treated as "unset".
- Popup no longer opens empty/"configure an instance" right after the browser starts: the last known status is persisted and shown, and both the popup and the background re-check automatically when the status is stale (no more manual "check now").
- The sub-30s polling heartbeat is re-armed every minute; Chrome silently destroys the offscreen document after ~30s without audio, which used to degrade polling to once a minute until a sound played.

### Removed
- The test-sound button in the popup toolbar (sounds can still be previewed per severity in the options page).

## [0.3.0]

### Added
- Multi-instance: watch up to 8 independent Zabbix instances at once, each with its own URL and an optional API token. The popup badges every problem with its instance, and acknowledge/snooze route to the correct one. Community contribution by @GoianoMarques.
- Per-instance host group filter: name the Zabbix host groups to watch; the extension resolves them to `groupids` and filters server-side (empty = all groups).
- Group the popup list by host or by instance, with collapsible group headers; composes with the text filter, the severity filter and the sort.
- Snooze a single problem (15 min to 4 h) without the global mute; it re-alerts when the snooze ends.
- Filter the popup list by clicking a severity stat (DIS/HIGH/AVG/WARN/INFO); composes with the text filter.
- Sort the popup list by severity (default), age (oldest first) or host.
- Export and import settings as a JSON file (instance tokens are never exported, and never overwritten on import).
- Option to toggle the re-alarm notification ("re-notify on re-alarm").

### Changed
- Options: each Zabbix instance is a collapsible card (collapsed when you open the page) for a cleaner view as you add more.

### Internal
- Dependency-free node test suite (pure functions plus multi-instance poll scenarios) and a JS-syntax lint, run on every push and pull request in CI.

## [0.2.0]

### Added
- Maintenance handling: problems in a Zabbix maintenance window get a distinct blue MNT tag (separate from the amber SUP), can be hidden with an "ignore maintenance" option, and are visual-only (they never trigger sound or notification).
- Live filter box in the popup to filter the list by host or problem name.
- The re-alarm (nag) now also shows a browser notification, not just the sound; it updates in place and clears once nothing is unacknowledged.
- Optional "unseen" badge mode: the toolbar badge counts only problems that appeared since the popup was last opened, and resets when you open it (off by default).

### Fixed
- The popup and options now show the full version including the patch (e.g. 0.1.1), not just major.minor.
- Silenced a benign "Receiving end does not exist" error from the offscreen audio messages.

### Changed
- Documented Zabbix compatibility (tested on 6.0 to 7.4).

## [0.1.1]

### Changed
- README (EN/PT/ES) now links to the Chrome Web Store listing as the recommended install, keeping the unpacked install as an alternative.

### Fixed
- Problem and resolved notifications now show the full extension name "Zabbix NOC Alerter" in the context line (was "Zabbix NOC").

## [0.1.0]

First public release.

### Added
- Sound alarm per severity (5 configurable presets) with volume and test buttons.
- Browser notification on a new problem, showing the host.
- Re-alarm (nag) while an unacknowledged problem exists, until ack or mute.
- Acknowledge a problem from the popup (with a message), showing any existing ack.
- Resolved notification when a problem recovers.
- Click a problem to open the exact event in Zabbix.
- Exclude filter (hide problems whose name or host matches a text).
- Age filter (max age in days, mirrors Zabbix "Age less than"; hides old chronic ones).
- Session-cookie auth as primary, optional API token as fallback.
- Internationalization: Portuguese, English and Spanish, self-extending.
- Nothing hardcoded: URL and token live only in the Options.
- Accessibility pass: keyboard-navigable problem list, ARIA labels and live regions.
