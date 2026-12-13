# L04 achievement celebrations

Implemented locally on 8 November 2026. Type, domain/store, presentation-handler, haptic and translation checks pass. Native animation, modal sequencing, termination and accessibility acceptance remain open; this does not sign off L04 or the release.

## Delivered behaviour

A newly earned wallpaper lifts into view using its actual collection artwork, a short radial burst and success haptic. A new cycle badge receives a separate stamp-style reveal using its animal patch artwork. The presentation follows the current Light/Dark themes and shared UI sizing. It has no automatic dismissal deadline.

View wallpaper opens the existing wallpaper preview/export flow. View and share badge opens the existing badge preview/share flow. Continue advances to the next queued achievement. Close dismisses the current achievement and preserves other queued unlocks. Earned items remain in the collection. All copy uses the existing twelve languages.

On 21 November the user requested a celebration for every wallpaper unlock, independently of other activities. Each activity/cycle/milestone now has its own reveal, including a wallpaper earned again in a later cycle. Every newly earned cycle badge also receives its own reveal. Stable handled identities prevent repeats from renders, opening the gallery, correction undo/redo and ordinary startup.

## Trigger and storage contract

`achievement-events.ts` defines stable event identities from the habit ID, reward kind, cycle and milestone. It separates pure event generation and acknowledgement from artwork, animation and haptics. `achievement-reveals.ts` maps each event kind to its title, action and motion treatment. `AchievementHost` owns queue acquisition, an overlay in the active screen, artwork, motion and preview handoff.

Only explicit daily recording actions (`toggle-check-in`, `increment`, `record-day`) enqueue newly earned rewards. The action reducer compares before/after reward records, so retrying a write does not increment again or enqueue a duplicate. Backdated user corrections can earn a reveal when they genuinely cross a previously unearned milestone. The event retains the original achievement date and a separate queue timestamp; queue time is not treated as the time the habit happened.

Hydration, legacy migration, configuration edits and opening collection screens leave existing awards as the comparison baseline. Explicit daily logging that earns a new reward can queue a celebration for every saved activity, including older sample activities and undated legacy identities. New installations still start empty.

The existing v2 habit snapshot stores optional `HabitRewards.delivery` metadata with its own version 1: pending events and handled identities. No extra storage key, service or dependency is added. The daily result, earned reward and pending event are written in one serialized snapshot. Validation rejects duplicate identities, invalid dates/timestamps, cross-habit IDs and events without a corresponding earned reward. Older snapshots without delivery metadata remain readable; their existing awards do not retroactively animate.

## Saved delivery and interruptions

The host prepares a reveal when the store has no pending write or save error, the app is active, and the current interface permits presentation. The overlay's `onLayout` starts acknowledgement through the store. A successful write starts the animation and reward haptic. Store claims distinguish success, missing/already-consumed identity and failed persistence. A failed claim shows a retry state. Retrying saves the latest snapshot without applying the daily action again.

Events remain queued until the overlay lays out or the user dismisses that event. After a successful claim, an interruption can still stop the motion before it finishes. The permanent reward remains in the gallery. A failed dismissal write retains the ordinary save error and retry path. A process restart can recover the previously persisted pending event if the dismissal never saved.

The current reveal pauses when the app backgrounds or another editor blocks presentation. A reveal that already started resumes statically in the same host without replaying motion or success feedback. The host uses Reanimated's startup Reduce Motion preference while the native accessibility query resolves, and listens for preference changes. Reduce Motion uses static earned artwork and removes the burst. Existing haptic opt-out and unsupported-device handling apply. Routine completion feedback remains separate from the reveal's success feedback.

Closing remains available during a pending retry; late asynchronous callbacks cannot reopen a dismissed event. Archived/deleted habits are excluded, and a candidate is cancelled if its habit disappears. Restoring or viewing retained artwork does not itself generate an event.

## Presentation safety

The entry drawer reports when native dismissal completes. Home waits for that callback and other sheet/detail blockers before acquiring a reveal. A single stable host wraps Home and places a full-screen overlay within Home or the active habit-detail drawer. The controller, claimed event and playback state survive screen changes. The overlay inherits the screen's privacy cover. While a reward is open, the habit drawer routes native back requests to it and disables its back-swipe gesture. View/share actions open the existing native collection preview, with the next event waiting for that preview to dismiss.

The 21 November regression checks every wallpaper threshold (7, 10, 21, 30, 45, 60 and 90) across distinct activities, plus a second cycle's seven wallpapers and badge. It verifies a second activity's unlock after the first activity's identical wallpaper was handled, saved legacy activities, closing one reward while preserving the next, and the real store-to-overlay path for Yes/No and Count records.

The local suite includes strict TypeScript, activity/cycle queue playback, screen handoff and both-platform source transforms. Tests exercise overlay layout without a native celebration-modal callback. Native animation smoothness, physical-device layout and accessibility remain acceptance checks.

These lifecycle guards use native iOS dismissal callbacks and the existing Android close-state conventions. Actual native gesture and view-controller behaviour still needs physical-device confirmation.

## Local evidence

- `npm run typecheck -- --noUnusedLocals`.
- `npm run check:achievements` covers stable IDs, each activity/cycle wallpaper, distinct badges, saved legacy activities, quiet migration, backdated rewards, delivery validation, the real store-to-overlay path, failed saves/retry, idempotent claims, queue preservation, wallpaper/badge motion, preview handoff, background resume, Reduce Motion and late retry completion.
- `check:tracking`, `check:streaks`, `check:analytics`, `check:entry-ui`, `check:actions`, `check:rewards`, `check:feedback` and `check:i18n` pass. The catalog contains 643 messages in twelve languages.
- iOS and Android source transforms pass using the installed Expo preset.

Tests use mocked native components and storage failures. They do not measure real animation smoothness, verify VoiceOver output or emulate process termination. No dependency, server, simulator, native build, cloud service or purchase integration was added or started.

## Remaining device acceptance

Use a separate test installation with an activity immediately below a milestone. Include an older saved sample activity. New habits respect their creation date. Preserve real user history when preparing test fixtures.

- Earn a wallpaper through a normal completion, a Count/Measure amount and a historical correction. Confirm the entry/note editor closes normally before the reveal and that its saved content is intact.
- Reach the 90-day threshold and inspect the wallpaper-then-badge queue. Continue through it, open both preview/export routes, and dismiss the full queue. Confirm collection history is unchanged by dismissal.
- Exercise Home and habit-detail entry points on iPhone/iPad in both themes, with long names/translations and larger text. Inspect actual motion, artwork sizing, touch targets and scrolling on small screens.
- Verify native drawer/sheet exit, menu dismissal, preview handoff, swipe back and background/foreground transitions. Confirm no white flashes or competing iOS modal presentations.
- Check Reduce Motion before/during presentation, haptics disabled, VoiceOver, hardware back/escape, rapid close/retry taps and closing during a stalled save.
- Terminate/relaunch before entry persistence, after pending-event persistence, during a claim, during the reveal and during image export. Check the documented at-most-once policy, save-error recovery and permanent collections.
- Record device/build evidence before closing L04's remaining acceptance item. Paid capability enforcement remains L05; Apple purchases remain L19.
