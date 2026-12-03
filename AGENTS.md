# Kikouchou — Agent Coding Guidelines

**Stack:** React 19 + TypeScript (strict) · Vite · Bun · Tailwind CSS v4 · shadcn/ui · Dexie.js (IndexedDB) · React Router v7 · i18next · Vitest + Playwright

---

## Commands

```bash
# Dev
bun run dev                   # Start dev server
bun run build                 # tsc -b && vite build

# Quality
bun run lint                  # ESLint
bun run validate              # generate-proto + test:run + lint + build + generate-icons + test:e2e:run
                              # Runs the WHOLE Playwright suite: leave it to CI (see E2E tests)
                              # (generate-proto runs first and needs `buf` installed)

# Unit tests (Vitest)
bun run test                  # Single run (alias of test:run — NOT watch mode)
bun run test:run              # Single run (what `validate` uses)
bun run test:ui               # Watch mode with the Vitest UI
bun run test:coverage         # Coverage + thresholds — this is what CI runs, and it FAILS
                              # the job below them. ~4x slower than test:run, which is why
                              # `validate` still uses test:run; run this before pushing a
                              # change that removes tests or adds untested branches.
bun run test src/features/trips/components/__tests__/TripForm.test.tsx  # Single file
bun run test -t "TripForm"    # Pattern match (vitest has no --grep)

# Mutation tests (Stryker, local only, never fails on the score)
bun run test:mutation                                  # All of src/: many hours, see below
bun run test:mutation --mutate src/lib/db/utils.ts     # One file or glob: minutes
bun run test:mutation --force                          # Ignore the incremental results

# E2E tests (Playwright)
bun run test:e2e              # Headless, on Playwright's pinned Chromium (as CI)
bun run test:e2e:chrome       # Same, on the machine's installed Chrome (see below)
bun run test:e2e:headed       # With browser
bun run test:e2e:install      # Fetch Playwright's own Chromium
npx playwright test --project=sync                   # Sharing/join/two-device flows
npx playwright test --project=production             # Offline + PWA (production build)
npx playwright test e2e/trip-lifecycle.spec.ts       # Single file
npx playwright test -g "user can create a new trip"  # Single test

# The same specs as a regression check on the deployed app (see below)
bun run test:e2e:live                                # app.kikouchou.app, both live projects
PW_LIVE=1 npx playwright test --project=live         # Everything but offline/PWA
PW_LIVE=1 npx playwright test --project=live-pwa     # Offline + PWA, real service worker
PW_LIVE=1 PW_LIVE_URL=https://staging.example npx playwright test   # Another deploy

# Supabase (local stack: Docker required)
bunx supabase start           # Postgres + auth + realtime + studio on :54321-54323
bunx supabase stop            # Ten containers; stop them when you are done
bunx supabase test db         # pgTAP — RLS and the SQL functions
bunx supabase db reset        # Reapply every migration to a clean database
bunx supabase db push --remote # Apply pending migrations to the LINKED project (CLI 3: bare `db push` is local)
bun run db:types              # Regenerate src/lib/supabase/database.types.ts

# Type check
tsc -b                        # The ONLY form that checks anything (see below)

# Store apps (Capacitor; see "Store apps" below)
bun run build:native          # Web build, then copy it into ios/ and android/
bunx cap open ios             # Xcode (macOS only)
bunx cap open android         # Android Studio
cd android && ./gradlew assemblePlayDebug                  # JDK 21 + Android SDK 36
KIKOUCHOU_ANDROID_FLAVOR=fdroid bunx cap sync android && (cd android && ./gradlew -PkikouchouAndroidFlavor=fdroid assembleFdroidRelease)
bun run generate-app-icons    # Every icon and splash, from one drawing
```

> **`PW_CHANNEL=chrome` drives the machine's installed Chrome** instead of
> Playwright's own build. Unset is the default, and what `bun run test:e2e` and
> CI now use, so the browser version moves with the dependency and a Chrome
> auto-update cannot change a result. Reach for `test:e2e:chrome` when
> `playwright install` has not run locally — the scripts used to force it, which
> meant CI downloaded a Chromium it then ignored.

> **`PW_LIVE=1` points the suite at the deployed app** and starts no local
> server. The app is local-first, so most specs seed IndexedDB and drive the UI,
> and that runs against any origin. Four specs are excluded, because they assert
> the environment and not the app. `analytics-privacy` and `sharing` describe a
> build with blank `VITE_*` keys. `trip-sharing-sync` needs the Supabase stub in
> place of the real project. `performance` compares against loopback thresholds.
> Chromium also starts with `--host-resolver-rules`, which maps every PostHog
> host, `events.kikouchou.app`, Nominatim and the tile CDNs to `0.0.0.0`. The
> deployed bundle carries a real project key, and one request there is one
> Person. The map hosts go the way `support/external-services` sends them: a
> real geocoder answers the trip form with a popover that eats the click on a
> date. The Supabase host stays reachable: no live spec signs in, and every
> write needs a session.
> Without `PW_LIVE=1` the live projects do not exist, so `--project=live` fails
> instead of running.

> **`tsc --noEmit` type-checks ZERO files in this repo.** The root
> `tsconfig.json` is a solution file (`"files": []` + `references`), and project
> references are honoured only in `--build` mode, so the bare form silently
> exits 0 no matter how broken the code is. Always use `tsc -b`, or
> `tsc --noEmit -p tsconfig.app.json` to check one project. CI uses `tsc -b`.


---

## TypeScript — Strict Flags

All are enabled in `tsconfig.app.json`. Key non-obvious ones:
- `noUncheckedIndexedAccess` — array/object access returns `T | undefined`; always guard or use `!`
- `verbatimModuleSyntax` — type-only imports **must** use `import type` or `import { type X }`
- `erasableSyntaxOnly` — **no enums or namespaces**; use `const` objects + union types instead
- `noUncheckedSideEffectImports` — no bare side-effect imports without explicit intent

---

## Import Order

Blank line between each group; `import type` / `import { type X }` for type-only imports.

1. `react`, `react-dom`
2. Third-party libs (`react-router-dom`, `react-i18next`, `sonner`, `dexie-react-hooks`, …)
3. `@/components/ui/*`
4. `@/components/shared/*`
5. `@/features/*`
6. `@/hooks/*`
7. `@/contexts/*`
8. `@/lib/*`
9. `@/types` (type imports last)

Path alias `@/` maps to `src/`.

---

## Component Rules

- **Named exports** everywhere; page components also export `default` for `React.lazy`.
- **`memo(function Name(props){})`** — named function inside `memo` for automatic `displayName`.
- Props interfaces: `interface FooProps { readonly bar: string; }` — `readonly` on all props.
- Section comments: `// ===…=== // Type Definitions`, `// Constants`, `// Component`, `// Exports`.
- File docblock: `/** @fileoverview … @module path/to/module */`
- **No default exports** except pages.
- **Barrel exports** via `features/{name}/index.ts`.

---

## State & Data

- **React Context** for global state (`TripContext`, `SettingsContext`); always throw when used outside provider.
- **`useLiveQuery`** (dexie-react-hooks) for reactive IndexedDB reads — returns `undefined` while loading.
- **`useCallback`** for all event handlers passed to children; **`useMemo`** for derived values.
- Functional state updates when new state derives from old: `setState(prev => !prev)`.

---

## AI Assistant — Keep It In Sync

The assistant (`src/features/assistant/`) knows **only** what the
system prompt hands it. A feature that is missing from that prompt makes the
assistant answer *"I don't have access to that"* even though the data sits right
there in IndexedDB — storing it in Dexie is not enough.

**Adding or changing a trip feature, entity or field? Update the assistant in the
same change, in this order:**

1. **`hooks/useTripSystemPrompt.ts` — read access.**
   Add a `## Section` for a new entity, or the new field to the existing line.
   Anything the user can see in the UI belongs here. Lead each item with its
   `id:` (actions need it), then the human-readable values. Never drop a section
   when it is empty — print `No … yet.` so the model knows the list is empty
   rather than unavailable.
2. **`action-schema.ts` — write access.**
   Add one `ActionDef` per mutation (`addX` / `updateX` / `removeX`, plus
   narrower verbs like `joinActivity` when they map to a real repository call).
   This array is the single source of truth: `generateActionPrompt()` documents
   it to the LLM and `validateAction()` enforces it at runtime — never hand-write
   prompt text for an action, and never accept an action the schema does not list.
3. **`hooks/useTripActions.ts` — execution.**
   Add a `case` per action: bail with `t('assistant.noTripForAction')` when there
   is no active trip, go through the `…WithOwnershipCheck` repositories, drop ids
   that do not belong to the trip, `safeParse` the record against its Zod schema
   before writing, then push a `summaries` line for the UI.
4. **`src/locales/{en,fr}/translation.json`.**
   Add the `assistant.actionDetails.*` summary and any new error key to **both**
   locales.
5. **Tests.** Extend `src/features/assistant/__tests__/action-schema.test.ts`
   and `src/features/assistant/hooks/__tests__/{useTripSystemPrompt,useTripActions}.test.tsx`.

Relative dates ("today", "tonight", "this weekend") resolve against the current
date, which the prompt states from `useToday()` — extend that line rather than
letting the model guess.

**Say it once, and say it short.** The prompt is not free text. It goes to
api.kikouchou.app with every question, and the project pays for every token
on its own OpenRouter key. The budgets below were set while the models ran on
the user's own GPU, where a long prompt failed to allocate memory and killed
the session. They were not raised when the models moved to the server. Two
guards keep that honest, and both are meant to be rewritten to fit rather
than raised:

- `action-schema.test.ts` caps the generated action prompt (about 1800
  tokens since 2026-11-15, when the owner chose an assistant that can edit
  everything the app lets a person edit over a smaller prompt).
- `useTripSystemPrompt.test.tsx` caps the trip-independent floor.

So: never state a rule in `useTripSystemPrompt.ts` that `action-schema.ts`
already states, keep `label` to a phrase, and let the example show the required
fields only — the `optional:` line documents the rest.

Done check: *could the assistant both answer a question about this feature and
change it, from the prompt alone?* If not, the feature is not finished.

**An action that removes data waits for the user.** The prompt carries every
member's guest names and notes, and a small model does what the text in front
of it says. `listDestructiveActions` names the `remove*` blocks in an answer
and `AssistantPage` asks before any of them run; a declined answer stands as
words with `actionsDeclined` set. A new `remove*` action goes in
`DESTRUCTIVE_ACTIONS` in `useTripActions.ts`, and so does any other action
that deletes (`deleteTrip`, `clearBoughtItems`), with its
`assistant.destructive.*` label in both locales.

**Later edit actions live in `hooks/trip-edit-actions.ts`.** The switch in
`useTripActions.ts` hands any action it does not know to `runEditAction`, so
the switch stops growing. The invite and template actions call the same
functions as the share dialog and the template card
(`features/sharing/utils/invite-link.ts`, `template-link.ts`), so the
assistant hands out the link the screen would have shown.

### A view is a block that writes nothing

The assistant can show the trip in the chat: the planning, the rooms, the
arrivals and departures, the activities and the balances. The model asks with
a `showView` block, which sits in `ACTION_SCHEMAS` like a mutation, so the
prompt documents it and `validateAction()` holds it to its enum.
`executeActions` skips it, which is also why a viewer trip can show one.
`ChatMessage` reads it back with `listViewRequests` and draws
`AssistantTripView` from the live contexts, so only the block is stored and an
old answer never shows stale data.

The shortcut chips over the composer write the same block with no model turn.
Both halves of that turn carry `shortcut: true` and stay out of the history the
model reads. The chips are disabled while an answer runs, because a pair
slipped in there would split the turn the history is rebuilt from. A new view
goes in `ASSISTANT_VIEWS` (`views.ts`), gets a body in `AssistantTripView` and
its `assistant.views.<view>.*` keys in both locales.

### One engine: api.kikouchou.app

The assistant has no model picker. Every question goes to api.kikouchou.app
(`server/api`), which answers on the project's own OpenRouter key for a
signed-in account. Nothing runs or downloads on the device. `useAssistantChat`
is ready exactly when an account is signed in, and `generate` streams the
answer over `fetch` (`kikouchou-api/client.ts`, read by `chat-stream.ts`).

Until 2026-10-29 the page offered three more engines: Transformers.js
(Qwen3, Gemma 4) and Needle on the device, and OpenRouter with the user's own
key. They were removed with their workers, the WebGPU probe, the OpenRouter
sign-in and its `app.kikouchou://openrouter/callback` deep link. The
`assistantModelId` a device stored then stays in its settings row and nothing
reads it.

A build with no Supabase project (a fork, most e2e servers) has no accounts,
so the page shows `AssistantUnavailableCard` and no chat.

### The project pays for every answer

The project pays for every answer the assistant gives, so everything about it
is shaped by cost.

