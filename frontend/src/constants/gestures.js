export const GESTURE_CATEGORIES = [
  'Greetings',
  'Daily Communication',
  'Emotions',
  'Help and Emergency',
  'Everyday Needs',
  'Social Communication',
]

export const DEMO_GESTURES = [
  {
    key: 'OPEN_PALM',
    name: 'Open Palm',
    category: 'Greetings',
    handsRequired: 1,
    shortCue: 'All 5 fingers open & facing camera',
    emoji: '🖐️',
    translations: { en: 'Hello!', hi: 'नमस्ते!', es: '¡Hola!' },
  },
  {
    key: 'PRAYER_HANDS',
    name: 'Joined Palms (Namaste)',
    category: 'Greetings',
    handsRequired: 2,
    shortCue: 'Both open palms brought close together upright',
    emoji: '🙏',
    translations: { en: 'Welcome!', hi: 'स्वागत है!', es: '¡Bienvenido!' },
  },
  {
    key: 'THUMBS_UP',
    name: 'Thumbs Up',
    category: 'Daily Communication',
    handsRequired: 1,
    shortCue: 'Fist closed with thumb pointing up',
    emoji: '👍',
    translations: { en: 'I am fine.', hi: 'मैं ठीक हूँ।', es: 'Estoy bien.' },
  },
  {
    key: 'THUMBS_DOWN',
    name: 'Thumbs Down',
    category: 'Daily Communication',
    handsRequired: 1,
    shortCue: 'Fist closed with thumb pointing down',
    emoji: '👎',
    translations: { en: 'No, thank you.', hi: 'नहीं, धन्यवाद।', es: 'No, gracias.' },
  },
  {
    key: 'OK_SIGN',
    name: 'OK Sign',
    category: 'Daily Communication',
    handsRequired: 1,
    shortCue: 'Thumb & index tips pinched; 3 fingers raised',
    emoji: '👌',
    translations: { en: 'Okay.', hi: 'ठीक है।', es: 'Está bien.' },
  },
  {
    key: 'POINTING_UP',
    name: 'Index Finger Up',
    category: 'Daily Communication',
    handsRequired: 1,
    shortCue: 'Only index finger raised up; thumb folded',
    emoji: '☝️',
    translations: { en: 'Wait.', hi: 'रुकिए।', es: 'Espera.' },
  },
  {
    key: 'I_LOVE_YOU',
    name: 'I Love You Hand Shape',
    category: 'Emotions',
    handsRequired: 1,
    shortCue: 'Thumb, index, and pinky extended',
    emoji: '🤟',
    translations: {
      en: 'I love you.',
      hi: 'मैं तुमसे प्यार करता/करती हूँ।',
      es: 'Te quiero.',
    },
  },
  {
    key: 'DOUBLE_THUMBS_UP',
    name: 'Double Thumbs Up',
    category: 'Emotions',
    handsRequired: 2,
    shortCue: 'Both hands showing Thumbs Up together',
    emoji: '👍👍',
    translations: { en: 'I am happy.', hi: 'मैं खुश हूँ।', es: 'Estoy feliz.' },
  },
  {
    key: 'CLOSED_FIST',
    name: 'Closed Fist',
    category: 'Help and Emergency',
    handsRequired: 1,
    shortCue: 'All fingers curled tightly into fist',
    emoji: '✊',
    translations: { en: 'I need help.', hi: 'मुझे मदद चाहिए।', es: 'Necesito ayuda.' },
  },
  {
    key: 'CALL_ME',
    name: 'Call Me Sign',
    category: 'Help and Emergency',
    handsRequired: 1,
    shortCue: 'Thumb & pinky extended out; middle 3 curled',
    emoji: '🤙',
    translations: { en: 'Call someone.', hi: 'किसी को बुलाओ।', es: 'Llama a alguien.' },
  },
  {
    key: 'DOUBLE_FIST',
    name: 'Double Closed Fist',
    category: 'Help and Emergency',
    handsRequired: 2,
    shortCue: 'Both hands held up as closed fists',
    emoji: '✊✊',
    translations: { en: 'Emergency!', hi: 'आपातकाल!', es: '¡Emergencia!' },
  },
  {
    key: 'THREE_FINGERS',
    name: 'Three Fingers Up (W)',
    category: 'Everyday Needs',
    handsRequired: 1,
    shortCue: 'Index, middle & ring raised; pinky curled',
    emoji: '🖖',
    translations: { en: 'I need water.', hi: 'मुझे पानी चाहिए।', es: 'Necesito agua.' },
  },
  {
    key: 'PINKY_UP',
    name: 'Pinky Finger Up',
    category: 'Everyday Needs',
    handsRequired: 1,
    shortCue: 'Only pinky raised; other fingers & thumb folded',
    emoji: '🤏',
    translations: {
      en: 'Where is the bathroom?',
      hi: 'बाथरूम कहाँ है?',
      es: '¿Dónde está el baño?',
    },
  },
  {
    key: 'VICTORY',
    name: 'Victory Sign',
    category: 'Social Communication',
    handsRequired: 1,
    shortCue: 'Index and middle fingers raised in a V',
    emoji: '✌️',
    translations: { en: 'Thank you!', hi: 'धन्यवाद!', es: '¡Gracias!' },
  },
  {
    key: 'DOUBLE_VICTORY',
    name: 'Double Victory Sign',
    category: 'Social Communication',
    handsRequired: 2,
    shortCue: 'Both hands showing Victory Sign together',
    emoji: '✌️✌️',
    translations: { en: 'Congratulations!', hi: 'बधाई हो!', es: '¡Felicidades!' },
  },
]

