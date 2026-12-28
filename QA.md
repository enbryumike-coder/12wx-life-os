# 12WX — QA evidence and limits

## Verified on 28 December 2026

| Check | Result |
| --- | --- |
| Original unit baseline | 63/63 |
| Updated plugin suite, mock provider | 67/67 |
| Standalone web Node suite | 11/11 |
| Chrome plugin-boundary scenarios | 12/12 (360 and 1280 px) |
| Actual standalone Chrome interaction checks | 23/23 at 360 px; 23/23 at 1280 px |
| Screenshots | Desktop, full dashboard, 390 px mobile frame |
| Network | Standalone CSP denies external requests; QA Chrome ran with network resolution disabled |

The standalone browser harness exercised the real DOM: tour, goal, week, checkboxes, valid/invalid money, thought capture, map filtering, deterministic coach, storage reload, cancel/reset, and horizontal overflow. No console errors reported by this harness. Native export download itself has not been verified; validated Blob contents and release are covered by Node tests. Plugin browser suite is a simulated Obsidian boundary, not native Obsidian. All models are mocked/offline; live paid API, key picker in native host, mobile Obsidian and full accessibility audit remain unverified.

The source folder is an isolated product copy. No production data, API keys, browser profile, development agent configuration or private notes are shipped. The full dashboard currently uses Russian labels; browser demo and Agents are English. Public license, branding, payments/residency, support and actual customer demand need separate validation. No repository published.

## Native Obsidian 1.16.2 and final rerun (28 Dec 2026)

- A separate 1,031-note synthetic vault and 480 fictional contacts were loaded in the actual Obsidian desktop application. No personal vault data was copied.
- Native daily plan saved, synthetic receipt RUB 123.45 saved and changed confirmed income from 15,000 to 15,123.45 and net from 11,800 to 11,923.45, without changing the manual balance. Theme-linked thought created one Markdown note. Contacts searched, books, goals, quests, state and life map opened. Native offline agent ran; paid provider UI displayed a missing-secret warning and no paid run. No key entered or network request made.
- Closed test vault, replaced only its plugin main.js with the corrected hash in STRESS-QA.md, reopened Obsidian. Daily plan, today receipt 123.45 and thought were visible. A second daily plan edit saved successfully and appeared in UI. Native mobile Obsidian, real provider calls, sync conflicts, power-loss durability and prolonged native sessions are not certified.
- Final corrected-package results: 67/67 plugin unit, 11/11 standalone Node, 16/16 stress groups (5,548 ms, maxRSS 303,148 KiB), 12/12 simulated plugin browser, 23/23 standalone actual Chrome at both 360 and 1280 px, no reported browser errors.
- The demo is a usable offline mini-product with sample data and user edits; deeper analysis and optional user-configured agent integrations belong to the full edition. Not published. See STRESS-QA.md for limitations and regressions.

