import type { Text } from './index'

export const fil: Text = {
  meta: {
    title: 'LoanKlaro: alamin ang totoong gastos sa loan offer',
    description:
      'I-paste ang loan offer para makita ang buong gastos sa piso at kung pasok ito sa limit ng SEC sa Pilipinas. Libre ito.',
  },
  langs: { label: 'Wika', en: 'English', fil: 'Filipino' },
  and: 'at',
  optional: '(optional)',
  notLender: 'Hindi kami nagpapautang',
  footer: 'Libre ang LoanKlaro at hindi ito site ng gobyerno',
  noScript: 'Kailangan ng page na ito ang JavaScript para makapag-check ng loan.',
  newTab: '(magbubukas sa bagong tab)',
  days: (count) => `${count} araw`,

  start: {
    title: 'Alamin ang totoong gastos sa loan offer',
    tagline: 'I-check muna bago umutang.',
    intro:
      'Makikita mo ang buong gastos sa piso at kung pasok ito sa limit ng SEC para sa maliliit na loan.',
    pasteTitle: 'I-paste ang offer',
    pasteHint: 'Kopyahin mula sa app, text o chat.',
    pasteLangs: 'Puwedeng English, Filipino o Taglish.',
    pasteLabel: 'Text ng offer',
    pasteButton: 'I-paste',
    pasteBlocked: 'Hindi kami pinayagan ng browser mo na mag-paste. Pindutin nang matagal ang box, tapos piliin ang Paste.',
    privacy:
      'Ipapadala ito sa Groq, isang AI company sa US, para mabasa ang mga numero. Hindi namin ito sine-save. Alisin muna ang mga pangalan.',
    read: 'Ipabasa ang offer',
    typeInstead: 'I-type na lang ang mga numero',
    more: 'Tungkol sa text mo',
    moreText: [
      'Inaalis namin ang mga makita naming mobile number at email address bago ipadala ang text. Ikaw na ang magtanggal ng mga pangalan, at ng numerong baka hindi namin nakita.',
      'May dalawang cookie sa device na ito. Binibilang ng isa kung ilang offer na ang nabasa ngayong araw. Tinatandaan naman ng isa ang napili mong wika.',
    ],
    empty: 'I-paste muna ang offer.',
    tooLong: (length, most) =>
      `${length} characters ito. Paikliin hanggang ${most}. Huwag alisin ang mga halaga, petsa at fees.`,
    reading: 'Binabasa ang offer...',
    cancel: 'I-cancel',
    wait: 'Ilang segundo lang ito.',
    nothingToPaste: 'Walang text na mai-paste. Kopyahin muna ang text ng offer.',
    replaces: 'Papalitan nito ang mga numerong inilagay mo.',
    tryAgain: 'Subukan ulit',
    samples: 'Wala pang offer? May sample dito',
    example: 'Halimbawa:',
    exampleFrom: 'Halimbawa: kung ganito ang message',
    exampleTo: 'ganito ang sagot',
  },

  problems: {
    failed: {
      title: 'Hindi namin nabasa ang offer mo',
      text: 'Nasa box pa ang text mo. I-type na lang ang mga numero, o subukan ulit mamaya.',
    },
    'several-offers': {
      title: 'Higit sa isang loan ang nasa text',
      text: 'Isang loan lang ang i-paste sa bawat check, o i-type ang mga numero.',
    },
    'nothing-found': {
      title: 'Wala kaming nakitang detalye ng loan sa text',
      text: 'I-paste ang bahaging may mga halaga at petsa, o i-type ang mga numero.',
    },
    'daily-limit': {
      title: 'Naka-10 basa na ang device na ito ngayong araw',
      text: 'Puwede mo pa ring i-type ang mga numero para i-check ang loan. Gagana ulit ang pag-paste pagkalipas ng hatinggabi, oras sa Pilipinas.',
    },
  },

  flags: {
    one: 'May red flag sa text',
    many: 'May mga red flag sa text',
    upfront: {
      warning: 'Mag-ingat: pinagbabayad ka muna bago ibigay ang pera.',
      more: 'Madalas itong gawin ng mga scammer.',
    },
    contacts: {
      warning: 'Gusto nitong makuha ang contacts sa phone mo.',
      more: 'Puwede mong tanggihan ang permission na iyon.',
    },
    shaming: {
      warning: 'Tinatakot ka nitong ipapahiya, isusumbong sa iba o ipapakulong.',
      more: 'Magtabi ng kopya ng message kung sakaling i-report mo ito.',
    },
  },

  samples: {
    predatory: {
      name: '₱1,900 agad ang kaltas',
      terms: 'Utang ₱5,000, makukuha ₱3,100, babayaran ₱5,000 sa loob ng 7 araw',
      note: 'Sample lang ito, hindi totoong offer. Galing ang rate sa isang kaso ng SEC noong 2026. Gawa-gawa lang ang mga halaga.',
      late: '',
    },
    within: {
      name: 'Pasok sa limit, may breakdown',
      terms: 'Utang ₱10,000, makukuha ₱9,800, babayaran ₱10,500 sa loob ng 30 araw: ₱500 interest, ₱200 fees',
      note: 'Sample lang ito, hindi totoong offer. ₱10,000 ang utang. Nakasulat sa offer ang ₱500 interest, ₱200 fees at late penalty na 5% bawat buwan.',
      late: '',
    },
    'late-trap': {
      name: '3% bawat araw kapag late',
      terms: 'Utang ₱5,000, makukuha ₱4,850, babayaran ₱5,000 sa loob ng 30 araw',
      note: 'Sample lang ito, hindi totoong offer. ₱5,000 ang utang. Nakasulat sa offer ang ₱150 fees at late penalty na 3% bawat araw, dagdag pa ang ₱50 bawat araw.',
      late: 'Kapag 10 araw kang late, ₱2,000 ang dagdag. ₱250 lang ang limit para sa buong buwan, o mga ₱83 para sa 10 araw.',
    },
  },

  numbers: {
    back: 'Bumalik sa simula',
    compareTitle: 'Tama ba ang mga numero?',
    compareText: 'Puwedeng magkamali ng basa ang AI. Ikumpara ang bawat numero sa offer mo.',
    missingTitle: 'May kulang na numero',
    missingText: 'Ilagay ang kulang na numero, tapos ikumpara ang iba sa offer mo.',
    missingTitleMany: 'May mga kulang na numero',
    missingTextMany: 'Ilagay ang mga kulang na numero, tapos ikumpara ang iba sa offer mo.',
    typeTitle: 'I-type ang mga numero',
    changeTitle: 'Baguhin ang mga numero',
    typeText: 'Nasa device mo lang ito. Walang ipinapadala.',
    offer: 'Ang offer mo',
    wholeOffer: 'Tingnan ang buong offer',
    edit: 'I-edit',
    questions: 'May dalawa kaming tanong',
    extras: 'Interest, fees at late penalty',
    extrasText: 'Optional lahat ito. Ilagay lang ang nakasulat sa offer.',
    check: 'I-check ang loan na ito',
    later: 'Puwede mong ilagay ang interest, fees at late penalty kapag nakita mo na ang gastos.',
    toFix: (count) => `May ${count} sagot na kailangang ayusin.`,
    answers: 'Mga sagot mo',
    changeNote: 'Kapag may binago ka, i-check ulit ang loan para makita ang bagong resulta.',
  },

  fields: {
    amountBorrowed: { label: 'Halaga ng loan', hint: 'Ang halagang nakasulat sa offer.' },
    amountReceived: { label: 'Makukuha mong cash', hint: 'Ang makukuha mo pagkatapos ng mga kaltas.' },
    paidSeparately: {
      label: 'Fees na hiwalay na babayaran',
      hint: 'Mga bayad na ikaw mismo ang magbibigay para makuha o ma-extend ang loan. Ilagay ang 0 kung wala.',
    },
    totalRepayment: {
      label: 'Kabuuang babayaran',
      hint: 'Lahat ng babayaran mo sa due date.',
      hintMany: 'Pagsamahin ang lahat ng hulog mo.',
    },
    termDays: {
      label: 'Ilang araw bago magbayad',
      labelMany: 'Ilang araw bago ang huling hulog',
      hint: 'Bilangin mula sa araw na makuha mo ang cash.',
    },
    installmentAmount: { label: 'Halaga ng bawat hulog' },
    installmentCount: { label: 'Bilang ng hulog' },
    installmentEvery: {
      label: 'Gaano kadalas ang hulog',
      7: 'Linggo-linggo',
      15: 'Tuwing 15 araw',
      30: 'Buwan-buwan',
      other: 'Iba pa',
      gap: (days) => (days === 1 ? 'Araw-araw' : `Tuwing ${days} araw`),
    },
    customGap: { label: 'Ilang araw ang pagitan ng mga hulog' },
    daysToFirstPayment: {
      label: 'Ilang araw bago ang unang hulog',
      hint: 'Bilangin mula sa araw na makuha mo ang cash.',
    },
    repaymentType: {
      label: 'Ilang beses ka magbabayad?',
      short: 'Ilang beses magbabayad',
      one: 'Isang bayaran lang',
      equal: 'Hulugan, pare-pareho ang bayad',
      different: 'Hulugan, iba-iba ang bayad',
      shortOne: 'Isa',
      shortEqual: 'Hulugan, pare-pareho',
      shortDifferent: 'Hulugan, iba-iba',
    },
    lender: {
      label: 'Sino ang nagpapautang?',
      short: 'Lender',
      hint: 'Kung loan app ito, nakasulat sa loan terms kung company o bangko ang lender.',
      company: 'Lending o financing company',
      other: 'Bangko, coop, tao o iba pa',
      'not-sure': 'Hindi ako sigurado',
    },
    ticks: {
      label: 'Piliin lahat ng totoo, kung mayroon.',
      collateral: {
        label: 'May isinangla ako para rito',
        hint: 'Halimbawa: papeles ng motor. Hindi kasama ang guarantor.',
      },
      singleUse: {
        label: 'Sa isang bagay lang puwedeng gamitin ang pera',
        hint: 'Halimbawa: pambili lang ng isang phone.',
      },
      takenBefore: {
        label: 'Inutang ko bago Abril 1, 2026',
        hint: 'At mula noon, hindi na-renew ang loan at hindi rin nabago ang terms ng bayad.',
      },
    },
    labelledInterest: { label: 'Interest sa piso', hint: 'Ang kabuuan para sa buong loan.' },
    labelledFees: { label: 'Fees sa piso', hint: 'Pagsamahin ang processing fee, service fee at iba pang fees.' },
    statedRate: { label: 'Rate na nakasulat sa offer' },
    statedPeriod: {
      label: 'Ang rate na iyon ay',
      day: 'Bawat araw',
      week: 'Bawat linggo',
      month: 'Bawat buwan',
      term: 'Para sa buong loan',
      year: 'Bawat taon',
      none: 'Hindi nakasulat',
    },
    statedKind: {
      label: 'Ang tawag dito sa offer',
      nominal: 'Interest rate',
      effective: 'Effective rate',
      none: 'Hindi nakasulat',
    },
    late: { label: 'Late penalty' },
    lateStated: {
      label: 'May nakasulat bang late penalty sa offer?',
      yes: 'Oo',
      none: 'Nakasulat na walang penalty',
      'not-stated': 'Walang nakasulat',
    },
    lateHint: 'Ilagay ang nakasulat sa offer at iwanang blangko ang iba.',
    lateRate: { label: 'Penalty sa porsiyento' },
    lateUnit: {
      label: 'Kailan sinisingil ang porsiyento?',
      day: 'Bawat araw',
      week: 'Bawat linggo',
      month: 'Bawat buwan',
      none: 'Hindi nakasulat',
    },
    lateBase: {
      label: 'Saan kinukuwenta ang porsiyento?',
      overdue: 'Sa late na bayad',
      loan: 'Sa halagang inutang',
      none: 'Hindi nakasulat',
    },
    latePerDay: { label: 'Penalty bawat araw sa piso' },
    lateOnce: { label: 'Isang beses na late fee' },
    lateNone: 'Wala',
    unclear: 'Di malinaw',
    lateOnLoan: (rate) => `${rate} ng halagang inutang`,
    lateOnceValue: (pesos) => `${pesos} isang beses`,
    daysUnit: 'araw',
  },

  per: {
    day: (rate) => `${rate} bawat araw`,
    week: (rate) => `${rate} bawat linggo`,
    month: (rate) => `${rate} bawat buwan`,
    year: (rate) => `${rate} bawat taon`,
    term: (rate) => `${rate} para sa buong loan`,
  },

  errors: {
    needAmountBorrowed: 'Ilagay ang halaga ng loan.',
    needAmountReceived: 'Ilagay ang makukuha mong cash.',
    needPaidSeparately:
      'May fee sa offer, pero buo ang makukuha mong cash. Ilagay kung magkano sa fee ang hiwalay mong babayaran, o 0 kung kasama na ito sa kabuuang babayaran. Kung kaltas ito, babaan ang makukuha mong cash.',
    needStatedFee:
      'Nakasulat sa offer ang fee na ito. Ilagay ang kabuuang babayaran mo para sa buong loan, o 0 kung hindi mo ito babayaran.',
    needRepaymentType: 'Piliin kung ilang beses ka magbabayad.',
    needTotalRepayment: 'Ilagay ang kabuuang babayaran mo.',
    needTermDays: 'Ilagay kung ilang araw.',
    needInstallmentAmount: 'Ilagay ang halaga ng bawat hulog.',
    needInstallmentCount: 'Ilagay kung ilang hulog.',
    needInstallmentEvery: 'Piliin kung gaano kadalas ang hulog.',
    needCustomGap: 'Ilagay kung ilang araw ang pagitan ng mga hulog.',
    needDaysToFirstPayment: 'Ilagay kung ilang araw bago ang unang hulog. Kung hindi ka sigurado, itanong sa lender.',
    needLender: 'Pumili ng sagot. Puwede ang "Hindi ako sigurado".',
    needPercent: 'Ilagay ang porsiyento, o piliin ang "Hindi nakasulat" sa ibaba.',
    badPesos: 'Ilagay ang halaga sa piso, tulad ng 5,000.',
    badPesosOptional: 'Ilagay ang halaga sa piso, tulad ng 5,000, o iwanang blangko.',
    badPesosZero: 'Ilagay ang halaga sa piso, tulad ng 5,000. Ilagay ang 0 kung wala.',
    badDays: 'Ilagay ang bilang ng araw na higit sa 0, tulad ng 30.',
    badCount: 'Ilagay ang buong bilang ng hulog, tulad ng 4.',
    badPercent: 'Ilagay ang porsiyento, tulad ng 5, o iwanang blangko.',
    moreThanLoan: 'Mas malaki ito sa halaga ng loan. I-check ang dalawang numero.',
    separateTooBig: 'Kasinlaki ito ng makukuha mong cash, o mas malaki pa. I-check ang dalawang numero.',
    paysLess: 'Mas maliit ang babayaran mo kaysa sa makukuha mo. I-check ang mga halaga.',
    labelsTooBig:
      'Mas malaki ang interest at fees kaysa sa gastos sa loan na ito. I-check ang mga ito, o babaan ang makukuha mong cash kung may fee na kinaltas.',
    rateNoCost: 'May rate sa offer, pero walang gastos sa bayad na ito. Ilagay ang buong halagang babayaran mo.',
    sumMismatch: 'Hindi tugma ang mga hulog sa kabuuan. I-check ulit ang mga ito.',
  },

  notes: {
    notFound: () => 'Hindi namin ito nakita sa text mo. Ikaw na ang maglagay.',
    notClear: () => 'Hindi malinaw kung anong numero ito. Ikaw na ang maglagay.',
    notExact: () => 'Limit o panimulang halaga lang ang nasa offer. Ilagay ang eksaktong numero para sa iyo.',
    notPesos: () => 'Porsiyento ang nasa offer. Ilagay ang halaga sa piso.',
    notDays: () => 'Hindi malinaw sa offer kung ilang araw. Ikaw na ang maglagay.',
    listedTwice: () =>
      'Magkapareho ang halaga ng dalawa rito. I-check kung iisang singil lang ito na dalawang beses nailista, tapos ilagay ang kabuuan.',
    forExtending: () => 'Para ito sa pag-extend ng loan. Isama lang kung balak mong mag-extend.',
    notInText: () => 'Wala ito sa text mo.',
    cannotAdd: () => 'Hindi namin ito mapagsama. Ilagay ang kabuuan para sa buong loan.',
    noMatch: (found) => `${found} ang nabasa namin dito, pero hindi ito tugma sa text mo. Ilagay ito kung tama.`,
    cashConflict: (stated, left) =>
      `Sabi sa offer, ${stated} ang makukuha mo, pero ${left} ang matitira pagkatapos ng mga kaltas. Itanong sa lender kung alin ang tama.`,
    chargeUntimed: () =>
      'Hindi sinabi sa offer kung kailan babayaran ang singil na ito. Itanong kung ikakaltas ito sa cash.',
    oldLoan: (amount) => `Ang ${amount} nito ay pambayad sa luma mong utang. Hindi iyon gastos ng loan na ito. Ilagay ang cash na makukuha mo at idagdag ang ${amount}.`,
    missedCharge: () => 'Baka may singil dito na hindi namin nakuha. Kung ikaw ang magbabayad, ilagay dito. Kung hindi, ilagay ang 0.',
    lessDeducted: (borrowed, deducted) => `Kinuwenta namin: ${borrowed}, bawas ang ${deducted} na kaltas.`,
    nothingTakenOff: () => 'Sabi sa offer, walang ibabawas, kaya buong loan ito.',
    countFromTerm: () => 'Kinuwenta namin mula sa haba ng loan at kung gaano kadalas ang hulog.',
    takeOff: () => 'Ibawas ang mga kaltas na ito sa halaga ng loan.',
    cashNotInText: () =>
      'Wala ito sa text mo. Ilagay kung magkano ang makukuha mo pagkatapos ng mga kaltas, o itanong sa lender.',
    keepSeparate: (fees) =>
      `Huwag ibawas ang ${fees} na hiwalay mong babayaran. Isasama na namin iyon sa kuwenta.`,
    plusAdded: (borrowed, added) => `Kinuwenta namin: ${borrowed}, dagdag ang ${added}.`,
    sumConflict: (count, each, sum, total) =>
      `${sum} ang ${count} hulog na tig-${each}, pero ${total} ang kabuuan sa offer. Itanong sa lender kung alin ang tama.`,
    loanChanged: () => 'Binago mo ang halaga ng loan. Ilagay ulit ito.',
    feesChanged: () => 'Binago mo ang fees o interest. Ilagay ulit ito.',
    feesNotInText: () => 'Wala ito sa text mo. Itanong sa lender, o ilagay ang 0 kung wala.',
  },

  result: {
    label: 'Resulta',
    costs: 'Gagastos ka rito ng',
    costsAtLeast: 'Gagastos ka rito ng at least',
    costsSample: 'Ang gastos sa sample loan na ito',
    youGet: (cash) => `Makukuha mo ${cash}`,
    cost: (cost) => `Gastos ${cost}`,
    payBack: (total, days) => `${total} ang bayad sa loob ng ${days}.`,
    separate: (fees) => `Ibinawas na sa makukuha mo ang ${fees} na hiwalay mong babayaran.`,
    change: 'May mali? Baguhin',
    changeNumbers: 'Baguhin ang mga numero',
    addFees: 'Ilagay ang fees',
    licensed: 'I-check kung lisensyado ang lender',
    licensedAny: 'I-check kung lisensyado ang isang lender',
    licensedHint:
      'Hanapin ang pangalan ng app o company sa FLARE, ang site ng SEC tungkol sa mga lender. Hindi kailangang mag-login.',
    licensedOther: 'Mga lending at financing company ang nasa FLARE. Wala roon ang mga bangko at coop.',
    ownOffer: 'I-check ang offer mo',
    askTitle: 'Itanong muna sa lender',
    askPasted: 'Hindi namin nakita ang mga ito sa text mo. Tingnan ang offer, tapos humingi ng nakasulat na sagot.',
    askTyped: 'Hindi mo pa nailalagay ang mga ito. Kung wala sa offer, humingi ng nakasulat na sagot.',
    askSample: 'Wala ang mga ito sa sample. Kung totoong offer ito, humingi ng nakasulat na sagot.',
    askUnclear: 'Hindi pa malinaw ang mga ito. Humingi ng nakasulat na sagot.',
    copy: 'Kopyahin ang mga tanong',
    copied: 'Nakopya na',
    copyFailed: 'Hindi namin makopya. I-select na lang ang mga tanong sa itaas.',
    addAnswers: 'May sagot na? Ilagay dito',
    limitsTitle: 'Ang apat na limit ng SEC',
    limitsOver: 'Kahit isa lang ang malampasan, labag na sa rules.',
    limitsText:
      'Para sa mga loan na hanggang ₱10,000, hanggang 4 na buwan at walang sangla, may limit ang SEC (Securities and Exchange Commission) sa puwedeng singilin ng lender.',
    states: { over: 'Lampas', unclear: 'Di malinaw', 'not-checked': 'Di na-check', within: 'Pasok' },
    limit: (rate) => `Limit ${rate}`,
    thisLoan: (rate) => `Loan na ito ${rate}`,
    perMonth: 'Bawat buwan, batay sa makukuha mong cash.',
    why: 'Bakit ganito ang resulta',
    how: 'Paano ito kinuwenta',
    breaks: 'Kung lumabag ang lender',
    reportAny: 'Mag-report ng lender',
    report: 'I-report ang lender sa SEC',
    reportHint: 'Site ng SEC para sa reklamo, o tumawag sa 14732',
    reportOther:
      'Kung bangko, magreklamo sa Bangko Sentral ng Pilipinas (BSP). Kung coop, sa Cooperative Development Authority (CDA).',
    privacy: 'Magreklamo tungkol sa privacy',
    privacyHint: 'National Privacy Commission, kung mine-message ng lender ang mga contact mo',
    another: 'Mag-check ng ibang offer',
    disclaimer: 'Tantiya lang ito, hindi legal advice. Batay lang ito sa mga inilagay mo.',
    howCost:
      'Ang gastos ay ang lahat ng babayaran mo, bawas ang makukuha mong cash. Ikinukumpara ng buwanang rate ang gastos na iyon sa makukuha mong cash, para sa 30 araw. Kung hulugan, lumiliit ang utang mo sa bawat hulog, kaya sa natitira mong utang kinukuwenta ang rate. Kaya mas mataas ito kaysa kung hahatiin lang ang gastos sa cash at kukuwentahin para sa 30 araw.',
    howRate: (rate, low, high) =>
      `Sa loan na ito, ${rate} iyon. Isang buwan ang bilang sa 28 hanggang 31 araw, at ganito rin hanggang apat na buwan. ${low === high ? 'Pareho rin ang rate sa iba pang paraan ng pagkuwenta (compounded, at sa eksaktong petsa ng bayad).' : `Sa iba pang paraan ng pagkuwenta (compounded, at sa eksaktong petsa ng bayad), nasa ${low} hanggang ${high} ang rate. Di malinaw ang resulta kapag may pasok at may lampas sa mga iyon.`}`,
    howLimits:
      'Ito ang mga limit: 6% na interest bawat buwan, 12% bawat buwan kasama ang fees, 5% bawat buwan sa late na bayad, at kabuuang gastos na hindi hihigit sa inutang. Para ito sa mga loan mula sa lending at financing company na puwedeng gamitin sa kahit ano, walang sangla, hanggang ₱10,000 at hanggang 4 na buwan. Nakasulat ito sa',
    howRounding:
      'Itinuturing pa rin naming pasok ang rate na lampas nang hanggang 0.01 percentage point, dahil sa pag-round. Kung pasok sa limit ang interest rate na nakasulat sa offer, at naiiba lang ang interest dahil ni-round ito sa buong piso, hanggang kalahating piso sa bawat hulog, ang nakasulat na rate ang ginagamit namin. Kami ang nagpasya ng mga ito, hindi ang SEC.',
    howFees:
      'Puwedeng tawaging fee ng lender ang interest. Hindi iyon makikita sa check ng buwanang interest, pero kasama pa rin iyon sa buwanang rate + fees. Bawal sa SEC ang pagpapalit ng tawag sa fees, paghahati ng loan, pagbabago sa haba nito o pekeng sangla para makaiwas sa mga limit.',
    howUneven:
      'Kung iba-iba ang hulog ng loan, o hindi tugma ang petsa ng unang hulog, hindi namin sinasabing pasok ang buwanang rate nito. Sinasabi lang naming lampas ito kapag lampas ito sa lahat ng paraan ng pagkuwenta namin.',
  },

  explain: {
    huge: 'mahigit 100,000%',
    names: {
      effective: 'Buwanang rate + fees',
      nominal: 'Buwanang interest',
      total: 'Kabuuang gastos',
      late: 'Late penalty',
    },
    titles: {
      'over-cap': 'Lampas sa limit ng SEC',
      'may-be-over-cap': 'Baka lampas sa limit ng SEC',
      'rate-not-checked': 'Gastos lang, hindi na-check ang rate',
      'within-caps-so-far': 'Pasok sa limit ng SEC sa ngayon',
      'within-caps': 'Pasok sa limit ng SEC',
      'caps-may-not-apply': 'Baka hindi ito sakop ng limit ng SEC',
    },

    above: (limit) => `lampas sa ${limit} limit`,
    times: (times, limit) => `${times} beses ng ${limit} limit`,
    hugeTimes: (limit) => `mahigit 10,000 beses ng ${limit} limit`,

    overEffective: (how) => `Buwanang rate kasama ang fees: ${how}.`,
    overNominal: (how) => `Buwanang interest: ${how}.`,
    overTotal: 'Mas malaki ang gastos kaysa sa inutang.',
    overLate: (how) => `Late penalty: ${how}.`,
    alsoOver: (names) => `Lampas din sa limit: ${names}.`,
    interestUnknown: 'Hindi pa alam kung magkano sa gastos ang interest. 6% bawat buwan ang limit sa interest.',
    notClear: (names) => 
      `May hindi malinaw sa offer, kaya hindi namin masabi kung pasok ito sa limit. Di malinaw: ${names}.`,
    countingOnly: (names) => `Depende sa paraan ng pagkuwenta kung pasok o lampas ito sa limit: ${names}.`,
    notRated: (reason) =>
      `${reason}, kaya hindi namin lubusang na-check ang buwanang rate. Hindi ibig sabihin nito na pasok ang loan sa limit.`,
    allPass: 'Pasok sa lahat ng apat na limit.',
    threePass: 'Hindi na-check ang late penalty. Pasok sa tatlo pang limit.',
    notLicence: 'Hindi ito patunay na lisensyado ang lender. I-check muna iyon.',
    notCovered: (reasons) =>
      `${reasons}, kaya hindi namin ito ikinumpara sa mga limit. Galing sa mga inilagay mong numero ang gastos sa itaas.`,
    reasons: {
      company: 'hindi lending o financing company ang lender',
      collateral: 'may sangla ang loan',
      singleUse: 'sa isang bagay lang puwedeng gamitin ang pera',
      takenBefore: 'inutang ito bago Abril 1, 2026',
      amount: 'lampas ₱10,000 ang loan',
      term: 'lampas 4 na buwan ang loan',
    },

    assumed: (noFees, company) =>
      `Itinuring naming ${company ? 'lending o financing company ang lender, ' : ''}${noFees ? 'walang dagdag na fees at ' : ''}walang sangla ang loan, puwede itong gamitin sa kahit ano, at inutang o na-renew ito, o nabago ang terms ng bayad, noong Abril 1, 2026 o pagkatapos.`,
    noFeesCounted: 'Hindi pa kasama ang dagdag na fees. Kung mayroon, mas mahal pa ito.',

    oddFirst: 'Hindi tugma ang tagal bago ang unang hulog sa pagitan ng mga hulog',
    unequal: 'Hindi pare-pareho ang mga hulog',
    noRate: (reason) => `${reason}, kaya hindi namin lubusang na-check ang limit na ito.`,

    interestUpTo: (high, limit) =>
      `Hindi pa alam kung magkano sa gastos ang interest. Baka umabot ito sa ${high} bawat buwan. ${limit} lang ang limit.`,
    shortRate: (rate, limit) => `${rate} bawat buwan. ${limit} lang ang limit.`,
    shortRange: (low, high, limit) => `Nasa ${low} hanggang ${high} bawat buwan. ${limit} lang ang limit.`,
    shortTotal: (cost, most) =>
      `${cost}, hindi pa kasama ang late penalty. Hanggang ${most} lang ang puwede, kasama na ang mga penalty.`,
    shortTotalOver: (cost, most) => `${cost}. Hanggang ${most} lang ang puwede, kasama na ang mga penalty.`,
    lateMissingShort: 'Wala ka pang inilalagay na late penalty.',

    effectiveOver: (rate, how) => `${rate} bawat buwan batay sa makukuha mong cash, ${how}.`,
    effectiveWithin: (rate, limit) => `${rate} bawat buwan batay sa makukuha mong cash. ${limit} ang limit.`,
    effectiveConflict: (rate, stated) =>
      `${rate} bawat buwan ang kuwenta sa mga inilagay mo, pero ${stated} ang nakasulat sa offer. I-check ang mga halaga, o itanong sa lender kung alin ang tama.`,
    effectiveStated: (stated, limit) =>
      `${stated} ang nakasulat sa offer. ${limit} bawat buwan ang limit kasama ang fees.`,
    effectiveNoPeriod: (rate, limit) =>
      `${rate} ang nakasulat sa offer, pero hindi sinabi kung bawat araw, bawat buwan o para sa buong loan. ${limit} bawat buwan ang limit kasama ang fees. Itanong sa lender kung alin dito.`,
    effectiveRange: (low, high, limit) =>
      `Nasa ${low} hanggang ${high} bawat buwan, depende sa paraan ng pagkuwenta. ${limit} ang limit.`,

    statedOver: (rate, how) => `Katumbas ng ${rate} bawat buwan ang rate na nakasulat sa offer, ${how}.`,
    pesosOver: (rate, how) => `Katumbas ng ${rate} bawat buwan ang interest na nakasulat sa offer, ${how}.`,
    statedWithin: (rate, limit) =>
      `Katumbas ng ${rate} bawat buwan ang rate na nakasulat sa offer. ${limit} ang limit.`,
    allFees: 'Fees ang buong gastos na inilagay mo. Kasama pa rin iyon sa buwanang rate + fees.',
    noInterest: 'Walang interest ang loan na ito.',
    interestAtMost: (rate, limit) => `Hindi hihigit sa ${rate} bawat buwan. ${limit} ang limit.`,
    noPeriod: (rate, limit) =>
      `${rate} na interest ang nakasulat sa offer, pero hindi sinabi kung bawat araw, bawat buwan o para sa buong loan. ${limit} bawat buwan ang limit. Itanong sa lender kung alin dito.`,
    noKind: (rate, limit) =>
      `${rate} ang nakasulat sa offer, pero hindi sinabi kung interest rate iyon. ${limit} bawat buwan ang limit sa interest. Itanong sa lender kung ano ang kasama sa rate.`,
    between: (low, high) => `Nasa ${low} hanggang ${high} bawat buwan`,
    upTo: (high) => `Hanggang ${high} bawat buwan`,
    statedUpTo: (stated, high) => 
      `Katumbas ng ${stated} bawat buwan ang rate na nakasulat sa offer, pero baka umabot ang interest sa ${high}`,
    labels: (range, limit) =>
      `${range}, depende kung alin sa mga singil ang interest. ${limit} ang limit.`,
    counting: (range, limit) =>
      `${range}, depende kung sa buong loan o sa natitira mong utang ito kinukuwenta. ${limit} ang limit.`,
    countingDays: (range, limit) =>
      `${range}, depende kung eksaktong bilang ng araw o buong buwan ang gagamitin sa pagkuwenta. ${limit} ang limit.`,
    labelsAndCounting: (range, limit) =>
      `${range}, depende kung alin sa mga singil ang interest at kung sa buong loan o sa natitira mong utang ito kinukuwenta. ${limit} ang limit.`,

    totalOver: (cost, borrowed) =>
      `${cost} ang gastos sa inutang na ${borrowed}. Hindi puwedeng mas malaki ang gastos kaysa sa inutang.`,
    totalWithin: (cost, borrowed) =>
      `${cost} ang gastos sa inutang na ${borrowed}. Hanggang sa halaga lang ng inutang ang puwede, kasama na ang mga late penalty.`,

    atLeast: (rate) => `hindi bababa sa ${rate}`,
    atMost: (rate) => `hindi hihigit sa ${rate}`,
    lateOver: (rate, how) => `${rate} ng late na bayad bawat buwan, ${how}.`,
    lateWithin: (rate, limit) => `${rate} ng late na bayad bawat buwan. ${limit} ang limit.`,
    lateNone: 'Nakasulat sa offer na walang late penalty.',
    lateBase: (low, high, limit) =>
      `Nasa ${low} hanggang ${high} bawat buwan, depende kung sa late na bayad o sa halagang inutang ito kinukuwenta. ${limit} ng late na bayad ang limit. Itanong sa lender kung alin dito.`,
    lateDifferent:
      'Iba-iba ang mga hulog, kaya hindi namin maikumpara ang penalty sa bawat isa. Itanong sa lender kung magkano sa piso ang penalty sa bawat hulog.',
    lateCannot:
      'Hindi namin makuwenta kung magkano ang penalty bawat buwan. Itanong sa lender kung magkano sa piso ang penalty sa isang araw na late.',
    lateMissing: 'Wala ka pang inilalagay na late penalty. Kung wala ito sa offer, humingi sa lender ng nakasulat na sagot.',

    says: (rate) => `${rate} ang nakasulat sa offer`,
    saysNoPeriod: (rate) =>
      `${rate} ang nakasulat sa offer, pero hindi sinabi kung bawat araw, bawat buwan o para sa buong loan`,
    noCompare: (says) =>
      `${says}. Hindi namin ito maikumpara sa mga inilagay mo, dahil wala kaming eksaktong buwanang rate para sa loan na ito.`,
    comesTo: (says, rate) =>
      `${says}. Sa mga inilagay mo, ${rate} bawat buwan ang kuwenta, batay sa makukuha mong cash.`,
    matches: (says) => `${says}, at tugma ito sa mga inilagay mo.`,
    reallyPay: (says, rate) => `${says}. Pero ang totoo, ${rate} bawat buwan ito batay sa makukuha mong cash.`,
    checkAmounts: (says, rate) =>
      `${says}, pero ${rate} bawat buwan ang kuwenta sa mga inilagay mo. I-check ang mga inilagay mong halaga.`,
    checkPesos: (says, stated, cost) =>
      `${says}, na katumbas ng ${stated}, pero ${cost} ang gastos sa mga inilagay mo. I-check ang mga inilagay mong halaga.`,

    askSplit: (cost) => `Magkano sa ${cost} ang interest, at magkano ang fees?`,
    askFees: 'May iba pa bang fees na hiwalay kong babayaran?',
    askLate: 'Magkano ang penalty kapag late ang bayad ko?',
    askLateBase: 'Saan kinukuwenta ang late penalty, sa late na bayad o sa halagang inutang?',
    askLateDay: 'Magkano sa piso ang penalty kapag isang araw akong late?',
    askLateEach: 'Magkano sa piso ang late penalty sa bawat hulog?',
    askCounting: 'Saan kinukuwenta ang interest, sa buong loan o sa natitira kong utang?',
    askPeriod: (rate) => `Ang ${rate} na rate ba ay bawat araw, bawat buwan o para sa buong loan?`,
    askKind: (rate) => `Interest lang ba ang ${rate}, o kasama na rito ang fees?`,
    askWhich: (stated, real) =>
      `${stated} ang nakasulat sa offer, pero ${real} bawat buwan ang kuwenta sa mga halaga. Alin ang tama?`,
    askRate: 'Ano ang effective monthly rate ng loan na ito?',
  },
}