export const GESTURE_BY_KEY = Object.fromEntries(
  DEMO_GESTURES.map((g) => [g.key, g])
)

export const PHRASE_LIBRARY = [
  // A. Greetings
  { id: 'greet_hello', category: 'Greetings', gestureKey: 'OPEN_PALM', en: 'Hello!', hi: 'नमस्ते!', es: '¡Hola!' },
  { id: 'greet_hi', category: 'Greetings', gestureKey: null, en: 'Hi!', hi: 'नमस्ते!', es: '¡Hola!' },
  { id: 'greet_morning', category: 'Greetings', gestureKey: null, en: 'Good morning.', hi: 'सुप्रभात।', es: 'Buenos días.' },
  { id: 'greet_afternoon', category: 'Greetings', gestureKey: null, en: 'Good afternoon.', hi: 'नमस्कार।', es: 'Buenas tardes.' },
  { id: 'greet_evening', category: 'Greetings', gestureKey: null, en: 'Good evening.', hi: 'शुभ संध्या।', es: 'Buenas noches.' },
  { id: 'greet_goodbye', category: 'Greetings', gestureKey: null, en: 'Goodbye!', hi: 'अलविदा!', es: '¡Adiós!' },
  { id: 'greet_welcome', category: 'Greetings', gestureKey: 'PRAYER_HANDS', en: 'Welcome!', hi: 'स्वागत है!', es: '¡Bienvenido!' },
  { id: 'greet_nice_meet', category: 'Greetings', gestureKey: null, en: 'Nice to meet you.', hi: 'आपसे मिलकर अच्छा लगा।', es: 'Mucho gusto.' },

  // B. Daily Communication
  { id: 'daily_how_are_you', category: 'Daily Communication', gestureKey: null, en: 'How are you?', hi: 'आप कैसे हैं?', es: '¿Cómo estás?' },
  { id: 'daily_fine', category: 'Daily Communication', gestureKey: 'THUMBS_UP', en: 'I am fine.', hi: 'मैं ठीक हूँ।', es: 'Estoy bien.' },
  { id: 'daily_your_name', category: 'Daily Communication', gestureKey: null, en: 'What is your name?', hi: 'आपका नाम क्या है?', es: '¿Cómo te llamas?' },
  { id: 'daily_my_name', category: 'Daily Communication', gestureKey: null, en: 'My name is...', hi: 'मेरा नाम ... है।', es: 'Me llamo...' },
  { id: 'daily_yes', category: 'Daily Communication', gestureKey: null, en: 'Yes.', hi: 'हाँ।', es: 'Sí.' },
  { id: 'daily_no', category: 'Daily Communication', gestureKey: null, en: 'No.', hi: 'नहीं।', es: 'No.' },
  { id: 'daily_no_thanks', category: 'Daily Communication', gestureKey: 'THUMBS_DOWN', en: 'No, thank you.', hi: 'नहीं, धन्यवाद।', es: 'No, gracias.' },
  { id: 'daily_okay', category: 'Daily Communication', gestureKey: 'OK_SIGN', en: 'Okay.', hi: 'ठीक है।', es: 'Está bien.' },
  { id: 'daily_please', category: 'Daily Communication', gestureKey: null, en: 'Please.', hi: 'कृपया।', es: 'Por favor.' },
  { id: 'daily_thank_you', category: 'Daily Communication', gestureKey: 'VICTORY', en: 'Thank you!', hi: 'धन्यवाद!', es: '¡Gracias!' },
  { id: 'daily_sorry', category: 'Daily Communication', gestureKey: null, en: 'Sorry.', hi: 'माफ़ कीजिए।', es: 'Lo siento.' },
  { id: 'daily_excuse_me', category: 'Daily Communication', gestureKey: null, en: 'Excuse me.', hi: 'माफ़ करें, सुनिए।', es: 'Disculpa.' },
  { id: 'daily_wait', category: 'Daily Communication', gestureKey: 'POINTING_UP', en: 'Wait.', hi: 'रुकिए।', es: 'Espera.' },
  { id: 'daily_come_here', category: 'Daily Communication', gestureKey: null, en: 'Come here.', hi: 'यहाँ आइए।', es: 'Ven aquí.' },
  { id: 'daily_go_there', category: 'Daily Communication', gestureKey: null, en: 'Go there.', hi: 'वहाँ जाइए।', es: 'Ve allá.' },

  // C. Emotions
  { id: 'emo_happy', category: 'Emotions', gestureKey: 'DOUBLE_THUMBS_UP', en: 'I am happy.', hi: 'मैं खुश हूँ।', es: 'Estoy feliz.' },
  { id: 'emo_sad', category: 'Emotions', gestureKey: null, en: 'I am sad.', hi: 'मैं उदास हूँ।', es: 'Estoy triste.' },
  { id: 'emo_angry', category: 'Emotions', gestureKey: null, en: 'I am angry.', hi: 'मुझे गुस्सा आ रहा है।', es: 'Estoy enojado/a.' },
  { id: 'emo_excited', category: 'Emotions', gestureKey: null, en: 'I am excited.', hi: 'मैं बहुत उत्साहित हूँ।', es: 'Estoy emocionado/a.' },
  { id: 'emo_scared', category: 'Emotions', gestureKey: null, en: 'I am scared.', hi: 'मैं डरा/डरी हुई हूँ।', es: 'Tengo miedo.' },
  { id: 'emo_confused', category: 'Emotions', gestureKey: null, en: 'I am confused.', hi: 'मैं उलझन में हूँ।', es: 'Estoy confundido/a.' },
  { id: 'emo_tired', category: 'Emotions', gestureKey: null, en: 'I am tired.', hi: 'मैं थका/थकी हुई हूँ।', es: 'Estoy cansado/a.' },
  { id: 'emo_hungry', category: 'Emotions', gestureKey: null, en: 'I am hungry.', hi: 'मैं भूखा/भूखी हूँ।', es: 'Tengo hambre.' },
  { id: 'emo_thirsty', category: 'Emotions', gestureKey: null, en: 'I am thirsty.', hi: 'मैं प्यासा/प्यासी हूँ।', es: 'Tengo sed.' },
  { id: 'emo_love_you', category: 'Emotions', gestureKey: 'I_LOVE_YOU', en: 'I love you.', hi: 'मैं तुमसे प्यार करता/करती हूँ।', es: 'Te quiero.' },
  { id: 'emo_miss_you', category: 'Emotions', gestureKey: null, en: 'I miss you.', hi: 'मुझे तुम्हारी याद आ रही है।', es: 'Te extraño.' },

  // D. Help and Emergency
  { id: 'help_me', category: 'Help and Emergency', gestureKey: null, en: 'Help me.', hi: 'मेरी मदद करें।', es: 'Ayúdame.' },
  { id: 'help_need_help', category: 'Help and Emergency', gestureKey: 'CLOSED_FIST', en: 'I need help.', hi: 'मुझे मदद चाहिए।', es: 'Necesito ayuda.' },
  { id: 'help_call_someone', category: 'Help and Emergency', gestureKey: 'CALL_ME', en: 'Call someone.', hi: 'किसी को बुलाओ।', es: 'Llama a alguien.' },
  { id: 'help_call_family', category: 'Help and Emergency', gestureKey: null, en: 'Call my family.', hi: 'मेरे परिवार को फ़ोन करें।', es: 'Llama a mi familia.' },
  { id: 'help_not_well', category: 'Help and Emergency', gestureKey: null, en: 'I am not feeling well.', hi: 'मेरी तबीयत ठीक नहीं है।', es: 'No me siento bien.' },
  { id: 'help_hurt', category: 'Help and Emergency', gestureKey: null, en: 'I am hurt.', hi: 'मुझे चोट लगी है।', es: 'Estoy herido/a.' },
  { id: 'help_doctor', category: 'Help and Emergency', gestureKey: null, en: 'I need a doctor.', hi: 'मुझे डॉक्टर की ज़रूरत है।', es: 'Necesito un médico.' },
  { id: 'help_emergency', category: 'Help and Emergency', gestureKey: 'DOUBLE_FIST', en: 'Emergency!', hi: 'आपातकाल!', es: '¡Emergencia!' },
  { id: 'help_stop', category: 'Help and Emergency', gestureKey: null, en: 'Stop.', hi: 'रुक जाइए।', es: 'Detente.' },
  { id: 'help_careful', category: 'Help and Emergency', gestureKey: null, en: 'Be careful.', hi: 'सावधान रहें।', es: 'Ten cuidado.' },
  { id: 'help_lost', category: 'Help and Emergency', gestureKey: null, en: 'I am lost.', hi: 'मैं रास्ता भटक गया/गई हूँ।', es: 'Estoy perdido/a.' },

  // E. Everyday Needs
  { id: 'need_water', category: 'Everyday Needs', gestureKey: 'THREE_FINGERS', en: 'I need water.', hi: 'मुझे पानी चाहिए।', es: 'Necesito agua.' },
  { id: 'need_food', category: 'Everyday Needs', gestureKey: null, en: 'I need food.', hi: 'मुझे खाना चाहिए।', es: 'Necesito comida.' },
  { id: 'need_medicine', category: 'Everyday Needs', gestureKey: null, en: 'I need medicine.', hi: 'मुझे दवाई चाहिए।', es: 'Necesito medicina.' },
  { id: 'need_rest', category: 'Everyday Needs', gestureKey: null, en: 'I need rest.', hi: 'मुझे आराम चाहिए।', es: 'Necesito descansar.' },
  { id: 'need_go_home', category: 'Everyday Needs', gestureKey: null, en: 'I want to go home.', hi: 'मैं घर जाना चाहता/चाहती हूँ।', es: 'Quiero ir a casa.' },
  { id: 'need_bathroom', category: 'Everyday Needs', gestureKey: 'PINKY_UP', en: 'Where is the bathroom?', hi: 'बाथरूम कहाँ है?', es: '¿Dónde está el baño?' },
  { id: 'need_money', category: 'Everyday Needs', gestureKey: null, en: 'I need money.', hi: 'मुझे पैसे चाहिए।', es: 'Necesito dinero.' },
  { id: 'need_phone', category: 'Everyday Needs', gestureKey: null, en: 'I need a phone.', hi: 'मुझे फ़ोन चाहिए।', es: 'Necesito un teléfono.' },
  { id: 'need_sleep', category: 'Everyday Needs', gestureKey: null, en: 'I want to sleep.', hi: 'मैं सोना चाहता/चाहती हूँ।', es: 'Quiero dormir.' },
  { id: 'need_ready', category: 'Everyday Needs', gestureKey: null, en: 'I am ready.', hi: 'मैं तैयार हूँ।', es: 'Estoy listo/a.' },

  // F. Social Communication
  { id: 'soc_thank_very_much', category: 'Social Communication', gestureKey: null, en: 'Thank you very much.', hi: 'बहुत बहुत धन्यवाद।', es: 'Muchas gracias.' },
  { id: 'soc_welcome', category: 'Social Communication', gestureKey: null, en: 'You are welcome.', hi: 'आपका स्वागत है।', es: 'De nada.' },
  { id: 'soc_congrats', category: 'Social Communication', gestureKey: 'DOUBLE_VICTORY', en: 'Congratulations!', hi: 'बधाई हो!', es: '¡Felicidades!' },
  { id: 'soc_good_luck', category: 'Social Communication', gestureKey: null, en: 'Good luck!', hi: 'शुभकामनाएँ!', es: '¡Buena suerte!' },
  { id: 'soc_see_again', category: 'Social Communication', gestureKey: null, en: 'See you again.', hi: 'फिर मिलेंगे।', es: 'Nos vemos pronto.' },
  { id: 'soc_please_help', category: 'Social Communication', gestureKey: null, en: 'Please help me.', hi: 'कृपया मेरी मदद करें।', es: 'Por favor, ayúdame.' },
  { id: 'soc_understand', category: 'Social Communication', gestureKey: null, en: 'I understand.', hi: 'मैं समझ गया/गई।', es: 'Entiendo.' },
  { id: 'soc_not_understand', category: 'Social Communication', gestureKey: null, en: 'I do not understand.', hi: 'मैं नहीं समझा/समझी।', es: 'No entiendo.' },
  { id: 'soc_repeat', category: 'Social Communication', gestureKey: null, en: 'Can you repeat?', hi: 'क्या आप दोहरा सकते हैं?', es: '¿Puedes repetir?' },
  { id: 'soc_lets_talk', category: 'Social Communication', gestureKey: null, en: "Let's talk.", hi: 'आइए बात करते हैं।', es: 'Hablemos.' },
]

