export const en = {
  meta: {
    title: 'LoanKlaro: see what a loan offer really costs',
    description:
      'Paste a loan offer to see its full cost in pesos and whether it breaks the SEC price limits in the Philippines. Free.',
  },
  langs: { label: 'Language', en: 'English', fil: 'Filipino' },
  and: 'and',
  optional: '(optional)',
  notLender: 'We do not lend money',
  footer: 'LoanKlaro is free and is not a government site',
  noScript: 'This page needs JavaScript to check a loan.',
  newTab: '(opens in a new tab)',
  days: (count: string) => (count === '1' ? '1 day' : `${count} days`),

  start: {
    title: 'See what a loan offer really costs',
    tagline: 'Check before you borrow.',
    intro: 'See the full cost in pesos, checked against the SEC price limits for small loans.',
    pasteTitle: 'Paste the offer',
    pasteHint: 'Copy it from the app, text message or chat.',
    pasteLangs: 'It can be in English, Filipino or Taglish.',
    pasteLabel: 'Text of the offer',
    pasteButton: 'Paste',
    pasteBlocked: 'Your browser did not let us paste. Press and hold the box, then choose Paste.',
    privacy: 'Sent to Groq, an AI company in the US, to read the numbers. We do not store it. Remove names first.',
    read: 'Read this offer',
    typeInstead: 'Type the numbers instead',
    more: 'More about your text',
    moreText: [
      'We take out the mobile numbers and email addresses we find before the text is sent. Remove names yourself, and any number we could miss.',
      'This device keeps two cookies. One counts how many offers it read today. The other remembers your language.',
    ],
    empty: 'Paste the offer first.',
    tooLong: (length: string, most: string) =>
      `This is ${length} characters. Cut it to ${most} or fewer. Keep the amounts, dates and fees.`,
    reading: 'Reading the offer...',
    cancel: 'Cancel',
    wait: 'This takes a few seconds.',
    nothingToPaste: 'There is no text to paste. Copy the words of the offer first.',
    replaces: 'This replaces the numbers you entered.',
    tryAgain: 'Try again',
    samples: 'No offer yet? Try a sample',
    example: 'Example:',
    exampleFrom: 'Example: from this message',
    exampleTo: 'to this answer',
  },

  problems: {
    failed: {
      title: 'We could not read it this time',
      text: 'Your text is still in the box. Type the numbers instead, or try again later.',
    },
    'several-offers': {
      title: 'There is more than one loan in that text',
      text: 'Paste one loan at a time, or type the numbers.',
    },
    'nothing-found': {
      title: 'We found no loan terms in that text',
      text: 'Paste the part with the amounts and dates, or type the numbers.',
    },
    'daily-limit': {
      title: 'This device has used its 10 readings for today',
      text: 'You can still type the numbers and check any loan. Pasting works again after midnight, Philippine time.',
    },
  },

  flags: {
    one: 'Warning sign in the text',
    many: 'Warning signs in the text',
    upfront: {
      warning: 'Be careful: it asks you to pay before you get the money.',
      more: 'Scams often do this.',
    },
    contacts: { warning: 'It wants your phone contacts.', more: 'You can refuse that permission.' },
    shaming: {
      warning: 'It threatens to shame you, tell other people or have you jailed.',
      more: 'Keep a copy of the message in case you report it.',
    },
  },

  samples: {
    predatory: {
      name: '₱1,900 taken before you get it',
      terms: 'Borrow ₱5,000, get ₱3,100, pay back ₱5,000 in 7 days',
      note: 'Sample loan. The rate comes from a 2026 SEC case. The amounts are made up.',
      late: '',
    },
    within: {
      name: 'Within the limits, charges stated',
      terms: 'Borrow ₱10,000, get ₱9,800, pay back ₱10,500 in 30 days: ₱500 interest, ₱200 fees',
      note: 'Sample loan with made-up amounts. Borrow ₱10,000. The offer states ₱500 interest, ₱200 fees and a 5% a month late penalty.',
      late: '',
    },
    'late-trap': {
      name: '3% a day if you pay late',
      terms: 'Borrow ₱5,000, get ₱4,850, pay back ₱5,000 in 30 days',
      note: 'Sample loan with made-up amounts. Borrow ₱5,000. The offer states ₱150 fees and a late penalty of 3% a day plus ₱50 a day.',
      late: 'Paying 10 days late adds ₱2,000. The limit is ₱250 for a full month, or about ₱83 for 10 days.',
    },
  },

  numbers: {
    back: 'Back to start',
    compareTitle: 'Are these numbers right?',
    compareText: 'AI can misread. Compare each one with your offer.',
    missingTitle: 'A number is missing',
    missingText: 'One number is missing. Fill it in, then compare the others with your offer.',
    missingTitleMany: 'Some numbers are missing',
    missingTextMany: 'Fill in the missing numbers, then compare the others with your offer.',
    typeTitle: 'Type the numbers',
    changeTitle: 'Change the numbers',
    typeText: 'These stay on this device. Nothing is sent.',
    offer: 'Your offer',
    wholeOffer: 'See the whole offer',
    edit: 'Edit',
    questions: 'Two questions for you',
    extras: 'Interest, fees and late penalty',
    extrasText: 'All optional. Fill in only what the offer states.',
    check: 'Check this loan',
    later: 'You can add interest, fees and a late penalty after you see the cost.',
    toFix: (count: string) => (count === '1' ? '1 answer needs fixing.' : `${count} answers need fixing.`),
    answers: 'Your answers',
    changeNote: 'If you change an answer, check the loan again to see the new result.',
  },

  fields: {
    amountBorrowed: { label: 'Loan amount', hint: 'The amount written in the offer.' },
    amountReceived: { label: 'Cash you get', hint: 'What reaches you after anything is deducted.' },
    paidSeparately: {
      label: 'Fees you pay separately',
      hint: 'Anything you pay yourself to get or extend the loan. Enter 0 if there is none.',
    },
    totalRepayment: {
      label: 'Total you pay back',
      hint: 'Everything you pay on the due date.',
      hintMany: 'All your payments added up.',
    },
    termDays: {
      label: 'Days until you pay',
      labelMany: 'Days until the last payment',
      hint: 'Count from the day you get the cash.',
    },
    installmentAmount: { label: 'Amount of each payment' },
    installmentCount: { label: 'Number of payments' },
    installmentEvery: {
      label: 'How often you pay',
      7: 'Every week',
      15: 'Every 15 days',
      30: 'Every month',
      other: 'Other',
      gap: (days: number) => (days === 1 ? 'Every day' : `Every ${days} days`),
    },
    customGap: { label: 'Days between payments' },
    daysToFirstPayment: { label: 'Days until your first payment', hint: 'Count from the day you get the cash.' },
    repaymentType: {
      label: 'How many payments?',
      short: 'How many payments',
      one: 'One payment',
      equal: 'Several equal payments',
      different: 'Several different payments',
      shortOne: 'One',
      shortEqual: 'Several, equal',
      shortDifferent: 'Several, different',
    },
    lender: {
      label: 'Who is lending?',
      short: 'Who is lending',
      hint: 'For a loan app, the loan terms say if the lender is a company or a bank.',
      company: 'Lending or financing company',
      other: 'Bank, co-op, a person or other',
      'not-sure': 'Not sure',
    },
    ticks: {
      label: 'Tick any that are true. If none, skip.',
      collateral: {
        label: 'I gave something as collateral',
        hint: 'Like motorcycle papers. A guarantor does not count.',
      },
      singleUse: {
        label: 'The money can only be used for one thing',
        hint: 'Like a loan that only pays for one phone.',
      },
      takenBefore: {
        label: 'I took it before April 1, 2026',
        hint: 'And it was not renewed or given new payment terms since then.',
      },
    },
    labelledInterest: { label: 'Interest in pesos', hint: 'The total for the whole loan.' },
    labelledFees: { label: 'Fees in pesos', hint: 'Processing, service and similar fees, added up.' },
    statedRate: { label: 'Rate the offer states' },
    statedPeriod: {
      label: 'That rate is',
      day: 'Per day',
      week: 'Per week',
      month: 'Per month',
      term: 'For the whole loan',
      year: 'Per year',
      none: 'Not stated',
    },
    statedKind: { label: 'The offer calls it', nominal: 'Interest rate', effective: 'Effective rate', none: 'Not stated' },
    late: { label: 'Late penalty' },
    lateStated: {
      label: 'Does the offer state a late penalty?',
      yes: 'Yes',
      none: 'It says there is none',
      'not-stated': 'It does not say',
    },
    lateHint: 'Fill in what the offer states and leave the rest blank.',
    lateRate: { label: 'Penalty as a percentage' },
    lateUnit: {
      label: 'The percentage is charged',
      day: 'Per day',
      week: 'Per week',
      month: 'Per month',
      none: 'Not stated',
    },
    lateBase: {
      label: 'The percentage applies to',
      overdue: 'The late payment',
      loan: 'The loan amount',
      none: 'Not stated',
    },
    latePerDay: { label: 'Penalty per day in pesos' },
    lateOnce: { label: 'One-time late fee' },
    lateNone: 'None',
    unclear: 'Not clear',
    lateOnLoan: (rate: string) => `${rate} of the loan amount`,
    lateOnceValue: (pesos: string) => `${pesos} once`,
    daysUnit: 'days',
  },

  /** A rate and its period, as the offer states it. */
  per: {
    day: (rate: string) => `${rate} a day`,
    week: (rate: string) => `${rate} a week`,
    month: (rate: string) => `${rate} a month`,
    year: (rate: string) => `${rate} a year`,
    term: (rate: string) => `${rate} for the whole loan`,
  },

  errors: {
    needAmountBorrowed: 'Enter the loan amount.',
    needAmountReceived: 'Enter the cash you get in hand.',
    needPaidSeparately:
      'The offer lists a fee, but you get the full loan amount. Enter how much of it you pay separately, or 0 if it is added to your repayment. If it is deducted, lower the cash you get.',
    needStatedFee:
      'The offer states this fee. Enter the total you will pay for the whole loan, or 0 if you will not pay it.',
    needRepaymentType: 'Choose how many payments there are.',
    needTotalRepayment: 'Enter the total you pay back.',
    needTermDays: 'Enter the number of days.',
    needInstallmentAmount: 'Enter the amount of each payment.',
    needInstallmentCount: 'Enter how many payments there are.',
    needInstallmentEvery: 'Choose how often you pay.',
    needCustomGap: 'Enter the days between payments.',
    needDaysToFirstPayment: 'Enter the days until your first payment. If you are not sure, ask the lender.',
    needLender: 'Choose an answer. "Not sure" is fine.',
    needPercent: 'Enter the percentage, or choose "Not stated" below.',
    badPesos: 'Enter an amount in pesos, like 5,000.',
    badPesosOptional: 'Enter an amount in pesos, like 5,000, or leave it blank.',
    badPesosZero: 'Enter an amount in pesos, like 5,000. Enter 0 if there is none.',
    badDays: 'Enter a number of days above 0, like 30.',
    badCount: 'Enter a whole number of payments, like 4.',
    badPercent: 'Enter a percentage, like 5, or leave it blank.',
    moreThanLoan: 'This is more than the loan amount. Check both numbers.',
    separateTooBig: 'This is as much as the cash you get, or more. Check both numbers.',
    paysLess: 'You would pay back less than you get. Check the amounts.',
    labelsTooBig:
      'The interest and fees come to more than this loan costs you. Check them, or lower the cash you get if a fee is deducted.',
    rateNoCost:
      'The offer states a rate, but this repayment has no cost in it. Enter the full amount you pay back.',
    sumMismatch: 'The payments do not add up to the total. Check them again.',
  },

  /** Shown beside a number read from a pasted offer. */
  notes: {
    notFound: () => 'We could not find this in your text. Enter it yourself.',
    notClear: () => 'This is not one clear number. Enter it yourself.',
    notExact: () => 'The offer gives a limit or a starting point here. Enter your exact number.',
    notPesos: () => 'The offer gives a percentage here. Enter the amount in pesos.',
    notDays: () => 'The offer does not make the days clear. Enter them yourself.',
    listedTwice: () =>
      'Two of these are the same amount. Check if it is one charge listed twice, then enter the total.',
    forExtending: () => 'This is for extending the loan. Add it only if you plan to extend.',
    notInText: () => 'Not in your text.',
    cannotAdd: () => 'We could not add these up. Enter the total for the whole loan.',
    noMatch: (found: string) =>
      `We read ${found} here but could not match it to your text. Enter it if it is right.`,
    cashConflict: (stated: string, left: string) =>
      `The offer says you get ${stated}, but its deductions leave ${left}. Ask the lender which is right.`,
    chargeUntimed: () => 'The offer does not say when you pay this charge. Ask if it is taken from the cash.',
    oldLoan: (amount: string) => `${amount} of this pays your old loan, which is not a cost of this one. Enter the cash you get plus ${amount}.`,
    missedCharge: () => 'We may have missed this charge. If you pay it yourself, enter it here. If not, enter 0.',
    lessDeducted: (borrowed: string, deducted: string) => `Worked out: ${borrowed} less ${deducted} deducted.`,
    nothingTakenOff: () => 'The offer says nothing is taken off, so this is the whole loan.',
    countFromTerm: () => 'Worked out from how long the loan runs and how often you pay.',
    takeOff: () => 'Take these deductions off the loan amount.',
    cashNotInText: () => 'Not in your text. Type what reaches you after anything is deducted, or ask the lender.',
    keepSeparate: (fees: string) => `Do not take off the ${fees} you pay separately. We count it for you.`,
    plusAdded: (borrowed: string, added: string) => `Worked out: ${borrowed} plus ${added} added.`,
    sumConflict: (count: string, each: string, sum: string, total: string) =>
      `${count} payments of ${each} make ${sum}, but the offer says ${total} in total. Ask the lender which is right.`,
    loanChanged: () => 'You changed the loan amount. Enter this again.',
    feesChanged: () => 'You changed the fees or interest. Enter this again.',
    feesNotInText: () => 'Not in your text. Ask the lender, or enter 0 if there is none.',
  },

  result: {
    label: 'Result',
    costs: 'This loan costs you',
    costsAtLeast: 'This loan costs you at least',
    costsSample: 'This sample loan costs you',
    youGet: (cash: string) => `You get ${cash}`,
    cost: (cost: string) => `Cost ${cost}`,
    payBack: (total: string, days: string) => `You pay back ${total} in ${days}.`,
    separate: (fees: string) => `The ${fees} you pay separately is already taken off the cash you get.`,
    change: 'Not right? Change it',
    changeNumbers: 'Change the numbers',
    addFees: 'Add fees',
    licensed: 'Check if the lender is licensed',
    licensedAny: 'Check if a lender is licensed',
    licensedHint: "Search the app or company name on FLARE, the SEC's site on lenders. No login needed.",
    licensedOther: 'FLARE lists lending and financing companies. It does not list banks or co-ops.',
    ownOffer: 'Check your own offer',
    askTitle: 'Ask the lender first',
    askPasted: 'We did not find these in your text. Check the offer, then ask for the answers in writing.',
    askTyped: 'You have not entered these. If the offer does not say, ask for the answers in writing.',
    askSample: 'This sample leaves these out. In a real offer, ask for the answers in writing.',
    askUnclear: 'These are not clear yet. Ask for the answers in writing.',
    copy: 'Copy these questions',
    copied: 'Copied',
    copyFailed: 'We could not copy them. Select the questions above instead.',
    addAnswers: 'Got the answers? Add them here',
    limitsTitle: 'The four SEC price limits',
    limitsOver: 'Going over just one breaks the rules.',
    limitsText:
      'The SEC (Securities and Exchange Commission) limits what lenders can charge on loans of up to ₱10,000, for up to 4 months, with no collateral.',
    states: { over: 'Over', unclear: 'Unclear', 'not-checked': 'Not checked', within: 'Within' },
    limit: (rate: string) => `Limit ${rate}`,
    thisLoan: (rate: string) => `This loan ${rate}`,
    perMonth: 'Per month, based on the cash you get.',
    why: 'Why each limit got its result',
    how: 'How this is worked out',
    breaks: 'If the lender breaks the rules',
    reportAny: 'Report a lender',
    report: 'Report a lender to the SEC',
    reportHint: "The SEC's site for complaints, or call 14732",
    reportOther:
      'For a bank, complain to the Bangko Sentral ng Pilipinas (BSP). For a co-op, to the Cooperative Development Authority (CDA).',
    privacy: 'File a privacy complaint',
    privacyHint: 'National Privacy Commission, if the lender messages your contacts',
    another: 'Check another offer',
    disclaimer: 'Estimate, not legal advice. Based only on what you entered.',
    howCost:
      'The cost is everything you pay minus the cash you get. The monthly rate compares that cost with the cash you get, scaled to 30 days. With several payments you owe less after each one, so the rate is counted on what you still owe. That makes it higher than the cost divided by the cash and scaled to 30 days.',
    howRate: (rate: string, low: string, high: string) =>
      `For this loan that is ${rate}. 28 to 31 days count as one month, and up to four months are counted the same way. Counted in the other ways we check, compounded and on the exact payment dates, the rate is ${low === high ? 'the same.' : `between ${low} and ${high}. The result is unclear when these fall on different sides of the limit.`}`,
    howLimits:
      'The limits are 6% interest a month, 12% a month with fees, 5% a month on a late payment, and a total cost no higher than the amount borrowed. They cover loans from lending and financing companies that you can spend on anything, without collateral, of up to ₱10,000 for up to 4 months. They are set by',
    howRounding:
      'We still count a rate up to 0.01 points over a limit as within it, to allow for rounding. If the offer states an interest rate within the limit, and the interest differs from it only by rounding to whole pesos, up to half a peso for each payment, we use the stated rate. These are our choices, not SEC rules.',
    howFees:
      'A lender can call interest a fee. The monthly interest check then misses it, but the monthly rate with fees still counts it. The SEC bans relabelling fees, splitting a loan, changing its length or faking collateral to get around the limits.',
    howUneven:
      'Loans with unequal payments, or a first payment on an odd date, never get a pass on the monthly rate here. We call the rate over the limit only when it is over however we count it.',
  },

  explain: {
    huge: 'over 100,000%',
    names: {
      effective: 'Monthly rate with fees',
      nominal: 'Monthly interest',
      total: 'Total cost',
      late: 'Late penalty',
    },
    titles: {
      'over-cap': 'Over the SEC price limits',
      'may-be-over-cap': 'May be over the SEC price limits',
      'rate-not-checked': 'Cost only, rate not checked',
      'within-caps-so-far': 'Within the SEC price limits so far',
      'within-caps': 'Within the SEC price limits',
      'caps-may-not-apply': 'The SEC price limits may not cover this loan',
    },

    above: (limit: string) => `above the ${limit} limit`,
    times: (times: string, limit: string) => `${times} times the ${limit} limit`,
    hugeTimes: (limit: string) => `over 10,000 times the ${limit} limit`,

    // The line under the verdict.
    overEffective: (how: string) => `With fees, the monthly rate is ${how}.`,
    overNominal: (how: string) => `The monthly interest is ${how}.`,
    overTotal: 'It costs more than the amount borrowed.',
    overLate: (how: string) => `The late penalty is ${how}.`,
    alsoOver: (names: string) => `Also over the limit: ${names}.`,
    interestUnknown: 'We do not know how much of the cost is interest. That limit is 6% a month.',
    notClear: (names: string) => `The offer is not clear enough to rule it out. Unclear: ${names}.`,
    countingOnly: (names: string) => `Over or within the limit, depending on how this is counted: ${names}.`,
    notRated: (reason: string) => `${reason}, so we could not check the monthly rate in full. This is not a pass.`,
    allPass: 'All four limits pass.',
    threePass: 'The late penalty was not checked. The other three limits pass.',
    notLicence: 'This does not mean the lender is licensed. Check that first.',
    notCovered: (reasons: string) =>
      `${reasons}, so we did not check it against the limits. The cost above comes from the numbers you entered.`,
    reasons: {
      company: 'the lender is not a lending or financing company',
      collateral: 'it has collateral',
      singleUse: 'the money can only be used for one thing',
      takenBefore: 'it was taken before April 1, 2026',
      amount: 'it is over ₱10,000',
      term: 'it is longer than 4 months',
    },

    // What we took to be true.
    assumed: (noFees: unknown, company: unknown) =>
      `We assumed ${company ? 'a lending or financing company, ' : ''}${noFees ? 'no extra fees, ' : ''}no collateral, cash for any use, and a loan taken, renewed or restructured on or after April 1, 2026.`,
    noFeesCounted: 'No extra fees are counted. If there are any, it costs more.',

    // Why the rate is not checked in full. The start of a sentence.
    oddFirst: 'The wait for the first payment does not match the gap between payments',
    unequal: 'The payments are not equal',
    noRate: (reason: string) => `${reason}, so we could not check this limit in full.`,

    // Short lines in the list of limits.
    interestUpTo: (high: string, limit: string) =>
      `We do not know how much of the cost is interest. It could be up to ${high} a month. The limit is ${limit}.`,
    shortRate: (rate: string, limit: string) => `${rate} a month. The limit is ${limit}.`,
    shortRange: (low: string, high: string, limit: string) =>
      `Between ${low} and ${high} a month. The limit is ${limit}.`,
    shortTotal: (cost: string, most: string) =>
      `${cost} before any late penalty. The most allowed is ${most}, penalties included.`,
    shortTotalOver: (cost: string, most: string) => `${cost}. The most allowed is ${most}, penalties included.`,
    lateMissingShort: 'You have not added a late penalty.',

    // Full reasons.
    effectiveOver: (rate: string, how: string) => `${rate} a month on the cash you get, ${how}.`,
    effectiveWithin: (rate: string, limit: string) => `${rate} a month on the cash you get. The limit is ${limit}.`,
    effectiveConflict: (rate: string, stated: string) =>
      `Your amounts come to ${rate} a month, but the offer states ${stated}. Check the amounts, or ask the lender which is right.`,
    effectiveStated: (stated: string, limit: string) =>
      `The offer states ${stated}. The limit with fees is ${limit} a month.`,
    effectiveNoPeriod: (rate: string, limit: string) =>
      `The offer says ${rate} without saying per day, month or loan. The limit with fees is ${limit} a month. Ask the lender which one it is.`,
    effectiveRange: (low: string, high: string, limit: string) =>
      `Between ${low} and ${high} a month, depending on how it is counted. The limit is ${limit}.`,

    statedOver: (rate: string, how: string) => `The rate the offer states comes to ${rate} a month, ${how}.`,
    pesosOver: (rate: string, how: string) => `The pesos called interest come to ${rate} a month, ${how}.`,
    statedWithin: (rate: string, limit: string) =>
      `The rate the offer states comes to ${rate} a month. The limit is ${limit}.`,
    allFees: 'The whole cost is entered as fees. The monthly rate with fees still counts it.',
    noInterest: 'This loan has no interest.',
    interestAtMost: (rate: string, limit: string) => `No more than ${rate} a month. The limit is ${limit}.`,
    noPeriod: (rate: string, limit: string) =>
      `The offer says ${rate} interest without saying per day, month or loan. The limit is ${limit} a month. Ask the lender which one it is.`,
    noKind: (rate: string, limit: string) =>
      `The offer says ${rate} without saying if that is the interest rate. The limit on interest is ${limit} a month. Ask the lender what the rate covers.`,
    between: (low: string, high: string) => `Between ${low} and ${high} a month`,
    upTo: (high: string) => `Up to ${high} a month`,
    statedUpTo: (stated: string, high: string) => 
      `The rate the offer states comes to ${stated} a month, but it could be up to ${high}`,
    labels: (range: string, limit: string) =>
      `${range}, depending on which charges are interest. The limit is ${limit}.`,
    counting: (range: string, limit: string) =>
      `${range}, depending on whether it is counted on the whole loan or on what you still owe. The limit is ${limit}.`,
    countingDays: (range: string, limit: string) =>
      `${range}, depending on whether the days are counted exactly or in whole months. The limit is ${limit}.`,
    labelsAndCounting: (range: string, limit: string) =>
      `${range}, depending on which charges are interest and on whether it is counted on the whole loan or on what you still owe. The limit is ${limit}.`,

    totalOver: (cost: string, borrowed: string) =>
      `${cost} to borrow ${borrowed}. The cost may not be more than the amount borrowed.`,
    totalWithin: (cost: string, borrowed: string) =>
      `${cost} to borrow ${borrowed}. The most allowed is the same as the amount borrowed, late penalties included.`,

    atLeast: (rate: string) => `at least ${rate}`,
    atMost: (rate: string) => `no more than ${rate}`,
    lateOver: (rate: string, how: string) => `${rate} a month of the late payment, ${how}.`,
    lateWithin: (rate: string, limit: string) => `${rate} a month of the late payment. The limit is ${limit}.`,
    lateNone: 'The offer says there is no late penalty.',
    lateBase: (low: string, high: string, limit: string) =>
      `Between ${low} and ${high} a month, depending on whether it is charged on the late payment or the loan amount. The limit is ${limit} of the late payment. Ask the lender which one it is.`,
    lateDifferent:
      'The payments differ, so the penalty cannot be compared with each one. Ask the lender for the penalty on each payment in pesos.',
    lateCannot:
      'The penalty could not be turned into a monthly cost. Ask the lender what one day late costs in pesos.',
    lateMissing:
      'No late penalty is entered. If the offer does not state one, ask the lender for it in writing.',

    // The rate the offer states, beside the real one.
    says: (rate: string) => `The offer says ${rate}`,
    saysNoPeriod: (rate: string) => `The offer says ${rate}, without saying per day, month or loan`,
    noCompare: (says: string) =>
      `${says}. It cannot be compared with your amounts, because we have no exact monthly rate for this loan.`,
    comesTo: (says: string, rate: string) => `${says}. Your amounts come to ${rate} a month on the cash you get.`,
    matches: (says: string) => `${says}, and your amounts match it.`,
    reallyPay: (says: string, rate: string) => `${says}. You really pay ${rate} a month on the cash you get.`,
    checkAmounts: (says: string, rate: string) =>
      `${says}, but your amounts come to ${rate} a month. Check the amounts you entered.`,
    checkPesos: (says: string, stated: string, cost: string) =>
      `${says}, which is ${stated}, but the cost comes to ${cost}. Check the amounts you entered.`,

    // Questions for the lender.
    askSplit: (cost: string) => `How much of the ${cost} is interest, and how much is fees?`,
    askFees: 'Are there other fees I pay separately?',
    askLate: 'What is the penalty if I pay late?',
    askLateBase: 'Is the late penalty charged on the late payment, or on the loan amount?',
    askLateDay: 'How much in pesos is the penalty for paying one day late?',
    askLateEach: 'How much in pesos is the late penalty on each payment?',
    askCounting: 'Is the interest counted on the whole loan, or on what I still owe?',
    askPeriod: (rate: string) => `Is the ${rate} rate per day, per month or for the whole loan?`,
    askKind: (rate: string) => `Is ${rate} the interest only, or does it include fees?`,
    askWhich: (stated: string, real: string) =>
      `Your offer says ${stated}, but the amounts come to ${real} a month. Which is right?`,
    askRate: 'What is the effective monthly rate of this loan?',
  },
}
