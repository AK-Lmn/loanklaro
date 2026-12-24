/**
 * What the offer's own words say about a number the AI copied.
 *
 * A wrong number that looks right is worse than a blank box, because the borrower is asked about a blank one.
 * So whenever the words leave room for doubt, these functions answer with the doubt.
 */
import type { FormValues } from '../form'
import type { Charge } from './extracted'
import {
  allClauses, aroundNumber, clauseOf, clauseOfNumber, clausesAt, clausesOf, hasUnit, inContext, isEachUnit, isTwiceAMonth, leadInto, mentionsIn, numbersIn, quoteIsIn,
  readOnce, sentenceBefore, sentenceOf, sentencesAfter, sentencesIn, SEVERAL_WEEKDAYS, soleNumber, type Mention,
} from './words'

const PERCENT = String.raw`(?:%|℅|per ?cent|pe?rcnt|pct|p[ou]r ?[sc][iy]{0,2}[ei]nto)`
export const HAS_PERCENT = new RegExp(PERCENT, 'i')
export const THEN_PERCENT = new RegExp(String.raw`^\s*${PERCENT}`, 'i')
/** The words for how often in "% per month", "% p.a." and "% interest monthly". */
export const THEN_PERCENT_FOR = new RegExp(
  String.raw`^\s*${PERCENT}\s*\)?\s*(?:(?:interest|interes|tubo|rate|flat|fixed|simple|add-on|na|ng|po)\s+){0,3}((?:(?:per|an?|kada|bawat|every|each|sa)\s+|\/\s?)?\p{L}+(?:\.\p{L})?)`,
  'iu',
)
// "Interest (%): 5"
const PERCENT_BEFORE = new RegExp(String.raw`(?<!\d\s?)${PERCENT}\s*\)?\s*[:=|-]?\s*$`, 'i')
export const isPercentage = ({ before, after }: Mention) => THEN_PERCENT.test(after) || PERCENT_BEFORE.test(before)
export const HAS_PESOS = /₱|php|peso|piso/i

// Ranges and limits

// "Up to 25,000" and "as low as 1%" advertise. They are not this borrower's terms.
const LIMIT_BEFORE =
  /(?<!\p{L})(?:up ?to|hanggang|as (?:low|high|little|much) as|kasing ?baba|(?<!(?:deducted|taken|less|kaltas|bawas) )from|start(?:s|ing)?(?: (?:at|from))?|mula|min(?:imum)?|max(?:imum)?|at (?:least|most))\.?\s*(?:ng|na|sa|of|is|:)?\s*(?:₱|php|p)?\s*$/iu

export const isLimit = ({ before }: Mention) => LIMIT_BEFORE.test(before)

/** "6. Payment schedule: 12 monthly payments" does not mean 6 of anything. */
export const isListNumber = ({ before, after }: Mention) => /(?:^|\n)[ \t]*$/.test(before) && /^[.)]\s+\p{L}/u.test(after)

const WHICHEVER = /whichever|alin(?:man)? (?:po )?(?:ang|sa)/iu

/** "₱500 or 5%, whichever is higher": neither is the number. */
export const isOneOfTwo = (quote: string, text: string) => WHICHEVER.test(sentenceOf(quote, text))

const SIGN = String.raw`(?:₱|php|(?<!\p{L})p)?\s*`
const SIGN_BEFORE = /(?:₱|php|(?<!\p{L})p)\s*$/iu
const THEN_PESOS = /^\s*(?:pesos?|piso|php)(?!\p{L})/iu
const TIME = String.raw`(?:days?|weeks?|wks?|months?|mos?|years?|(?:na\s+)?(?:araw|linggo|buwan|taon))(?![\p{L}-])`
const THEN_TIME = new RegExp(String.raw`^[\s-]*${TIME}`, 'iu')
const JOINED = new RegExp(
  String.raw`^\s*(?:${PERCENT}|pesos?|piso|php|${TIME})?\s*(-|~|\/|(?<!\p{L})(?:up ?to|to|hanggang|or|o|and|at)(?!\p{L}))\s*${SIGN}$`,
  'iu',
)
const BETWEEN = new RegExp(String.raw`(?<!\p{L})(?:between|from|mula|pagitan ng)\s*${SIGN}$`, 'iu')
// "Jan 15, 2027 - ₱2,500", "01/30/2027 - ₱5,600", "Day 10 - 5k": a date or a count, and then the amount.
const DATE_OR_COUNT = new RegExp(
  String.raw`(?:(?<!\p{L})(?:jan|feb|peb|mar|apr|abr|may|jun|hun|jul|hul|aug|ago|sep|set|oct|okt|nov|dec|dis)\p{L}*\.?[\s\d,]{1,10}|\d[/-]\d{1,2}[/-]\d{2,4}|(?:(?<!\p{L})(?:month|mo|buwan|week|wk|linggo|day|araw|step|payment|hulog|give|instal\p{L}*|no|of)\.?|#)\s*\d{1,2})\s*[-~]\s*${SIGN}$`,
  'iu',
)

type Kind = 'percent' | 'time' | 'pesos' | 'plain'

function kindOf({ before, after, isScaled }: Mention): Kind {
  if (THEN_PERCENT.test(after)) return 'percent'
  if (THEN_TIME.test(after)) return 'time'
  return SIGN_BEFORE.test(before) || THEN_PESOS.test(after) || isScaled ? 'pesos' : 'plain'
}

/** Whether a number with no sign or unit can be the same kind of thing as the number beside it. */
function canBe(plain: Mention, other: Mention, kind: Kind): boolean {
  if (kind === 'percent') return plain.value <= 100
  if (kind === 'time') return plain.value <= other.value
  // "Loan 1 - ₱5,000" starts with a label, but "5-10k" means thousands.
  return plain.value >= 100 || (other.isScaled && !SIGN_BEFORE.test(other.before))
}

/** Two ends of a range, or two choices: "5,000 to 10,000", "1-6%", "₱200 or ₱300". */
function isRange(first: Mention, second: Mention): boolean {
  const [, join = ''] = JOINED.exec(first.after.slice(0, second.start - first.end)) ?? []
  if (join === '' || DATE_OR_COUNT.test(second.before)) return false
  if (/^(?:and|at)$/i.test(join) && !BETWEEN.test(first.before)) return false
  // "₱10,000 - ₱1,000 fee" is a sum.
  if (join === '-' && first.value > second.value) return false
  const kinds = [kindOf(first), kindOf(second)] as const
  if (kinds[0] === kinds[1]) return kinds[0] !== 'plain' || first.value >= 100 === second.value >= 100
  if (kinds[0] === 'plain') return canBe(first, second, kinds[1])
  return kinds[1] === 'plain' && kinds[0] !== 'time' && canBe(second, first, kinds[0])
}

export function isInRange(mention: Mention): boolean {
  const { previous, next } = mention
  return (previous !== undefined && isRange(previous, mention)) || (next !== undefined && isRange(mention, next))
}

// Charges