export const COMMON_ACCESSIBILITY_PHRASES = PHRASE_LIBRARY.filter((p) => !p.gestureKey)

// MediaPipe 21-point hand skeleton connections
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [0, 13], [13, 14], [14, 15], [15, 16],// Ring
  [0, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [5, 9], [9, 13], [13, 17],            // Palm bridge
]

function normalizePhrase(text) {
  return (text || '')
    .trim()
    .toLowerCase()
    .replace(/[.!?,¡¿।]+/g, '')
    .replace(/\s+/g, ' ')
}

const DIRECTIONAL_INDEX = new Map()
const ANY_INDEX = new Map()

// Index canonical camera gestures first so reverse translation preserves canonical phrasing
const ORDERED_ENTRIES = [
  ...DEMO_GESTURES.map((g) => g.translations),
  ...PHRASE_LIBRARY,
]

for (const entry of ORDERED_ENTRIES) {
  for (const lang of ['en', 'hi', 'es']) {
    const norm = normalizePhrase(entry[lang])
    if (!norm) continue
    const key = `${lang}:${norm}`
    if (!DIRECTIONAL_INDEX.has(key)) {
      DIRECTIONAL_INDEX.set(key, entry)
    }
    if (!ANY_INDEX.has(norm)) {
      ANY_INDEX.set(norm, entry)
    }
  }
}