- **The server decides, the client asks.** The client sends the Supabase
  access token and the messages, nothing else. `server/api` verifies
  the token against the project's JWKS, bounds the body, takes one request
  from the account's daily allowance (`consume_assistant_quota`), and only
  then calls OpenRouter with the model and token cap from its own
  environment. A client cannot pick a dearer model on the project's key.
- **An anonymous session is not an account.** The server refuses it (403), and
  `AssistantPage` does not count one as signed in. The daily limit counts
  accounts; a session anybody can mint without a form would make it count
  nothing.
- **The counter is closed to every client.** `assistant_usage` has RLS on and
  no client grant, and `consume_assistant_quota` is EXECUTE for `service_role`
  only, because it authorises nobody: the server has already verified the
  caller. `function_exposure_test.sql` would flag it if a client could reach
  it.
- **A question asked before signing in waits.** A web sign-in leaves the page
  and comes back to `/`, so a starter tapped while signed out goes to
  `localStorage['kikouchou-assistant-pending-prompt']` for 30 minutes, and the
  page sends it once the engine is ready (`pending-prompt.ts`).
- **The privacy notice names every hop.** The trip goes to the project's
  server, then to OpenRouter and the model's vendor, guest names, phones and
  notes included. `AccountAssistantCard` says so before the first question.
  Keep that notice when you change the card.
- **A build with no Supabase project shows no chat**, which is why the e2e
  spec runs in the `sync` project.
- **`$ai_generation` carries OpenRouter's own cost.** The server asks for
  usage (`"usage": {"include": true}`), and OpenRouter ends the stream with
  the tokens and the US dollars charged. `chat-stream` reads that event, and
  the page sends it as `$ai_input_tokens`, `$ai_output_tokens` and
  `$ai_total_cost_usd`, which PostHog adds up per trace and per session. An
  answer that is stopped or fails before that event carries no cost, rather
  than a false 0, so the PostHog total is a floor. OpenRouter's activity for
  the project's key stays the bill.

### Every turn is offered the whole action catalogue

`generateActionPrompt(defs)` documents whatever list it is given, and what it is
given is always `ACTION_SCHEMAS`, minus the meal planner's actions where its
flag is off. The prompt therefore has a character budget, enforced by
`action-schema.test.ts`. Adding an action costs every question a little more
prompt: keep its `label` and field descriptions short. `validateAction()`
stays the only gate on what reaches the database.

---

## Sample Trip: Keep It Complete

The first open of the app on a device writes one sample trip, in the language
the user reads the app in. It is the demo of what the app can do, so it must use
every feature.

**Adding or changing a trip feature, entity or field? Update the sample in the
same change:**

1. **`src/features/trips/utils/sample-trip.ts`.** Add rows or the new field to
   `buildSampleTrip()`. Add the text to both the `en` and `fr` copy. The text is
   data, not UI, so it lives in that file and not in the locale bundles.
2. **New Dexie table?** Add its rows to `SampleTripRows` and write them in
   `seed-sample-trip.ts`, inside the same transaction.
3. **Tests.** `__tests__/sample-trip.test.ts` fails when a trip-scoped table
   has no sample rows, when a field of a form schema has no sample value, or
   when a value of an activity category, money kind, money category, split mode
   or ride direction is missing. Add the data to make it pass. Use the exclusion
   lists in that test only for a table or field that is device-local or
   deprecated, and write the reason next to it.

How the seed behaves, and why:

- **It runs once per device.** `main.tsx` calls `seedSampleTripOnce()` before
  `ensureSettings()`. A missing settings row means the first open. The decision
  goes in `settings.sampleTripSeeded`, in the same transaction as the rows, so
  two tabs cannot seed twice. A device that ran the app before never gets the
  sample, and a deleted sample never comes back.
- **It stays on the device.** `settings.sampleTripId` names it. The account
  sweep skips it, and `ensureRemoteTrip` refuses it, so it is never uploaded or
  shared. `AccountTripSync` still counts it as pending, which costs one sweep
  that uploads nothing. Do not add a settings read to that live query: it made
  `trip-sharing-sync.spec.ts` fail twice as often under load. For the same reason it has no guest group: a group is synced with the
  account.
- **A first open lands on the trip list, with the pet on.** `/` redirects
  to `/trips`, where the sample is the first row. The exceptions are three
  arms of the `onboarding-planning-view` experiment: `planning` opens the
  sample's calendar, `wizard` opens the first-trip wizard and `assistant`
  opens the assistant (see the feature flags section). When the seed
  answers `seeded`, `main.tsx` also turns the pet on (`storePetEnabled`). Only
  that outcome does it: a returning device keeps its own choice, because a
  pet turned off with the default animal is stored as nothing at all, and a
  new default would turn it back on.
- **It is the current trip of a first open.** The seed writes
  `currentTripId` beside `sampleTripId`, in the same transaction. The trip
  pages in the bottom bar and the sidebar then work from the first tap.
  Without it, every trip-gated item stayed disabled until the user opened
  the sample from the list.
- **A look at it is reported, not the selection.** `useSampleTripViewReport`
  in `Layout` fires `sample_trip_viewed` with `page` and `via` for each page
  of the sample that opens. `via` comes from router state: `OPENED_FROM_LIST`
  on the trip list, `OPENED_FROM_NAV` on the navigation links,
  `OPENED_FROM_ASSISTANT` on a view in an assistant answer. A new link
  into a trip page sets its own, or it reports `other`. It is not a usage
  action, because a demo is not a trip being planned.
- **It is not the user's own trip.** The "plan your own trip" card does not
  count it. Read it from `useTripContext().sampleTripId`.
- **It starts two weeks from today.** Dates are relative, so the sample does not
  go stale, and no reminder or "leave now" notice fires for it.
- **Automation does not get it.** `navigator.webdriver` turns the seed off, so
  every e2e spec opens an empty app with no pet, also on the live run.
  `e2e/sample-trip.spec.ts` sets `localStorage['kikouchou-sample-trip'] = 'on'`
  to turn it back on.

---

## Invariants — Learned The Hard Way

Each rule below exists because its absence shipped a real bug. They are cheap to
follow and expensive to rediscover.

### Dates: pick the converter to match the Date you were handed

`src/lib/db/utils.ts` exports two converters and they are **not**
interchangeable:

| Converter | Reads | Use for |
|---|---|---|
| `toISODateString` | **UTC** components | a `Date` that was *built* in UTC — i.e. anything from `buildTripDayColumns` / `trip-days.ts` |
| `toLocalISODateString` | **local** components | a `Date` that represents a day the user picked or sees — `DateRangePicker` / react-day-picker output, `eachDayOfInterval`, `new Date()`, `useToday()` |

Passing a local-midnight `Date` to `toISODateString` yields **the previous day**
at any positive UTC offset (Paris, Tokyo). That is not a display glitch: it
silently persisted every room assignment one day early. Symmetrically, a
UTC-built `Date` formatted with date-fns `format()` prints the wrong day at
negative offsets.

- Store and compare calendar days as `ISODateString`; derive them once, at the
  boundary, and pass the string around rather than re-deriving from a `Date`.
- A key and the lookup that reads it must use the **same** converter. If you
  find yourself computing both `dateKey` and `localDateKey` for one cell, say in
  a comment which consumers use which and why.
- Tests must not encode the machine's offset. Mixing a `Z`-suffixed fixture with
  an offset-less one makes a test pass or fail by timezone; CI runs at UTC,
  where every bug in this family disappears.

### Untrusted input: remote data is not app data

Three surfaces write to IndexedDB — UI forms, server sync (`lib/sync` applying
into `lib/yjs`), and QR changeset import (`lib/sharing`). Only the first has a
user in the loop. WebRTC peers are gone; the server is the only peer now, and it
carries other members' writes, so it is exactly as untrusted as a peer was.

- **Never use a remote-supplied id as a write key.** The caller resolves the
  target trip locally and that id is the only write key. `meta.id` used to be
  compared against it as a check, which was itself a bug — local trip ids are
  per-device nanoids, so a joined trip's document can never match, and every
  remote update for it was refused. The constraint that check was incidentally
  providing is now explicit: a projection updates a trip that already exists and
  never creates one.
- **Never adopt a remote value for a unique index** (`shareId`): a collision
  aborts the whole transaction and permanently kills sync.
- **Never read `window.location` inside `lib/`.** Pass URL-derived values in as
  parameters. Reading the hash meant the a11y skip link `#main-content`
  overwrote a trip's encryption key.
- Validate and **bound** every remote field — string length, numeric range, enum
  membership, date format and ordering. An unbounded `capacity` reached
  `Array.from({length: capacity})` and OOM'd the tab permanently.
- Drop an invalid record individually; never let one bad item abort a
  transaction that carries the rest.

### A deletion is never inferred from a mirror that might be incomplete

Dexie is a *mirror* of the document, and pruning the document to match it is only
valid when that mirror is complete. It often is not: an invitee's document fills
from the log while their Dexie stays empty because the projection was refused,
has not run yet, or their local data was cleared.

The prune is a CRDT tombstone. It pushes to the log, every member applies it, and
nothing brings the entry back — so an invitee's empty mirror could delete the
owner's rooms and guests for everybody, permanently.

- `replaceDocCollection` takes a **required** `allowDeletions`. No default: the
  safe answer is not obvious at a call site, and the unsafe one destroys other
  people's data.
- Pass `true` only when the caller can assert the set is complete. The observer
  asks `isDexieTrustedMirror(doc, tripId)`, which is true only once
  `syncDocToDexie` has actually projected that document into Dexie — tracked on a
  `WeakMap` keyed by the document, so a fresh document earns the right again
  rather than inheriting it.
- `populateDocFromDexie` **seeds and never prunes**, and it seeds a
  **local-only trip** alone. A trip with `remoteTripId` is seeded by the
  server: on a freshly joined device Dexie holds the placeholder row
  `join-trip` wrote, and seeding the empty document from it put "Untitled
  trip" into the CRDT as items concurrent with the owner's, which Yjs resolves
  by client id. The meta effect in `YjsTripSync` waits the same way, until the
  document carries a `name`.
- **The trust flag is withdrawn when a projection fails.** `syncDocToDexie`
  un-marks the trip in its `catch`: a flag granted by an earlier success would
  otherwise let the next Dexie-to-document sync delete, for everyone, the rows
  the aborted transaction never wrote.
- The CRDT layer is not the hazard. Yjs updates are additive, so a document that
  merely *lacks* an entry deletes nothing when it merges. Only an inferred
  deletion does damage.

### Per-device state does not describe one document

Three things on a device are shared by every tab and every document on it,
and each one has deleted data when it was read as if it described the one
document in front of it.

- **The sync cursor** (`syncCursors`, keyed on the trip). Two tabs hold two
  documents. A tab whose socket lapsed missed a Realtime row, came back, read
  the cursor the other tab had advanced past that row, and never fetched it;
  its projection then deleted the entity from Dexie and the trusted mirror
  deleted it from the document. `SupabaseYjsProvider` keeps the highest id
  *its* document applied and pulls from the lower of the two.
- **The `guest-phone-sharing` flag** is answered per device. A member whose
  flag was off (the control cohort, or flags not loaded yet) published guests
  without a `phone` key, and `upsertDocEntity` prunes an absent key, so every
  stored phone was deleted for the group on that member's first live-query
  tick. `toPublishedGuests` in the bridge carries a number the document
  already holds forward; a device whose flag is off neither publishes nor
  removes one.
- **The push endpoint** serves every trip on the device, and
  `unsubscribe_reminders` with the endpoint alone deleted every trip's row.
  `disableTripReminders` names the trip.

### Unmount guards are set on setup, not only in cleanup

```ts
useEffect(() => {
  isMountedRef.current = true;      // ← required
  return () => { isMountedRef.current = false; };
}, []);
```

`useEffect(() => () => { ref.current = false; }, [])` is a **bug**. StrictMode's
dev-time mount → cleanup → mount cycle latches it `false` forever, turning every
guarded `setState` into a silent no-op — dialogs that never close, prompts that
never appear. Ten files had this.

### A trip may have no dates

Neither creation screen asks for the dates. `Trip.startDate` and
`Trip.endDate` are optional, and they are a pair: both set, or both absent.
The repository refuses one alone, and so does the `trips_dates_paired`
constraint on the server. The first step of the calendar's setup checklist
(`dates`) sends the organiser to the trip's settings to set them, and stays on
screen until they are set, even after travel exists.

- **Never read the trip's dates through the `startDate` index.** IndexedDB
  leaves a record out of an index when the field is absent, so
  `orderBy('startDate')` drops every trip without dates: it vanished from the
  app. Read `db.trips.toArray()` and sort with `sortTripsForDisplay`.
- **Ask `getTripDates(trip)`, not `trip.startDate`.** It answers null for a
  trip without dates, one date alone, the old `''` placeholder and an inverted
  window. Print dates with `formatTripDateRange`, which answers null rather
  than "undefined - undefined", and show `trips.datesNotSet`.
