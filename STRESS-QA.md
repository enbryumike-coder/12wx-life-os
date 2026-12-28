# 12WX | Life OS 2.4.0 — headless stress QA

2026-12-28 · Windows x64 · Node v26.13.1 · isolated synthetic copy only.
**67/67 plugin baseline, 11/11 separate offline demo, 16/16 stress groups passed after fixes.**
Not a native Obsidian or browser certification.

## Reproduce from this directory

```powershell
node tests.js
node demo.test.js
node --expose-gc --max-old-space-size=256 stress.js
```

Check each exit code independently. No installs, live services or vault required.
`stress.js` extracts the existing mock classes, module loader, mount and capture helpers from `tests.js` without executing its runner. It exposes the internal `severRead` in that loader only. It evaluates this directory's `main.js`, not a rewritten implementation, browser demo or installed plugin. Helper source anchors are specific to this baseline. The suite uses local synthetic fixtures, generated inputs and in-memory file/transport doubles. The operation schedule is seeded; clocks and performance results are not fixed.

Verified SHA-256:

```text
main.js   dbf54d9337f8940242c2b6b85696216a7dd5e1effe2fe01c48e86fd38c262b89
tests.js  7dac5b3944b80d1ebb9835f72d449290d14eb3c9f142f46bde8d294c842e9957
stress.js 62663f8333b61999c74fd15f14933b3d4449b9fe74c98c1a60bb9b13b663a017
```

## Failures reproduced before changing main.js

The first four stress checks all failed on the supplied module. Changes below are confined to the local `main.js`; no baseline, manifest or installed plugin edits.

1. **Lost save acknowledgment:** the mock stored `first` then threw; a queued add left only `second`. `LifeStore.init` now tracks an initially absent file and clears the uncertainty flag on successful load. `change` reads storage back once on save rejection. Exact JSON agreement with the intended draft counts as committed; agreement with the prior state rejects the request but permits subsequent writes. Unreadable or different state blocks writes, including already queued ones, until successful reinitialization. No automatic second write. The regression now recovers both entries and reloads them.
2. **Journal time:** `25:61:61` yielded a row. `parseSeverMessages` now requires hours 00–23 and minutes/seconds 00–59.
3. **Weight frontmatter:** `2026-02-30` produced a measurement because date parsing normalized the day. `parseSeverWeight` now uses the existing strict `validDay`.
4. **Read race:** a 1-byte stat followed by 524,289 Cyrillic characters (1,048,578 UTF-8 bytes) passed the 1 MiB journal check. `severRead` now requires a nonnegative safe integer stat and checks actual encoded bytes after the read, also for the shared weight reader.

All four passed on immediate retest. During expansion the suite then reported **15/16**: the synthetic 2 MiB CSV generator accidentally padded its last cell beyond the 65,536-unit limit. Rejection was correct. Distributed padding across 10,000 names and retained an independent cell-overflow test; no plugin change for this fixture error.

## Final measured run

Stress runner elapsed **5,558 ms** (after helper initialization, including GC). Process high-water RSS **312,756 KiB** (`process.resourceUsage().maxRSS`). Post-forced-GC `heapUsed` **5.4 → 7.0 MiB**; after UI cycles 4/8/12 **11.5 / 11.5 / 11.5 MiB** with the plugin and datasets still resident. The 256 MiB flag limits V8 old space, not total RSS. These are samples from one process, not a leak guarantee or a host memory budget.

| Workload / assertions | Elapsed ms |
|---|---:|
| Four original regression cases, in order | 3, 0, 0, 1 |
| LCG seed `0x12face`, 40 batches × 30 journal adds/edits/deletes checked against a Map after each queued reload; writes blocked while loading; peak one save; 64 competing edits, one winner | 541 |
| Save rejection at positions 1, 32, 64; mutator throw, async mutation, duplicate ID, retry and reload | 7 |
| Divergent, corrupt and offline readback; queued write lock and recovery | 0 |
| 100 quests, 300 completion attempts, deletion/reload, exactly 1,000 XP; 5,000 journal records repeated twice plus truncated tail, stable on reparse | 712 |
| Capture draft failure, create failure before/after effect, final failure and lost acknowledgment; restart and 16 parallel publishes per case, one note and thought, 4,000 characters and 32 themes | 30 |
| Invalid profile/day settings, history, duplicate IDs/contact keys, goal steps 200/201, text 4,000/4,001, page and money bounds; no repair writes | 7 |
| 30,000 USD/RUB/EUR transactions and plans, separate cent totals, lower bounds, no inferred balances | 87 |
| Contacts 10,000/10,001 rows and 2 MiB/+1 byte; stale stat, duplicate and malformed rows; CSV limits 64 columns, 50,001 rows, 500,000 cells, 65,536 units/field and one over each | 174 |
| 512 KiB complete graph, 128 nodes, 8,128 edges, top 55 and 127 neighbors per node; byte overflow, reversed duplicate, dangling, corrupt and changed input | 47 |
| 10,000 books, Russian search, numeric title and progress sort, last-record edit and full reload comparison | 193 |
| Mock UI: 20 concurrent refresh requests, 12 new view open/close cycles on one plugin; 10,000 contacts, 1,000 rendered books, 4,000-character filter, dense map, Agents; zero retained registered views, two input reads and zero saves | 3,734 |
| Agents mock: local demo, invalid prompts, stale/closed consent, cost warning, 50 simultaneous clicks per confirmation; transport throw, 429, incomplete, oversize, success; five mock sends total, no retries, vault access or saves | 6 |

Times rounded independently to milliseconds; zero means below rounding resolution. No real secret storage, paid requests or charges. The test checks the displayed unknown-cost warning, `store:false` and 500-output-token cap, not a dollar price.

## Limits and native handoff

- Dataset counts for books, entries and graph topology are tested sizes, not product maxima. No aggregate entry/history limit is asserted. The book UI renders every matching card; 10,000 books were exercised in data operations, not mounted together. The UI group dominated elapsed time. Money tests do not establish precision beyond safe integer aggregate cents.
- Serialization is per store, not inter-process locking. Readback assumes the host reports current persisted content. A cache, delayed external writer, power loss, physical disk durability or sync conflict cannot be modeled by these doubles. Different JSON key ordering can conservatively lock writes. Investigate the stored file before reloading after an uncertain save.
- Native owner checks remain open: real Obsidian plugin/load/unload and event cleanup, repeated pane teardown, layout/focus/scroll and responsiveness with large shelves and maps, actual adapter save/readback behavior, filesystem notifications and restart recovery, and host-specific secret picker availability. Mock DOM has no layout engine; interval/event registration is stubbed. `browser-tests.js` was not launched. No real vault, native application, external data, publishing or network used.
