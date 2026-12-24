export interface RedFlag {
  id: 'upfront' | 'contacts' | 'shaming'
  quote: string
}

const RULES: { id: RedFlag['id']; pattern: RegExp }[] = [
  {
    id: 'upfront',
    pattern:
      /advance (payment|fee)|(?<!\p{L})pay .{0,40}(first|before)(?!\p{L}).{0,40}(?<!after )releas|(fee|deposit|payment) .{0,20}paid .{0,10}before .{0,20}releas|(?<!\p{L})(send|pay|deposit|transfer) .{0,40}(?<!\p{L})to release(?!.{0,15}(next|another))|(magbayad|bayaran|magpadala|mag-?send) .{0,30}(?<!\p{L})muna(?!.{0,30}reloan)|(magpadala|down ?payment|deposito) .{0,30}bago|bago (ang |ma-?|i-?)?release/iu,
  },
  {
    id: 'contacts',
    pattern:
      /(access|allow|permission|kunin).{0,30}(contacts|contact list|phone ?book)(?!\p{L})|contacts? (list )?(access|permission)/iu,
  },
  {
    id: 'shaming',
    pattern:
      /(?<!\p{L})(we|we'll|will|i'll|agents?|collectors?) .{0,20}(message|contact|call|text|inform|tell) .{0,20}(family|friends|employer|co-?workers|all your contacts)|(tatawag|kokontak|i-?te-?text|ime-?message|ipapaalam|sasabihin|ipapakalat|ikakalat|ipapadala)\p{L}* .{0,30}(pamilya|kaibigan|kamag-?anak|katrabaho|contacts|boss|employer|picture|litrato|mukha)|i-?po-?post (ka|namin|kita)|post (you(?!\p{L})|your (photo|face|name|picture))|ipapahiya|makukulong|ipapakulong|you (will|can) (be (jailed|arrested)|go to jail)/iu,
  },
]

const NEGATED = /(?<!\p{L})(no|not|never|without|don't|won't|cannot|can't|hindi|di|huwag|walang?)(?!\p{L})/iu
// "No collateral, just pay first": the "no" belongs to the words before the comma.
const CLAUSE_END = /[,;:]\s|\s-\s|(?<!\p{L})(?:but|just|pero|then)(?!\p{L})/giu
// "If you do not pay, we will..." is a threat, not a denial.
const IF_UNPAID = /(?<!\p{L})(?:if|kapag|kung|pag)\s.{0,30}?(?:not|don't|hindi|di)\s.{0,20}?(?:pay|bayad)\p{L}*/giu

function isDenied(sentence: string, start: number, end: number): boolean {
  const before = sentence.slice(0, start)
  const clause = Math.max(0, ...[...before.matchAll(CLAUSE_END)].map(({ index, 0: mark }) => index + mark.length))
  return NEGATED.test(sentence.slice(clause, end).replace(IF_UNPAID, ''))
}

/** Keyword rules on the pasted text. They run in the browser and need no AI. */
export function redFlags(text: string): RedFlag[] {
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map((sentence) => sentence.trim())
  return RULES.flatMap(({ id, pattern }) => {
    const quote = sentences.find((sentence) => {
      const plain = sentence.replace(/[‘’]/g, "'")
      const match = pattern.exec(plain)
      return match !== null && !isDenied(plain, match.index, match.index + match[0].length)
    })
    return quote ? [{ id, quote }] : []
  })
}
