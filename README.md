# 12WX — One goal. Twelve weeks. What fits today?

**[Open the free English browser demo](https://enbryumike-coder.github.io/12wx-life-os/)** · No account or installation required. Use fictional data only.

Try one sample day with your first 5K in mind. Check off a walk and jog, then ask what’s next. The suggestion changes to **“Map a park loop”** while weekly progress stays at **4/12**.

## Try the 5K example

Start with a fresh **Run my first 5K** sample. One of three tasks is already done. If you’ve edited the sample before, **Reset** asks for confirmation before replacing your edits with the original example.

1. With **Small steps** selected, choose **Suggest a next step**. You’ll see “Walk and jog for 15 minutes”.
2. Check off **Walk and jog for 15 minutes** in the task list. Choose **Suggest a next step** again. You’ll see “Map a park loop”. Two of three tasks are now done.
3. **Mark weeks manually.** Choose **Finish a week** to move from 4/12 to 5/12, then **Undo week** to return to 4/12.

**Small steps** picks the first unfinished task using a local rule. There’s no live AI in the web demo. **Change goal** replaces the sample’s tasks, thoughts and weekly progress.

The browser stores edits locally without encryption. Use fictional details even when working offline.

![12WX sample day: next task, 12-week progress, daily task list and suggested next step](assets/dashboard-focus.png)

[Mobile view (360 px)](assets/dashboard-focus-mobile.png). These captures show the fictional first 5K example.

## Try it offline

Open [index.html](index.html) on GitHub, choose **Download raw file**, then open the saved file in a browser. That single file contains the English demo and works without an internet connection.

## What’s available today?

The separate Obsidian preview doesn’t sync with the web demo.

| | English web demo | Separate Obsidian plugin |
| --- | --- | --- |
| Best for | Trying one sample day in a browser | Exploring a longer planning routine in a local folder of notes (a vault) |
| Planning | One goal, weekly marks, tasks, habits, sample USD amounts and an idea map | Daily plans, goals, books, income and expenses by currency, and linked notes |
| Language | English | Russian dashboard; English Agents panel |
| Guidance | Built-in prompts | Local templates by default; optional paid provider connection, unverified live |

## Where your information goes

**Web demo.** GitHub Pages may log requests when you load the hosted page. The demo itself has no built-in tracking and makes no automatic external requests after loading. Following an external link opens another site. Edits in browser storage (`localStorage`) are unencrypted and can be lost, especially when opening a local file.

**Export sample** downloads your last valid entries as `12wx-sample.json`. It excludes unsent thoughts and coaching replies. There’s no import feature, so you can’t restore the sample from this file. **Reset** leaves downloaded copies on your device.

**Obsidian.** The plugin can read local reports and write data and notes in your vault. It doesn’t encrypt them or send them to a provider by default. Check your own vault sync and backup settings separately.

In **Agents**, leave **Local demo** selected for offline use. The optional OpenAI mode requires a separate setup. Confirming a preview sends the reviewed request to OpenAI and may incur charges, even on timeout. Don’t enter sensitive information.

## Historical test results

The [QA report](QA.md) and [stress report](STRESS-QA.md) recorded these results on **28 December 2026**. They apply only to the versions tested then.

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

## Feedback

Which step was unclear: finding the next task, finishing a week or saving the sample? Please leave personal notes out of feedback.

**Project:** [GitHub](https://github.com/enbryumike-coder/12wx-life-os) · [Telegram](https://t.me/the12wx) · [Instagram](https://www.instagram.com/the12weekx/).

This is a preview. Licensing, pricing and support remain undecided.
