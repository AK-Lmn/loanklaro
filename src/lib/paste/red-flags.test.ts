import { describe, expect, test } from 'vitest'
import { redFlags } from './red-flags'

const ids = (text: string) => redFlags(text).map((flag) => flag.id)

test.each([
  ['Pay ₱500 first before we release your loan', ['upfront']],
  ['Magbayad muna ng processing fee bago ma-release', ['upfront']],
  ['Advance payment required via GCash', ['upfront']],
  ['The app needs access to your contacts and photos', ['contacts']],
  ['Allow contact list permission', ['contacts']],
  ['We will message your family and friends if you do not pay', ['shaming']],
  ['Ipopost ka namin sa Facebook kapag di ka nagbayad', ['shaming']],
  ['Makukulong ka kapag hindi nagbayad', ['shaming']],
  ['No collateral needed, just pay ₱500 processing fee first before we release the loan', ['upfront']],
  ['Walang collateral, magbayad muna ng ₱500', ['upfront']],
  ['Magbayad ng processing fee muna', ['upfront']],
  ['Processing fee must be paid before release', ['upfront']],
  ['Send ₱500 via GCash to release your loan', ['upfront']],
  ['If you do not pay, we will message your family', ['shaming']],
  ['Kapag hindi nagbayad makukulong ka', ['shaming']],
  ['Tatawagan namin ang pamilya mo', ['shaming']],
  ['Ipapaalam namin sa mga contacts mo', ['shaming']],
  ['Ipapakalat namin ang picture mo', ['shaming']],
  ['Magpadala ng ₱500 sa GCash bago makuha ang loan', ['upfront']],
  ['Kailangan ng downpayment bago ang release', ['upfront']],
  ['Mag-send ka muna ng ₱500 sa GCash', ['upfront']],
  ['Ipapakulong ka namin', ['shaming']],
  ['You will be arrested', ['shaming']],
])('%s', (text, expected) => expect(ids(text)).toEqual(expected))
test.each([
  'Borrow ₱10,000, get ₱9,500, pay ₱11,000 after 30 days',
  'We never access your contacts',
  'No advance payment needed',
  'Hindi kami humihingi ng advance payment',
  'First payment is due in 30 days',
  'We will post your payment within 24 hours',
  'Tell your friends to earn ₱500',
  'Bayaran muna ang balance bago mag-reloan',
  'You can pay first installment after release',
  'Please allow 24 hours, then contact us',
  'We don’t access your contacts',
  'We cannot access your contacts',
  'Di namin i-access ang contacts mo',
  'Repay before the due date for faster release of your next loan',
])('nothing in: %s', (text) => expect(ids(text)).toEqual([]))
test('the flag quotes the words that caused it', () => {
  expect(redFlags('Hello.\nAdvance payment required!\nBye')[0]?.quote).toBe('Advance payment required!')
})

