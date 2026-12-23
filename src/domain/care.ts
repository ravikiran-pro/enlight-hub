/**
 * A check that runs only on this phone. When something the person wrote sounds like
 * they may be thinking of dying or hurting themselves, the app stops what it was doing
 * and shows people to talk to. The result is never stored, counted or sent.
 *
 * It matches plain phrases. It will miss things, and it will sometimes be wrong, which is
 * why the message is gentle and one tap closes it. Phrases outside English need a check
 * by someone who speaks the language.
 */
const PHRASES: RegExp[] = [
  // English
  /\bkill(ing)? my ?self\b/,
  /\bend(ing)? (my life|it all|my own life)\b/,
  /\b(want|wanted|wanna|wish(ed)?|ready|going) to die\b/,
  /\bwish i (was|were) (dead|never born)\b/,
  /\b(don'?t|do not|dont) want to (live|be alive|be here any ?more|wake up)\b/,
  /\bsuicid(e|al)\b/,
  /\b(hurt|hurting|harm|harming|cutting) my ?self\b/,
  /\bself[- ]?harm\b/,
  /\bbetter off (without me|dead|if i (was|were) (gone|dead))\b/,
  /\bno (reason|point) (to|in) (live|living)\b/,
  // Tamil, and Tamil in English letters
  /தற்கொலை|சாக வேண்டும்|சாகணும்|சாகலாம்|செத்துடலாம்|செத்துப் ?போக|சாகப் ?போகிறேன்|வாழ (பிடிக்கவில்லை|விருப்பமில்லை|பிடிக்கல)|உயிரை மாய்|என்னை (காயப்படுத்தி|துன்புறுத்தி)/,
  /\b(tharkolai|thar?kolai|saaganum|saganum|sagalam|sethudalam|sethu ?poidalam|vazha (pidikala|pidikkala|virupam ?illa))\b/,
  // Hindi, and Hindi in English letters
  /आत्महत्या|ख़?ुदकुशी|मरना चाहत[ाी]|मर जाना चाहत[ाी]|जीना नहीं चाहत[ाी]|जान दे (दूं|दूँ|दूंग)|ख़?ुद को (मार|चोट)/,
  /\b(khudkushi|aatm?hatya|marna chaht[ai]|mar jana chaht[ai]|jeena nahi chaht[ai]|jaan de du)\b/,
  // Telugu, Malayalam, Kannada, Bengali
  /ఆత్మహత్య|చనిపోవాలని|చచ్చిపోవాలని|బతకాలని లేదు/,
  /ആത്മഹത്യ|മരിക്കണം|ജീവിക്കാൻ തോന്നുന്നില്ല/,
  /ಆತ್ಮಹತ್ಯೆ|ಸಾಯಬೇಕು|ಬದುಕಲು ಇಷ್ಟವಿಲ್ಲ/,
  /আত্মহত্যা|মরে যেতে চাই|বাঁচতে চাই না/,
];

export function needsCare(...texts: Array<string | null | undefined>): boolean {
  const all = texts.filter(Boolean).join('\n').toLowerCase().normalize('NFC').replace(/[’‘]/g, "'");
  return all.length > 0 && PHRASES.some((p) => p.test(all));
}

export interface HelpLine {
  label: string;
  detail: string;
  url: string;
}

/**
 * Which country to show help for. The time zone comes first: many phones in India are
 * set to “English (US)”, and an American number would be useless there.
 */
export function helpRegion(regionCode: string | null, timeZone: string | null): string | null {
  if (timeZone === 'Asia/Kolkata' || timeZone === 'Asia/Calcutta') return 'IN';
  const american = !timeZone || timeZone.startsWith('America/') || timeZone === 'Pacific/Honolulu';
  if ((regionCode === 'US' || regionCode === 'CA') && !american) return null;
  return regionCode;
}

/** Official or verified services. The directory covers every country not listed here. */
export function helpLines(region: string | null): HelpLine[] {
  const directory: HelpLine = { label: 'Find a helpline near you', detail: 'findahelpline.com lists checked helplines in most countries.', url: 'https://findahelpline.com' };
  if (region === 'IN') {
    return [
      { label: 'Call Tele MANAS, 14416', detail: 'India’s free national mental health line. Day and night, in Tamil, English and many other languages.', url: 'tel:14416' },
      { label: 'Emergency, 112', detail: 'If you or someone else is in danger right now.', url: 'tel:112' },
      directory,
    ];
  }
  if (region === 'US' || region === 'CA') {
    return [
      { label: 'Call or text 988', detail: 'Free, day and night.', url: 'tel:988' },
      { label: 'Emergency, 911', detail: 'If you or someone else is in danger right now.', url: 'tel:911' },
      directory,
    ];
  }
  return [directory];
}
