# L11 — Small single-habit widget

## Status — 8 November 2026

The first iOS widget implementation is in source: native configuration, an isolated Expo UI layout, committed-data publication, navigation and erasure integration. The user approved the three project-local packages and explicitly chose to leave native verification for later. No native project, build, simulator, signing, cloud build or Apple registration was created. L11 is not release complete.

Expo Go remains the default app workflow. It cannot host this widget. A development build containing the widget extension is needed to see and test it on an iPhone/iPad. Production access still verifies as Free until L19; the widget displays its Pro-locked state. Tests use explicit Pro fixtures without adding a production access bypass.

## Delivery order

L11 follows the calendar-entry and achievement-scroll fixes. L17 CloudKit follows L11 device acceptance. L19 remains the purchase integration and release gate.

1. **Sign the existing small widget.** Confirm the Apple Developer team and final identifiers. Verify that the app and extension both have the shared App Group entitlement, then install a development build on iPhone and iPad. The current widget already has a per-instance habit picker, progress grid, and tap-to-open route.
2. **Finish the device pass.** Use two real habits and two widget instances. Verify independent selection, Light/Dark/System, hidden names, open-app and cold navigation, archive/restore, access changes, and midnight or stale data. Check that widget updates reflect committed saves.
3. **Prove direct logging before exposing controls.** Implement a native App Intent and a single coordinated local write path. Prototype an idempotent Yes/No completion first, then Count +1 with one operation ID per tap. Capture the local day, validate the schedule and entitlement, and show success only after the entry is durable. Keep Measure and Quit on tap-to-open. Exercise app-closed and offline writes, replay, rapid taps, simultaneous app edits, and privacy erasure.
4. **Record acceptance before CloudKit.** Verify on both devices that new widget logs appear in habit history exactly once after reopening the app. Carry the same operation identity and local write contract into CloudKit later.