// Asking for an ID or a signature is not asking for money.
test.each([
  'Kailangan ng valid ID bago ma-release ang loan.',
  'Magpadala muna ng valid ID at payslip.',
  'Please send your valid ID to release your loan.',
  'Tatawagan ka namin bago i-release ang loan.',
  'Pipirma ka ng contract bago ang release.',
  'Ide-deposito namin sa GCash mo bago mag 5pm.',
  'Magpadala ng valid ID bago ma-release ang ₱5,000 loan.',
  'Approved na ang ₱5,000 loan mo, magpadala muna ng valid ID.',
  'Your ₱10,000 loan is approved, send your valid ID to release it.',
  'Para sa ₱5,000 loan, kailangan ng valid ID bago ma-release.',
  'Send your valid ID and pay slip to release your loan.',
  'Mag-send ka muna ng selfie at proof of billing.',
  'Magpadala muna ng 2 valid ID para sa ₱5,000 na loan.',
  'Wala kang babayaran bago ma-release ang loan.',
  'Dadaan muna sa approval bago i-release ang ₱5,000.',
])('no warning for: %s', (text) => expect(ids(text)).toEqual([]))
test.each([
  'Kailangan ng ₱500 bago ma-release', 'Send 500 to release your loan', 'Kailangan ng bayad bago ma-release ang loan',
  'Para ma-release ang loan, magpadala muna ng ₱500 sa GCash.', 'Bago ma-release ang loan, magbayad muna ng ₱500 processing fee.',
  'Bago i-release ang loan, kailangan magbayad ng ₱500 insurance.', 'Bago ma-release, magdeposito ng ₱1,500 as security.', 'For release of loan, magpadala muna ng 500.',
  'Magpadala muna ng limang daan bago ma-release ang loan.', 'Send 50 pesos to release your loan.', 'Magpadala muna ng 99 pesos para sa verification.',
  'Magpadala muna ng load bago ma-release ang loan.', 'Kailangan mag-avail ng membership bago i-release ang loan.', 'Mag-send ka muna sa GCash namin bago i-release ang loan.',
  'Magpadala muna ng valid ID at ₱300 para sa insurance.', 'Bago ma-release ang ₱5,000 loan, may ₱300 na insurance muna.',
])(
  'still a warning for: %s', (text) => expect(ids(text)).toEqual(['upfront']))

// None of these wordings is a phrase in the rules. They are read by their ideas and the order of those ideas.
describe('new wordings', () => {
  const ids = (text: string) => redFlags(text).map(({ id }) => id)
  test.each([
    'Kailangan munang mag-GCash ng P350 para ma-process ang release ng loan mo.',
    'Settle the P500 insurance today and the funds will be sent within the hour.',
    'Hindi pa po mairerelease ang pera hangga\'t walang bayad na P800.',
  ])('money first: %s', (text) => expect(ids(text)).toEqual(['upfront']))
  test.each([
    'Pag hindi ka nagbayad bukas, malalaman ng buong pamilya mo ang utang mo.',
    'Gagawan ka namin ng post na WANTED kasama ang selfie mo kapag di ka nagbayad.',
    'Your picture will be posted in Facebook groups if you miss a payment.',
  ])('shaming: %s', (text) => expect(ids(text)).toEqual(['shaming']))
  test('contacts', () => expect(ids('The app needs to read your phonebook to approve the loan.')).toEqual(['contacts']))
  test.each([
    'We never ask for any payment before releasing your loan.',
    'Hindi namin tatawagan ang pamilya mo.',
    'We do not access your contacts.',
    'Prepare a valid ID and sign the contract before release.',
    'Tell your friends about our promo!',
    'Doc fee ₱510 will be held back from what we send you.',
    'Take home ₱4,410 from a ₱4,900 loan (we keep ₱490 as service charge).',
    'We take a ₱200 fee out of the money we send you.',
    'Our ₱900 service fee is collected from the proceeds.',
    'You borrow ₱6,000 and get ₱5,700 after our ₱300 fee.',
    'Service charge 2%, collected at release.',
    'The borrower shall pay ₱10,500 thirty (30) days from release.',
    'Returned checks cost ₱1,000 each.',
    'If unpaid on day 14 a ₱150 fee applies, plus ₱35 daily.',
    'Collection fee is 2% of each payment.',
    'Advance sa sahod: 3,000.',
    'Notaryo sagot ko na, walang ibang bayad.',
    '0% processing fee for loans released until December 31.',
    'Appraisal fee will be charged to the loan on release.',
    'The disclosure shows a finance charge of ₱2,450 and total payments of ₱22,450.',
    'Late payments are reported to the Credit Information Corporation and may affect your credit score.',
    'Failure to pay may result in the filing of a civil case for collection of sum of money.',
    'Pahiram muna ako ng 5k sa iyo ha.',
  ])('ordinary words: %s', (text) => expect(ids(text)).toEqual([]))
})