- **A screen that needs days uses `resolveTripWorkingWindow`**
  (`features/trips/utils/trip-window`): the trip's dates, or the span of the
  guests' own stays. The calendar timeline goes one step wider
  (`buildCalendarTimelineDays`): the span of every known stay, travel day and
  booking night, or one week from today, with no "outside the trip" shading.
  For presence (meals, guests tonight), a guest with no stay dates still falls
  back on the trip's dates only, never on the inferred window. The rooms are
  the exception: `resolveRoomPlanningWindow` is the trip's dates, or the span
  of the guests' stays and of the room bookings, and an undated guest needs a
  bed for all of it. Without it, a guest added to a trip without dates had no
  "needs room" chip and could not be given a room. The rooms page, the glance
  panel and the printed summary all read that one window.
- **A cleared date travels as `''` in the document** (`TRIP_DATE_CLEARED`). A
  missing key means "this peer said nothing", and `readTripDay` keeps the
  device's own value for it, so deleting the key could never spread a clear.
  In Dexie a trip without dates has no date field at all, and
  `updateTrip(id, { startDate: null, endDate: null })` is how it gets there:
  `undefined` in a patch keeps the stored date.
- **A booking never gets the dates of a trip without dates.** A guest claiming
  a room books the trip, or their own stay, or is told to add their dates.
  Bookings stay where they were when the trip's dates are cleared.
- **On the wire**, a trip without dates is null columns on `trips`, `''` in the
  QR changeset's string fields, and empty strings in the Rust `TripRow`.

### A guest can stay several times

`Person.stayStartDate`/`stayEndDate` is the first stay, and `Person.extraStays`
holds the further ones (each with both days, `endDate` the check-out). A guest
with no stated stay is read from their travel: each arrival paired with the
next departure (`pairTransportStays`). A guest with neither is there for the
whole trip.

- **Ask `resolveGuestStayPeriods` (or the presence helpers), never one span.**
  `isGuestOnSiteOnDate` and `isGuestOnSiteDuringDay` ask whether *any* stay
  covers the night or the day, so a guest between two stays is not there.
  `resolveGuestStayWindow` is the span of every stay, gaps included: use it for
  sorting or for a window to draw, never for presence.
- **One chip, one booking, per stay.** `calculateUnassignedDates` counts only
  nights inside a stay, so the needs-room row shows one chip per stay without
  a bed, and dropping one books that stay alone. A booking is clipped to the
  stay it overlaps most (calendar and room timelines), never stretched across
  a gap.
- **The field is remote input.** `normalizeExtraStays` (`lib/db/sanitize`)
  checks each period on its own, sorts them and keeps at most
  `MAX_EXTRA_STAYS`. The sync bridge, the person repository and the QR
  mappers all go through it. An older build spreads the unknown field through
  sync untouched, and reads only the first stay.
- **A QR changeset with no further stays is silence**, like a missing phone:
  `upsertPerson` keeps the ones the device holds, because an older sender has
  no such field.
- Editing: the guest form ("Add another stay"), and the assistant's `addStay`
  action. The invite page's arrival question writes the first stay only.

### Several guests on one train: one leg each, one key

A transport row belongs to one guest. Three guests on one TGV are three rows,
and they are one train because they carry the same key, `sharedLegId ?? id`
(`getSharedLegKey` in `lib/db/shared-legs`). The first leg stores nothing, and
each leg that joins it stores the first leg's id.

- **A join writes the joiner's own row only.** Two guests who join one train
  offline both stay on it, for the same reason as `rideId`. Do not add a list
  of travellers to any row.
- **The train's fields stay equal.** `updateTransportWithOwnershipCheck` writes
  the `SHARED_LEG_FIELDS` (type, time, places, mode, number, notes) to every
  leg of the train. The pickup fields (`needsPickup`, `rideId`, `driverId`)
  stay per guest.
- **A founder who leaves gets a fresh key.** The others still carry its id, so
  they stay together (`setTransportSharedLeg`).
- **A remote key is bounded.** `toSharedLegIdOrUndefined` drops anything not
  shaped like an id, in the sync bridge and in the QR mapper.
- **One card speaks for every guest on it.** The list, the run sheet and the
  calendar draw one card per train and pickup arrangement. A guest whose
  pickup differs gets a card of their own. Counts stay per guest.
- **Deleting the card deletes the train for everyone**, and the confirmation
  names them. Taking one guest off is an edit: untick them.

### An assignment's `endDate` is the check-out day, not the last night

`listStayNights` and `isDateInStayRange` (`features/rooms/utils/capacity-utils`)
both stop before it, every occupancy figure is computed that way, and the room
timeline draws it that way. The `RoomAssignment` doc-comment used to say "last
night", and `checkAssignmentConflict` was written against that reading — a
closed-interval overlap — so the ordinary room move was refused: a guest
checking out of the Attic on the 5th and into the Barn on the 5th sleeps one
night in each and was told they were double-booked.

Compare stay windows with `stayNightsOverlap` rather than re-deriving the
comparison. A window with `startDate === endDate` covers no night and claims
nothing, which is what the occupancy maths already said about it.

### A room sleeps what its beds sleep