const EVERY_NEW_LOAN = String.raw`\s?(?:cent|(?:new\s|bagong\s)?(?:loan|utang|transaction|release|application)|u?umu?utang|uutang|mag-?loan|hihiram|(?:ma-?)?late)`
const REPEATS = new RegExp(
  String.raw`(?<!\p{L})(?:(?:per|kada|bawat|tuwing|every|each)(?!${EVERY_NEW_LOAN})|daily|weekly|wkly|monthly|mthly|yearly|annual(?:ly)?|arawang?|lingguhang?|buwanang?|(?:araw|linggo|buwan)(?:[- ](?:araw|linggo|buwan)|2)|an? (?:day|week|month|year)|(?<=\d\s?(?:%|k|pesos?|piso)?\s(?:sa\s)?)isang (?:araw|linggo|buwan))(?!\p{L})|\/\s?(?:\d+\s*)?(?:day|week|wk|mo|month|araw|linggo|buwan|hulog|cut)|(?<=%\s?(?:interest\s)?)p\.?\s?[am](?!\p{L})`,
  'iu',
)
const TIMES_AFTER = /^\s*(?:%|percent|pesos?|piso)?\s*\(?\s*(?:[x×*]|times)\s*\d{1,2}(?![\d.,]*\d)/iu
const TIMES_BEFORE = new RegExp(String.raw`(?<![\d.,])\d{1,2}\s*(?:${TIME})?\s*(?:[x×*]|times)\s*${SIGN}$`, 'iu')

export const saysRepeated = (words: string) => REPEATS.test(words)

const ROUND = String.raw`(?:₱|php|p)?\s?(?:isang\s+)?(?:libo(?:ng)?|daan(?:g)?|1k|1,?000|100|(?:one\s+|a\s+)?(?:thousand|hundred))(?![\d\p{L}]|,\d|\s*(?:days?|araw))`
// "₱200 sa isang libo", "150/libo", "₱2 per day per ₱1,000": the more you borrow or owe, the more you pay.
const FOR_EACH_AFTER = new RegExp(String.raw`^[^.;\n\d]{0,25}?(?:\/\s?|(?<!\p{L})(?:sa|per|every|each|kada|bawat)\s+)${ROUND}`, 'iu')
const FOR_EACH_BEFORE = new RegExp(String.raw`(?<!\p{L})(?:sa|per|every|each|kada|bawat)\s+${ROUND},?\s+(?:\p{L}+\s+){0,2}(?:₱|php|p)?\s*$`, 'iu')
export const isForEachRoundAmount = (quote: string, text: string, amount: number) =>
  mentionsIn(quote, text, amount).some(({ before, after }) => FOR_EACH_AFTER.test(after) || FOR_EACH_BEFORE.test(before))

// "Each payment is ₱1,500 principal and ₱150 interest."
const EACH_PAYMENT = /^\s*(?:each|every|bawat|kada)\s+(?:payment|instal\p{L}*|hulog|bayad|gives?)/iu

const ON_EACH_PAYMENT = /(?<!\p{L})(?:each|every|bawat|kada|per)\s+(?:payment|instal\p{L}*|hulog|bayad|gives?)(?!\p{L})/iu

/** "Kada hulog may dagdag na 25 transfer fee": each payment is larger than the amount beside it. */
export function isOnTopOfEachPayment(quote: string, text: string): boolean {
  const clause = clauseOf(quote, text)
  return ON_EACH_PAYMENT.test(clause) && ADDED.test(clause) && !/includ|kasama/i.test(clause)
}

/** "₱900 per month" and "₱900 x 3": only a part of the charge. */
export function isPartOfCharge(quote: string, text: string, amount: number): boolean {
  return (
    EACH_PAYMENT.test(sentenceOf(quote, text)) ||
    REPEATS.test(clauseOfNumber(quote, text, amount)) ||
    isForEachRoundAmount(quote, text, amount) ||
    mentionsIn(quote, text, amount).some(({ before, after }) => TIMES_AFTER.test(after) || TIMES_BEFORE.test(before))
  )
}

const INTEREST = /interest|interes|tubo|patong/i
// In a loan disclosure this covers interest too.
const FINANCE_CHARGE = /finance charge/i
const FEE = /(?<!\p{L})(?:fees?|p\.?f\.?|proc)(?!\p{L})|charge|insurance|singil|processing|documentary|notar|membership|(?<!\p{L})(?:service(?!\s+(?:hours?|cent|hotline))|stamps?|dst)(?!\p{L})/iu

// "₱200 libre", "₱200 is free of charge". Not "₱200, free ID lace".
const FREE = String.raw`(?:free|libre|walang bayad)(?=[ \t]*(?:[.,;:!)|\n]|$)|[ \t]+(?:of charge|na|po|muna|today|now|ngayon|this))`
// "Libre ang processing fee na ₱240". Not "hassle-free" or "feel free".
const FREE_BEFORE = /(?<![\p{L}-]|feel )(?:free|libre|walang bayad)[ \t]+(?:[^\s.,;:!]+[ \t]+){0,4}(?:₱|php|p)?\s*$/iu
const IS_FREE = new RegExp(String.raw`^[ \t]*(?:pesos?|piso|php)?[ \t,:(-]*(?:(?:is|ay|na|now)[ \t]+)?${FREE}`, 'iu')

// "Waived for renewal clients" may not be for this borrower.
const WAIVED_AFTER =
  /^[ \t]*(?:pesos?|piso|php)?[ \t,:(-]*(?:(?:is|ay|na|now|currently)[ \t]+)?waiv\p{L}*(?!\p{L}|[ \t]+(?:if|when|on|only|kung|kapag|pag|para|sa|after|once|for(?![ \t]+(?:you|this|today|all))))/iu
const WAIVED_BEFORE = /^(.*?)waiv\p{L}*[ \t]+(?:\S+[ \t]+){0,4}(?:₱|php|p)?\s*$/iu

const isWaivedHere = ({ before, after }: Mention): boolean => {
  const [rest = ''] = after.split(/[.;\n]/)
  const isFree = !CONDITION.test(rest) && (IS_FREE.test(after) || FREE_BEFORE.test(before.split('\n').at(-1) ?? ''))
  // In "Application fee waived, service fee ₱900" the word goes with the fee before it.
  const [, earlier = ''] = WAIVED_BEFORE.exec(before.split('\n').at(-1) ?? '') ?? [undefined, 'fee']
  return WAIVED_AFTER.test(after) || !FEE.test(earlier) || isFree
}

/** "Processing fee ₱425 - WAIVED": nobody pays it. */
export const isWaived = (quote: string, text: string, amount: number) => mentionsIn(quote, text, amount).some(isWaivedHere)

type Label = 'interest' | 'fee' | undefined

function labelIn(words: string): Label {
  const isInterest = INTEREST.test(words)
  if (isInterest === FEE.test(words) || FINANCE_CHARGE.test(words)) return undefined
  return isInterest ? 'interest' : 'fee'
}

/** What the offer itself calls the charge, in the quote or just before it. Never the AI's opinion. */
export const labelOf = (quote: string, text: string): Label => labelIn(quote) ?? labelIn(leadInto(quote, text))

/** "Bring ₱650" has no name of its own when the notary's ₱400 and the bank's ₱250 follow. */
export const isNamed = (quote: string, text: string, amount: number) => labelIn(clauseOfNumber(quote, text, amount)) !== undefined

const NO_EARLY_FEE = /(?<!\p{L})(?:no|without|walang)\s+(?:pre-?\s?termin|pre-?payment|early)\p{L}*(?:\s+\p{L}+)?/giu
const BEFORE_RELEASE = /(?:before|bago)\s.{0,30}releas|(?<!\p{L})muna(?!\p{L})/iu
const NOT_A_COST = /attorney|lawyer|abogado|liquidated|litigation|pre-?\s?termin|pre-?payment|early (?:re)?payment/iu

/** Fees for a court case or for ending the loan early are not what this loan costs. */
export function isOtherCost(quote: string, text: string): boolean {
  if (!NOT_A_COST.test(clauseOf(quote, text).replace(NO_EARLY_FEE, ' '))) return false
  // A lawyer who writes the contract is paid now, by this borrower.
  const sentence = sentenceOf(quote, text)
  return !BEFORE_RELEASE.test(sentence) && !DEDUCTED.test(sentence.replace(NOT_DEDUCTED, ' '))
}

const OF_SOMETHING_ELSE =
  /^\s*(?:%|per ?cent)\s*(?:(?:vat|value.added|tax|buwis)(?!\p{L})|(?:of|ng|sa)\s+(?:(?:the|ang|your|each|every|first|unang|bawat|total|monthly|all)\s+){0,3}(?:interest|tubo|fees?|charges?|instal\p{L}*|hulog|payments?|amorti\p{L}*))/iu

/** "12% VAT" and "10% of the interest" are not percentages of the loan. */
export const isOfSomethingElse = (quote: string, text: string, amount: number) =>
  mentionsIn(quote, text, amount).some(({ after }) => OF_SOMETHING_ELSE.test(after))

const OLD_LOAN =
  /(?<!\p{L})(?:old|previous|existing|outstanding|remaining|luma(?:ng)?|dati(?:ng)?|naunang)\s+(?:(?:mong|mo|na|your)\s+)?(?:loan|utang|balance|balanse|account)/iu

/** "Less old loan balance 3,000" pays a debt the borrower already had. It is not a cost of this loan. */
export const isOldLoan = (quote: string, text: string) => OLD_LOAN.test(`${leadInto(quote, text)} ${clauseOf(quote, text)}`)

const FROM_LOAN = String.raw`from\s+(?:(?:the|your|ang)\s+)?(?:(?:loan|gross|cash)\s+)?(?:proceeds|loan|cash|principal)`
const TAKEN = String.raw`(?:deduct|k(?:in)?altas|b(?:in)?awas|taken\s+(?:out|off)(?!\p{L})|(?:taken|collected|withdrawn|subtracted)\s+${FROM_LOAN})`
const DEDUCTED = new RegExp(String.raw`${TAKEN}|(?<!\p{L})(?:less(?!\s+than)|minus|net|withh[eo]ld)(?!\p{L})`, 'iu')
// "Is not deducted from the loan", "no other deductions". The words between must not start something new.
const NOT_DEDUCTED = new RegExp(
  String.raw`(?<!\p{L})(?:no|zero|without|wa?la(?:ng|y)?|hindi|di|never|not|nothing|none|(?:do|does|did|wo)n't)\s+(?:(?!(?:and|but|at|pero|kaya|tapos|then|with|may|collateral|requirements?|co-?maker)(?!\p{L}))[^\s,;:.!?\d₱%]+\s+){0,5}?[^\s,;:.!?\d₱%]*${TAKEN}\p{L}*`,
  'giu',
)
// Paid early, but it can be taken from the cash or paid by the borrower.
const UPFRONT = /(?<!\p{L})(?:up ?front|in advance)(?!\p{L})/iu
const ADDED = /(?<!\p{L})(?:add(?:ed|s|ing|itional)?|plus|on top)(?!\p{L})|\+|dagdag|patong|kasama|includ/iu
const HANDED_OVER = /(?<!\p{L})(?:pay|paid|payable|(?:ba)?bayaran|magbabayad|bayad (?:mo|nyo|ninyo|sa)|settle|shoulder(?:ed)?|collected|in cash|ibi?bigay mo|i?aabot|bring|dalhin)(?!\p{L})/iu
const PAID_IN_CASH = /(?<!\p{L})(?:in cash|cashier|counter|directly to|prior to .{0,15}releas|(?:up)?on (?:signing|application|filing))/iu
const PAID_FIRST =
  /(?<!\p{L})(?:muna|separate(?:ly)?|hiwalay|bukod|bago|first(?! (?:payment|installment|due|hulog)))(?!\p{L})|before .{0,30}releas/iu

// "Is taken out first" and "ibabawas muna" say what happens to the cash.
const TAKEN_FIRST = new RegExp(String.raw`${TAKEN}\p{L}*\s+(?:(?:na|po|agad)\s+){0,2}(?:first|muna)(?!\p{L})`, 'giu')

const ABOUT_THIS = /^(?:this|it|ito|hindi\s+(?:(?:po|na)\s+)?ito)(?!\p{L})/iu
const ABOUT_THESE = /^(?:(?:all\s+)?(?:of\s+)?these|both|(?:ang\s+)?(?:lahat\s+ng\s+)?mga\s+ito|hindi\s+(?:(?:po|na)\s+)?ibabawas ang mga ito)(?!\p{L})/iu
const SAYS_WHEN = new RegExp(String.raw`${TAKEN}|pay|paid|bayad|bayar|add|dagdag`, 'iu')

/** What the offer says about a charge: its own sentence, and a later "These will be deducted" when only a list stands between. */
function aboutCharge(quote: string, text: string): string {
  const later = sentencesAfter(quote, text).slice(0, 6)
  const at = later.findIndex((sentence) => ABOUT_THESE.test(sentence) || numbersIn(sentence).length === 0)
  const next = [later[0], later[at]].find((sentence, far) => {
    const isAbout = sentence !== undefined && (ABOUT_THESE.test(sentence) || (far === 0 && ABOUT_THIS.test(sentence)))
    return isAbout && SAYS_WHEN.test(sentence)
  })
  return [sentenceOf(quote, text), next].filter(Boolean).join('. ')
}

// A payment taken from the borrower's salary or savings is not taken from the loan.
const PAY = String.raw`(?:salary|payroll|sahod|su?weldo|payday|savings|atm)`
const FROM_PAY = new RegExp(
  String.raw`${PAY}[\s-]*(?:na\s+)?${TAKEN}\p{L}*|${TAKEN}\p{L}*\s+(?:po\s+)?(?:from|sa|ng|on)\s+(?:(?:your|the|iyong|inyong|ang|monthly)\s+)*${PAY}`,
  'giu',
)

/** In "kaltas 100 sf tubo 250" only the first amount is said to be taken off. */
function standsAlone(quote: string, text: string): boolean {
  return mentionsIn(quote, text, soleAmount(quote)).some(({ before, start, previous }) => {
    if (!previous || start - previous.end > before.length) return false
    const between = before.slice(before.length - (start - previous.end))
    return !DEDUCTED.test(between) && !/[,;:/&+\n.]|(?<!\p{L})(?:and|at|plus|saka)(?!\p{L})/iu.test(between)
  })
}
const soleAmount = (quote: string) => numbersIn(quote).at(-1) ?? NaN

/** The models mix these up, and it changes the cash the borrower gets. So the offer's own words decide. */
export function whenPaid({ paid, quote, charged }: Charge, text: string): Charge['paid'] {
  const sentence = aboutCharge(quote, text).replace(FROM_PAY, ' ')
  // Interest is on top of the loan unless the offer says otherwise. A one-time fee may as well be taken off.
  const isOneFee = charged === 'once' && !saysRepeated(quote) && labelOf(quote, text) === 'fee'
  if (paid === 'added') {
    // "Interest of ₱600 is deducted in advance", whatever the AI made of it.
    if (labelOf(quote, text) === 'interest' && DEDUCTED.test(inContext(quote, text)) && !ADDED.test(inContext(quote, text))) return 'deducted'
    return isOneFee && !ADDED.test(sentence) ? 'not-stated' : paid
  }
  if (paid === 'not-stated') return paid
  const isDeducted = DEDUCTED.test(sentence.replace(NOT_DEDUCTED, ' '))
  const isKeptApart = paid === 'separately' && sentence.replace(NOT_DEDUCTED, ' ') !== sentence && !ADDED.test(sentence)
  const isFirst = PAID_FIRST.test(sentence.replace(TAKEN_FIRST, ' ')) || isKeptApart
  if (isDeducted && labelOf(quote, text) === 'interest') {
    // "Less 3% PF plus interest 500"
    const near = leadInto(quote, text) + quote
    if (ADDED.test(near) && !DEDUCTED.test(near)) return 'added'
    if (standsAlone(quote, text)) return 'not-stated'
  }
  // "Pay the ₱300 notarial fee at the branch; the ₱500 fee is deducted": only the second one is.
  const own = clauseOf(quote, text)
  if (isDeducted && HANDED_OVER.test(own) && !DEDUCTED.test(own) && DEDUCTED.test(sentenceOf(quote, text))) return isFirst || paid === 'separately' ? 'separately' : 'not-stated'
  // "₱500 is deducted" in another clause is about that amount. The AI says this one is apart, so we ask.
  const isAboutAnother = clausesOf(quote, text).some((words) => DEDUCTED.test(words) && numbersIn(words).length > 0)
  if (isDeducted && paid === 'separately' && !isFirst && !DEDUCTED.test(own) && isAboutAnother) return 'not-stated'
  if (isDeducted && !isFirst) return 'deducted'
  if (paid === 'separately' && PAID_IN_CASH.test(sentence)) return paid
  if (isDeducted || UPFRONT.test(sentence)) return paid
  return isFirst ? 'separately' : 'not-stated'
}

// Cash received

const SAYS_NOTHING = String.raw`(?:no|zero|without|wa?la(?:ng|y)?|hindi|never|not|nothing|(?:do|does|wo)n't)`
const HELPER = String.raw`(?:any|amount|money|is|are|will|be|being|to|we|do|does|upfront|advance|po|pong|na|nang|pa|pang|rin|ring|din|ding|naman|namang|kami|kaming|namin|naming|ka|kang|kayo|kayong|mo|ano\s?mang|anumang|anuman|kahit|dito|agad|talaga|talagang)`
const FEES_OR = String.raw`(?:(?:processing|service|admin|late)\s+)?(?:pf|fees?|charges?|interest|tubo|singil),?\s+(?:or|o|nor)`
// "No deductions", "walang ikakaltas", "nothing will be taken out". Not "no hidden deductions": that admits some.
const NOTHING_TAKEN = new RegExp(
  String.raw`(?<!\p{L})${SAYS_NOTHING}\s+(?:(?:${HELPER}|${FEES_OR})\s+){0,5}(?:i(?:ki)?)?(?:na|ma|nag|mag)?(?:ka|ba|bina|i?ka)?${TAKEN}\p{L}*|(?<!\p{L})(?:releas|disburs|credit)\p{L}*\s+in\s+full(?!\p{L})`,
  'giu',
)
const UNLESS = /(?<!\p{L})(?:re-?loan|renewals?|next loan|susunod|except|maliban|bukod|other than|aside|puwera|kundi|unless|if|when|once|kung|kapag|pag|basta)(?!\p{L})/iu
const PAY_DEDUCTIONS = /(?:number\s+of|per|each|every|equal|monthly|\d\)?)\s+deductions?|(?:na|ma)kaltasan/giu

/** The text with other deductions blanked out: those from a salary, and those only asked about. Every place stays the same. */
function aboutTheCash(text: string): string {
  const blank = (found: string) => ' '.repeat(found.length)
  const asked = text.replace(/[^.!?\n]*\?/g, blank)
  const kept = asked.replace(FROM_PAY, blank)
  return kept === asked ? kept : kept.replace(PAY_DEDUCTIONS, blank)
}

const mentionsDeduction = (words: string) => DEDUCTED.test(words.replace(NOT_DEDUCTED, ' '))

/** The offer's own words that nothing is taken off the loan, unless it also says something is. */
export function nothingTakenOff(text: string): string | undefined {
  const words = aboutTheCash(text)
  if (mentionsDeduction(words)) return undefined
  return [...words.matchAll(NOTHING_TAKEN)].find(({ index, 0: found }) => {
    const [rest = ''] = words.slice(index + found.length).split(/[.!?](?=\s|$)|\n/)
    const before = words.slice(0, index).split(/[.!?](?=\s|$)|\n/).at(-1) ?? ''
    // "We do not deduct interest in advance" says nothing about the fees.
    return !UNLESS.test(rest) && !UNLESS.test(before) && !/^\s*(?:the\s+|ang\s+)?(?:interest|tubo|insurance)(?!\p{L})/iu.test(rest)
  })?.[0]
}

const RECEIVED = new RegExp(
  [
    'rec[ei]{2}v', 'tatanggap', 'natanggap', 'tanggapin', 'ma?ku?kuha', 'papasok', 'iaabot', 'ibibigay', 'hawak mo', 'cash ?out', 'proceeds', 'in hand',
    String.raw`you(?:'ll| will| can)? get`,
    String.raw`(?<!\p{L})get\s+${SIGN}\d[\d,.]*\s?k?(?!\p{L}|\s*(?:loan|utang))`,
    String.raw`(?:will be|be)\s+(?:released|disbursed|credited|transferred|deposited|sent)`,
    String.raw`(?<!\p{L})(?:we|we'll|we will|will)\s+(?:release|disburse|transfer|deposit|send)`,
    String.raw`i(?:pa)?papadala\s+(?:po\s+)?(?:namin|ko)`,
    String.raw`(?:releas|disburs)\p{L}*\s+(?:\S+\s+){0,3}?in full`,
  ].join('|'),
  'iu',
)

const NAMES_LOAN = /(?<!\p{L})(?:(?:re)?loan|pautang|utang|hiram|hinihiram|borrow|principal|approved)/iu
const NAMES_CASH = /(?<!\p{L})(?:net|cash|releas|disburs|less|bawas|kaltas)/iu

/** "₱80,000 po ang approved" is the loan, not what reaches the borrower. */
export function isLoanNotCash(quote: string, text: string): boolean {
  const clause = clauseOf(quote, text)
  return NAMES_LOAN.test(clause) && !NAMES_CASH.test(clause) && !RECEIVED.test(sentenceOf(quote, text))
}

/** "Net cash to you 10,500" is what is left of the loan, not the loan. */
export function isCashNotLoan(quote: string, text: string): boolean {
  const clause = clauseOf(quote, text)
  const isCash = RECEIVED.test(clause) || /(?<!\p{L})net(?!\p{L})|^\s*(?:amount )?(?:released|disbursed|take[- ]?home)/iu.test(clause)
  if (!isCash || NAMES_LOAN.test(clause)) return false
  const isLargerLoan = ({ own }: { own: string }) => NAMES_LOAN.test(own) && numbersIn(own).some((amount) => amount > Math.max(...numbersIn(clause)))
  return mentionsDeduction(aboutTheCash(text)) || allClauses(text).some(isLargerLoan)
}

const LIMIT_NAME = /(?:credit|loan)\s*(?:limit|line)|available credit|max\p{L}*\s+loan|loanable|pre-?\s?qualif|eligible|next loan/iu
const REQUESTED = /request|applied|hiram ko sana/iu
const CHOSEN = /approved|borrowing|amount to borrow|selected/iu

/** "Credit limit ₱25,000" is what could be borrowed, and "Requested ₱10,000" may not be what was approved. */
export function isOnlyALimit(quote: string, text: string, amount: number): boolean {
  const clause = clauseOf(quote, text)
  if (LIMIT_NAME.test(clause)) return true
  const isOther = ({ own }: { own: string }) => CHOSEN.test(own) && !REQUESTED.test(own) && numbersIn(own).some((other) => other >= 100 && other !== amount)
  return REQUESTED.test(clause) && !CHOSEN.test(clause) && allClauses(text).some(isOther)
}

/** Whether the offer says the borrower gets all of the loan amount, not only that they borrow it. */
export function isAllReceived(loan: number, text: string): boolean {
  if (mentionsDeduction(aboutTheCash(text))) return false
  return nothingTakenOff(text) !== undefined || sentencesIn(text).some((words) => RECEIVED.test(words) && numbersIn(words).includes(loan))
}

// Total to pay back

const PAID_BACK = /bay(?:a|u)r|bayad|balik|repay|payable|(?<!\p{L})pay(?!\p{L})|total(?!\s+(?:loan|principal|amount (?:of|borrowed)))|(?<!\p{L})due(?!\p{L})|settle/iu

/** "4,000 po ang loan" names the loan. "Babayaran: ₱4,000" says what to pay back. */
export const isPaidBack = (quote: string, text: string) =>
  !/(?<!\p{L})(?:loan|principal|utang)\s+(?:amount\s+)?(?:of|na|is|:)\s*(?:₱|php|p)?\s*\d/iu.test(leadInto(quote, text) + quote.toLowerCase()) &&
  clausesAt(quote, text).some(({ own, previous }) => PAID_BACK.test(own) || (!NAMES_LOAN.test(own) && PAID_BACK.test(previous)))

const THEN_MORE =
  /^\s*(?:pesos?|piso|php)?[^\d.;(\n]{0,15}?(?:(?<!\p{L})(?:plus|and|at)(?!\p{L})|\+|\/)\s*(?:(?:₱|php|p)?\s*[\d.,]+\s*(?:k|%|pesos?)?\s*)?(?:(?:of|the|ang|an?|monthly|na)\s+){0,2}(?:interest|tubo|patong|service|processing|fees?|charges?)(?!\p{L}|.{0,20}(?:includ|kasama))/iu

/** "Pay ₱5,000 plus 10% interest" is more than ₱5,000. */
export const goesOnWithMore = (quote: string, text: string, amount: number) =>
  mentionsIn(quote, text, amount).some(({ after }) => THEN_MORE.test(after))

// Late penalties

export const LATE = /penal|multa|overdue|past due|(?<!\p{L})late(?!\p{L})/iu

const EACH = String.raw`(?:(?<!\p{L})(?:per|every|each|kada|bawat|tuwing)\s+(?:isang\s+|1\s+|one\s+|late\s+|overdue\s+|extra\s+)?|\/\s?|(?<=\d|pesos?|piso)\s+a\s+)`
// "Per missed monthly payment" is once for each payment.
const NOT_A_PAYMENT = String.raw`(?!\p{L}|\s+(?:payment|instal|hulog|due|amorti|bayad))`
// "Multa 100 isang linggo": 100 for each week.
const ONE = String.raw`(?<=(?:\d|pesos?|piso)\s(?:sa\s)?)isang\s`
const EACH_LONGER = new RegExp(
  String.raw`(?<!\p{L})(?:weekly|monthly|lingguhang?|buwanang?|(?:linggo|buwan)(?:[- ](?:linggo|buwan)|2))${NOT_A_PAYMENT}|${ONE}(?:linggo|buwan)(?!\p{L})|${EACH}(?:(?:week|wk|month|mo|linggo|buwan|kinsenas|cut-?off|hour|oras)${NOT_A_PAYMENT}|\d+\s*(?:days?|weeks?|months?|araw|linggo|buwan|hours?|oras)(?!\p{L}))`,
  'iu',
)
const EACH_DAY = new RegExp(String.raw`(?<!\p{L})(?:daily|araw(?:[- ]araw|2)|arawang?)(?!\p{L})|${ONE}araw(?!\p{L})|${EACH}(?:day|araw)(?!\p{L})`, 'iu')

/** How often a late fee in pesos is charged. There is no box for pesos per week or month. */
export function lateFeeTiming(quote: string, text: string, amount: number): 'day' | 'once' | 'other' {
  // "Late fee ₱100", and on the next line "Charged daily until paid".
  const [next = ''] = sentencesAfter(quote, text)
  const goesOn = /^(?:(?:this|the|ang|late|fee|charge|penalty|multa|ito|it|is|ay)\s+){0,5}(?:charged|applied|collected|singil|per|every|each|kada|bawat|daily|weekly|monthly|araw|linggo)/iu
  const words = `${clauseOfNumber(quote, text, amount)} ${goesOn.test(next) && !/\d/.test(next) && !IS_PAYING.test(next) ? next : ''}`
  if (EACH_LONGER.test(words)) return 'other'
  return EACH_DAY.test(words) ? 'day' : 'once'
}

const PENALTY = String.raw`(?:penalt\p{L}*|penalidad|multa|late (?:payment )?(?:fees?|charges?|interest))`
const NO_PENALTY = new RegExp(
  [
    String.raw`(?<!\p{L})(?:no|without|wala(?:ng|y)?|zero)\s+(?:(?:late|overdue|extra|additional|any|na|pong?|kaming)\s+){0,2}${PENALTY}`,
    String.raw`(?<!\p{L})(?:not|never|(?:do|does|wo)n'?t)\s+(?:charge|collect|impose|add|ask)\s+(?:(?:you|an?|any|for)\s+){0,2}(?:${PENALTY}|extra)`,
    String.raw`(?<!\p{L})hindi\s+(?:\S+\s+){0,2}?(?:naniningil|maniningil|sisingil|magpapataw|nagpapataw|(?:nag|mag)cha-?charge)\s+(?:(?:kami|po|ng|sa inyo)\s+){0,2}${PENALTY}`,
  ].join('|'),
  'iu',
)
const PAYING_LATE =
  /(?:after|past|beyond|lampas sa|pagkalipas ng)\s+(?:(?:the|your|its|their|ang|iyong)\s+)?(?:(?:payment\s+)?due\s+dates?|deadline)|(?<!by )(?<!\p{L})defaults?(?:ed)?(?!\p{L}|\s+(?:rate|setting))|unpaid|(?:do|does|did)\s+not\s+pay|fail(?:s|ed|ure)?\s+to\s+pay|(?<!\p{L})(?:(?:ma|na|mala|nala)-?)?late(?!\p{L})|overdue|past due|delay|delinquen|arrears|atraso|l(?:um)?a(?:m|g)pas|(?:pum|pap)alya|mintis|(?<!\p{L})(?:ma|na)(?:hu)?huli(?:ng)?(?!\p{L})|missed|(?<!\p{L})(?:miss(?:es|ing)?|skip(?:s|ped|ping)?)\s+(?:(?:an?|any|one|your|the|each|every)\s+)?(?:payment|month|week|day|due|instal|hulog|amorti|deadline)|(?:payment|instal\p{L}*|hulog|month|week)s?\s+(?:that\s+)?you\s+(?:miss|skip)|(?<!\p{L})(?:pay|paying|fall|falls|falling|fell)\s+behind|behind\s+schedule|(?<!\p{L})(?:hindi|di|not|cannot|can't|unable|fail(?:ed)?)\s.{0,25}?(?:on ?time|sa oras|makabayad|makapagbayad|nabayaran|nakabayad|(?:maka|naka)?hulog)/iu
const NOT_LATE = /(?<!\p{L})(?:hindi|di|not|never|no|walang?)\s(?:\S+\s){0,2}?(?:(?:ma|na)-?)?(?:late|overdue|delay|huli)/iu
const PAYING_EARLY =
  /early|maaga|advance|ahead|any ?time|pre-?(?:pay|term)|pay off|on ?time|(?:sa|ang)\s(?:tamang\s)?oras|sakto|(?<!\p{L})(?:before|by|on|bago)\s.{0,20}?due/iu
const CONDITION = /(?<!\p{L})(?:if|when|once|kung|kapag|pag|basta|as long|provided|until|unless)(?!\p{L})/iu
const STARTS_CONDITION =
  /^\s*(?:if|when|once|kung|kapag|pag|basta|as long|provided|until|unless|within|for|sa loob|(?:first|1st|unang)(?:\s+\S+)?\s+(?:days?|araw|weeks?|linggo)|up ?to|hanggang|\S+[\s-](?:days?|araw))(?!\p{L})/iu
const FOR_SOME_DAYS = /(?:first|1st|unang)\s+\S+\s+(?:days?|araw|weeks?|linggo)|\S+[\s-]+(?:days?|araw|weeks?|linggo)(?!\p{L})/iu
const GRACE = /grace|palugit|allowance/i

// "On your first missed payment", "this December": it does not last.
const FOR_NOW = /(?<!\p{L})(?:(?:first|1st|unang)(?!\s+\S+\s+(?:days?|araw|weeks?|linggo))|(?:promo|ngayong|this\s+(?:month|week|year|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\p{L}*))(?!\p{L}))/iu

export const isOnlyForNow = (quote: string) => NO_PENALTY.test(quote) && FOR_NOW.test(quote)

const isAboutLate = (words: string) => PAYING_LATE.test(words) && !NOT_LATE.test(words)

/** "No penalty" may be about paying early, or hold for a few days only. Then the late penalty is still open. */
export function saysNoLatePenalty(quote: string, text: string): boolean {
  const clause = clauseOf(quote, text)
  const [phrase] = NO_PENALTY.exec(clause) ?? []
  if (!phrase) return false
  if (isOnlyForNow(clause)) return false
  const around = clause.replace(phrase, ' ')
  const sentence = sentenceOf(quote, text).replace(phrase, ' ')
  const limits = (words: string) => FOR_SOME_DAYS.test(words) || (CONDITION.test(words) && !isAboutLate(words))
  const conditions = clausesOf(quote, text).filter((words) => STARTS_CONDITION.test(words))
  if (GRACE.test(sentence) || limits(around) || PAYING_EARLY.test(around.replace(PAYING_LATE, ' ')) || conditions.some(limits)) return false
  if (LATE.test(phrase.replace(/penalt\p{L}*|penalidad|multa/giu, '')) || isAboutLate(sentence)) return true
  return !PAYING_EARLY.test(`${sentenceBefore(quote, text)} ${sentence}`)
}

// "Service fee 500 late fee 50" names the next amount, not this one.
const NAMES_NEXT = /(?:(?:if|when|pag|kapag|kung)\s+(?:\p{L}+\s+)?)?(?:penal\p{L}*|multa|overdue|past due|late)(?:\s+(?:payment|fee|charge|penalty|interest|na|ng|of|is|ay|may|mayroon|meron|dagdag|patong|extra|additional|ka|po))*\s*:?\s*(?:₱|php|p)?$/iu

/** Whether the quoted number is what someone pays for being late. */
export function isLatePenalty(quote: string, text: string): boolean {
  if (LATE.test(quote)) return true
  const lead = leadInto(quote, text).replace(/fees? (?:and|&) (?:penalties|charges)/giu, ' ')
  const isCondition = [lead, ...clausesAt(quote, text).map(({ previous }) => previous)].some((words) => CONDITION.test(words) && isAboutLate(words))
  const [rest = ''] = inContext(quote, text).toLowerCase().split('\n').map((words) => words.slice(quote.length))
  return isCondition || LATE.test(lead) || LATE.test(rest.replace(NAMES_NEXT, ''))
}

const OTHER_PENALTY = /attorney|lawyer|abogado|pre-?\s?termin|pre-?pay|(?<!\p{L})early(?!\p{L})|maaga/iu

/** The AI calls it a late penalty and the offer gives it no other name, so the borrower is asked. */
export const isUnnamedPenalty = (quote: string, text: string) =>
  quoteIsIn(quote, text) && labelOf(quote, text) === undefined && !OTHER_PENALTY.test(clauseOf(quote, text)) && !IS_PAYING.test(clauseOf(quote, text))

/** A late penalty needs words about being late nearby. Without them it may be the interest, or a lawyer's fee. */
export function mayBeLatePenalty(quote: string, text: string): boolean {
  if (OTHER_PENALTY.test(clauseOf(quote, text))) return false
  return [sentenceOf(quote, text), sentenceBefore(quote, text)].some((words) => LATE.test(words) || PAYING_LATE.test(words) || /surcharge/i.test(words))
}

const COUNTED = /(?<!\p{L})(?:every|each|per|kada|bawat|for|sa|ng)?\s*(?:\d+|dalawang|tatlong|two|three)\s*-?(?:days?|weeks?|months?|araw|linggo|buwan)(?!\p{L})/giu
const EVERY_30_DAYS = /(?<!\p{L})(?:every|each|per|kada|bawat)\s+30\s*-?(?:days?|araw)(?!\p{L})/iu

/** How often a late percentage is charged. The words right beside it decide, and "every 15 days" has no box. */
export function lateUnitOf({ value, quote, unit }: { value: string; quote: string; unit: string }, text: string): FormValues['lateUnit'] {
  const units = ['day', 'week', 'month'] as const
  const beside = mentionsIn(quote, text, soleNumber(value) ?? NaN).map(({ after }) => (THEN_PERCENT_FOR.exec(after)?.[1] ?? '').replace(/^\/\s?/, ''))
  const named = units.find((name) => beside.some((words) => hasUnit(words, name)))
  if (named) return named
  if (EVERY_30_DAYS.test(clauseOf(quote, text))) return 'month'
  const words = quote.replace(COUNTED, ' ')
  return units.find((name) => name === unit && hasUnit(words, name)) ?? ''
}

// "24% per year", "2% every 15 days"
const NO_BOX_FOR_TIME = new RegExp(
  String.raw`^\s*${PERCENT}\s*\)?\s*(?:\p{L}+\s+){0,2}?(?:yearly|annual|p\.?\s?a(?!\p{L})|(?:(?:per|an?|every|each|kada|bawat)\s+|\/\s?)(?:year|annum|taon|quarter|cut-?off|kinsenas|(?!30(?!\d))\d+\s*(?:days?|weeks?|months?|araw|linggo|buwan)))`,
  'iu',
)

/** The form takes a late percentage for each day, week or month. With no other choice, a yearly one would look far too large. */
export const hasNoLateUnit = ({ value, quote }: { value: string; quote: string }, text: string) =>
  mentionsIn(quote, text, soleNumber(value) ?? NaN).some(({ after }) => NO_BOX_FOR_TIME.test(after))

const PENALTY_AMOUNT =
  /(?:₱|php|(?<!\p{L})p|\+|costs?|(?<!\p{L})(?:late|fee of))\s?\d|\d\s?%|\d\s*(?:pesos?|piso)(?!\p{L})|(?<![\d.,])\d{2,}\s+(?:po\s+)?(?:kada|bawat|per|a|na)(?!\p{L})/iu
const ADDS_TO_IT = /late payments?\s*:|(?<!\p{L})late\s+(?:₱|php|p)?\s?\d|(?<!\p{L})(?:costs?|adds?)(?!\p{L})|\+\s?(?:₱|php|p)?\s?\d|behind schedule|penal|multa|charge|(?<!\p{L})fee|dagdag|patong|additional|extra/iu

/** The sentences that name a late penalty and an amount. */
export function latePenaltiesIn(text: string): string[] {
  return sentencesIn(text).filter((sentence) => {
    // "Walang multa pero dagdag 100 kada araw kapag na-late" has one after all.
    const words = sentence.replace(NO_PENALTY, ' ')
    const isPenalty = /surcharge/i.test(words) || ((LATE.test(words) || PAYING_LATE.test(words)) && ADDS_TO_IT.test(words))
    return isPenalty && PENALTY_AMOUNT.test(words) && !OTHER_PENALTY.test(words)
  })
}

const ANOTHER = /^[^;.\n]*?(?:(?<!\p{L})(?:plus|and|at|then|tapos|dagdag)(?!\p{L})|[+,])/iu
const STARTS_NEW = /loan|penal|multa|releas|instal|hulog|process|service|insurance|notar/iu

/** "₱200 plus 1% per day" is two penalties. With only one of them the total would look too low. */
export function isOneOfSeveral(amount: number, text: string, known: readonly number[]): boolean {
  return latePenaltiesIn(text).some((sentence) => {
    const { numbers, tidied } = readOnce(sentence)
    const amounts = numbers.filter((mention) => isPercentage(mention) || kindOf(mention) === 'pesos')
    return amounts.slice(1).some((second, at) => {
      const first = amounts[at]!
      const values = [first.value, second.value]
      const other = values.find((value) => !known.includes(value))
      if (!values.includes(amount) || other === undefined) return false
      const between = tidied.slice(first.end, second.start)
      return between.length <= 40 && ANOTHER.test(between) && !STARTS_NEW.test(between) && !/^\s*(?:process|service|insurance|notar)/iu.test(second.after)
    })
  })
}

const FEE_WORDS = new RegExp(String.raw`${FEE.source}|deposit|${TAKEN}`, 'iu')
const IS_LATE = new RegExp(String.raw`${LATE.source}|${PAYING_LATE.source}|surcharge`, 'iu')

const YEAR = /^(?:19|20)\d\d$/

interface Known {
  /** Every amount that some answer used. */
  used: readonly number[]
  borrowed: number | undefined
  toExtend: RegExp
}

/** Amounts in the offer that no answer used. The AI may have left them out, or we may have. */
function* unusedAmounts(text: string, { used, borrowed }: Known) {
  for (const mention of readOnce(text).numbers.slice(0, 60)) {
    const { value } = mention
    const kind = kindOf(mention)
    const isMoney = kind === 'pesos' || (kind === 'plain' && value >= 20 && !YEAR.test(`${value}`)) || (isPercentage(mention) && value > 0)
    // "Processing fee 3% - ₱300" says it twice.
    const share = isPercentage(mention) && borrowed !== undefined ? (borrowed * value) / 100 : NaN
    const isUsed = used.some((amount) => amount === value || Math.abs(amount - share) <= 1)
    if (!isMoney || isUsed || isListNumber(mention) || isLimit(mention) || isWaivedHere(mention)) continue
    yield { mention, ...aroundNumber(mention, text) }
  }
}

/** A fee that was left out. Without it the loan would look cheaper than it is, so the borrower is asked. */
export function missedFeeIn(text: string, known: Known): { quote: string; isDeducted: boolean } | undefined {
  for (const { mention, near, clause, quote } of unusedAmounts(text, known)) {
    const sentence = sentenceOf(quote, text)
    const isDeducted = DEDUCTED.test(sentence.replace(FROM_PAY, ' ').replace(NOT_DEDUCTED, ' '))
    // "Ibabawas ang 200 processing fee at 160 CBU": the one word is about the whole list.
    const isInList = isDeducted || PAID_IN_CASH.test(sentence)
    if (!(isInList || FEE_WORDS.test(near)) || OF_SOMETHING_ELSE.test(mention.after)) continue
    // Interest counts only when it is taken off in advance.
    if (INTEREST.test(near) && (!isDeducted || isPercentage(mention) || ADDED.test(near))) continue
    if (IS_LATE.test(sentence) || known.toExtend.test(sentence) || isOldLoan(quote, text) || isOtherCost(quote, text) || NAMES_LOAN.test(near)) continue
    // "15,400 ang papasok, kaltas na doon ang fee" is the cash.
    if (RECEIVED.test(near) && mention.value > (known.borrowed ?? Infinity) / 2) continue
    if (/total|kabuuan|lahat/iu.test(near) || (PAID_BACK.test(near.replace(FEE_WORDS, ' ')) && !BEFORE_RELEASE.test(clause))) continue
    return { quote, isDeducted }
  }
  return undefined
}

/** Interest in pesos that was left out. */
export function missedInterestIn(text: string, known: Known): string | undefined {
  for (const { mention, near, quote } of unusedAmounts(text, known)) {
    if (INTEREST.test(near) && !isPercentage(mention) && !IS_LATE.test(sentenceOf(quote, text)) && !PAID_BACK.test(near)) return quote
  }
  return undefined
}

/** "First month's interest ₱400", or "interest ₱400 monthly" anywhere: one charge is not the interest of the whole loan. */
export const isInterestRepeated = (text: string) =>
  allClauses(text).some(({ own }) => {
    const isInPesos = readOnce(own).numbers.some((mention) => !isPercentage(mention) && kindOf(mention) !== 'time')
    return INTEREST.test(own) && isInPesos && !IS_LATE.test(own) && (REPEATS.test(own) || /(?:first|1st|unang)\s+(?:month|week|buwan|linggo)/iu.test(own))
  })

const OF_THE = String.raw`(?<!\p{L})(?:of|on|ng|sa)\s+(?:(?:the|your|any|each|total|entire|whole|ang|iyong|buong|bawat|kabuuang)\s+)*`
const PART = String.raw`(?:amount|installments?|amortizations?|hulog|halaga(?:ng)?)`
const UNPAID = String.raw`(?:unpaid|not paid|past due|overdue|in arrears|(?:di|hindi)\s+(?:pa\s+)?na(?:ba)?bayaran)`
// "Late payment" and "kapag hindi nabayaran" say when it applies, not what it is taken from.
// "Outstanding balance" could mean either amount.
const OVERDUE_BASE = new RegExp(
  String.raw`${OF_THE}(?:overdue|past due|amount due|(?:unpaid|missed|late|delayed|(?:di|hindi)\s+(?:pa\s+)?na(?:ba)?bayarang?)\s+${PART}|${PART}\s+(?:(?:that (?:is|are)|na)\s+)?${UNPAID})`,
  'iu',
)
// "Any installment not paid when due shall bear 5%". Less certain, so the AI must read it the same way.
const OVERDUE_PART = new RegExp(String.raw`(?<!\p{L})${PART}\s+(?:(?:that (?:is|are)|na)\s+)?${UNPAID}`, 'iu')
// "Of the principal and interest due" is the payment, not the loan.
const LOAN_BASE = new RegExp(
  String.raw`${OF_THE}(?:original\s+)?(?:amount borrowed|loan|principal|utang|inutang|hiniram|borrowed)(?:\s+amount)?(?!\p{L}|\s*(?:amount|balance|due|outstanding|payment|instal|hulog|[+&/]|(?:and|plus|at|or|na (?:hindi|di))(?!\p{L})))`,
  'iu',
)

/** What a late percentage is taken from, when the offer's words really say so. */
export function lateBaseOf(quote: string, text: string, named: 'overdue' | 'loan' | 'not-stated'): FormValues['lateBase'] {
  if (named === 'loan' && LOAN_BASE.test(quote)) return 'loan'
  if (OVERDUE_BASE.test(quote) && !LOAN_BASE.test(quote)) return 'overdue'
  if (named !== 'overdue') return ''
  const sentence = sentenceOf(quote, text)
  // "Five percent (5%)" is one rate, written twice.
  const rates = [...new Set(numbersIn(sentence))].filter((rate) => mentionsIn(sentence, text, rate).some(isPercentage))
  return rates.length === 1 && !LOAN_BASE.test(sentence) && (OVERDUE_BASE.test(sentence) || OVERDUE_PART.test(sentence)) ? 'overdue' : ''
}

// How often it is paid back

const PER = String.raw`(?:\s+(?:in\s+)?(?:an?|per|every|each|kada|bawat|tuwing|sa(?: isang)?)\s+|\s?\/\s?)(?:day|araw|week|wk|month|mo|linggo|buwan)(?!\p{L})`
// "2x a week" has a misleading number. "4 hulog kada buwan" may mean four payments, one each month, or four in each month. So we ask.
export const SEVERAL_PER = new RegExp(
  String.raw`(?:\d\s?x|times|beses|twice|thrice)(?:${PER}|\s+(?:weekly|monthly))|(?<![\d.,])(?:[2-9]|(?:dalawa|tatlo|lima)(?:ng)?|apat(?: na)?|two|three|four|five)(?!\s+(?:days?|weeks?|months?|araw|linggo|buwan))(?:\s+\p{L}+){1,3}?${PER}`,
  'iu',
)
const EVERY_FEW = /(?<!\p{L})(?:every|kada|bawat|tuwing)\s+(?!ika)(\S+(?:\s+na)?)\s+(days|weeks|months|araw|linggo|buwan)(?!\p{L})/iu
const QUARTERLY = /(?<!\p{L})quarterly(?!\p{L})|(?<!\p{L})(?:every|each|per|kada)\s+quarter(?!\p{L})/iu
const DAYS_IN: Record<string, number> = { days: 1, araw: 1, weeks: 7, linggo: 7, months: 30, buwan: 30 }
const EACH_UNIT = { day: 1, week: 7, month: 30 } as const
const IS_PAYING = /pay|instal|hul[ou]g|bayad|bayar|gives?|amorti|deduct|kaltas|kolekta|collect|singil|due/iu
// The interest, the penalty and the borrower's own income have their own times.
const HAS_ITS_OWN_TIME = new RegExp(String.raw`${PERCENT}|${INTEREST.source}|${LATE.source}|${PAYING_LATE.source}|income|sweldo|sahod|kumikita|earn`, 'iu')

// An old loan, dues, opening hours, or a choice the borrower has not made.
const NOT_THIS_LOAN =
  /(?<!\p{L})(?:old|luma(?:ng)?|dati(?:ng)?|previous|(?:fully )?paid (?:na|off)|fully paid|savings|ipon|dues|member|open|office|pwede rin|puwede rin|kung gusto|or pay|center)(?!\p{L})/iu

/** The days between payments in the offer's own words, with those words. Undefined when it names no time, or two. */
export function gapIn(text: string, payment: number | undefined): { days: number; quote: string } | undefined {
  const found = new Map<number, string>()
  for (const { own, previous, sentence } of allClauses(text)) {
    const amounts = numbersIn(own).filter((amount) => amount >= 20)
    const isPayment = IS_PAYING.test(own) || (payment === undefined ? amounts.length > 0 : amounts.includes(payment))
    if (NOT_THIS_LOAN.test(sentence)) continue
    if (isPayment && SEVERAL_WEEKDAYS.test(sentence)) return undefined
    if (!isPayment || HAS_ITS_OWN_TIME.test(own) || LATE.test(previous) || PAYING_LATE.test(previous)) continue
    if (hasUnit(own, 'half-month') || isTwiceAMonth(sentence)) {
      found.set(15, own.trim())
      continue
    }
    if (SEVERAL_PER.test(own)) return undefined
    const [, count = '', unit = ''] = EVERY_FEW.exec(own) ?? []
    const [few] = numbersIn(count)
    if (few !== undefined) found.set(few * DAYS_IN[unit]!, own.trim())
    if (QUARTERLY.test(own)) found.set(90, own.trim())
    for (const [name, days] of Object.entries(EACH_UNIT)) if (isEachUnit(own, name as keyof typeof EACH_UNIT)) found.set(days, own.trim())
  }
  const [only, ...others] = found
  return only && others.length === 0 && Number.isFinite(only[0]) ? { days: only[0], quote: only[1] } : undefined
}
