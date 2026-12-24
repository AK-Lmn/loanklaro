# LoanKlaro

**I-check muna bago umutang** (check first before you borrow). LoanKlaro shows what a Philippine loan offer really costs, and checks it against the price limits set by the Philippine Securities and Exchange Commission (SEC), which regulates lending companies. It is free, works in Filipino and English, and does not lend money.

Try it: https://loanklaro.vercel.app

![Five phone screens: paste an offer, check the numbers, then a result that is over the limits, within them, or not covered by them](docs/screens.png)

## The problem

Some lending apps take their fees out before you get the money. In the first sample, you borrow ₱5,000, receive ₱3,100 and pay back ₱5,000 seven days later. The ₱1,900 cost works out to 262.67% a month on the cash you get. The SEC limit is 12%.

## How it works

1. Paste the offer from an app, text message or chat, in English, Filipino or Taglish. You can also type the numbers.
2. Compare each number with the words it came from, and fix anything that is wrong.
3. See the cost in pesos, the result for each limit, and what to ask the lender.

![Diagram: the borrower pastes a message, the server removes mobile numbers and emails, the AI on Groq copies the numbers, code matches them to the message, the borrower confirms them, and code calculates the result](docs/architecture.png)

## What the AI does

The AI copies numbers and short quotes from the pasted text. It does not calculate or judge. Code checks that each number is in the text, then does the conversions and the math. Anything unclear is left blank for the borrower to answer.

The model is `openai/gpt-oss-120b` on Groq, with `openai/gpt-oss-20b` as the backup. The typed form and the samples use no AI.

On 24 December 2026 we scored both on 16 made-up offers, 121 fields in all. Ten of the offers had been used to improve the instructions, and six had not.

| Model | The ten offers | The six fresh offers | Wrong answers |
|---|---|---|---|
| Main | 76 of 76 | 44 of 45 | 0 |
| Backup | 75 of 76 | 40 of 45 | 0 |

Every miss was left blank. Scores move a little between runs. On 25 December the backup gave one wrong answer: it took the loan amount for the cash received. We added a check for that. In the run after it, the main model got all 121 fields and the backup got 120, with nothing wrong. By then one of the six offers had led to a fix, so they are no longer all new to the code. After the last round of fixes, also on 25 December, the backup got 118 with nothing wrong. The main model got 74 of 76 on the ten offers, with nothing wrong, and then reached its free limit of 100 readings a day, so its other six were not scored again. The app now asks about a fee it is unsure of, which leaves a few more boxes blank. We wrote these offers ourselves, so this does not show how well it reads real ones.

## The limits it checks

These come from [SEC Memorandum Circular No. 14, s. 2025](https://www.sec.gov.ph/wp-content/uploads/2026/01/2026MC-No-14-S-of-2025-Recalibrated-Ceilings-on-Interest-Rates-and-Other-Fees-Charged-by-FLCs.pdf). They cover general-purpose loans from lending and financing companies, up to ₱10,000 and four months, with no collateral, made from 1 April 2026.

| Limit | Most allowed |
|---|---|
| Interest | 6% a month |
| Interest and fees together | 12% a month |
| Late penalty | 5% a month of the overdue amount |
| Total cost | 100% of the amount borrowed |

The site gives no pass or fail when the answers put the loan outside these limits. It says so instead. If you are not sure who the lender is, it assumes a lending company and tells you.

## Privacy

- Pasted text goes to Groq, an AI company in the US, to be read. LoanKlaro does not store it, and there is no database or account.
- The Philippine mobile numbers and email addresses we find are taken out before sending. Names are not, so the page asks people to remove them, and any number we could miss.
- Two cookies stay on the device: the chosen language, and how many offers it read today.

## What it cannot do

- It judges the numbers entered. It cannot tell whether a lender is licensed, so it links to the SEC's lender search.
- The AI can misread an offer, which is why every number is shown for checking.
- The warnings about paying first, reading contacts and shaming come from word rules. On 160 made-up messages that were kept apart while writing the rules, they caught 72 of 106 such signs and gave 2 false warnings. No warning does not mean a message is safe.
- Each device gets 10 finished AI readings a day, from a free quota that everyone shares. When they run out, typing the numbers still works.
- Results are estimates, not legal advice.

## Run it

You need Node.js 22.12 or later and a free [Groq key](https://console.groq.com/keys).

```bash
npm install
cp .env.example .env.local   # then paste your key into .env.local
npm run dev
```

`npm test` runs more than 3,000 tests. `npm run eval` scores the AI reading and takes about 7 minutes.

The rules are in `src/lib/rules`, the reading of offers in `src/lib/paste`, and all the wording in `src/lib/text`.

## About

Built by [AK-Lmn](https://github.com/AK-Lmn) with Claude Code for ForgeHacks December 2026, in the AI for Social Good track. The [Lexend font](src/app/fonts/OFL.txt) is under the SIL Open Font License.