export function getGestureSentence(gestureKey, language = 'en') {
  const item = GESTURE_BY_KEY[gestureKey]
  if (!item) return ''
  return item.translations[language] || item.translations.en
}

export function translateLocallyWithDirection(text, fromLang = null, toLang = 'en') {
  const trimmed = (text || '').trim()
  if (!trimmed) return null
  if (fromLang && fromLang === toLang) return trimmed

  const lookupOne = (part) => {
    const norm = normalizePhrase(part)
    if (!norm) return null
    if (fromLang && DIRECTIONAL_INDEX.has(`${fromLang}:${norm}`)) {
      return DIRECTIONAL_INDEX.get(`${fromLang}:${norm}`)[toLang]
    }
    if (ANY_INDEX.has(norm)) {
      return ANY_INDEX.get(norm)[toLang]
    }
    return null
  }

  const direct = lookupOne(trimmed)
  if (direct) return direct

  const parts = trimmed
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length > 1) {
    const out = []
    for (const part of parts) {
      const m = lookupOne(part)
      if (!m) return null
      out.push(m)
    }
    return out.join(' ')
  }
  return null
}

export function translateLocallyIfVerified(text, targetLang = 'en', sourceLang = null) {
  return translateLocallyWithDirection(text, sourceLang, targetLang)
}