The extension needs a development build on-device. Expo Go does not load it. App Intents supply the action mechanism, and the app owns the habit records and widget refresh. [Expo Widgets](https://docs.expo.dev/versions/latest/sdk/widgets/) · [Apple App Groups](https://developer.apple.com/documentation/xcode/configuring-app-groups) · [Apple widget interactivity](https://developer.apple.com/documentation/widgetkit/adding-interactivity-to-widgets-and-live-activities).

## Shipped source behavior

- A `systemSmall` widget renders one selected habit. Each instance has its own stable-ID habit selection and Show Habit Name setting in iOS Edit Widget.
- The layout has a compact identity row, a 12-week Monday-first grid of 7 × 7-point rounded squares with 3-point gaps, and today's status. Numeric reports also display their recorded amount/target and unit. SF Symbols provide native counterparts to the app icons; emoji choices are retained.
- Light/Dark follows the app's explicit choice. System delegates to the widget environment so appearance can change without an app launch. Names can be hidden, private content is marked privacy-sensitive, the grid is hidden from VoiceOver, and the root announces the selected habit/current status as one accessible element.
- The whole widget opens its selected habit. Home and habit routes are navigation only. No URL can log a completion or change a record. Malformed/foreign URLs are ignored. Navigation waits for hydration/welcome, privacy and presentation readiness, with live taps taking priority over a delayed initial URL.
- Known Free or unverified access publishes no personal habit fields. Archived, demo and removed habits cannot appear as available selections. A configured habit that no longer exists shows a neutral selection hint and the app handles its stale link safely.
- A local-midnight timeline entry replaces the saved report with a refresh hint containing no habits. It never labels yesterday's success as today's. App resume/day rollover republishes current local-date data. WidgetKit schedules actual rendering; exact midnight refresh and timezone-change behavior remain device checks.

## Data ownership

`use-habit-widget.ts` receives `useHabitStore.persistedSnapshot`, never its optimistic screen state. Successful saves, imports, archive/restore, access, locale, appearance and day changes refresh the read model. Renders of unchanged inputs do not rebuild the payload. Null/unreadable store state never publishes invented Pro history. Known non-Pro access can clear personal data even while habit hydration is unavailable.

`widget-snapshot.ts` reuses `dayProgress`, including explicit Quit reports, partial Count/Measure reports, unknown legacy amounts, recorded configuration and scheduled/rest days. Each habit carries an 84-character grid plus identity/current-day fields. Notes, descriptions, full entries/corrections, configuration revisions and earned reward records are excluded. It does not calculate or transmit an unused lifetime streak for every habit on each save.

Expo publishes props by widget kind. To let multiple widget instances independently choose a habit, that kind's payload includes these bounded read models for all active habits. Each instance renders exactly one. The dynamic configuration list contains names and IDs. This is app-owned, device-local App Group storage, not account sync or iCloud sync. Payload/native memory must still be measured with many habits before release.

The publisher invalidates older asynchronous loads, so an old Pro snapshot cannot win after a newer access or data change. It freezes before local erasure. Root erasure/recovery replaces the native timeline with the empty initial state and clears the dynamic names before deleting the app's local keys. Native cleanup errors retain the durable erase marker and fail closed. WidgetKit's cached display/refresh behavior still needs device proof; requesting a reload does not guarantee immediate removal from the screen.

## Why direct logging remains open

The installed Expo implementation persists widget props in App Group UserDefaults. Its button App Intent can modify those props while the app is closed, but the app interaction listener is not a durable daily-record command queue. The main app still owns a serialized AsyncStorage snapshot. Mutating a widget's own copy would not safely commit a check-in, preserve correction/configuration provenance, reconcile multiple widgets or survive an app save racing with that action.

This version therefore has no completion/increment button. Do not treat changed widget props or a live-app callback as durable history. Before adding app-closed logging, implement a narrow native transactional command/outbox path shared with the app, with stable operation IDs, deduplication, authoritative entitlement/schedule checks, local-day/timezone capture, and reconciliation through the existing habit action semantics. Prove Yes/No first, then Count; Measure/ Quit entries should open the app's editor until their semantics are covered. Keep that persistence design compatible with L17's planned sync operations rather than giving the widget a second history owner.

## Configuration and approved installation

Configured provisional identifiers, pending confirmation/registration with the user's Apple Developer account:

| Item | Identifier |
| --- | --- |
| App | `com.kaustuvkaran.habittracker` |
| Widget extension | `com.kaustuvkaran.habittracker.widgets` |
| Shared App Group | `group.com.kaustuvkaran.habittracker` |
| URL scheme | `habittracker` |
| Widget kind | `HabitTrackerSmall` |

`app.json` enables only the small iOS family. Android widgets, Live Activity push and frequent-update privileges are not enabled. The existing EAS owner is not an Apple Developer team ID. No Apple team has been configured. Native gallery/configuration labels currently use the English fallback; the published widget status/hints use the app's bundled translations.

Approved and installed locally in `apps/mobile/node_modules`:

| Package | Requested / installed |
| --- | --- |
| `expo-widgets` | `~58.0.27` / `58.0.27` |
| `@expo/ui` | `~58.0.27` / `58.0.27` |
| `expo-dev-client` | `~58.0.18` / `58.0.18` |

The package manifest/lockfile record the installation and transitive dependencies. Package lifecycle scripts were disabled. The download cache is `/private/tmp/habit-tracker-widget-npm-cache`. No global package/tool was installed. Reversal must remove only these widget additions and their now-unused dependencies, preserving the separately approved packages and earlier uncommitted reorder work.

## Verification and remaining acceptance

Local checks: `npm run check` includes `check:widgets`, strict TypeScript and the existing regressions. Tests cover snapshot boundaries, tracking semantics, access revocation/publication races, erase freeze/native cleanup failure, warm/cold links and readiness, independent instance selection, square geometry, both themes/System, private-name hiding and configuration consistency. Root reset tests verify widget cleanup joins local erasure. Native APIs are mocked.

Expo's public configuration evaluation passes with the installed config plugin. Expo's own layout-registry bundler successfully transforms and registers `HabitTrackerSmall` with empty initial props. This verifies extension JavaScript packaging, not Swift compilation, signing or native rendering. Temporary registry verification files are under `/private/tmp/habit-tracker-widget-*`; the package's generated registry bundle is under its local `node_modules/expo-widgets/bundle/build`.

Before native acceptance:

1. Confirm Apple identifiers/team and App Group capabilities. Follow the project guardrails before installing missing tools or running native builds. Read-only inspection found Xcode 27.2; CocoaPods was not on PATH. Neither was installed or changed.
2. Create a development build with the extension. Verify both targets' signing, deployment versions, linking, App Group entitlements and assembled privacy manifests. An unsigned simulator build alone cannot prove physical-device behavior.
3. Add two small widgets selecting different habits. Check iPhone/iPad, long names/units, emoji, every symbol counterpart, name hiding, both themes, System, tinted widgets, VoiceOver and large text. Verify real padding/grid geometry.
4. Test saved Yes/No, partial/complete Count/Measure, explicit Quit zero, legacy unknown amounts, goal/schedule changes, correction/undo, archive/restore/delete and portable restore. Simulate failed saves and verify no optimistic report appears in the widget.
5. Test app suspended/terminated/offline, first launch/gallery before opening the app, repeat taps, notification/celebration competition, midnight, DST and timezone changes. Check stale UI rather than claiming background logging works.
6. Test access loss/unknown status and erase/recovery with existing widget instances, including cached native display. Add verified entitlement-expiry deadlines when L19 introduces purchase metadata.
7. Finish the durable app-closed logging proof before enabling completion controls or ticking that L11 release gate.

Reference API: [Expo Widgets](https://docs.expo.dev/versions/latest/sdk/widgets/). The installed SDK source/types and layout-registry build were also inspected for the exact integration.
