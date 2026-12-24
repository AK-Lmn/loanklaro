export interface RedFlag {
  id: 'upfront' | 'contacts' | 'shaming'
  quote: string
}

// Scammers never word a message the same way twice, so no rule looks for a whole phrase. Each word becomes the idea behind it:
// "Magbayad po muna kayo ng P500 bago ma-release" reads "pay first you sum before give". The rules then read the order of the ideas.

type Change = [from: RegExp, to: string]
const apply = (changes: Change[], text: string) => changes.reduce((result, [from, to]) => result.replace(from, to), text)

const SPELLING: Change[] = [
  [/['‘’`]|(?<=\p{L})-(?=\p{L})/gu, ''],
  [/hindi (?:lang|lamang)|not (?:only|just)|(?<!\p{L})(?:po|ho|opo|pong|lang|lng|lamang|naman|nmn|daw|raw)(?!\p{L}) ?/gu, ''],
  [/(?<!\p{L})d(?=(?:nyo|mo|ko|ka|kayo|namin|pa)(?!\p{L}))/gu, 'di '],
  // A zero rate, a phone number and a year are not money. Neither is the loan in "5% of the loan".
  [/(?<![\p{L}\d.,])(?:₱|php|p)? ?0 ?%? (?=(?:\p{L}+ )?(?:fee|charge))/gu, ' free '],
  [/(?<![\d.,])0 ?% ?(?:interest|tubo)?/g, ' '],
  [/(?<![\d.,])(?:(?:\+?63 ?|0)\d{3}[- ]?\d{3}[- ]?\d{4}|\d{3,4}[- ]\d{4}|20[2-9]\d)(?!\d)|(?<!\p{L})d (?=[\d₱])/gu, ' '],
  [/(?<=%|percent)(?: (?:of|ng|sa|na|your|the|inyong))* (?:loan|principal|approved|total|amount)(?: amount)?/g, ' '],
  [/(?<![\d.,])\d[\d,.]* ?(?:hours?|hrs?|mins?|minutes?|oras)(?!\p{L})/gu, ' agad '],
  [/(?<![\d.,])\d[\d,.]* ?(?:x|months?|mos?|days?|weeks?|wks?|years?|buwang?|araw|linggo|taon|gives|hulog)(?![\p{L}\d])/gu, ' monthly '],
  [/(?:[₱$]|(?<!\p{L})(?:php|p)) ?\d(?:[\d,.]*\d)?(?: ?[km](?!\p{L}))?/gu, ' sum '],
  [/(?<![\d.,])(?:\d(?:[\d,.]*\d)? ?(?:%|(?:k|percent|pesos?|piso|thousand|hundred|libo|mil)(?!\p{L}))|\d[\d,.]+\d)/gu, ' sum '],
  // Texting drops vowels and splits verbs: "mgbayad", "pki send", "mag bayad".
  [/(?<!\p{L})(?:([mnp])g(?=[^aeiou\P{L}]\p{L}{2})|(m)g(?= ))/gu, '$1$2ag'],
  [/(?<!\p{L})pki/gu, 'paki'],
  [/byad|b[ab]?yar/g, 'bayad'],
  [/(?<!\p{L})(mag|nag|paki|ma|pang) (?=\p{L}{4}|top up)|(?<!\p{L})(pa) (?=send|load|gcash|cash|transfer|deposit)/gu, '$1$2'],
  [/(?<!\p{L})pagka(?=\p{L}{4})(?!tapos)/gu, 'pag '],
  [/(?<!\p{L})pam(?=bayad|bili)/gu, 'pang '],
  [/(?<!\p{L})pang(?=\p{L}{3})(?!alan|ako|ung|yaya)/gu, 'pang '],
  // "First payment" and "first name" say nothing about paying before the loan.
  [/(?<!\p{L})first (?!pay|settle|send|deposit|you|we|before|and|then|so|to )(?=\p{L})/gu, ' '],
]

// Several words with one meaning become one word: "words = word".
const PHRASES: Change[] = `
  (first|1st|unang) (payment|installment|amortization|hulog|bayad) = installment; (hindi|di|d|wala|wla) pa|not yet = kulang;
  (pahiram|pautang)( \\p{L}+)? muna = loan;
  finance charges? = interest; charged (to|against) (the |your )?(loan|proceeds) = deducted; (civil|collection) (case|suit) = court;
  (ibabalik|babalik|ibalik|ibinabalik|maibabalik)( din| rin| namin| ko| ng)+|(back|returned) to you = refund;
  (pagkatapos|after) (that|nu?n|noon|nito) = tapos; cash ?in = cashin; (paki|mag)?top ?up = topup; gcash (it|mo|nyo|ka|kayo) = pagcash;
  (gift|load|cellphone|steam|membership) cards?|google play = giftcard; pay ?slips? = payslip; id card = id; up front = upfront;
  cash bond = bond; (deposit|savings|bank) account = account; (in|ng|by) cash = _; (transfer|delivery|releasing) (fee|charge) = fee;
  late (payment )?(fees?|charges?|penalty)|extension fee|(penalty|additional|extra) charges?|miss(ed)? (a |your )?payment = penalty;
  (credit|background) (check|investigation) = verification; credit (score|limit|line|card|committee|cooperative|corp|information|bureau|record|history) = rating;
  (share|minimum|maintaining|maintain a|maintain) (capital|balance) = maintaining; (barangay|police|nbi|business) (clearance|permit) = permit;
  on ?time = ontime; any ?time|kahit kailan = anytime; you may = you can; (take|taken|took) (out|from)|net of = deducted;
  scam (ba|kaya)|buy (and|&) sell|no choice|(huwag|wag)( kang| ka| kayong)* mag ?alala|dont worry = _;
  (kung|if|kapag|pag) (may|someone|anyone|sinuman)( \\p{L}+){0,3} (nagsasabi|humihingi|nanghihingi|naniningil|asks?) = scam;
  your last +(sum|payment|installment|due)|next (loan|due|time)|susunod na (loan|utang|hulog) = reloan;
  contact (no|num|number|info|details|person)s? = _;
  (contact|call|text|message|visit|email|tumawag|magtext|magmessage)( ka| kayo)?( sa)? (us|me|our|amin|akin) = _;
  (we|i)( have)? (declined|denied|removed|revoked)|(tinanggihan|inalis|tinanggal|binura) (ko|namin) = hindi; people you know = friends;
  you( will| can)? know = _; (dont|huwag|wag)( mong?| nyong?)? (wait|hintayin|hintaying) = _;
  (even (if|when)|kahit|can|may|pwede|pwedeng)( \\p{L}+){0,4} (off|deny|refuse|decline|disable|remove|patayin|ideny|alisin) = hindi;
  (one month|isang buwan|monthly) +(na )?advance|advance (one month|isang buwan|monthly) = advance pay;
  i?report( it| them)?( to| sa)?( the)? (sec|npc|bsp) = regulator; (if|kung)( you| ka| kayo)? (borrow|uutang|hihiram) = _;
  share( \\p{L}+)? (post|page) = promo; tax (declaration|return) = id; (we|i) (dont|do not) want to|hindi (namin|ko) (gustong|nais) = _;
  (collected|taken|take|charged|kept|held|paid)( back)? (at|upon) (the )?release = deducted;
  (held|kept) back|we keep|(collected|charged|kept|paid)( out)? (from|out of) (the |your )?(loan|proceeds|release|cash) = deducted;
  out of (the |your )?(loan|proceeds|money|cash|amount) = deducted; after (our|the|a) +sum +(\\p{L}+ )?(fee|charge)s? = deducted;
  from (the )?(date of )?release|(of|per|for) (each|every) payment = monthly; returned che(ck|que)s?|(if|when|kung|kapag) (unpaid|not paid) = penalty;
  (cash )?advance (sa|on|of)( the| your)? (sahod|sweldo|salary) = loan; (walang|wala|no)( nang)? (ibang?|other) (bayad|bayarin|fees?|charges?|payments?) = _;
  by paying = if pay; by (sending|depositing) = if send; (sagot|sasagutin|babayaran)( muna)? (namin|nmin|ko) = free;
  (we|namin) receive|(mareceive|matanggap) (namin|ko) = received;
  (contact|phone|address|call|friends?) ?(list|book|directory|contacts|logs?|history) = contacts;
  contacts? (access|permission) = contacts access; (ang|yung|ung|mga|sa|ng|na|your|phone|all) (contact|kontak|kontact)s? = contacts;
  ahead of = before; naka ?save = nakasave;
  (lahat ng|mga|all|people|everyone|person)( \\p{L}+){0,2} (numero|numbers?|names|nasa|in|on|nakasave|saved)( \\p{L}+){0,4} (phone|cellphone|cp|telepono|device) = contacts;
  ([3-9]|[1-9]\\d)( na| ng)? (pangalan|names|numbers?|numero|contacts) = contacts; mga (number|numero|numerong) = numbers;
  nakasave na (number|numero)( sa)? (phone|cellphone|cp) = contacts; nasa (amin|akin|kin|system|server|records?) = hawak;
  (dont|not|huwag|wag)( \\p{L}+){0,2} (off|ioff|deny|ideny|patayin|disable) = allow; (alam|malaman) ng lahat = alam everyone;
  (buong|whole|entire) (barangay|baranggay|brgy|opisina|office|bayan|town|school|eskwela|lugar|pilipinas|compound|street|kalye|baryo) = everyone
`.trim().replace(/\s+/g, ' ').split('; ').map((line) => line.split(' = '))
  .map(([from, to = '_']) => [new RegExp(`(?<!\\p{L})(?:${from})(?!\\p{L})`, 'gu'), to])

// "~" stands for any letters, because Filipino verbs change at both ends: bayad, magbayad, nabayaran.
const wordList = (words: string) => new RegExp(`^(?:${words.trim().replace(/\s+/g, '|').replaceAll('~', '\\p{L}*')})$`, 'u')

// Reads "idea: words; idea: words" and gives back a function that names the idea of a word, or "_" for any other word.
function ideaList(lists: string): (word: string) => string {
  const ideas = lists.split(';').map((line) => line.trim().split(/:\s+/)).map(([idea = '_', words = '']) => ({ idea, words: wordList(words) }))
  const known = new Map([[',', ',']])
  return (word) => {
    if (!known.has(word)) known.set(word, ideas.find(({ words }) => words.test(word))?.idea ?? '_')
    return known.get(word)!
  }
}

const FILLER = wordList('nlng nalang na n nga kasi kc ba a an the ang yung ung iyong yong yun un yan iyan ito ng nang sa s at is are be been of in on by with si ni kay mga naming just only please kindly pls paki this that it its din rin')
const NO = 'no nobody not never dont wont cannot cant doesnt didnt isnt wala walang wla hindi hndi hindinghindi ndi di d huwag wag nothing none bawal'
const ONCE = 'once after upon when if pag kapag kpag kung oras basta pagkatapos matapos soon'
const WE = 'we i ill well kami namin nmin ko'

const MONEY = ideaList(`
  no: ${NO}; once: ${ONCE}; we: ${WE}; before: before prior bago bgo;
  first: first muna munang mna advance advanced upfront una unahin uunahin pauna paunang;
  again: ~reloan~ ~renew~ existing current previous old dati dating luma lumang remaining balance natitira~ another sobra~ again
    ulit uli muli;
  early: early maaga anytime ontime rebate~ discount~; can: can pwede pwedeng pede puwede puwedeng gusto want;
  inside: deduct~ ~kaltas~ ~bawas~ less minus withheld withhold idadagdag idinadagdag isasama added;
  with: kasama included includes including inclusive; free: free libre libreng waived zero;
  refund: refund~ marerefund irerefund nonrefundable returned;
  warn: beware regulator scam~ report ireport modus magingat ingat nanghihingi manghihingi nagbabala laban nagpapanggap maniwala
    maniniwala magpapaloko;
  cancel: cancel~ ~cancel ~kansela~ forfeit~ expire~ mawawala declined denied void;
  later: later penalty penalties ~multa~ overdue interest tubo patong due monthly weekly ~hulugan ~hulugang installment~
    amortization~ maturity kinsenas katapusan hulog bawat kada tuwing every per repay repayment ~babalik balik isosoli default
    damages court;
  until: until unless without hanggat hanggang;
  then: then tapos tas saka tsaka agad kasunod sunod immediately instantly afterwards within bukas mamaya tomorrow;
  lack: kulang lack unpaid waiting hinihintay hinihntay hintay inaantay;
  stuck: hold nakahold nakalock nalock locked frozen freeze nafreeze pending;
  need: need needs needed needing must mandatory required requires require should shall ~kailangan~ kelangan~ kailngan dapat
    collect~ take ask~ singil sisingil ~kunin ~hihingi ~hingi hinihingan;
  for: for to para pra upang so pang;
  you: you your youre kayo kau kyo ka mo nyo nio niyo ninyo inyo inyong nyong ninyong iyo sayo sainyo u ur borrower borrowers
    applicant applicants nangungutang umuutang;
  paper: id ids titulo payslip~ coe selfie photo~ picture~ litrato document documents dokumento requirement~ contract kontrata
    kasunduan form~ billing cedula signature details info information permit certificate papel passbook screenshot contacts numbers;
  fee: fee fees charge charges insurance insyurans tax buwis stamp stamps selyo notar~ ~notaryo courier membership vip subscription
    bond guarantee garantiya premium kit giftcard load clearance savings maintaining downpayment down dp pamasahe gasolina gas
    gastos cost costs expenses ~kape tip lagay ~padulas credits points seguro security token commission komisyon;
  kind: processing verification activation registration reservation screening inspection filing delivery application appraisal
    approval transaction service documentary legal attorneys facilitation admin annual proseso;
  buy: buy purchase bili bumili bibili bilhin bilhan pabili bumibili magpaload magload pakiload paload magtopup topup cashin
    magcashin pacashin;
  pay: pay paying paid payable payment payments settle settled ~settle shoulder~ remit remitted ~remit ~bayad~ ~abono~ sagot sagutin
    sasagot sasagutin sasalo saluhin ~ambag resibo receipt;
  give: releas~ ~release ~releasing ~released disburs~ ~disburse credited ~credit makuha makukuha mkuha mkukuha nakuha makakuha
    matanggap matatanggap makatanggap makakatanggap receive receiving marereceive mareceive get withdraw~ ~withdraw lumabas lalabas
    ilabas ilalabas mailabas mailalabas papasok pumasok ipapasok maipapasok iaabot maiabot ibibigay maibigay maibibigay ihuhulog
    maipadala maihatid mailakad maisend ddting darating dumating sent transferred deposited makautang makakautang makaloan makahiram
    makapagloan mangutang umutang humiram borrow ship~ isasabay;
  depo: deposit deposito depositing; got: received nareceive natanggap;
  send:
    (?:mag|nag|pa|naka|maka)~(?:send|padala|deposit~|hul[ou]g|bigay|abot|labas|pasok|transfer|gcash|handa|down|invest|iwan)
    bring ready pakiready prepare ihanda handa magdala dala dalhin;
  xfer: send sends transfer wire padala ipapadala ipadala isend isesend sesend ihulog ideposit itransfer iabot ibigay ipasa naisend
    nasend naipadala;
  wallet: gcash palawan maya paymaya; sign: sign ~pirma~ lagdaan;
  step: approve ~approve process ~process ~proseso ~proproseso ~aprubahan ~activate active ~unlock~ ~unfreeze unfreezing ~verify
    ~verified proceed move qualify qualified eligible ~tuloy maituloy start magsimula makapagsimula umasikaso confirm generate open
    ~open ~buksan complete finalize secure ~claim lock maayos matanggal;
  loan: loan loans loanable ~utang~ money pera funds fund cash proceeds halaga~ hiram~ hinihiram principal approved aprubado kuwarta
    kwarta check cheke amount slot;
  sum: sum pesos piso daan daang libo libong
`)

const ANY = '(?:(?:_|you|we|need|for|sum|loan|first) )*'
const MONEY_CHANGES: Change[] = [
  [/\b(pay|send|xfer|buy) (?:you |we )*again\b/g, '$1'],
  // "The 20k loan" names the loan, "pay the loan" is an old loan, and "processing" alone is a fee when money is asked for it.
  [/\bsum (?:_ |you |for )?loan\b|\bloan (?:_ |you |first )*sum\b/g, 'loan'],
  [/\bgive (?:_ |you |we |first )*sum\b(?! (?:_ )?(?:fee|kind|pay))/g, 'give loan'],
  [/\bkind (?:fee|pay)\b|\bfee kind\b|\bkind(?= sum)/g, 'fee'],
  [/\bpay (?:you )?loan\b(?! (?:_ )?(?:fee|kind|sum))/g, 'again'],
  [/\b(sum|pay|send) (?:(?:for|sum|you|we|wallet|_) )*kind\b/g, '$1 fee'],
  // Who sends? "We send", "send ko" and "send the loan" give the loan. Any other sending is done by the borrower.
  [/\bwe (?:_ )*(?:xfer|depo)\b|\b(?:xfer|depo) we\b|\b(?:xfer|depo) (?:you |_ )*loan\b|(?<=\bbefore (?:we |you )*)xfer\b/g, 'give'],
  [/\bdepo\b/g, 'send fee'],
  [/\bxfer\b/g, 'send'],
  [/\b(?:send|need) (?:_ |you |first |for |no |later )*paper\b(?! (?:_ )?(?:sum|fee))/g, '_'],
  [/^(?!.*\b(?:sum|fee|pay|wallet)\b)(.*)\bsend (?:(?:you|we|first|need|for) )*_/, '$1_'],
  [/\bwe (?:_ |for )*(?:pay|send)\b/g, '_'],
  // What is taken from the loan, free or denied is not asked for. "Not deducted" and "if you do not pay" are no denials.
  [/\bno (?:_ |we |you )*(?:inside|with)\b/g, 'apart'],
  [/\bwith (?:_ |you |for |we )*(?=fee|kind|pay)|(?<=\b(?:fee|kind) (?:_ |sum )*)with\b/g, 'inside '],
  [/\b(?:fee|sum|pay|kind)(?: [^ ,]+){0,8}?(?: ,)?(?: _| you| we)* inside\b[^,]*|\binside(?: [^ ,]+){0,4}? (?:fee|sum|pay)\b[^,]*/g, 'inside '],
  [/\bno warn\b/g, 'no'],
  [new RegExp(`\\bfree ${ANY}(?:fee|kind|pay|send)\\b|\\b(?:fee|kind) ${ANY}free\\b|\\bno first(?= need| ,|$)`, 'g'), '_'],
  [new RegExp(`\\bcan ${ANY}first\\b|\\bonce ${ANY}can ${ANY}pay first\\b`, 'g'), '_'],
  [/\b(?:once|until) (?:you |_ )?no\b/g, 'until'],
  [new RegExp(`\\bno (${ANY}(?:pay|fee)) (?=(?:_ |, )*no (?:give|loan))`, 'g'), 'until $1 '],
  [new RegExp(`\\bno (?=${ANY}(?:pay|fee|kind|send|buy)\\b)[^,]*`, 'g'), '_ '],
]

// "pay|fee ... before give" means: pay or fee, a few other ideas, before, and right after it give.
const GAP = '(?: (?!later|again|inside)[^ ]+){0,14}? '
const relation = (text: string) =>
  new RegExp(text.split(' ... ').map((part) => part.split(' ').map((ideas) => `\\b(?:${ideas})\\b`).join('(?: _| you| we)* ')).join(GAP))
const anyOf = (relations: string) => {
  const patterns = relations.trim().split(/;\s*/).map(relation)
  return (ideas: string) => patterns.some((pattern) => pattern.test(ideas))
}

// The order itself shows that the money comes before the loan.
const PAYS_FIRST = anyOf(`
  pay|send|buy|fee ... before ... give|step|sign; before ... give|step|sign ... pay|send|buy|fee; before ... give|step ... need sum;
  need sum ... before ... give|step|sign; pay|send|buy|fee ... first; first pay|send|buy|fee;
  sum first ... then|before|for ... give|step|loan; need|pay|send later ... before ... give|step;
  later first ... before|then ... give|step|loan; pay|send|fee you|later later ... for can|give|step; need|lack sum fee;
  need|lack send|buy fee; stuck ... pay|send|buy|fee; no ... give|step ... need|until|lack ... pay|fee|send;
  until ... pay|fee|send ... no|cancel ... give|step|loan; fee ... once got ... give|step|then; send|buy|fee|sum ... refund;
  refund ... fee|sum
`)
// Weaker signs, which do not count next to a due date or an instalment.
const PAYS_FEE = anyOf(`
  pay|send|buy ... fee; fee ... pay|send; pay|send sum ... give; pay|send|buy|fee ... for ... give|step; sum ... for give|step;
  sum|fee send ... for ... loan; for give|step ... pay|send|buy; for give|step ... sum fee; once ... pay|send|fee ... give|step;
  give|step ... once ... pay|send|fee; once ... send|buy sum|fee; pay|send|fee ... then ... give|step; need ... sum ... then ... give|step;
  sum ... first ... then; first sum; need|lack ... fee; fee need|lack; fee sum need; need|lack send|buy sum; fee sum ... give;
  until ... sum ... no ... give|step|loan; no|lack ... kind|give|step ... until ... sum
`)
// The money and the loan can also stand in two neighbouring sentences.
const ASKS_MONEY = anyOf('send|buy ... sum|fee; sum|fee ... send|buy; pay ... fee; fee ... pay; sum fee; fee sum; need sum; sum pay; pay sum')
const LOAN_WAITS = anyOf(`refund; stuck; step loan; until ... no|cancel; once|then|before ... give|step; give|step ... once; then ... loan;
  pay|send ... give|then`)

const PEOPLE = ideaList(`
  once: ${ONCE} until unless hanggang hanggat should; no: ${NO} without;
  we: ${WE} kaming ako our agents agent collector collectors kolektor; your: your ur inyong iyong inyo; mo: mo nyo nio niyo ninyo;
  you: you u ka kayo kau kyo kita kang iyo sayo;
  check: verify verification ~verify confirm~ ~confirm ~kumpirma~ employed employment nagtatrabaho reference~ comaker coborrower
    deduction~ payroll;
  promo: refer ~refer referral promo~ bonus voucher earn win review like; pay: ~bayad~ pay payment paying paid settle ~hulog ~ayos;
  debt: debt~ utang inutang nangutang pagkakautang overdue unpaid delinquen~ atraso tinatakbuhan; warn: regulator;
  scam: scammer~ mandurugas manloloko magnanakaw estapador thief fraud fraudster wanted;
  loan: loan~ approv~ ~approve ~aprubahan releas~ ~release umutang ~loan ~proseso ~process ~proceed;
  contacts: contacts phonebook kontaks; numbers: numbers list listahan; safe: safe private confidential ligtas protektado pribado;
  saved: saved nakasave stored nakalista nakastore; keep: add idagdag save isave pakisave magsave;
  access: access ~access allow~ ~allow permi~ ~payag pahintulot~ authorize~;
  read: read reads reading ~basa ~basahin mababasa scan~ ~scan sync~ ~sync copy ~kopya~ collect~ store view tingnan titingnan ~kunin
    kinuha nakuha makuha makukuha nakukuha hawak export ~export screenshot ~screenshot submit magpasa ipasa give ibigay bigay
    magbigay pahingi ~hingi hihingin use gamitin gagamitin import ~import enable ~enable on ion pakion open buksan link ~link record
    ~record gather extract ~extract connect ~connect data galawin gagalawin touch look isesave kumuha kukuha isulat ilista;
  want: need needs kailangan~ kelangan~ see get have makita makikita send ~send share ~share;
  know: alam malaman nalaman malalaman makakaalam makaalam know find hear;
  tell: message messages messaging messaged ~message call calls calling called text texts texting ~text informed informing ~inform
    notify notified ~notify tell told telling contact contacting contacted visit visiting speak talk email chat ~chat ~tawag~ ~mawag
    ~sabi ~sabihin sasabihan sinabi sinabihan ~paalam ~paaalam ~kausap~ ~punta pumunta ~puntahan ~bisita~ ~singil~ maningil
    maniningil ~parating makakarating ~sumbong ~bigayalam warn ~tungo ~lapit ~lapitan ~sugod mensahe ~tatanong hahanapin ~damay~;
  people: family families relative~ friend~ neighbor~ neighbour~ employer~ boss manager supervisor hr coworker~ workmate~ colleague~
    officemate~ classmate~ parent~ mother father mom dad wife husband spouse brother sister sibling~ children workplace office
    pamilya angkan ~kaibigan kamaganak~ kapitbahay nanay mama tatay papa magulang asawa misis mister kapatid anak tita tito pinsan
    lolo lola biyenan katrabaho kaopisina kasamahan kakilala opisina trabaho barkada jowa ex girlfriend boyfriend kumare kumpare amo
    school eskwelahan teacher;
  everyone: everyone everybody public publicly; them: them sila silang kanila person persons lahat each there;
  online: facebook fb tiktok marketplace online internet groups gc social;
  post: caption publication post posts posted posting ~post ~popost spread ~kalat publish~ broadcast expose ~paskil ~dikit ~tag
    ~balandra tarpaulin poster~ blast;
  show: sent ilalagay ilagay ipapakita ipakita display ipapadala isesend isend ipasa ~labas upload~ ~upload;
  mug: mukha pagmumukha face; face: name names photo~ picture~ pic pics litrato larawan pangalan identity id;
  shame: shame shaming embarrass~ humiliat~ ~pahiya ~mamahiya hihiyain kahihiyan ~hiya ~tulfo viral trending;
  jail: arrest~ ~aresto jail~ prison imprison~ warrant ~kulong ~kulungan rehas preso mabilanggo bilangguan estafa swindling criminal
    huhulihin ~pahuli hulihin dadamputin selda karsel;
  police: police pulis pulisya cops nbi sheriff; come: come coming darating dumating dala kasama magpapadala dadalhin hahabol
`)

const ANYONE = '(?:(?:_|we|you|your|mo|want|them|people|come) )*'
const THREAT = '(?:access|read|want|contacts|tell|know|post|show|shame|jail|police|family)\\b'
const PEOPLE_CHANGES: Change[] = [
  [/\bonce (?:(?:you|_|mo|pay) )*no\b/g, 'once want'],
  [/\bno (?:(?:_|you|mo|want) )*no\b/g, 'want'],
  [/\bno ((?:_ )*(?:contacts|access)[^,]*) (?:, )?no loan/g, 'want $1'],
  [/\bno (?:(?:you|_|mo) )*pay\b/g, 'debt'],
  // "Sabihin mo" and "Tell your friends" are for the borrower to do.
  [/\btell mo\b|(?:^|, )tell your people\b/g, '_'],
  [/\byour (?:(?:_|,|check|online) )*people\b|\bpeople (?:_ )?mo\b/g, 'family'],
  [/\bcontacts(?: access| _)* no(?: _| read| want)*$/g, '_'],
  [new RegExp(`\\bno (?=${ANYONE}${THREAT})[^,]*(?:, (?:read|access)[^,]*)*`, 'g'), '_ '],
  [/\bno once (?:_ )*contacts\b/g, '_'],
]
const READS_NUMBERS = anyOf('access|read|want ... numbers ... people|family|saved; numbers saved; saved numbers')
const SHAMES = anyOf(`
  shame; jail; tell|know|post ... family|everyone; family ... tell|know|debt|scam; everyone ... tell|know|debt|scam|face|mug;
  tell|know|debt ... people ... debt|scam; people ... tell|know|debt ... debt|scam; tell ... contacts; contacts ... tell ... them|debt;
  contacts know; check tell ... debt; post you; post ... face|mug|debt|scam; face|mug ... post|scam; show we ... face|mug;
  we show ... face|mug ... contacts|family|everyone|online; mug ... online; online ... mug; police ... come|tell; come|tell ... police
`)
const TELLS_THEM = anyOf('tell|know ... them; them ... tell|know')

type Test = (ideas: string, before: string, after: string) => boolean

const paysFirst: Test = (ideas, before, after) => {
  if (/again|early|warn/.test(ideas)) return false
  if (PAYS_FIRST(ideas)) return true
  if (/later/.test(ideas)) return false
  return PAYS_FEE(ideas) || (ASKS_MONEY(ideas) && [before, after].some((near) => LOAN_WAITS(near) && !/again|early|warn|later/.test(near)))
}

// Naming the borrower's contacts is enough, unless they only get a message or the lender's number is to be saved there.
const readsContacts: Test = (ideas, before, after) => {
  if (/warn/.test(ideas)) return false
  if (/safe|keep .*contacts/.test(ideas) && !/read|access/.test(ideas)) return false
  if (READS_NUMBERS(ideas) || (/access/.test(ideas) && /contacts/.test(before + after))) return true
  return /contacts/.test(ideas) && (/read|access|want/.test(ideas) || !/tell|know|post|face/.test(ideas))
}

// A call to verify a job or an offer for friends is no threat.
const shames: Test = (ideas, before) => {
  if (/promo|warn/.test(ideas) || (/check/.test(ideas) && !/debt|post|jail/.test(ideas))) return false
  return SHAMES(ideas) || (TELLS_THEM(ideas) && /contacts/.test(before + ideas))
}

// No change touches a line break, so the text can be rewritten once and still be read sentence by sentence.
function wordsOf(sentences: string[]): string[][] {
  const plain = apply([...SPELLING, ...PHRASES], sentences.join('\n').toLowerCase()).replace(/[,;]/g, ' , ')
  return plain.split('\n').map((line) => line.split(/[^\p{L},_]+/u).filter((word) => word && !FILLER.test(word)))
}

/** Plain rules on the pasted text. They run in the browser and need no AI. */
export function redFlags(text: string): RedFlag[] {
  const sentences = text.split(/(?<=[.!?])(?<!\b(?:ins|proc|no|atty|mrs?|ms|dr|st)\.)\s+|\n+/i).map((sentence) => sentence.trim()).filter(Boolean)
  const words = wordsOf(sentences)
  const translate = (ideaOf: (word: string) => string, changes: Change[]) =>
    words.map((list) => apply(changes, list.map(ideaOf).join(' ').replace(/_(?: _)+/g, '_')))
  const money = translate(MONEY, MONEY_CHANGES)
  const people = translate(PEOPLE, PEOPLE_CHANGES)
  const find = (id: RedFlag['id'], ideas: string[], isFlag: Test) =>
    sentences.filter((_, at) => isFlag(ideas[at] ?? '', ideas[at - 1] ?? '', ideas[at + 1] ?? '')).slice(0, 1).map((quote) => ({ id, quote }))
  return [...find('upfront', money, paysFirst), ...find('contacts', people, readsContacts), ...find('shaming', people, shames)]
}