A room either describes its beds (`Room.bedLayouts`, plus `extraSpots` for a
floor mattress or a child in a parent's bed) or carries a plain `capacity`.
The layouts are alternatives: two 80 × 200 singles, or the same singles
pushed into one queen. The room sleeps its largest layout plus its extra
spots (`computeRoomCapacityFromBeds`).

- **`capacity` is still stored, and computed from the beds when there are
  some.** Every occupancy figure and older builds read it. `normalizeRoomBeds`
  (`lib/db/sanitize`) is the one place the two are made to agree, and every
  writer goes through it: the repository, the Yjs projection, the QR mapper,
  the template reader and the assistant. A capacity sent beside beds is
  overruled by them.
- **The beds are remote input.** An unknown kind, a size out of bounds, a
  layout with no usable bed are dropped one by one, and every list is bounded.
- **A QR changeset with no beds is silence**, like a missing phone: an older
  sender has no such field, so `upsertRoom` keeps the beds the device holds.
- **Which layout a night uses is not stored.** The rooms planning does not read
  the beds yet: it still draws one lane per person of `capacity`.

### Count people, not rows

`Person.headcount` means one guest row can stand for a couple or a family. Any
capacity, occupancy or "how many guests" figure must sum
`getPersonHeadcount(person)`. Helpers that need it take a **required**
`HeadcountResolver` (see `features/rooms/utils/capacity-utils.ts`) — an optional
one defaulting to 1 is how a new call site silently regresses.

### Context comparators must list every mutable field

Each `*Context` decides whether to publish a new array by comparing entities
field by field. A field missing from `compareX` means edits to it **never reach
the UI**. When you add a field to an entity, add it to its comparator; deep-
compare nested objects such as `coordinates`.

### A new table joins the cascade and the test reset

Adding a **trip-scoped** Dexie table means:
1. add it to `deleteTrip`'s transaction **and** its delete list, or its rows
   outlive the trip forever;
2. nothing to do in `src/test/setup.ts` — it derives the list from `db.tables`.
   Keep it that way; the hand-maintained array missed two tables.
3. add sample rows to the sample trip (see "Sample Trip: Keep It Complete"),
   or `sample-trip.test.ts` fails.

Also give every trip-scoped table a plain `tripId` index, not only a compound
one. A row missing the compound's second component is invisible to every trip
query, including the cascade.

`guestGroups` is the one table this does **not** apply to, and the exception is
the feature rather than an oversight: a guest group belongs to the account, so
deleting a trip must not delete the group its guests were imported from. It
therefore carries no `tripId` index and takes no part in the cascade. Before
adding a table to `deleteTrip`, decide which of the two it is — a table that
should have been in the cascade leaks rows forever, and one that should not have
been silently destroys data the user expected to keep.

### A viewer trip is read, never written

A trip opened from an invite link with no account is a **viewer trip**: the
local row carries `viewerToken`, `useTripAccess()` answers `viewer`, and the
document is the server's, replayed through `lib/sync/viewer` and refreshed by
`useViewerSync`. Nothing on the device may write into that document:

- `YjsSyncObserver` skips `populateDocFromDexie`, `syncTripMetaToDoc` and every
  `syncDexieToDoc` for a viewer trip. The hazard is not cosmetic. A viewer's
  Dexie rows are a projection taken at an earlier moment; written back as new
  CRDT items they would rank ahead of whatever the members wrote since, and the
  day the viewer signs in `reconcile()` would push them over everybody's copy.
- `SupabaseTripSync` never mounts the two-way provider while `viewerToken` is
  set, signed in or not. The account is not on the roster until the token is
  redeemed, and a provider mounted early pushes the document at a log whose
  insert policy refuses it.
- Every write control hides behind `useTripAccess().canEdit` — the page
  actions, the FABs, the card menus, drag, claims, the assistant's actions. A
  control that slipped through is caught by the refresh, which projects the
  server's document over Dexie whether or not anything new arrived.
- `viewerToken` is device-local like `remoteTripId`: `buildTripRecord` carries
  it across the projection, and the document never holds it. Dropping it there
  would silently make a read-only trip editable on the first refresh.

The exit is `upgradeViewerTrip`: redeem the token, clear `viewerToken`, and the
provider mounts on the same document. Its first reconcile finds nothing to send
because the viewer path recorded the server's state vector after every read.

The invite page asks "When do you arrive?" after a name is picked. A member's
answer is written at once as the guest's `stayStartDate`. A viewer's answer
cannot be, so it waits in `localStorage['kikouchou-pending-arrival:<tripId>']`
(`lib/sharing/pending-arrival`). `usePendingArrival`, in `Layout`, writes it
once the trip has no `viewerToken` and sync says `synced`. Do not write it
earlier, for example inside `upgradeViewerTrip`: the server's projection then
puts the document's value back over it.

### A reminder is sent once, and says nothing a stranger could use

Trip reminders go out from `server/share-preview` (`push_sender.rs`) to the
subscriptions in `push_subscriptions`. Three rules hold the feature together:

- **`reminder_log` is the truth about what was sent.** A reminder is keyed
  (subscription, kind, subject); the tick records it as due before reporting
  it, and a send stamps `sent_at` before anything else happens. A webhook
  retry, a second tick, a replayed event all find the row and stop.
- **The text is computed from the live document at send time**, never from the
  event that triggered the send. A ride moved or deleted after the tick is
  `not_due`, not a push about where it used to be.
- **No guest name, no endpoint, no key leaves the module.** A reminder names a
  place and a duration. The endpoint is a capability to send to that phone: it
  is never returned to a client and never put in an event.

The client half (`lib/notifications/push.ts`) asks for permission from a click
and from nowhere else, and the reminder card renders only where a push can
arrive; an iPhone's Safari tab gets the install nudge instead (`Layout`).
The ride notices (`leave`) reach the OS through `notifyRide`, which
the rides board on the Cars page (`RideBoard`, in `TransportListPage.tsx`)
hands to `DriverAlert`'s `onAnnounce`; the banner awaits
that seam before it watermarks the ride, because `notifyRide` reads the same
`rideNotices` row to decide whether it has already spoken.

**A click is reported as `notification_opened`, with the kind that was clicked**
— `trip_start`, `own_arrival`, `pickup` from the server, `leave` or `moved` from
a ride notice, `status` for an in-app confirmation. The service worker cannot
capture it (posthog-js is in the page), so the kind travels to a document as a
`from_notification` query parameter when a page has to load anyway, and as a
`postMessage` when the page is already on screen; `lib/notifications/opened.ts`
turns either into the one event and strips the parameter back off the URL. A new
kind of notification must put a `kind` on the notification's `data`, or its
clicks all count as `unknown`.

**Every change that involves a guest tells that guest, at once.** Anything
added or changed that names a guest notifies their devices, not on the sweep:
their own stay, a room night, a journey, a ride (its driver and every
passenger), a car, an activity they are in or run, a meal they cook, a
shopping item they buy, a money line they are on, an invitation. Three kinds
carry it: `activity_invite`, `money_line`, and `trip_change` for everything
else (the request names the collection). The device that made the change asks
`POST /push/notify` (`lib/notifications/trip-notify.ts` to `notify.rs`) with
the member's access token, and the server reads who to tell from the live
document. A new field naming a guest, or a new collection holding one, joins
this: add it to `named_guests` in `notify.rs` (and `Collection`, with words
in `change_title` and no guest name in them), and make its write path follow
the rules below. Three things keep it right:

- **Every write path records who made the change and asks once it is
  written.** Repositories spread `authorPatch(tripId, 'create' | 'update')`
  into the row (`updatedBy`) and call `announceGuestChange(tripId, collection,
  id)` after the write (`lib/notifications/guest-change.ts`); invitations
  record `invitedBy`, money lines `updatedBy` from the page. The server never
  tells that guest. A write path that skips the stamp notifies the author
  about their own change; one that skips the ask tells nobody. Deletions are
  not told: the row, and who it named, is gone when the server reads it.
- **Who this device is comes from the layout** (`ChangeAuthorBinding`, from
  `useTripIdentity`): repositories cannot read React state.
- **The ask is queued, and sent once the change is on the server**
  (`TripNotificationFlush`, under the sync provider). Sent straight from the
  click, it reached the server before the change did and found nothing. Each
  version of a row is told once: the log subject carries a digest of what the
  row says, so a save that changed nothing is not told again.

### A feature flag is a three-state answer, and it can be forced locally

`useFeatureFlag(key)` returns `undefined` while PostHog is asked, then `true`
or `false`; without an analytics client it is `false` at once. A screen that
swaps experiences on a flag waits on `undefined` rather than flashing the
control arm. `localStorage['kikouchou-flag:<key>']` = `on` | `off` forces an
arm without a PostHog project, which is how the e2e specs reach a flagged
experience on servers that carry no key. There are four flags.
`ent-trip-templates` offers the publish control on a trip's settings screen to
the static "enterprise customers" cohort. `meal-planner` shows the meal planner
(see below). A screen behind a flag keeps one code path for the writes, so the
arms differ in what they show and not in what they save.

`onboarding-planning-view` is an experiment, so its flag is multivariate
(`control`, `planning`, `wizard`, `assistant`), and `isFeatureEnabled` answers
`true` in every arm. Read
it with `useFeatureFlagVariant(key)`, which returns the variant key, `false`
for a person in no arm, or `undefined` while PostHog is asked. The override
`off` forces `control`, and any other value forces the variant of that name
(`planning`, `wizard`, `assistant`); `on` forces `test`, which this flag does
not have. Reading the variant is what
sends `$feature_flag_called`, the exposure the experiment counts, so
`EntryRedirect` (the `/` route) reads it only for a device whose one trip is
the sample; anyone else goes to `/trips` without being counted. The planning
arm opens `/trips/<sample>/calendar` with router state `{ via: 'entry' }`, so
`sample_trip_viewed` tells that view from a click. The wizard arm opens
`/trips/new`, which on such a device is the first-trip wizard; its cancel
goes to `/trips`. The assistant arm opens `/assistant` with router state
`{ via: 'entry' }`, which makes the page offer the account model to a visitor
with no stored model, with starter questions: two that create a trip and two
about the sample. Signed out, a starter asks for an account first. The wizard
and assistant arms were added on 2026-10-29, and the arms split 25/25/25/25.
The planning arm was keyed `test` until the same day. The primary metric is
`trip_created` after exposure. Started on 2026-10-29, after a review of the
funnel: of 1201 new app visitors in 28 days, 497 opened the first-trip wizard,
9 opened the sample and 9 created a trip.

`onboarding-small-pet` is the third, an experiment read the same way. Its
test arm draws the pet at 40px instead of 60px (`SMALL_PET_SIZE`), and fades
it out while a text field has focus or a drag runs (`features/pet/lib/pet-busy`
reads both from the DOM: a focused text input, dnd-kit's `aria-pressed` on the
dragged node, Leaflet's `leaflet-dragging` on `<body>`). `PetMount` reads the
variant only while the pet is on, and draws nothing until it is known, so the
big pet never flashes first. The primary metric is the wizard's completion,
`trip_created` after `trip_wizard_started`. It comes from the activation
benchmark of 2026-10-29, where the pet was seen in the way of the first-trip
wizard's first question, which 379 of 389 visitors never answered.

The first-trip wizard was the other flag (`first-trip-wizard`). It went to 100%
and its flag is gone from the code. Since 2026-11-27 it is the only way to
create a trip: `/trips/new` shows `TripCreateWizard` for the first trip and
every later one, and the one-page create form is gone. `TripForm` is the trip
settings form and has no create mode. The wizard writes through
`createTripWithDetails`, and hides the sidebar and the bottom bar through
`useHideNavigation`, so the one question has the screen. An e2e spec that
only needs a trip uses `e2e/support/trip-create.ts`.

**The invitation is part of the creation.** The wizard asks the name,
creates the trip, and ends on its invite link (`ShareLinkPanel`, the same body
as `ShareDialog`). The dates, the place, the guests and the rooms are not
questions: the group fills them in once it has the link, and the calendar's
setup checklist asks for the dates (see "A trip may have no dates"). A signed-out visitor
signs in on that screen. Google and a magic link leave the page and return to
`/`. So the wizard first writes the trip id to `kikouchou-pending-invite`.
`PendingInviteDialog` in `App` reads that key once on load, for 30 minutes at
most, and opens the share dialog for the trip when the session is back.

`ent-trip-templates` gates the **publishing** side only, and deliberately. A
template link handed out is followed by a customer of that enterprise, who is
not in the cohort and never will be, so `/template/:token` is open to everyone.
Note also that the hook settles once and stops listening: an enterprise account
that signs in after the page loaded sees the control on the next reload. That
was accepted on 2026-09-14 rather than fixed.

The card itself is shown to everybody, and the flag picks which arm it renders.
On, the publish controls work. Off, or still undecided, the same card carries a
disabled publish button, the reason it is disabled, and a second button that
opens `UpgradeOfferDialog`, the paid-tier offer, reporting
`upgrade_prompt_opened` and `upgrade_intent_declared` at placement `settings`. A feature nobody
outside the cohort can see is a feature nobody outside the cohort can ask for,
and asking is what this measures. Undecided reads as off, so a publish button
never goes live and then dead under somebody's cursor.

### The meal planner hides behind its flag, and syncs without it

`/trips/:tripId/meals` holds a lunch and a dinner for every trip day, and the
trip's shopping list. `meal-planner` decides what a device shows: the page,
its navigation item (`hiddenNavPages`), the diet fields of the guest form, and
the five meal actions of the assistant (`offeredActionSchemas`; the executor
refuses them too, because a model can still write one). Off and undecided read the same.

The flag never decides what is stored or synced. `meals` and `shoppingItems`
are published to the document by every device, flag on or off: a device that
held a collection back would let the projection read its absence as a
deletion. The guest form leaves the diet keys out of its submit while the flag
is off, so saving a guest there never clears a diet another member typed.

A meal does not store how many people eat it. `buildMealAttendance` reads the
guests on site at 12:30 or 19:30 (`isGuestAtMeal`): the day rule, narrowed by
the guest's own transports that day. The meal stores only the correction typed
on top (`headcountAdjustment`).

### One install prompt, and the page an iPhone installs from

`useInstallPrompt` captures the browser's one `beforeinstallprompt` and reports
`appinstalled` to PostHog. It has one caller: `InstallPromptProvider` in
`App`. Everything that offers the install — the banner, the nudge on a shared
trip's calendar — reads `useInstallPromptState()`. A second `useInstallPrompt`
would hold a second copy of the deferred prompt and count one install twice.

**No prompt, no offer.** `beforeinstallprompt` is Chromium's alone, so on an
iPhone and in Firefox `canInstall` never turns true. Both the banner and the
nudge render nothing there. The app used to answer that case with the browser's
own menu steps — "Tap the Share button, then Add to Home Screen" — and a "Got
it" button; that is homework rather than an offer, and a card that cannot
install anything is one more thing to dismiss. Do not bring it back: an install
offer is a button that installs, or it is absent.

An installed iPhone app has storage separate from Safari's, so it must open on
a page that can fetch the trip again with nothing stored. The build emits
`manifest-here.webmanifest`, the manifest without `start_url`, and the two
pages a phone is sent to install from (`/join/:token`, `/t/:remoteTripId`)
swap the document's manifest link to it through `useHereManifest()` while they
are on screen. A page that installs itself must keep `id` and must not go on
to the calendar while `installIntent` is set, or the Home Screen app opens on
the wrong page. `installIntent` is also true *inside* the installed app when
its start URL carried `?install=1`; guard with `!isInstalled`.

### A photo is an id in the document and bytes in Storage

A trip and each room carry one optional `photoId`. Only the id travels in the
Yjs document. The bytes go to the private `trip-photos` bucket and to the
device's `photos` table (`lib/photos`, migration `20261029090000_trip_photos`).
A photo in the document would be replayed by every member on every start.

- **The cache key is `[tripId+photoId]`, with the local trip id.** A photo id
  from the document is remote input, so it is never a key on its own, and
  `toPhotoId` drops anything not shaped like an id before it reaches a path.
- **An object is written once and never changed or deleted by a client.** A
  replaced photo is a new id. Replaced photos and the photos of a deleted trip
  stay in the bucket as orphans that nobody can read.
- **Members only.** `trips/<remoteTripId>/` is readable and writable by the
  trip's members. A viewer with an invite link and no account sees no photo.
  A photo added to a local-only trip waits as `pending` until the trip is
  uploaded; `PhotoUploadSync` sends it.
- **A template carries copies.** `templates/<template_token>/` holds the
  photos a published payload names, read with the link through
  `private.is_published_template_photo` (the one `private` function `anon`
  may execute). Unpublishing hides them with the rest of the template.
- **Every photo is resized before it is stored** (`preparePhoto`: 1600 px,
  WebP or JPEG, under the bucket's 2 MiB cap), which also drops the EXIF GPS.
- **The sample trip's photos are six public-domain pictures**, one for the
  trip and one for each room (`utils/sample-photos/`, listed with their
  sources in `CREDITS.md`). They are build assets, not part of the script.
  The seed writes the sample with no photo, so the first paint never waits
  for a download. `main.tsx` then calls `attachSamplePhotos()`, which fetches
  the pictures and puts each on its row, found by `SAMPLE_ROOM_PHOTOS` and
  the room's `order`. A picture that did not load is left out, and a photo
  the user chose in the meantime stays. Keep every one CC0 or public domain. The sample
  is never uploaded, but a room copied out of it into a shared trip takes its
  photo along, and that photo goes to the bucket. A device seeded before
  2026-11 holds SVG drawings instead, which the upload sweep still skips.
- **The assistant reads that a photo exists and cannot set one.** No action
  carries an image.

### Achievements belong to the person, and an unlock is permanent

Nine families of five stages, and eight specials
(`lib/achievements/definitions.ts`). A family is one lifetime counter read
against its stages: trips created, guests added, activities joined, journeys
added, passengers driven, guest nights given a bed, money lines, questions to
the assistant, days the app opened. Reaching a stage's target unlocks it and
shows the next. The specials are three milestones and five hidden ones. The
settings page lists them in a card folded by default (`features/achievements`):
one tile per family with a ring, and the specials below.

- **Unlocked on the device, at once.** The `record…` functions in
  `lib/achievements/store.ts` are called from the repositories' create paths
  and never awaited: a failure costs a badge, never the save. The sync
  projection and the QR import write Dexie directly, so a member's change
  arriving over sync counts nothing on this device. They write
  `db.achievements`, `db.achievementCounters` and `db.achievementMarks`, three
  tables with no `tripId`, so they stay out of `deleteTrip`'s cascade and the
  sample trip.
- **A trip counts when a person creates it**: `createTripWithDetails` (the
  form, the wizard, templates) and the assistant's `createTrip`. Not the
  repository's `createTrip`, which also writes changeset imports.
- **"You" is the open trip's guest.** Activities joined and passengers driven
  ask `changeAuthor(tripId)`, the identity `ChangeAuthorBinding` publishes.
  Unknown, nothing is counted. Each of those is counted once
  (`achievementMarks`), so leaving an activity and joining again is one.
- **People, not rows**, as everywhere: a couple driven counts two
  passengers, and a couple for three nights is six guest nights.
- **A backfill is a floor, and silent.** On start, `backfillFromDevice`
  raises the trips, guests, journeys, guest nights and money lines to what
  the local-only trips hold, with no toast: it runs on a page load where the
  person did nothing, and its toast on the e2e specs' seeded trips covered the
  FAB and the install banner.
- **The account keeps a copy** in `public.achievements`: insert only, one row
  per (account, key), no UPDATE and no DELETE grant. `AchievementSync` pulls
  the account's rows silently, raises each family's counter to its highest
  stage held, and uploads the device's with `ignoreDuplicates`. A key a build
  does not know is ignored everywhere, so a key is never renamed: the first
  stages of the guests and assistant families are still `first_guest` and
  `first_question`.
- **The percentages are aggregate and nothing else.** `achievement_stats()`
  answers a whole percent per key over the accounts that are not anonymous,
  never a count: with a handful of accounts, a count says who did what. It is
  the first function that reads across accounts; keep it that narrow.
- **One message per burst.** Unlocks within 400 ms share one
  `notify.reward` toast, an in-page toast on every target, never an OS
  notification.
- **A held message waits in storage.** The wizard (on `/trips/new` and on a
  template link) holds the toast (`reward-hold`) because its sign-in screen
  is under it. Google and a magic link leave the page from there, so the held
  keys go to `localStorage['kikouchou-held-rewards']` for 30 minutes, and
  `AchievementSync` shows them on the next load.

### A global entity syncs per account, not through the trip document

The Yjs document is per trip, so nothing that outlives a trip can travel in it.
`lib/sync/guest-groups.ts` is the other shape: a plain server table, upserted on
`(owner_id, local_id)`, reconciled last-write-wins on a client-authored
`updated_at`. Two rules make it safe, and both are load-bearing rather than
defensive:

- **A pull prunes only a row this device uploaded.** A local group with no
  `remoteGroupId` is not evidence that anything was deleted — the server has
  never been told about it — so an empty server answer deletes nothing. Same
  reasoning as `replaceDocCollection`'s `allowDeletions`, one table further out.
- **Rows coming back are remote input.** They arrive from Postgres but were
  *written* by another device, so every field is bounded on the way in and an
  invalid member is dropped on its own rather than taking its group with it.
- **A deletion is carried, never inferred.** The push is an upsert of what
  Dexie holds and the pull restores any server row Dexie lacks, so a deleted
  group came straight back. `rememberGuestGroupDeletion` records the local id
  in `localStorage['kikouchou-guest-group-deletions']`, and `syncGuestGroups`
  deletes those rows on the server before it pulls.

The archived flag of a trip has the same shape, and the same reason. Archiving
is personal: the account's phone and laptop agree, and the other members keep
the trip in their active list. So `Trip.archived` travels in
`public.trip_archives`, one private row per (account, trip).
`lib/sync/trip-archives` reconciles it last-write-wins on the device-local
`archivedUpdatedAt`, and `TripArchiveSync` runs it. It used to ride in the
document's `meta`, which hid the trip for the whole group and moved only for
the open trip. The projection now ignores that key and carries the local flag
across `put`. `setTripArchived` does not touch `updatedAt`, because
`updatedAt` is shared.

### A projection writes what changed, not everything it read

`replaceTripScopedRows` bulk-put unconditionally, so one guest's name arriving
over sync rewrote every row of all nine trip tables. The cost is not the
IndexedDB write: every `useLiveQuery` watching those tables fires, so each
context republishes its array and the whole page re-renders — on every update
from every member. It diffs with `isDeepEqual`, the same comparison the document
half of the bridge uses, so the two agree about what "unchanged" means.

### Reuse the helper; do not fork it

Before writing a date formatter, a lane packer, a locale lookup or a storage-key
reader, grep for it. `getDateLocale` reached **12** copies, `withSuspense` 9,
guest-identity parsing 6. A fix in one copy never reaches the others.

### Routing: a parent with its own `element` must render `<Outlet />`

Child routes of a parent that supplies `element` never mount unless that element
renders an `Outlet`. This silently disabled the entire guest onboarding wizard —
and its own tests passed, because each step was mounted on a *flat* route.
Test nested routes through the real parent.

### i18n: a key that does not exist still renders

`t('a.missing.key', 'Fallback')` shows the English fallback in every locale, and
neither `tsc`, ESLint, nor the tests catch it — the test harness mocks i18next to
echo keys back. When you add a `t()` call, add the key to **both**
`en` and `fr`. Screen-reader-only text is user-facing text.

**Both locale bundles are static imports, and an attempt to make them lazy was
reverted.** They are 200 KB of JSON that loads before the first render — 94 KB
of English and 106 KB of French — so every visitor downloads a language they
never read, and splitting them measured at 52 KB off the gzipped entry script.
`manualChunks` in `vite.config.ts` puts each one in its own chunk
(`locale-en`, `locale-fr`). They still load at start-up, but a deploy that
changes code and no copy no longer invalidates them.
It was still reverted, and the reason is worth keeping: a dynamic
`import('@/locales/<lng>/translation.json')` makes the Vite **dev** server
reload the page when it first executes, which lands in the middle of whichever
Playwright test is running and kills it with
`page.evaluate: Resulting promise was garbage collected`. Measured over full
suite runs: 0 such errors on main, 11 and 13 on two runs of the split, with a
different set of 14-15 tests failing each time. `import.meta.glob`, which is
statically analysed, did not stop it.

So the prize is real and so is the cost. Anyone trying again needs to make the
dev server stop reloading *first*, and prove it by running `bun run test:e2e`
twice and counting `garbage collected` — a green single run means nothing here.

### A third-party z-index only stays put inside a stacking context

Leaflet numbers its own layers 200 to 1000 and gives `.leaflet-container`
nothing that makes it a stacking context, so those numbers were resolved against
the page root — where the app's scale tops out at 50. Every map therefore
painted over every dialog: opening the share dialog on `/trips` left the trip
cards' map previews on top of it. The fix is `isolation: isolate` on the
container (`src/index.css`), not renumbering anything. Any vendor CSS that ships
its own z-index scale needs the same containment, and `z-50` in the app is not
a number to raise in answer.

### A fixed overlay eats every tap underneath it

Three separate bugs, all the same shape. `OfflineIndicator` is `inset-x-0` and
paints only a centred pill, so it swallowed clicks along a full-width strip and
"New trip" could not be clicked at all while offline — fixed with
`pointer-events-none`, which is right for anything purely informational. Toasts
are not: a toast has a close button, so it has to be *positioned* clear
instead. At `bottom-center` with no offset it covered the mobile navigation bar
and ate every tap on Calendar, Rooms, Guests and Transport; offset to 80px it
covered the FAB.

A phone screen has three things anchored to its bottom edge — the nav bar
(`h-16`), the FAB (`bottom-20 size-14`, so 80px to 136px) and toasts. Anything
new down there has to clear all of them, and the check is a hit test at the
element's own centre rather than a look at the screenshot.

Positioning was only half the answer. Confirmations arrive in bursts — three
room creations, one per imported guest — and three cards clear of the FAB are
still three cards over the content. They now leave the page for the operating
system (`src/lib/notifications/notify.ts`), and only errors and warnings are
left on that bottom edge.

### A confirmation the OS owns can be refused, and it says nothing to a screen reader

Two things follow from moving confirmations out of the document, and both are
silent failures.

Permission. `Notification` is missing in some browsers, denied by choice, and
on iOS granted only to an *installed* PWA. So a confirmation is best-effort:
`showOsNotification` reports whether it landed, and nobody treats a `false` as
an error. Anything the user must actually read — a failed save, guests dropped
from a group — therefore stays an in-page toast, where no permission can
swallow it. Do not "simplify" an error onto the OS route.

Announcement. An OS notification is outside the document, so a screen reader
never sees it; the toast it replaced carried its own `role="status"`.
`StatusAnnouncer` in `src/App.tsx` is the live region that took that job over,
and `notify` announces *before* it tries to deliver, so a denied permission
costs the visible confirmation and not the spoken one. A live region only
speaks text that changed, which is why the region blanks itself for a frame
first — two rooms created in a row send the same string twice.

### Quality gates must actually run

A gate that silently passes is worse than no gate. Two did:
`tsc --noEmit` (checks nothing — see Commands) and the Playwright suite, whose
webServer inherited CI's `GITHUB_ACTIONS=true` and so served the app under a
different `base` than every `page.goto('/…')` assumed, 404-ing all 108 of them.
If you touch `vite.config.ts`'s `base`, `playwright.config.ts`'s `webServer`, or
a `validate`/CI script, prove the gate still fails on a deliberate error.

A fifth, and the widest: **the deploy did not wait for any of them.**
`deploy.yml` ran `on: push` to main, and there is no cross-workflow `needs:`, so
a merge that broke the build shipped to production while the CI run that would
have said so was still going. It triggers on CI's completion now and refuses
anything but `success` — a `workflow_run` fires on failure too — and it checks
out `workflow_run.head_sha` rather than `github.sha`, which on that event is the
branch head at trigger time rather than the commit that was tested. It also
refuses a run whose event is not a `push` to this repository: the trigger's
`branches` filter matches the *head* branch of the finished run, so a green
pull request from a fork branch named `main` matched it, and would have been
built with the job's secrets and published.

A sixth, cheaper to miss than any of them: `POSTHOG_URL_PATTERN` in
`e2e/support/external-services.ts` matched `posthog.com` and `posthog.io`. A
configured build sends every event to `events.kikouchou.app`, the proxy
`VITE_POSTHOG_HOST` names, so the privacy assertion held whether or not the app
was reporting. **A gate whose pattern does not match production traffic is not a
gate.**

The E2E job was the third: `timeout-minutes: 30` killed it on every run since
the workflow was written, so the suite had never finished in CI and the
`production` and `sync` projects had never run there at all. A job that always
dies at its limit reads as a failure and hides whatever the tests were saying.

The coverage thresholds were the fourth, and the cheapest to miss: they were
declared in `vitest.config.ts`, argued for in a comment, and passed to nothing.
`test:run` is a bare `vitest run`, and `test:coverage` was invoked by no script
and no workflow, so no run had ever compared the declared numbers to the real
ones. When one finally did, branches was at 75.35% against a declared 79% — the
gate had been failing all along, invisibly. The tell was sitting in the log the
whole time: the next CI step uploads `coverage/`, a directory `test:run` never
writes, so every run warned "No files were found with the provided path" and
shipped an empty artifact. **An artifact-upload warning is evidence that the
step before it did not do what its name says.**

#### `page.waitForFunction` does not await an async predicate

A pending Promise is truthy, so `waitForFunction(async () => …)` returns on its
first poll having asserted nothing — measured at 17 ms for a predicate that
resolves `false` forever. Three waits here were written that way: two guarding
service-worker activation, one the offline precache. Use
`expect.poll(() => page.evaluate(…))`, which runs in Node and does await it.

#### An instant read races every lazy route

Every route is a lazy chunk, so `waitForLoadState('load')` fires while `main`
still holds the "Loading..." fallback. `.count()`, `.isVisible()`,
`page.content()` and `page.evaluate` taken there see an empty page and report
the feature missing rather than waiting for it. Prefer a retrying
`expect(locator)`; `e2e/support/routes.ts`'s `waitForRoute` covers the rest.

#### Assertions that cannot fail, and fixtures that rot

`expect(typeof value).toBe('boolean')` and
`expect(hasContent).toBe(true)` over an `||` of loose substring checks both held
whether or not the feature was on the page — one of them "passed" against a page
correctly showing "No locations on the map yet". And dates pinned to a literal
month go stale: once March 2026 passed, the transport list folded every fixture
transport into its collapsed "Past transports" accordion and the assertions
hunted for rows that were rendered but hidden. Derive fixture dates from today.

---

## Supabase — RLS is the only thing protecting the data

The app ships no server. The publishable key is embedded in the client bundle by
design, so **Row-Level Security is the entire security boundary** — anyone can
call the REST API with that key.

- **Every table gets RLS enabled in the migration that creates it.** Not a
  follow-up migration. A table without it is world-writable to anyone who reads
  the bundle.
- **Grants are revoke-first, and that means naming the roles.** Supabase's
  default `grant all` means an additive `grant select, insert` leaves `delete`
  and `truncate` in place. Two pgTAP tests expecting `42501` got no exception at
  all before this was fixed: `revoke all on <table> from anon, authenticated;`
  then grant what is wanted.
  **`from public` is not enough, and this is the trap that caught four
  functions.** Postgres grants EXECUTE to PUBLIC, *and* this project's default
  privileges grant it to `anon`, `authenticated` and `service_role` besides, so
  `revoke all on function f from public` leaves all three role grants exactly
  where they were. `store_push_subscription` — the internal writer both
  `subscribe_*_reminders` call *after* authorising the caller, and which
  therefore carries no check of its own — was reachable over
  `/rest/v1/rpc/` by anyone holding the publishable key, who could subscribe any
  endpoint to any trip's reminders. Always
  `revoke all on function f(args) from public, anon, authenticated;` then grant
  what is wanted. The same applies to a **sequence**: the one behind
  `trip_doc_updates` kept its default grant, so a client held `setval()` on the
  counter every sync cursor is compared against.
  `supabase/tests/function_exposure_test.sql` asserts the whole catalogue in one
  statement rather than a list of names, so a function added tomorrow is covered
  by a test written today — the old per-name form passed green for a year while
  four functions were open.
- **A client updates the columns it is granted, and nothing else.** The
  UPDATE grant on `trip_members` covered every column while the policy pinned
  `user_id` alone, which reads as "any account can PATCH its own roster row's
  `trip_id` onto any trip whose uuid it knows". Measured, it could not:
  Postgres checks the updated row against the SELECT policy as well, and
  "members read the roster" admits only a trip the caller is already on. That
  is a rule of the engine applied to a policy written for reading, and
  nothing in the schema said so. The grant is now `update (person_id)`
  (`20261022090000`); column grants are checked before any policy. When a
  table gets an UPDATE grant, name the columns. `function_exposure_test.sql`
  pins the function catalogue for `authenticated` as well as `anon`, since the
  project's default privileges leave EXECUTE to both.
- **A privileged write users must be able to make goes in a `security definer`
  function, never a policy.** `redeem_invite` writes `trip_members`, which has no
  INSERT policy — joining requires a token, and that *is* the security property.
  `publish_trip_snapshot` deletes from the append-only log, which clients hold no
  DELETE on. Each function checks `auth.uid()` and membership as its first act,
  because definer rights bypass the policies that would otherwise say no.
- **`anon` holds EXECUTE on four functions and no privilege on any table.**
  `read_shared_trip` is the read-only door an invite link opens with no
  account: the token is the authorisation, checked the way `redeem_invite`
  checks it (revoked, expired, spent) with the same `hint` contract, and the
  call consumes no use and writes nothing. That makes an invite token a bearer
  *read* credential — decided on 2026-09-10, see
  `plans/2026-09-10-invite-first-and-reminders-v1.md` — so a link forwarded
  outside the group reads guest names, stay dates and pickup places.
  `subscribe_trip_reminders` applies the same token checks and stores a push
  subscription for that trip; `unsubscribe_reminders` removes one by its
  endpoint, which only its holder knows. Do not add another `anon` grant
  without deciding to; `supabase/tests/read_shared_trip_test.sql`,
  `supabase/tests/trip_reminders_test.sql` and
  `supabase/tests/trip_templates_test.sql` assert every table is still closed
  to it.
  `read_trip_template` is the fourth, added on 2026-09-14 for enterprise trip
  templates, and it is the narrowest of them: it answers with five published
  fields of one trip — description, place, coordinates, currency, rooms — and
  never the document, so the guests of the publisher's own trip cannot reach a
  template link. That is the whole reason `trip_templates` exists as a separate
  row rather than the read going through `read_shared_trip`. See
  `plans/2026-09-14-enterprise-trip-templates-v1.md`.
- **Removing a member withdraws the links too.** `remove_trip_member` is the
  organiser's alone, and does three things in one call: it deletes the roster
  row, revokes every live invite of the trip, and deletes the account's push
  subscriptions for it. Without the second, `redeem_invite` lets the removed
  person back in with the link they joined through; without the third,
  `live_push_subscriptions` keeps sending them reminders. The share dialog
  then mints a fresh link (`TripMembersPanel`, `ShareLinkPanel`'s
  `refreshKey`). The removed device keeps the copy it already had.
- **`RETURNING` is subject to the SELECT policy.** `.insert().select().single()`
  compiles to `INSERT … RETURNING`, so a row you may create but not read fails
  the insert. This broke trip creation: the owner's roster row comes from an
  AFTER INSERT trigger, so the SELECT policy had to admit the owner directly.
- **A missing error is not a success.** An UPDATE matching no row succeeds with
  zero rows and no error. Ask for the affected rows and check them —
  `claimParticipant` reported a claim it had not made, leaving a participant
  looking unclaimed to the next person who joined.
- **Never paste the database password or the `service_role` key into a chat or a
  migration.** `supabase link` / `db push` are run by a human. Secrets that a
  migration needs live in Supabase Vault.
- **Never overwrite the client ID or secret of an auth provider.** The hosted
  project holds the only copy of every `[auth.external.*]` credential: nothing
  reads one back — `/auth/v1/settings` says a provider is enabled without
  revealing what it is set to — and no backup exists. Overwriting one takes that
  sign-in down for every user until someone fetches the value from the
  provider's own console. A human rotates these in the Supabase dashboard;
  no migration, script, config push, or agent in this repo may set them.
- **Push config with `bun run db:config-push`, never `supabase config push`.**
  The `env(...)` references under `[auth.external.*]` are resolved from the
  calling shell, and an unresolved one is pushed *verbatim* as the credential,
  overwriting the hosted project's copy — which is the only copy. A bare push on
  2026-09-04 wrote `env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)` into the
  Google client ID and took Google and Spotify sign-in down together;
  `/auth/v1/settings` still reported both enabled, so the app kept offering two
  buttons that returned `401 invalid_client`. The wrapper refuses that push and
  names what is missing. Verify a provider from the outside afterwards — the
  redirect carries the client ID, so nothing needs a browser:
  `curl -sS -o /dev/null -w '%{redirect_url}\n' "$VITE_SUPABASE_URL/auth/v1/authorize?provider=google"`
- **Types are generated, not written.** `bun run db:types` reads the *linked*
  project, so `src/lib/supabase/database.types.ts` describes what is deployed
  rather than what the migrations would produce; the difference is worth seeing.
  Consumers take `TypedSupabaseClient` from `lib/supabase/client`.

The advisor is a good detector and an unreliable prescriber. It flagged
`is_trip_member`'s EXECUTE grant; revoking it made every `select` from `trips`
fail with `permission denied for function is_trip_member`. Treat a finding as a
prompt to check something, not an instruction. `plans/` records the triage.

## PostHog — analytics that must never break the app

`lib/posthog` default-exports a client that is **`undefined`** whenever
`VITE_POSTHOG_KEY` / `VITE_POSTHOG_HOST` are absent — a fresh clone, a fork's CI,
every unit test.

- **Always `posthog?.capture(...)`.** Never assume the client exists.
- **That module must never throw.** `main.tsx` imports it at module scope, and so
  transitively does every component test, so a throw blanks the app and fails
  test collection rather than merely losing an event.
- **A visitor is a Person from their first pageview.** `person_profiles` is
  `'always'`. Under posthog-js's `'identified_only'` default — which this ran
  until it was changed deliberately — an anonymous event carries
  `$process_person_profile: false` and PostHog never folds it into the person a
  later `identify()` creates, so somebody who read a shared trip for a week and
  then signed up arrived with a history starting at the sign-up. Most of this
  app works signed out, so that was the majority of the story. The price, paid
  knowingly: a signed-out visitor is a person row, and every signed-out event is
  billed at PostHog's identified rate. Trip guests are still domain records
  rather than identities and are never passed to `identify()`; only a signed-in
  Supabase account is.
- **Send counts and enum values, not user content.** One capture breaks this
  deliberately — `assistant_prompt_sent` carries the prompt text, because what
  people ask is the only way to tell whether the assistant answers it. A prompt
  routinely names a trip's guests and where they are sleeping, and those people
  are not users of this app. `prompt_length` rides alongside so dropping `prompt`
  costs no other insight. Do not add a second exception without deciding to.
  Three had arrived by default rather than by decision, and each is now closed:
  `$ai_generation` shipped the assistant's whole prompt, which opens with the
  trip system prompt — every guest's name, phone, notes and money
  (`features/assistant/ai-telemetry.ts` keeps the user's own turns and replaces
  the rest with `[redacted: N chars]`); posthog-js **autocapture** sent a clicked
  guest's name as `$el_text`, and is off, since every interaction worth a number
  already has a named event; and `$current_url` carried invite and template
  tokens plus the fragment a share link keeps its encryption key in, which
  `before_send` now redacts to `/join/[redacted]`. A bearer token in an analytics
  property is a credential in a system nothing here can revoke.
- **Mock it to test a capture.** The real export is `undefined` in tests, so an
  assertion on `capture` passes vacuously without
  `vi.mock('@/lib/posthog', () => ({ default: { capture: … } }))`. Find the call
  by event name, not by position: `calls.at(-1)` broke the moment a second event
  started firing after the one under test.
- **Identity follows the Supabase session, and enriches rather than creates.**
  `AuthContext` calls
  `identify(user.id, { supabase_user_id, email, name, auth_provider }, { signed_up_at })`
  on sign-in and `reset()` on sign-out. The person already exists — see
  `person_profiles` above — so `identify()` merges the anonymous person into the
  account and adds what only the account knows. Both calls fire on the
  *transition* only: that handler also runs on every token refresh, and
  `reset()` mints a fresh anonymous id, so calling it on each cold load would
  give a signed-out visitor a new identity every time and inflate unique users.
  The sign-out `reset()` is what stops the next person on a shared browser
  inheriting the last one's identity — and, now that every visitor is a person,
  what makes the next one their own person rather than an extra session on the
  last one's. The properties are not decoration: identified with the id alone, a
  person is a bare UUID that nobody can line up against its `auth.users` row.
  `signed_up_at` goes in the third argument, posthog-js's `$set_once` bucket,
  because the account's creation date cannot change and is what separates the
  sign-in that was a registration from the thousandth one. Absent fields are
  omitted rather than sent blank — `identify()` merges, so a blank overwrites a
  good value.
- **Sign out through `resetAnalyticsIdentity()`, never `posthog.reset()`.**
  `reset()` calls `persistence.clear()` internally, which drops *every* persisted
  property — super properties included — so a bare `reset()` leaves the rest of
  that tab reporting no `app_version` and no `signed_in`, and every event after a
  sign-out falls out of the breakdowns the project is sliced by. The helper puts
  back what `lib/posthog` registered; whoever registered a super property
  elsewhere restores their own (`AuthContext` re-registers `signed_in`).
- **A dev server must never reach PostHog, and three separate things enforce
  that.** They exist because the project once held 20 people against 3 Supabase
  accounts: 19 were anonymous ids and every one of their events came from
  `localhost:3000`, `localhost:5173` or the e2e servers. Do not remove any of
  them for being redundant — the redundancy is the point, and `person_profiles:
  'always'` raised the stakes: a development load that reaches PostHog now adds
  a person, not merely an event.
  1. `lib/posthog` refuses to `init()` when `window.location.hostname` looks
     like a development host — loopback, but also the RFC 1918 and link-local
     ranges, `.local` and `.localhost`, because `vite --host` serves a phone on
     the LAN a `192.168.x.x` address and that is exactly when somebody is poking
     at the app by hand. Overridden only by `VITE_POSTHOG_ALLOW_LOCALHOST=true`,
     set deliberately for one session. This is the layer that does not have to be
     remembered by each new entry point.
  2. `internal_or_test_user_hostname: null`. `defaults: '2026-05-30'` otherwise
     sets it to `/^(localhost|127\.0\.0\.1)$/`, and a match calls
     `setInternalOrTestUser()` → `setPersonProperties()`, which is one of the
     library calls that **force `$process_person_profile = true`**. Under the
     old `identified_only` that override was the whole mechanism behind the 19.
     It survives `'always'` for a smaller reason: it still stamps a person as an
     internal user off a hostname, a property nothing here can unset in bulk.
  3. `playwright.config.ts` (all three `webServer` env blocks) and
     `vitest.config.ts` blank `VITE_POSTHOG_KEY`/`VITE_POSTHOG_HOST` next to the
     Supabase pair — Vite loads `.env.local` for those servers too — and
     `.dockerignore` keeps `.env*` out of the Docker build context, where
     `COPY . .` used to inline a developer's real key into the bundle nginx
     serves on :3000. `e2e/support/external-services` additionally routes every
     `posthog.com`/`posthog.io` request to a local stub, and
     `e2e/analytics-privacy.spec.ts` asserts a run makes zero of them.
- **Super properties carry the context**, so a call site does not have to
  remember it: `app_version` registered at init, `signed_in` on every auth
  change. Most of this app works signed out, so that flag is the difference
  between "nobody uses sharing" and "nobody signs in".
- **Event names are `noun_verb_past`** — `trip_joined`, `assistant_answer_failed`
  — and a failure carries a `reason`, because "the invite did not work" and "the
  invite was revoked" are the same dead end to the user and different problems to
  fix.
- **`account_registered` is the signup event, and it needs two guards, not
  one.** Supabase fires the same `SIGNED_IN` for a registration and for the
  thousandth login, so `AuthContext` compares `last_sign_in_at` to `created_at`
  — both server timestamps, so a wrong browser clock cannot break it, which is
  why it is not a comparison against `now`. That alone is not enough:
  `last_sign_in_at` only moves on a *new* sign-in, so for somebody who registers
  and stays signed in it sits a beat after `created_at` for the life of the
  session, and every cold load would report a fresh signup. A
  `kikouchou_registered_<user id>` key in localStorage is the second half. It
  shares the fate of the thing it describes — the Supabase session is in
  localStorage too, so clearing site data drops both, the next sign-in is real,
  and the timestamps then say "not a registration" on their own.
- **An activity event goes through `captureUsage()`, never `posthog?.capture`.**
  PostHog's project setting for active users and stickiness takes a *single*
  event name, and no domain event fits — `activity_saved` misses everybody who
  only edited rooms, `$pageview` counts anyone who merely landed. So
  `captureUsage(action, properties)` fires the domain event unchanged and
  `app_used` beside it, carrying `{ action }`. That is the event the PostHog
  setting points at. The nine actions that count are the `UsageAction` union in
  `lib/posthog`, and what is left out is listed there with the reason: sync and
  connectivity events are machine-driven, `*_failed` and `*_blocked` are
  attempts that went nowhere, `assistant_answer_received` would double-count its
  own prompt, `pwa_install_completed` happens once per device. Note `app_used`
  is deliberately not named after "activity" — in this app an *Activity* is an
  itinerary item, which is a different thing entirely.

## Meta Pixel — a second reporter, never a replacement

`lib/meta-pixel` loads Meta's `fbevents.js` when `VITE_META_PIXEL_ID` is set
and the host is not a development one, and exports two no-ops otherwise. It
exists so an ad campaign can be optimised against what a visitor does; PostHog
stays the analytics this product is understood through.

- **An event worth reporting is reported to both.** The PWA install is the
  first one: `useInstallPrompt` fires `pwa_install_completed` to PostHog and
  `AppInstalled` to the pixel from the same `appinstalled` handler, with the
  same two flags. Dropping either call leaves a question unanswerable rather
  than merely un-duplicated.
- **The install is a custom event, because Meta has no standard one for it.**
  `fbq` knows about app installs only through Meta's iOS and Android SDKs, and
  a web page cannot produce one. A custom event is still a first-class thing in
  Events Manager: it becomes a custom conversion and an ad set optimises
  against it.
- **Never paste Meta's snippet into `index.html`.** A `<script>` there runs on
  every load of every build, `bun run dev` and the Playwright servers included,
  and loopback traffic in an ad account is the accident that gave PostHog
  nineteen phantom people. The module reads the same `isDevelopmentHost()` the
  PostHog client does — `lib/analytics/development-host`, one copy, imported by
  both.
- **Counts, flags and enum values only.** Meta is an advertising network rather
  than an analytics tool this project controls, so the exception `lib/posthog`
  makes for `assistant_prompt_sent` has no counterpart here. No guest name, no
  trip name, no place.
- **The module must never throw**, for the same reason `lib/posthog` must not:
  `main.tsx` imports it at module scope, so a throw blanks the app instead of
  losing an ad event.

## Google tags — a container is not just another tag

`lib/google-tag` loads the two tags the landing page carries in its `<head>`:
the GTM container (`VITE_GTM_CONTAINER_ID`) and the Google Ads tag
(`VITE_GOOGLE_ADS_ID`), in that order, because Google asks for it and the two
share `dataLayer`. Same contract as `lib/meta-pixel`: guarded by
`isDevelopmentHost()`, off when the ids are absent, never throws.

- **The install is reported three times**, from one `appinstalled` handler:
  `pwa_install_completed` to PostHog, `AppInstalled` to Meta, and the
  conversion in `VITE_GOOGLE_ADS_INSTALL_CONVERSION` to Google Ads. Each
  answers a question the other two cannot.
- **The container runs code this repository never saw.** Whoever holds access
  to the GTM UI can inject a script into the app without a deploy, so that
  access is part of this app's security boundary — which is why the Ads tag is
  configured in code beside it rather than inside it, and why a leak onto a dev
  server matters more here than for the other two trackers.
- **A trip creation goes to the container, not to the Ads tag.**
  `TripCreateWizard`, the one creation screen (on `/trips/new` and behind a
  template link), calls `pushDataLayerEvent('trip_created', …)` beside
  PostHog's `trip_created`, with `via`, `guest_count` and `room_count`. It is a plain `{ event }` object,
  because a GTM Custom Event trigger does not match a `gtag()` push. The Google
  Ads conversion that reads it is configured in the GTM UI.
- **A conversion is a whole `send_to`**, `AW-…/<label>`, never an account and a
  label joined at the call site. A half-built identifier fails silently in an
  ad platform.
- **No value and no currency from the app.** Set them on the conversion action
  in Google Ads, where changing them does not need a deploy.

## Store apps: one build, three targets

The website, the iOS app and the Android app are one `src/`. The two apps are
Capacitor shells (`ios/`, `android/`, `capacitor.config.ts`) that load the same
Vite build from files inside the app, not from `app.kikouchou.app`. The plan and
the reasons are in `plans/2026-09-26-native-apps-v1.md`. The website stays, and
every native difference is a branch on `lib/platform`: the web branch keeps
what the website did before.

- **The page origin in an app is `capacitor://localhost` on iOS and
  `https://app.kikouchou.app` on Android** (`server.hostname`,
  `ANDROID_HOSTNAME` in `capacitor.config.ts`; an iOS sync sets
  `KIKOUCHOU_NATIVE_PLATFORM=ios` to keep its origin). Android moved from
  `https://localhost` because OpenStreetMap refuses tiles to a `localhost`
  Referer, so the app drew no map. That move emptied every Android install
  upgraded across it: IndexedDB and localStorage belong to the origin. It was
  decided knowingly; do not move the origin again without the same decision.
  The Android web view answers every request to `app.kikouchou.app` from the
  files inside the app, so anything read from the real website goes around it
  (the live update manifest uses `CapacitorHttp`). A link handed to another
  person goes through `resolveLinkOrigin()` / `getPublicAppOrigin()`, never
  `window.location.origin`. `isDevelopmentHost()` knows a store app is not a
  laptop, unless the build is a dev build.
- **Sign-in leaves the web view.** Google refuses OAuth in an embedded web view,
  so an app opens the provider in a browser sheet (`lib/native/oauth`) and gets
  the code back on `app.kikouchou://auth/callback`; a magic link returns to
  `/auth/native`, which the app claims as a universal link. The code exchange
  happens in one place, `AuthProvider`'s `onAuthCallback` subscription.
  Exchanging it anywhere else spends a single-use code twice. Wallets are
  not offered in the apps, and the iPhone app offers no passkey.
- **The hosted allow-list must hold the app's callback.** A `redirect_to`
  missing from it is not an error: Supabase sends the user to the Site URL,
  so the browser sheet loaded the website, never closed, and the app stayed
  signed out. `app.kikouchou://auth/callback` sat in `config.toml` and not in
  the hosted project until 2026-11-15. Read the hosted value back with the
  Management API (`GET /v1/projects/<ref>/config/auth`, `uri_allow_list`).
- **A sign-in email links to the app, not to supabase.co.** Android opens the
  store app only for the first URL a tap opens, and a redirect inside Chrome
  stays in Chrome. So the templates (`supabase/templates/`) link to
  `{{ .RedirectTo }}?token_hash=…&type=email`, and `lib/supabase/auth-callback`
  hands the hash to `verifyOtp`. A token hash needs no PKCE verifier, so the
  same link works in another browser or on another device. The client must
  ship before a template that sends it: a hosted template ahead of the
  deployed client sends links that nothing redeems.
- **A passkey in the Android app goes through Credential Manager, not the
  web view.** A passkey is bound to the rpId `app.kikouchou.app`. Chromium
  refused that rpId from the page origin `https://localhost`, also in the
  web view's app mode. The origin is now `https://app.kikouchou.app` (see
  above, for the maps), but the native path stays: it was built and
  verified, and an origin is no substitute for the app's signing key.
  `main.tsx` calls `installNativePasskeys()` (`lib/native/passkeys`) before
  the first render. It replaces `navigator.credentials` and sends each
  `publicKey` request to `PasskeyPlugin.java` as WebAuthn JSON. auth-js does
  the Supabase side unchanged. `assetlinks.json` gives the app the website's
  passkeys (`get_login_creds`). The signed answer carries the origin
  `android:apk-key-hash:<signing key>`. Each key in `ANDROID_CERT_SHA256`
  needs its entry in `webauthn_rp_origins` (`supabase/config.toml`), or the
  server refuses the passkeys of the APKs it signs. Below Android 14, only
  Google Play services can answer. The F-Droid build therefore registers
  the plugin from Android 14 on, and the page asks
  `hasNativePlugin('Passkeys')`.
- **A link opens the app.** `app-links.ts` lists the website paths the apps
  claim, `vite.config.ts` writes the `.well-known` files from it, and a unit
  test holds `AndroidManifest.xml` to the same list. The root is never claimed:
  a web sign-in returns there, and the app has no verifier for it. The share
  host claims every path (`server/share-preview/src/app_links.rs`), and
  `lib/native/deep-links` maps what arrives to a route.
- **Push has three transports.** A browser stores a Web Push subscription, the
  iPhone app an APNs token, the Android app an FCM token, all in
  `push_subscriptions` with `transport` saying which. A token is a capability
  exactly as an endpoint is: bounded on the way in, never returned to a client,
  never in an event.
- **The address book is the apps' alone.** Typing a guest's name lists the
  matching contacts, through `ContactSearch`, a read-only plugin that lives in
  this repository (`android/.../ContactSearchPlugin.java`,
  `ios/App/App/ContactSearchPlugin.swift`, registered in `MainActivity` and
  `AppViewController`). The web has no equivalent: the Contact Picker API
  never lets a page read a list, so the website's name field is plain text.
  The permission is asked for on the first letter typed, once per device
  (`kikouchou-contacts-asked`), and a refusal is never asked again. Android
  declares `READ_CONTACTS` and never `WRITE_CONTACTS`; the community contacts
  plugin needs both, which is why it is not used.
- **A plugin can be missing.** The F-Droid build leaves the push plugin, and
  with it Firebase, out. Ask `hasNativePlugin(name)`, never assume.
- **A web change reaches the apps without a store release; a native change
  does not.** Every website deploy publishes the apps' web build at
  `app.kikouchou.app/live/<fingerprint>.json`, signed with the
  `LIVE_UPDATE_PRIVATE_KEY` secret (`scripts/build-live-update.sh`), and
  `lib/native/live-update` stages it for the next launch. The fingerprint
  (`scripts/native-fingerprint.js`) covers what is committed under `android/`
  and `ios/`, `capacitor.config.ts`, and the `@capacitor/*` and `@capawesome/*`
  versions. Change any of those and the installed apps stop receiving bundles
  until a store release carries the new native layer: that is the point, since
  a bundle can only call the plugins the app shipped with. Three rules hold it
  together. `NativeShell` calls `startLiveUpdate()` after the first paint, which
  calls the plugin's `ready()`. A bundle that never gets there is rolled back
  after 15 seconds and blocked. A store update does not bring back the store
  build's bundle by itself, so a downloaded bundle on a version code that never
  recorded its own fingerprint resets for the next launch. And nothing reloads
  the page: Dexie keeps IndexedDB open across the plugin's `reload()`. The
  F-Droid build has no live updates, because f-droid.org builds every release
  from source.
- **Store images are rendered at the largest size each store accepts.**
  The sample trip, in English and French, at: iPhone 6.9" 1320 x 2868 and
  6.3" 1206 x 2622, iPad 13" 2064 x 2752 (`fastlane/screenshots/<locale>/`);
  the App Store product page header and search results asset 5244 x 2950
  (`fastlane/metadata/ios/<locale>/`); Android phone 2160 x 3840, Play's
  3840px limit (`fastlane/metadata/android/<locale>/images/phoneScreenshots/`).
  Play's feature graphic has one size, 1024 x 500. A store that adds a larger
  size gets the larger render, not a scaled copy.
- **No ad tracker in an app.** The Meta pixel and the Google tags return before
  loading in a store app: that would be cross-app tracking, which needs Apple's
  tracking prompt. PostHog runs, with a `platform` super property.
- **Confirmations are toasts in an app.** A web view has no `Notification`, and
  a system notification for "room saved" is noise in a phone's notification
  centre. `notify` shows a short toast and taps the haptic engine instead.
- **Files go to the share sheet.** `saveTextFile()` downloads on the web and
  opens the system share sheet in an app, where `<a download>` does nothing.
- **Icons come from the brand kit's mark.** `public/icons/icon.svg`,
  `icon-maskable.svg`, `favicon.svg` and `favicon.ico` are the kit's own
  files. `scripts/generate-app-icons.js` draws the rest from the same mark:
  the light, transparent and monochrome variants, the iOS appearances
  (default, dark, tinted) and the Android adaptive icon with its monochrome
  layer and night splash screens. Edit the drawing, never a PNG.
- **The assistant is the same on every target.** It needs an account and a
  connection, and nothing about the device.
- **An account can be deleted from the app** (`delete_my_account()`, both
  stores require it). A trip shared with other members goes to the earliest of
  them; a trip nobody else is on is deleted; the device keeps its trips as
  local ones.

The native projects are checked by `.github/workflows/native.yml`, which also
signs and publishes on a `v*` tag. The version the stores show is
`package.json`'s, so bump it for every release; the Android `versionCode` is
derived from it (`android/app/build.gradle`).

## Styling

- Tailwind CSS utility classes only — no inline styles, no CSS modules.
- **`cn()`** (`@/lib/utils`) for conditional/merged classes — wraps `clsx` + `tailwind-merge`.
- shadcn/ui components from `@/components/ui/*`; do not modify generated files directly.
- Theme tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, etc.) over raw colors.
- **Status colours go through `statusVariants`** (`@/components/ui/status.variants`), not
  raw palette shades. It encodes the four meanings `DESIGN_BOARD_BRIEF.md` §5 defines —
  green = arrival / success / online, orange = departure, amber = warning / offline
  reassurance / pickups / guest onboarding, red = destructive / errors — as
  `tone` × `emphasis` (`solid` · `soft` · `surface` · `outline` · `text`) over the
  semantic tokens in `src/index.css`. A single-property tint may name the token directly
  (`text-warning-on-surface`, `border-success-border`) — what must not come back is the
  palette shade. Needing a fifth spelling of amber means adding a variant there, not a
  `bg-amber-*` at the call site. Colour still never carries meaning alone: keep the
  `↓`/`↑` on arrival/departure and the text on a warning.

### The inline-style carve-out

"No inline styles" has exactly two exceptions, both because the value is only known at
runtime and therefore cannot be a utility class:

1. **A user-chosen colour** — `style={{ backgroundColor: person.color }}` and the guest
   swatches in `ColorPicker`. The palette lives in the database, not in the theme.
2. **Computed pixel geometry** — the timeline rows (`CalendarTimelineRow`,
   `RoomOccupancyTimeline`, `TripTimelineFrame`) and progress-bar
   widths, where a position is a percentage of measured content.

Anything else — a colour, a spacing, a radius you could have written down in advance —
is a utility class. Nearby, `bg-white`/`text-white` similarly survive only where the
literal is the requirement rather than a theme choice: a QR code's quiet zone, and text
laid over a user-chosen colour where neither `--foreground` nor `--background` applies.

### Do not bring back the stock AI-generated look

The app and the landing page (`kikouchou-LP`) follow the same rules. Do not add these
patterns, in English or in French.

1. Do not use Inter or a system default as the main typeface. Body text uses Instrument
   Sans (`font-sans`). Headings and component titles use Bricolage Grotesque
   (`font-display`). Both are self-hosted in `src/assets/fonts/` and declared at the
   top of `src/index.css`. Do not load fonts from a third-party server, because the app
   must show its fonts offline.
2. Do not put a rounded "New" or "Beta" pill above a heading. If something is news,
   put it in the heading.
3. Do not put a grid, dot or line pattern behind a page header.
4. Do not add a numbered "1, 2, 3" walkthrough. Show the task itself, or a checklist
   with icons, as `TripSetupChecklist` does.
5. Do not put three identical cards in a row. When you add a set of items, vary their
   size or their count.
6. Do not use the em dash (U+2014) in user-facing text: the locale files, the `t()`
   fallbacks, `index.html` and labels built in code. Use a comma, a colon or two
   sentences. To join two values in a label, use ` · `. For an empty value or a
   "nothing chosen" option, use a hyphen `-`. Do not use the en dash
   (U+2013) either.
7. Do not write slogans in threes, such as "Free, open source, offline". Say each fact
   once, as a plain sentence.

Before you finish a change to the copy, run this command. It must print nothing:

```bash
grep -n -e '—' -e '–' -e '\\u201[34]' src/locales/*/translation.json index.html
```

---

## Error Handling

- Async handlers: `try/catch/finally`; reset loading state in `finally`.
- Log with context: `console.error('Failed to save trip:', error)`.
- User feedback: `notify.success(t('…'))` / `notify.error(t('…'))` from
  `@/lib/notifications`. Never import `toast` from `sonner` at a call site —
  the facade is what decides where a message goes: a confirmation to an OS
  notification, an error or warning to an in-page toast. For anything written
  to the database, prefer `useOfflineAwareNotify`'s `notifySuccess`, which says
  "Saved on this device" when there is no connection.
- `ErrorBoundary` wraps every route in `router.tsx`.
- Validation: **Zod schemas** in `src/lib/validation/schemas.ts`; parse at form submit / DB write boundaries.

---

## Internationalization

- **All** user-facing strings via `t('section.key')` — never hardcode text.
- Translation files: `src/locales/{en,fr}/translation.json`.
- Nested keys: `common.save`, `trips.name`, `errors.saveFailed`.
- Provide fallback for new keys: `t('errors.new', 'Fallback')`.

---

## Type Safety — Branded Types

IDs and special strings are branded to prevent mixing:

```typescript
export type TripId  = Brand<'TripId'>;   // never pass a RoomId where TripId expected
export type ISODateString = Brand<'ISODateString'>;  // use toISODateString(date) to create
export type HexColor      = Brand<'HexColor'>;       // use toHexColor('#rrggbb') to create
```

Use `toISODateStringFromString()` / `toISODateString()` / `toHexColor()` from `@/lib/db/utils` — never cast directly in production code.

---

## Testing Conventions

**Unit tests** — `src/{path}/__tests__/{Name}.test.tsx`; import from `@/test/utils` (not RTL directly):

```typescript
import { render, screen, waitForDb, createTestTrip, isoDate } from '@/test/utils';
```

- `render()` wraps with `MemoryRouter + AppProviders`; pass `{ withProviders: false }` for isolation.
- IndexedDB is mocked via `fake-indexeddb/auto` (auto-imported in `src/test/setup.ts`).
- DB is cleared before each test; do not share state between tests.
- `waitForDb()` flushes async DB microtasks when needed.
- i18next is mocked — `t('key')` returns the key string.

**Coverage floor: 93%, gated in CI.** CI runs `bun run test:coverage`. The build
fails when statement coverage or line coverage drops under 93%. The number is
declared in two places on purpose. The `thresholds` block in `vitest.config.ts`
is the one you hit locally. A step in `.github/workflows/ci.yml` reads
`coverage/coverage-summary.json` and prints each figure, so a red build names
the metric that fell instead of hiding it in a table.

- The margin is thin. The suite measures 93.01% statements against a floor of
  93%, so a couple of uncovered statements is the whole slack. A feature that
  lands without tests turns CI red for the person who lands it.
- If the gate goes red, add the test. Do not lower the threshold. If a number
  must move, because the code cannot be reached under jsdom at all, write in
  the commit message what dropped and why.
- Branches (85.05%) and functions (92.07%) are printed but not gated. What is
  left cannot be reached under jsdom: the service worker registration, the lazy
  route chunks and the camera in `QRScanner.tsx`. Raise these two numbers after the reachable part is
  done, not before.
- `bun run test:coverage` is about 4x slower than `test:run`, so `validate`
  still uses `test:run`. Run the coverage command before you push a change that
  deletes tests or adds untested branches.

**Mutation testing: local, report only.** Coverage tells you that a test ran a
line. A mutation test tells you if a test fails when that line is wrong.
Stryker (`stryker.config.mjs`) makes one small change to the source at a time,
for example `<` to `<=`, and runs the tests that reach it. A mutant that no
test fails on is a "survivor": code that the suite runs but does not check.

- No CI job runs it, and `thresholds.break` is null. Set a break threshold
  after the first full run gives a real score.
- It mutates the same files as coverage, minus the generated `src/gen` and
  `database.types.ts`.
- Each run starts with one full pass of the related tests to record which test
  reaches which mutant. That pass took 2 minutes on 2026-10-15. After it,
  `src/lib/db/utils.ts` took 2 more minutes for 77 mutants. At that rate, all
  of `src/` takes many hours. Use `--mutate` on the files you changed.
- Results stay in `reports/mutation/stryker-incremental.json`. The next run
  tests only the mutants whose code or tests changed.
- Static mutants (code that runs only when a module loads) are skipped, because
  each one needs a new process and the whole suite. Add
  `--ignoreStatic false` with a narrow `--mutate` to test them.
- A `Timeout` counts as killed, so a limit that is too short hides survivors.
  With Stryker's default limit, the first full run reported 20,394 Timeouts.
  A re-test of 5 files at 60s turned 3,196 Timeouts into 1,721 Killed and
  1,470 Survived. The configuration therefore sets `timeoutMS: 60000` and
  `concurrency: 3`.
- A survivor whose covering tests did not run is not a real survivor. In
  `reports/mutation/mutation.json`, its `testsCompleted` is lower than the
  length of its `coveredBy`. This happens on a loaded machine. Run that file
  again before you write a test for it.
- An equivalent mutant is one that no input can make visible. "The tests never
  do X" is a missing test, not equivalence. Three kinds of mutant look
  equivalent but are not. An option passed to `t()` is hidden by the i18n mock,
  so test it with `renderWithRealI18n`. A React `key` mutant shows as a
  duplicate key warning on `console.error`. A production-only branch is
  reachable with `vi.stubEnv('DEV', false)`.
- Open `reports/mutation/index.html` to see each survivor in its source.

**E2E tests** — `e2e/{feature}.spec.ts`; use `@playwright/test`; `@axe-core/playwright` available for a11y checks.

- **When you build a feature, run only the relevant specs. CI runs the full
  suite.** Run the spec files that cover the screens and flows you changed,
  plus any spec you added or edited:
  `npx playwright test e2e/trip-lifecycle.spec.ts e2e/room-assignment.spec.ts`.
  Do not run `bun run test:e2e` or `bun run validate` locally, because both
  run every Playwright spec. For the local gate, run `tsc -b`, `bun run lint`,
  `bun run test:run` and the relevant specs. If you do not know which specs
  cover a change, grep `e2e/` for the route, the component or the visible text.
  The exception is a change that this file tells you to prove with a full run,
  for example the lazy locale bundles above.

- **A trip page's names are not unique in the document.** From `xl` up, the
  organiser's column sits beside the trip pages and repeats what they list: the
  rooms and their occupancy, the guests with no bed, the guests who are not
  level. `page.getByText('Attic')` then matches twice and fails on strict mode,
  which says nothing about the room. Name the page's own list instead —
  `e2e/support/page-regions.ts` holds `roomCards`, `guestCards` and
  `timelineRows` — and the assertion gets more precise as well as greener.
  Twenty-odd specs learned this at once.
- A link named loosely has the same problem: the column links to `/rooms` under
  "open the rooms page", so `getByRole('link', { name: /rooms/i })` finds three.
  Anchor the name: `/^(rooms|chambres)$/i`.

---

## Accessibility

- ARIA labels on all icon-only buttons: `aria-label={t('common.menu')}`.
- Decorative icons: `aria-hidden="true"`.
- Form fields: `htmlFor`/`id`, `aria-invalid`, `aria-describedby` linking error `<p role="alert">`.
- Keyboard nav: `focus-visible:ring-2 focus-visible:ring-ring` on all interactive elements.
- Skip link: `<a href="#main-content" className="sr-only focus:not-sr-only …">`.

---

## Directory Structure

```
src/
├── components/
│   ├── ui/          # shadcn/ui primitives (do not edit directly)
│   ├── shared/      # Layout, ErrorBoundary, LoadingState, PageHeader
│   ├── native/      # NativeShell: the store apps' links, back button, bars
│   └── pwa/         # InstallPrompt, OfflineIndicator
├── contexts/        # React Context providers + hooks
├── features/        # trips | rooms | persons | guest-groups | transports | activities | meals | calendar | analytics | assistant | sharing | settings
│   └── {name}/      # pages/ · components/ · routes.tsx · index.ts
├── hooks/           # Shared custom hooks
├── lib/
│   ├── db/          # Dexie database, repositories, utils
│   ├── i18n/        # i18next setup
│   ├── map/         # Leaflet helpers
│   ├── native/      # Store apps: deep links, OAuth sheet, files, external links
│   ├── platform/    # Which target this is, and the public origin
│   ├── posthog.ts   # Analytics client (undefined without env config)
│   ├── supabase/    # Client, generated database.types.ts, auth callback
│   ├── sync/        # Server sync: provider, cursors, outbox, invites, join,
│   │                #   account sweep (every trip, both ways, on sign-in)
│   ├── utils/       # Shared utilities
│   ├── validation/  # Zod schemas
│   └── yjs/         # CRDT doc model and the Dexie bridge
├── locales/         # en/ · fr/
├── test/            # setup.ts · utils.tsx (test helpers)
├── types/           # index.ts (all branded types + entity interfaces)
└── router.tsx
```

Plus, outside `src/`:

```
supabase/
├── config.toml      # Local stack configuration
├── migrations/      # Ordered SQL; RLS enabled in the same file as the table
└── tests/           # pgTAP — run with `bunx supabase test db`
e2e/
├── support/         # supabase-stub.ts: the REST surface, for the sync project
└── *.spec.ts        # See playwright.config.ts for which project runs which
ios/, android/       # The Capacitor shells; `public/` inside each is a copy of dist
app-links.ts         # The website paths the store apps claim
metadata/            # The F-Droid build recipe
fastlane/metadata/   # Store listing text, icon and screenshots, for F-Droid and Play
```

For detailed convention rationale, see `CONVENTIONS.md`. For why the sync
architecture is shaped as it is, and the bugs that shaped it, see
`plans/2026-08-31-server-backed-trip-sync-v1.md`.

Also, the landing page repository is located in /Users/tommoulard/workspace/kikouchou-LP
