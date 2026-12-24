import { expect, test } from 'vitest'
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
