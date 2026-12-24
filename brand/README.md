# LoanKlaro brand

![The logo, colours, font, buttons and result cards on one page](brand-sheet.png)

## Files

| Folder | What is in it |
|---|---|
| `logo/` | The wordmark: normal, on dark, one colour, black and white. SVG, and PNG with a clear background. |
| `icon/` | The LK symbol, favicon, phone app icons and a square profile picture. |
| `fonts/` | Lexend, its peso sign in a small second file, and the licence. |
| `motion/` | The logo with its marker swiped on, for videos and slides. |
| `tokens.css` | Every colour, corner, size and movement, ready to use in a web page. |

LoanKlaro shows a borrower in the Philippines what a loan offer really costs, and checks it against the SEC price limits. It is calm, plain and on the borrower's side.

## The idea

A borrower reads a loan message with a yellow marker in hand and swipes the numbers that matter. That is the logo, and it is the rule for the whole site: **yellow only marks what came from the offer.**

## Logo

- Use `loanklaro-logo` on pale colours and `loanklaro-logo-on-dark` on dark ones. Under 100px wide, use the LK symbol instead.
- Keep clear space on every side equal to the height of the letter L.
- Write the name as one word with two capitals: LoanKlaro.
- Do not type the logo in a font, turn it, stretch it, add a shadow, or change the yellow.
- On a photo, put the logo on a plain `ground` or `ink` block first.

## Colour

- The page is `ground`. Cards are `surface`. Text is `ink`, and hints are `ink-soft`.
- `mark` goes behind words from the offer, always with `ink` text on it. It is not for buttons, titles or decoration, and there is no pale yellow for the ground of a card. Buttons take the marker's shape, never its colour.
- `over`, `unclear`, `within` and `neutral` belong to the result. Do not use red, brown or green for anything else, except `over` on a box that needs fixing and `unclear` on a warning.
- Colour never says something alone. A result also has an icon and a word.
- Everything is flat. No shadows, no gradients, no dark version.

## Font

- **Lexend**, for everything. It was drawn to be easy to read, with open letters and clear numbers. It is free under the SIL Open Font License.
- The peso sign ₱ is in a small second file, `LoanKlaro Peso`. Always load both.
- Weight 400 to read, 600 for labels and buttons, 700 for titles, the headline and the cost. Nothing heavier.
- On the site, the letters we use are written into the stylesheet (`src/app/fonts.css`), so nothing shifts while the font loads.
- Lexend is wide. Check long Filipino titles and buttons at 320px before you ship them.
- Nothing is smaller than 16px (`type-body`). Many borrowers read this on a small phone, in the sun, in a hurry.
- Few sizes: 16px to read, 19px for a heading inside a card, 22px for titles and numbers, then the headline and the cost.
- Sentence case. No all-capitals labels.

## Layout

- Design for a phone first. One column up to 64rem, then two.
- One main button on a screen.
- Cards have `radius-card` corners. What sits inside has smaller ones: `radius` for buttons and boxes, `radius-control` for the language switch.
- No cards inside cards. Use a `line` or a `panel` fill.
- Things that belong together are one list with lines between them, not a row of matching cards.
- Spaces are steps of 4px.
- Anything you tap is at least `size-touch` high.

## Buttons

- `.primary` for the next step, `.secondary` for the other way, `.link` for small steps, `.back` to leave.
- One shape for all three buttons: straight on the left, so it lines up with the boxes, and slanted 14.5 degrees on the right, like the marker in the logo. `.link`, small controls, boxes and cards stay straight.
- The words say what happens: "Check this loan". Not "Submit", "OK" or "Continue".
- Keyboard focus is always a 3px `ink` outline, 2px away. On a result it is white. Never remove it.

## Movement

- Movement shows what just happened. Yellow goes over the numbers that were found, the result bar grows to its size, and the next screen slides in.
- Each one plays once and is over in under a second. The example on the first screen may take 1.8 seconds.
- The cost in pesos never moves. It can be read at once.
- A press takes `move-time`. The logo swipe is for videos and slides.
- With "reduce motion" on, nothing moves and nothing is missing.

## Words

- Filipino first, English one tap away. Every sentence exists in both, and says the same thing.
- Filipino the way people text: "I-check muna bago umutang." Keep the English words people already use, like loan, offer, fees and app.
- Talk to one person as "you" or "mo". LoanKlaro is "we".
- Short sentences. Say the peso amount before the percentage: "This loan costs you ₱1,900."
- Say what is not known. "Unclear" and "Not checked" are real answers.
- Never say a lender is safe, legal or a scam. Say what the numbers show and what to check next.
- No emoji, no exclamation marks, no blame. A mistake says how to fix it: "Enter the total you pay back."

## Icons

- Eight line icons, drawn on 24 by 24, with round ends. The line is 2px at both sizes: 24px beside a title, 20px beside other words. Four are results: cross for over, exclamation mark for unclear, tick for within, dash for not checked.
- The others are actions: back, go to a sample, open or close, and leaves the site.
- An icon always has words beside it.
- New ones follow the same lines. Do not mix in another set.
