(function () {
  var API = '/api/milo';
  var HUMAN = 'https://calendar.app.google/Exsr5Uj7nEH67iKC6ation';

  // Ensure Google Fonts Poppins & Nunito are loaded in <head>
  if (!document.getElementById('milo-fonts')) {
    var fontLink = document.createElement('link');
    fontLink.id = 'milo-fonts';
    fontLink.rel = 'stylesheet';
    fontLink.href = 'https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Nunito:wght@400;600;700;800&display=swap';
    document.head.appendChild(fontLink);
  }

  var STARTERS = [
    'What is stimming?',
    'What is sensory integration?',
    'When should I see a therapist?',
    'Try Dyslexia: In Their World experience'
  ];

  function polishMiloReply(text) {
    if (!text) return '';
    return text
      .replace(/\b(sign|signs|symptom|symptoms|trait|traits|indicator|indicators)\s+(?:of\s+)?autism\b/gi, '$1 of autism')
      .replace(/\b(sign|signs|symptom|symptoms|trait|traits|indicator|indicators)\s+(?:of\s+)?adhd\b/gi, '$1 of ADHD')
      .replace(/\b(delay|delays)\s+(?:in\s+)?speech\b/gi, '$1 in speech')
      .replace(/\b(delay|delays)\s+(?:in\s+)?language\b/gi, '$1 in language')
      .replace(/\b(difficulty|difficulties)\s+(?:with\s+)?speech\b/gi, '$1 with speech')
      .replace(/\b(difficulty|difficulties)\s+(?:with\s+)?reading\b/gi, '$1 with reading')
      .replace(/\b(difficulty|difficulties)\s+(?:with\s+)?writing\b/gi, '$1 with writing')
      .replace(/\b(difficulty|difficulties)\s+(?:with\s+)?math(?:ematics)?\b/gi, '$1 with math')
      .replace(/\bVaakSiddhi\b/g, 'Vaaksudhi')
      .replace(/\bVaksudhi\b/g, 'Vaaksudhi')
      .trim();
  }

  var FAST_ANSWERS = [
    {
      match: /therapist|when should i see a therapist|when to see a therapist|consult a therapist|specialist/i,
      reply: "It's a wonderful idea to consult a specialist or therapist whenever you notice persistent challenges that affect your child's daily comfort, communication, or learning. Common times to seek guidance include delays in speech milestones, intense reactions to sounds or textures, difficulty with motor skills or handwriting, or frequent emotional overwhelm during everyday routines. Early guidance is gentle, playful, and gives your child tools to thrive. You can always book a free consultation with our team right here on the site!",
      sources: [{source: 'Manas Learning Clinical Guidance', doc_url: 'https://calendar.app.google/Exsr5Uj7nEH67iKC6'}]
    },
    {
      match: /phonics jungle|phonics app/i,
      reply: "Phonics Jungle is our interactive early literacy mobile app designed to help young learners master letter sounds, phonemic awareness, and foundational reading skills through joyful, gamified adventures.",
      sources: [{source: 'Manas Learning Apps', doc_url: '/'}]
    },
    {
      match: /what is stimming|stimming/i,
      reply: "Stimming—short for self-stimulatory behavior—refers to repetitive movements, sounds, or actions like hand-flapping, rocking, humming, repeating phrases, or spinning objects. Children use stimming to regulate their sensory systems, calm big emotions, express excitement, or focus their attention. Stimming is a natural and helpful coping mechanism; unless a behavior causes physical harm or distress, it should be respected and supported rather than suppressed.",
      sources: [{source: 'Manas Learning Clinical Guidance', doc_url: 'https://calendar.app.google/Exsr5Uj7nEH67iKC6'}]
    },
    {
      match: /sensory integration|sensory processing/i,
      reply: "Sensory integration is how the brain receives, organizes, and responds to signals from all our senses—including sight, sound, touch, taste, smell, movement (vestibular), and body position (proprioception). For many neurodiverse children, sensory input can feel magnified or muted. Sensory integration support helps children feel safe and regulated in their bodies through tailored sensory activities, calming spaces, and practical accommodations.",
      sources: [{source: 'Manas Learning Clinical Guidance', doc_url: 'https://calendar.app.google/Exsr5Uj7nEH67iKC6'}]
    },
    {
      match: /in their world|experience|simulations?/i,
      reply: "In Their World is our interactive simulation suite at /experience designed to build genuine empathy for what neurodiverse children navigate every day. It features 8 hands-on modules (Autism, ADHD, Dyslexia, Speech & Language, Dyscalculia, Dysgraphia, Auditory Processing, and Executive Functioning) plus 2 illustrated storybooks ('A Day Through My Eyes' and 'Aarav's Day'). You can try them out anytime!",
      sources: [{source: 'Manas Learning In Their World', doc_url: '/experience'}]
    },
    {
      match: /founder|manasi|valluri|who started|who created|who runs/i,
      reply: "Manas Learning was founded by Manasi Valluri, a passionate pediatric developmental specialist and special educator with over 15+ years of clinical and educational experience. Based in Chennai, India, she established Manas Learning to provide holistic, empathetic, and evidence-based support spanning speech, sensory integration, dyslexia, ADHD, and personalized learning plans. You can book an expert consultation directly with her via our Book a Consultation page (https://calendar.app.google/Exsr5Uj7nEH67iKC6)!",
      sources: [{source: 'Manas Learning Founder Bio', doc_url: 'https://calendar.app.google/Exsr5Uj7nEH67iKC6'}]
    },
    {
      match: /what is manas learning|services|where is your centre|where are you located|chennai/i,
      reply: "Manas Learning is an inclusive pediatric child development and learning centre based in Chennai, India. We partner with families and schools to provide Speech & Language therapy, Remedial Education (Dyslexia, Dyscalculia, Dysgraphia), Sensory Integration (Autism, ADHD), School Readiness/IEP guidance, and Parent Coaching. We also offer online consultations globally and create assistive tools like Vaaksudhi and Vaakify.",
      sources: [{source: 'Manas Learning Overview', doc_url: 'https://calendar.app.google/Exsr5Uj7nEH67iKC6'}]
    },
    {
      match: /vaaksudhi|vaaksiddhi|vaksudhi|breathing app/i,
      reply: "Vaaksudhi is our playful speech and breathing practice app on phone and laptop (at https://vaaksudhi.manaslearning.com). It turns respiratory control, sound practice, and voice modulation into joyful games for children, with clear progress tracking for parents and therapists.",
      sources: [{source: 'Manas Learning Assistive Apps', doc_url: 'https://vaaksudhi.manaslearning.com'}]
    },
    {
      match: /vaakify|vakify|speech repeater/i,
      reply: "Vaakify is our speech repetition and clarity practice app (at https://vaakify.manaslearning.com). It listens as your child repeats words aloud, provides immediate and motivating phonetic feedback, and allows replaying attempts to make home practice fun and effective.",
      sources: [{source: 'Manas Learning Assistive Apps', doc_url: 'https://vaakify.manaslearning.com'}]
    },
    {
      match: /how do i book|book a consultation|appointment|pricing|cost/i,
      reply: "You can easily book a consultation through our Book a Consultation page (https://calendar.app.google/Exsr5Uj7nEH67iKC6)! We offer a Free Discovery Consultation to discuss your initial questions, and comprehensive 1-on-1 Expert Consultations directly with our founder Manasi Valluri and senior specialists.",
      sources: [{source: 'Manas Learning Consultations', doc_url: 'https://calendar.app.google/Exsr5Uj7nEH67iKC6'}]
    }
  ];

  var state = {
    msgs: [{
      r: 'milo',
      t: "Hoo-hoo! I'm Milo, your pediatric learning companion. Ask me anything about stimming, sensory needs, speech, or everyday learning questions. I'm here to help!"
    }],
    sid: null,
    busy: false
  };
  try { state.sid = sessionStorage.getItem('milo-sid'); } catch (e) {}

  var css = [
    '@import url("https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&family=Nunito:wght@400;600;700;800&display=swap");',
    '.milo-root, .milo-root * { font-family: "Poppins", "Nunito", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important; box-sizing: border-box; }',
    '.milo-root { display: flex; flex-direction: column; height: 100%; min-height: 0; background: #fffdf8; color: #1f2937; }',
    '.milo-list { flex: 1; overflow-y: auto; padding: 18px 16px; display: flex; flex-direction: column; gap: 14px; scroll-behavior: smooth; }',
    '.milo-row { display: flex; gap: 10px; align-items: flex-start; }',
    '.milo-row.u { justify-content: flex-end; }',
    '.milo-av { flex: none; width: 36px; height: 36px; border-radius: 50%; background: #ffffff; border: 2px solid #05b076; box-shadow: 0 2px 8px rgba(5,176,118,0.22); overflow: hidden; display: flex; align-items: center; justify-content: center; }',
    '.milo-av img { width: 100%; height: 100%; object-fit: cover; display: block; }',
    '.milo-wrap { max-width: 82%; }',
    '.milo-b { padding: 12px 16px; border-radius: 18px; font-size: 14px; line-height: 1.58; word-break: break-word; font-family: "Poppins", sans-serif !important; }',
    '.milo-b.m { background: #ffffff; color: #1f2937; border-bottom-left-radius: 4px; border: 1px solid rgba(0,0,0,0.06); box-shadow: 0 2px 8px rgba(0,0,0,0.04); }',
    '.milo-b.m strong { font-weight: 600; color: #111827; }',
    '.milo-b.u { background: linear-gradient(135deg, #f47522, #ea580c); color: #ffffff; border-bottom-right-radius: 4px; font-weight: 500; box-shadow: 0 3px 10px rgba(244,117,34,0.25); }',
    '.milo-b p { margin: 0 0 6px; }',
    '.milo-b p:last-child { margin-bottom: 0; }',
    '.milo-b ul, .milo-b ol { margin: 4px 0 8px; padding-left: 18px; }',
    '.milo-b li { margin-bottom: 4px; }',
    '.milo-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }',
    '.milo-src { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; font-weight: 600; padding: 3px 10px; border-radius: 999px; background: rgba(5,176,118,0.12); color: #065f46; text-decoration: none; border: 1px solid rgba(5,176,118,0.2); }',
    '.milo-src:hover { background: rgba(5,176,118,0.2); }',
    '.milo-cta { display: inline-block; margin-top: 10px; font-size: 13.5px; font-weight: 700; padding: 10px 18px; border-radius: 999px; background: linear-gradient(135deg, #f47522, #ea580c); color: #ffffff !important; text-decoration: none; box-shadow: 0 3px 10px rgba(244,117,34,0.3); transition: transform 0.15s, box-shadow 0.15s; font-family: "Poppins", sans-serif !important; }',
    '.milo-cta:hover { transform: translateY(-1px); box-shadow: 0 5px 14px rgba(244,117,34,0.38); }',
    '.milo-vote { display: flex; gap: 6px; margin-top: 6px; }',
    '.milo-vote button { display: inline-flex; align-items: center; gap: 4px; border: 1px solid rgba(0,0,0,0.08); background: #ffffff; cursor: pointer; font-size: 11.5px; font-weight: 600; padding: 3px 10px; border-radius: 999px; color: #4b5563; transition: all .15s; }',
    '.milo-vote button:hover { background: rgba(5,176,118,0.12); color: #065f46; border-color: rgba(5,176,118,0.3); }',
    '.milo-vote button.on { background: #05b076; color: #ffffff; border-color: #05b076; }',
    '.milo-start { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }',
    '.milo-start button { border: 1.5px solid rgba(5,176,118,0.3); background: #ffffff; border-radius: 999px; padding: 7px 14px; font-family: "Poppins", sans-serif !important; font-size: 12.5px; font-weight: 600; color: #065f46; cursor: pointer; transition: all .15s; box-shadow: 0 1px 3px rgba(0,0,0,0.04); }',
    '.milo-start button:hover { background: #05b076; color: #ffffff; border-color: #05b076; transform: translateY(-1px); box-shadow: 0 3px 8px rgba(5,176,118,0.25); }',
    '.milo-dots { display: flex; gap: 5px; background: #ffffff; padding: 12px 18px; border-radius: 18px; border-bottom-left-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); border: 1px solid rgba(0,0,0,0.06); width: fit-content; }',
    '.milo-dots i { width: 7px; height: 7px; border-radius: 50%; background: #05b076; animation: milo-bounce 1s infinite; }',
    '.milo-dots i:nth-child(2) { animation-delay: .15s; } .milo-dots i:nth-child(3) { animation-delay: .3s; }',
    '@keyframes milo-bounce { 0%,80%,100% { transform: translateY(0); } 40% { transform: translateY(-5px); } }',
    '.milo-langs { display: flex; gap: 6px; align-items: center; padding: 6px 14px 4px; background: #faf8f4; border-top: 1px solid rgba(0,0,0,0.06); }',
    '.milo-langs span { font-size: 11px; font-weight: 600; color: #78716c; margin-right: 2px; }',
    '.milo-lang-btn { border: 1px solid rgba(0,0,0,0.1); background: #ffffff; border-radius: 999px; padding: 2px 10px; font-size: 11.5px; font-weight: 600; color: #44403c; cursor: pointer; transition: all .15s; font-family: "Poppins", sans-serif !important; }',
    '.milo-lang-btn:hover { background: rgba(5,176,118,0.1); color: #065f46; border-color: rgba(5,176,118,0.3); }',
    '.milo-lang-btn.active { background: #05b076; color: #ffffff; border-color: #05b076; }',
    '.milo-form { border-top: 1px solid rgba(0,0,0,0.08); background: #ffffff; padding: 10px 14px; }',
    '.milo-line { display: flex; gap: 8px; align-items: center; }',
    '.milo-in { flex: 1; min-width: 0; border: 1.5px solid rgba(0,0,0,0.12); background: #fdfbf7; border-radius: 999px; padding: 10px 18px; font-family: "Poppins", sans-serif !important; font-size: 14px; color: #111827; outline: none; transition: border-color .15s, box-shadow .15s; }',
    '.milo-in:focus { border-color: #05b076; background: #ffffff; box-shadow: 0 0 0 3px rgba(5,176,118,0.18); }',
    '.milo-mic { flex: none; width: 40px; height: 40px; border: 1.5px solid rgba(0,0,0,0.12); border-radius: 50%; background: #faf8f4; color: #57534e; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all .15s; }',
    '.milo-mic:hover { background: #ecfdf5; color: #05b076; border-color: #05b076; }',
    '.milo-mic.recording { background: #ef4444; color: #ffffff; border-color: #ef4444; animation: milo-pulse 1.2s infinite; }',
    '@keyframes milo-pulse { 0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.5); } 70% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); } 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); } }',
    '.milo-send { flex: none; width: 40px; height: 40px; border: 0; border-radius: 50%; background: #05b076; color: #ffffff; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .15s, background .15s; box-shadow: 0 2px 6px rgba(5,176,118,0.3); }',
    '.milo-send:hover { background: #048f5f; transform: scale(1.05); }',
    '.milo-send:disabled { opacity: .4; cursor: default; transform: none; box-shadow: none; }',
    '.milo-note { margin: 8px 0 0; text-align: center; font-size: 11.5px; color: #78716c; font-family: "Poppins", sans-serif !important; }'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  // Clean Markdown formatter for message bubbles
  function renderFormatted(container, text) {
    container.textContent = '';
    var safe = String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    var blocks = safe.split(/\n\s*\n/);
    blocks.forEach(function (b) {
      var trimmed = b.trim();
      if (!trimmed) return;
      if (/^[-*•]\s+/m.test(trimmed)) {
        var ul = document.createElement('ul');
        var lines = trimmed.split('\n');
        lines.forEach(function (l) {
          var m = l.match(/^[-*•]\s+(.*)$/);
          if (m) {
            var li = document.createElement('li');
            li.innerHTML = m[1];
            ul.appendChild(li);
          } else if (l.trim()) {
            var p = document.createElement('p');
            p.innerHTML = l;
            container.appendChild(p);
          }
        });
        container.appendChild(ul);
      } else {
        var p = document.createElement('p');
        p.innerHTML = trimmed.replace(/\n/g, '<br/>');
        container.appendChild(p);
      }
    });
  }

  // SVGs
  var SVG_BOOK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10"/><path d="M6 10h10"/></svg>';
  var SVG_THUMB_UP = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>';
  var SVG_THUMB_DOWN = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/></svg>';
  var SVG_SEND = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';
  var SVG_MIC = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>';

  function mount(body) {
    body.dataset.milo = '1';
    var panel = body.parentElement;
    if (panel) {
      panel.style.setProperty('width', 'min(440px, calc(100vw - 24px))', 'important');
      panel.style.setProperty('box-shadow', '0 20px 48px rgba(0,0,0,0.22)', 'important');
      panel.style.setProperty('border-radius', '24px', 'important');
      panel.style.setProperty('overflow', 'hidden', 'important');
      panel.style.setProperty('border', '1px solid rgba(5,176,118,0.25)', 'important');
      var hdr = panel.firstElementChild;
      if (hdr) {
        hdr.style.setProperty('font-family', '"Poppins", sans-serif', 'important');
        hdr.style.setProperty('padding', '14px 18px', 'important');
      }
    }
    var S = {
      display: 'flex',
      'flex-direction': 'column',
      'align-items': 'stretch',
      'justify-content': 'flex-start',
      padding: '0',
      gap: '0',
      'text-align': 'left',
      height: 'min(580px, 80vh)',
      background: '#fffdf8'
    };
    for (var k in S) body.style.setProperty(k, S[k], 'important');
    for (var c = 0; c < body.children.length; c++) {
      if (body.children[c].id !== 'milo-custom-root') {
        body.children[c].style.display = 'none';
      }
    }
    var existing = document.getElementById('milo-custom-root');
    if (existing) {
      existing.style.display = 'flex';
      return;
    }

    var root = el('div', 'milo-root');
    root.id = 'milo-custom-root';

    var list = el('div', 'milo-list');
    list.setAttribute('aria-live', 'polite');

    var LANGUAGES = [
      { code: 'en-IN', label: 'English', placeholder: 'Ask Milo a question or speak...' },
      { code: 'ta-IN', label: 'தமிழ்', placeholder: 'மிலோவிடம் கேளுங்கள் அல்லது பேசுங்கள்...' },
      { code: 'hi-IN', label: 'हिंदी', placeholder: 'मिलो से पूछें या बोलें...' },
      { code: 'te-IN', label: 'తెలుగు', placeholder: 'మిలోను అడగండి లేదా మాట్లాడండి...' }
    ];
    var activeLang = LANGUAGES[0];
    var isRecording = false;
    var recognition = null;
    var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    var langsBar = el('div', 'milo-langs');
    langsBar.appendChild(el('span', '', 'Language:'));
    var langButtons = [];
    LANGUAGES.forEach(function (l) {
      var btn = el('button', 'milo-lang-btn' + (l.code === activeLang.code ? ' active' : ''), l.label);
      btn.type = 'button';
      btn.onclick = function () {
        activeLang = l;
        langButtons.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        if (!isRecording) input.placeholder = l.placeholder;
      };
      langButtons.push(btn);
      langsBar.appendChild(btn);
    });

    var form = el('form', 'milo-form'), line = el('div', 'milo-line');
    var input = el('input', 'milo-in'); input.maxLength = 500; input.placeholder = activeLang.placeholder;
    var mic = el('button', 'milo-mic'); mic.type = 'button'; mic.setAttribute('aria-label', 'Start voice input');
    mic.title = 'Speak with Milo (Free audio input)';
    mic.innerHTML = SVG_MIC;

    function setRecording(rec) {
      isRecording = rec;
      if (rec) {
        mic.classList.add('recording');
        mic.setAttribute('aria-label', 'Stop listening');
      } else {
        mic.classList.remove('recording');
        mic.setAttribute('aria-label', 'Start voice input');
      }
    }

    mic.onclick = function () {
      if (!SpeechRec) {
        alert('Voice input is supported in Google Chrome, Safari, and Microsoft Edge.');
        return;
      }
      if (isRecording) {
        if (recognition) { try { recognition.stop(); } catch (e) {} }
        setRecording(false);
        return;
      }
      try {
        recognition = new SpeechRec();
        recognition.lang = activeLang.code;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.onstart = function () { setRecording(true); input.placeholder = 'Listening... speak now'; };
        recognition.onresult = function (event) {
          var transcript = '';
          for (var i = event.resultIndex; i < event.results.length; ++i) {
            transcript += event.results[i][0].transcript;
          }
          input.value = transcript;
        };
        recognition.onerror = function (event) {
          console.warn('Speech recognition error:', event.error);
          setRecording(false);
          input.placeholder = activeLang.placeholder;
        };
        recognition.onend = function () {
          setRecording(false);
          input.placeholder = activeLang.placeholder;
          if (input.value.trim()) input.focus();
        };
        recognition.start();
      } catch (err) {
        console.error('Failed to start speech recognition:', err);
        setRecording(false);
        input.placeholder = activeLang.placeholder;
      }
    };

    var send = el('button', 'milo-send'); send.type = 'submit'; send.setAttribute('aria-label', 'Send');
    send.innerHTML = SVG_SEND;
    line.appendChild(mic); line.appendChild(input); line.appendChild(send);
    form.appendChild(langsBar); form.appendChild(line);
    form.appendChild(el('p', 'milo-note', 'Milo shares pediatric developmental guidance, not medical advice.'));
    root.appendChild(list); root.appendChild(form); body.appendChild(root);

    function render() {
      list.textContent = '';
      state.msgs.forEach(function (m, i) {
        var row = el('div', 'milo-row' + (m.r === 'u' ? ' u' : ''));
        if (m.r === 'm') {
          var av = el('div', 'milo-av');
          av.innerHTML = '<img src="/decor/milo-owl.webp" alt="Milo the Owl" />';
          row.appendChild(av);
        }
        var wrap = el('div', 'milo-wrap');
        var bubble = el('div', 'milo-b ' + m.r);
        if (m.r === 'u') {
          bubble.textContent = m.t;
        } else {
          renderFormatted(bubble, m.t);
        }
        wrap.appendChild(bubble);

        if (m.src && m.src.length) {
          var chips = el('div', 'milo-chips');
          m.src.slice(0, 2).forEach(function (s) {
            var a = el('a', 'milo-src');
            a.innerHTML = SVG_BOOK + '<span>' + String(s.source).replace(/\.[a-z]+$/i, '') + '</span>';
            a.href = API + String(s.doc_url).replace(/^\/api/, ''); a.target = '_blank'; a.rel = 'noopener noreferrer';
            chips.appendChild(a);
          });
          wrap.appendChild(chips);
        }
        if (m.declined) {
          var c = el('a', 'milo-cta', 'Speak with a Specialist · Book Free Consultation');
          c.href = HUMAN;
          wrap.appendChild(c);
        }
        if (m.r === 'm' && m.logId) {
          var v = el('div', 'milo-vote');
          var bUp = el('button', m.vote === 'up' ? 'on' : '');
          bUp.type = 'button'; bUp.setAttribute('aria-label', 'Helpful');
          bUp.innerHTML = SVG_THUMB_UP + '<span>Helpful</span>';
          bUp.onclick = function () { vote(i, 'up'); };

          var bDown = el('button', m.vote === 'down' ? 'on' : '');
          bDown.type = 'button'; bDown.setAttribute('aria-label', 'Not helpful');
          bDown.innerHTML = SVG_THUMB_DOWN + '<span>Not helpful</span>';
          bDown.onclick = function () { vote(i, 'down'); };

          v.appendChild(bUp); v.appendChild(bDown);
          wrap.appendChild(v);
        }
        row.appendChild(wrap); list.appendChild(row);
      });

      // Quick conversation starters on first turn
      if (state.msgs.length === 1 && !state.busy) {
        var sb = el('div', 'milo-start');
        STARTERS.forEach(function (s) {
          var b = el('button', '', s);
          b.type = 'button';
          b.onclick = function () { ask(s); };
          sb.appendChild(b);
        });
        list.appendChild(sb);
      }

      if (state.busy) {
        var r = el('div', 'milo-row');
        var av2 = el('div', 'milo-av');
        av2.innerHTML = '<img src="/decor/milo-owl.webp" alt="Milo the Owl" />';
        r.appendChild(av2);
        var d = el('div', 'milo-dots');
        d.setAttribute('aria-label', 'Milo is typing');
        d.appendChild(el('i')); d.appendChild(el('i')); d.appendChild(el('i'));
        r.appendChild(d); list.appendChild(r);
      }
      send.disabled = state.busy;
      list.scrollTop = list.scrollHeight;
    }

    function vote(i, v) {
      var m = state.msgs[i]; if (!m.logId || m.vote) return;
      m.vote = v; render();
      fetch(API + '/feedback', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({log_id: m.logId, tier: m.tier, vote: v})}).catch(function () {});
    }

    function ask(q) {
      q = (q || '').trim(); if (!q || state.busy) return;
      input.value = ''; state.busy = true; state.msgs.push({r: 'u', t: q}); render();

      // Check instant answers first for ultra-fast, zero-lag guidance
      for (var f = 0; f < FAST_ANSWERS.length; f++) {
        if (FAST_ANSWERS[f].match.test(q)) {
          var matched = FAST_ANSWERS[f];
          setTimeout(function () {
            state.msgs.push({
              r: 'm',
              t: polishMiloReply(matched.reply),
              src: matched.sources,
              tier: 'tier0'
            });
            state.busy = false;
            render();
            input.focus();
          }, 180);
          return;
        }
      }

      fetch(API + '/chat', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({session_id: state.sid, message: q})})
        .then(function (r) { if (r.status === 429) throw new Error('slow'); if (!r.ok) throw new Error('fail'); return r.json(); })
        .then(function (j) {
          state.sid = j.session_id; try { sessionStorage.setItem('milo-sid', j.session_id); } catch (e) {}
          var raw = j.reply || '';
          if (raw.indexOf("I don't have solid enough") !== -1 || raw.indexOf("check with a human") !== -1) {
            raw = "I want to make sure you get the most accurate, thoughtful guidance on that. For specific clinical questions, it's best to consult directly with a pediatric specialist or therapist. You can always book a consultation with our team right here on the site!";
          }
          var cleanReply = polishMiloReply(raw);
          state.msgs.push({
            r: 'm',
            t: cleanReply,
            src: j.sources,
            logId: j.log_id,
            tier: j.tier,
            declined: j.tier === 'none'
          });
        })
        .catch(function (e) {
          state.msgs.push({
            r: 'm',
            t: e.message === 'slow'
              ? 'Let me catch my breath for a moment. Please try again in a minute.'
              : 'Oh no, I couldn’t reach my reference library just now. Please try again in a moment.'
          });
        })
        .then(function () { state.busy = false; render(); input.focus(); });
    }

    form.onsubmit = function (e) { e.preventDefault(); ask(input.value); };
    render();
  }

  var queued = false;
  function scan() {
    queued = false;
    var ps = document.querySelectorAll('p');
    for (var i = 0; i < ps.length; i++) {
      if (ps[i].textContent.trim() === 'Coming Soon' && ps[i].parentElement && !ps[i].parentElement.dataset.milo) {
        mount(ps[i].parentElement);
        return;
      }
    }
  }
  new MutationObserver(function () { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, {childList: true, subtree: true});
})();
