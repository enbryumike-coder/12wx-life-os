<p align="center"><img src="assets/12wx-avatar.png" alt="12WX Small Steps: twelve months in four chapters with a staircase in the center" width="132"></p>

# 12WX - Small steps. A better year.

**Plan 12 weeks, one week at a time.**

The brand marks twelve calendar months in four chapters: **Reset, Build, Grow, Reflect.** Each chapter contains three months; a 12-week planning cycle leaves room for review and rest. This annual story is the design direction, not an additional feature of the current preview.

Running your first 5K might take twelve weeks. Today, you have fifteen minutes.

12WX keeps the goal in sight while you choose what to do with that time. Check off a short walk and jog, keep a running list of ideas and mark each week as you finish it.

**Follow development:** [12WX on Telegram](https://t.me/the12wx) · [Instagram](https://www.instagram.com/the12weekx/).

**Try it offline.** Save [index.html](index.html) to your device and open it in a browser. On GitHub, use **Download raw file** on the file page. That one file is the entire English demo. No account, installation or internet connection needed once you have it.

![12WX web demo: four weeks into a first 5K, with running shoes laid out and a 15-minute walk and jog next on the list](assets/dashboard-desktop.png)

[Full dashboard](assets/dashboard-full.png) · [Narrow browser view (390 px)](assets/dashboard-mobile.png) · [Product brief](PRODUCT-ONE-PAGER.md)

## Try it in two minutes

Start with **Run my first 5K**, the example shown above. Use fictional details only.

1. **Pick the next task.** Under **Try a coach**, leave **Small steps** selected and choose **Suggest a next step**. It picks the first unfinished task: “Walk and jog for 15 minutes”.
2. **Check it off.** Ask again. Now you’ll see “Map a park loop”. The suggestions follow simple rules on your device. There’s no live AI in the demo.
3. **Look back at the goal.** You’ve finished two of today’s three tasks, but you’re still at four weeks. Choose **Finish a week** to mark week five, then **Undo week** to go back.
4. **Save an idea for later.** Type “Which park paths have shade?”, choose **Learning** and select **Connect thought**. Filter the map by **Learning** to find it again.

Want a different example? **Change goal** replaces the tasks, thoughts and weekly progress. **Reset** asks before restoring the original sample.

## What’s available today?

| | English web demo | Separate Obsidian plugin |
| --- | --- | --- |
| Best for | Trying one sample day in a browser | Exploring a longer planning routine in a local folder of notes (a vault) |
| Planning | One goal, weekly marks, tasks, habits, sample USD amounts and an idea map | Daily plans, goals, books, income and expenses by currency, and linked notes |
| Language | English | Russian dashboard; English Agents panel |
| Guidance | Built-in prompts | Local templates by default; optional paid provider connection, unverified live |

**The two do not sync.** The plugin is a working preview, not a finished international edition. Deeper analysis across weeks is a direction for a future full edition. It hasn’t been validated.

## Where your information goes

**Web demo.** No tracking or automatic external requests. The optional AlphaShot and Instagram links only open external sites when clicked. The browser stores edits locally without encryption. Some browsers forget changes to local files when you close the page. **Export sample** saves your last valid entries as `12wx-sample.json`, excluding unsent thoughts and coaching replies. There’s no import feature. Reset won’t delete downloaded copies.

**Obsidian.** The plugin can read local reports and write data and notes in your vault. It doesn’t encrypt them or send them to a provider by default. Check your own vault sync and backup settings separately.

In **Agents**, leave **Local demo** selected for offline use. The optional OpenAI mode requires a separate setup. Confirming a preview sends the reviewed request to OpenAI and may incur charges, even on timeout. Don’t enter sensitive information.

## What’s been tested

Results recorded on **28 December 2026** in the [QA report](QA.md) and [stress report](STRESS-QA.md):

| Environment | Recorded result |
| --- | --- |
| Web demo | 11/11 automated logic tests. Chrome passed 23/23 interaction checks at each width: 360 and 1280 px. |
| Plugin in simulated environments | 67/67 unit tests, 12/12 browser scenarios and 16/16 stress groups passed. Provider calls were mocked. |
| Obsidian desktop 1.16.2 | In a test vault, a daily plan, an income entry and a linked thought were still visible after restart. The offline agent ran. |

Narrow browser checks don’t establish native mobile support. Native mobile Obsidian, live provider calls, the native secret picker, completed export downloads, sync conflicts and full accessibility remain unverified.

## Optional: try the Obsidian plugin

Skip this if you only want the browser demo. For the plugin, use **Obsidian 1.5.0 or newer** and a new test vault, away from your personal notes.

1. Close Obsidian. In the test vault, create `.obsidian/plugins/life-os-12weeks/`. Copy in only `manifest.json`, `main.js` and `styles.css`. No build is needed.
2. To start with fictional records, copy `demo-data.json` into that folder as `data.json` before first use. Never overwrite existing data. The examples have fixed dates, so some won’t appear under Today.
3. Reopen the vault and enable **12WX | Life OS** under **Community plugins**. Select the compass icon or run `Life OS: открыть панель`.
4. For an English example, open **Agents → Daily planner**. Keep **Local demo** selected. Enter “I have 30 minutes to outline a workshop.” Choose **Preview request → Run local demo**.

[Dashboard guide (Russian)](docs/guide-ru.md) · [Test matrix](TEST-MATRIX.md)

This is a preview package for evaluation. Commercial licensing, pricing and support terms are still open.
