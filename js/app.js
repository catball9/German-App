/* ============================================================
   Deutsch.app — 3-Level Cards Navigation, Progress & AI Tutor
   ============================================================ */

let EXERCISES = [];
let EXAMS_DATA = { categoryReviews: {}, levelExams: {} };
let currentCatIdx = 0;
let currentTopicIdx = 0;
let currentSheetIdx = 0;
let currentFilter = 'all';
let currentLevel = 'all';
let generatedSheet = null; // Holds AI-generated exercises when active
let activeSpecialSheet = null; // Holds { kind: 'review'|'exam', progressKey, catIdx, levelKey, sheet }
let ttsEnabledForSheet = false;
let ttsRate = parseFloat(localStorage.getItem('tts_rate') || '1') || 1;
let activeSpeakBtn = null;
let cachedGermanVoice = null;

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Progress map: { "catSlug/topicSlug/0": { correct: 18, total: 20 } }
let PROGRESS = JSON.parse(localStorage.getItem('deutschapp_progress') || '{}');
let aiProvider = localStorage.getItem('ai_provider') || 'gemini';
let apiKey = localStorage.getItem('gemini_api_key') || '';
let groqKey = localStorage.getItem('groq_api_key') || '';
let ollamaModel = localStorage.getItem('ollama_model') || 'llama3.2';
let customPrompt = localStorage.getItem('gemini_custom_prompt') || '';

const CATEGORY_META = {
  'tenses':      { desc: 'Present, past, future, subjunctive, imperative — learn when and how to use each tense.', tag: 'popular' },
  'verbs':       { desc: 'Regular, irregular, modal, reflexive and separable verbs explained.', tag: 'beginners' },
  'cases':       { desc: 'Nominative, accusative, dative and genitive — with declension tables and examples.', tag: 'popular' },
  'nouns':       { desc: 'Grammatical gender, definite and indefinite articles, plural forms and compound nouns.', tag: 'beginners' },
  'adjectives':  { desc: 'Adjective endings, declension after articles, and comparative and superlative forms.', tag: 'popular' },
  'numbers':     { desc: 'Cardinal numbers, ordinals, dates, time and numeric expressions in German.', tag: 'beginners' },
  'pronouns':    { desc: 'Personal, possessive, reflexive, relative and demonstrative pronouns.', tag: 'beginners' },
  'adverbs':     { desc: 'Temporal, local, causal and modal adverbs and their placement in sentences.', tag: 'popular' },
  'prepositions':{ desc: 'Accusative, dative and two-way prepositions — which case to use and why.', tag: 'popular' },
  'conjunctions':{ desc: 'Coordinating and subordinating conjunctions and how they affect word order.', tag: 'popular' },
  'sentences':   { desc: 'Word order rules, main clauses, subordinate clauses, questions and negation.', tag: 'beginners' },
  'passive':     { desc: 'Process passive (Vorgangspassiv), state passive (Zustandspassiv) and alternatives.', tag: 'popular' }
};

// ==================== FIREBASE AUTH & CLOUD SYNC ====================
const firebaseConfig = {
  apiKey: "AIzaSyCSu60b_OZOg9X4dOVe3i_4Gplt1xBOVUE",
  authDomain: "deutch-app-cdc6b.firebaseapp.com",
  projectId: "deutch-app-cdc6b",
  storageBucket: "deutch-app-cdc6b.firebasestorage.app",
  messagingSenderId: "453049404257",
  appId: "1:453049404257:web:7f72b14ce493987b169320"
};

let auth = null;
let db = null;
let currentUser = null;

function initFirebase() {
  if (!window.firebase) return;
  if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
  auth = firebase.auth();
  db = firebase.firestore();

  auth.onAuthStateChanged(async (user) => {
    currentUser = user;
    const btnLogin = document.getElementById('btnGoogleLogin');
    const chip = document.getElementById('userChip');
    if (user) {
      btnLogin.classList.add('hidden');
      chip.classList.remove('hidden');
      document.getElementById('userAvatar').src = user.photoURL || '';
      document.getElementById('userName').textContent = (user.displayName || user.email || 'Usuario').split(' ')[0];
      await syncProgressOnLogin(user);
    } else {
      btnLogin.classList.remove('hidden');
      chip.classList.add('hidden');
    }
  });
}

async function loginWithGoogle() {
  if (!auth) {
    showToast('⚠️ Firebase aún se está cargando, intenta en un segundo.');
    return;
  }
  const provider = new firebase.auth.GoogleAuthProvider();
  try {
    await auth.signInWithPopup(provider);
    showToast('✅ Sesión iniciada con Google');
  } catch (e) {
    console.error('Google login error:', e);
    showToast(`⚠️ Error de login: ${e.message}`, 4500);
  }
}

async function logoutGoogle() {
  if (!auth) return;
  await auth.signOut();
  showToast('Has cerrado sesión');
}

async function syncProgressOnLogin(user) {
  if (!db) return;
  try {
    const docRef = db.collection('users').doc(user.uid);
    const snap = await docRef.get();
    if (snap.exists) {
      const cloud = snap.data();
      const cloudProg = cloud.progress || {};
      // Merge local + cloud keeping the highest score per sheet
      Object.keys(cloudProg).forEach(k => {
        const c = cloudProg[k];
        const l = PROGRESS[k];
        if (!l || (c.correct / (c.total || 1)) >= (l.correct / (l.total || 1))) {
          PROGRESS[k] = c;
        }
      });
      localStorage.setItem('deutschapp_progress', JSON.stringify(PROGRESS));
      if (cloud.customPrompt && !customPrompt) {
        customPrompt = cloud.customPrompt;
        localStorage.setItem('gemini_custom_prompt', customPrompt);
        document.getElementById('customPromptInput').value = customPrompt;
      }
    }
    // Save merged state back to cloud
    await saveProgressToCloud();
    // Refresh current view
    if (!document.getElementById('viewHome').classList.contains('hidden')) renderHome();
    else if (!document.getElementById('viewCategory').classList.contains('hidden')) openCategory(currentCatIdx);
    else if (!document.getElementById('viewExercise').classList.contains('hidden')) {
      const cat = EXERCISES[currentCatIdx];
      renderSheetSidebar(cat, cat.topics[currentTopicIdx], currentSheetIdx);
    }
  } catch (e) {
    console.error('Cloud sync error:', e);
    showToast(`⚠️ No se pudo sincronizar Firestore: ${e.message}`, 4500);
  }
}

async function saveProgressToCloud() {
  if (!db || !currentUser) return;
  try {
    await db.collection('users').doc(currentUser.uid).set({
      email: currentUser.email,
      displayName: currentUser.displayName,
      progress: PROGRESS,
      customPrompt: customPrompt || '',
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  } catch (e) {
    console.error('Save cloud error:', e);
  }
}

// ---- BOOT ----
document.addEventListener('DOMContentLoaded', () => {
  initFirebase();
  loadExercises();
  document.getElementById('aiProviderSelect').value = aiProvider;
  document.getElementById('ollamaModelInput').value = ollamaModel;
  onProviderChange();
  if (customPrompt) document.getElementById('customPromptInput').value = customPrompt;
  initTutorResizer();
  initTtsRateButton();
  if ('speechSynthesis' in window) {
    pickBestGermanVoice();
    window.speechSynthesis.onvoiceschanged = pickBestGermanVoice;
  }
  document.addEventListener('focusin', e => {
    if (e.target.classList && e.target.classList.contains('blank-input')) kbTarget = e.target;
  });
});

function initTutorResizer() {
  const savedW = localStorage.getItem('tutor_width');
  if (savedW) document.documentElement.style.setProperty('--tutor-w', savedW + 'px');

  const handle = document.getElementById('tutorResizeHandle');
  if (!handle) return;

  handle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    document.body.classList.add('tutor-resizing');
    const onMove = (ev) => {
      const newW = Math.min(Math.max(window.innerWidth - ev.clientX, 300), window.innerWidth * 0.78);
      document.documentElement.style.setProperty('--tutor-w', `${Math.round(newW)}px`);
      localStorage.setItem('tutor_width', Math.round(newW));
    };
    const onUp = () => {
      document.body.classList.remove('tutor-resizing');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });
}

async function loadExercises() {
  try {
    const [exRes, examsRes] = await Promise.all([
      fetch('data/exercises.json', { cache: 'no-store' }),
      fetch('data/exams.json', { cache: 'no-store' }).catch(() => null)
    ]);
    EXERCISES = await exRes.json();
    if (examsRes && examsRes.ok) {
      EXAMS_DATA = await examsRes.json();
    }
    renderHome();
  } catch (e) {
    console.error('Could not load exercises.json:', e);
    showToast('Error al cargar los ejercicios.');
  }
}

// ---- PROGRESS HELPERS ----
function getSpecialPct(progressKey) {
  const entry = PROGRESS[progressKey];
  if (!entry || !entry.total) return 0;
  return Math.round((entry.correct / entry.total) * 100);
}

function getReviewProgressKey(catSlug, levelKey) {
  return `review/${catSlug}/${levelKey}`;
}

function getExamProgressKey(levelKey) {
  return `exam/${levelKey}`;
}
function getSheetKey(catSlug, topicSlug, sheetIdx) {
  return `${catSlug}/${topicSlug}/${sheetIdx}`;
}

function getSheetPct(catSlug, topicSlug, sheetIdx) {
  const entry = PROGRESS[getSheetKey(catSlug, topicSlug, sheetIdx)];
  if (!entry || !entry.total) return 0;
  return Math.round((entry.correct / entry.total) * 100);
}

function getTopicPct(cat, topic) {
  if (!topic.sheets.length) return 0;
  let sum = 0;
  topic.sheets.forEach((_, si) => { sum += getSheetPct(cat.slug, topic.slug, si); });
  return Math.round(sum / topic.sheets.length);
}

function getCategoryPct(cat) {
  if (!cat.topics.length) return 0;
  let sum = 0;
  cat.topics.forEach(t => { sum += getTopicPct(cat, t); });
  return Math.round(sum / cat.topics.length);
}

function getTopicLevel(topic) {
  return topic.level || topic.sheets[0]?.questions[0]?.level || '';
}

function getCategoryTopicsByLevel(cat, level = currentLevel) {
  if (!level || level === 'all') return cat.topics;
  return cat.topics.filter(t => getTopicLevel(t) === level);
}

function getCategoryPctByLevel(cat, level = 'all') {
  const topics = getCategoryTopicsByLevel(cat, level);
  const reviews = EXAMS_DATA.categoryReviews?.[cat.slug] || {};
  const revKeys = Object.keys(reviews).filter(k => level === 'all' || k === level || k === 'global');
  const count = topics.length + revKeys.length;
  if (!count) return 0;
  let sum = 0;
  topics.forEach(t => { sum += getTopicPct(cat, t); });
  revKeys.forEach(k => { sum += getSpecialPct(getReviewProgressKey(cat.slug, k)); });
  return Math.round(sum / count);
}

function setRing(ringId, textId, pct, showDashWhenZero = true) {
  const ring = document.getElementById(ringId);
  const text = document.getElementById(textId);
  if (!ring || !text) return;
  const fill = ring.querySelector('.ring-fill');
  const circumference = 125.66;
  fill.style.strokeDashoffset = circumference - (circumference * pct) / 100;
  if (pct > 0) {
    text.textContent = `${pct}%`;
    text.classList.add('has-progress');
  } else {
    text.textContent = showDashWhenZero ? '—' : '0%';
    text.classList.remove('has-progress');
  }
}

function ringHtml(pct, showDash = true) {
  const offset = 125.66 - (125.66 * pct) / 100;
  const label = pct > 0 ? `${pct}%` : (showDash ? '—' : '0%');
  return `
    <div class="ring-wrap">
      <svg viewBox="0 0 48 48">
        <circle class="ring-track" cx="24" cy="24" r="20"/>
        <circle class="ring-fill" cx="24" cy="24" r="20" stroke-dasharray="125.66" stroke-dashoffset="${offset}"/>
      </svg>
      <span class="ring-text ${pct > 0 ? 'has-progress' : ''}">${label}</span>
    </div>
  `;
}

// ---- NAVIGATION ----
function showView(id) {
  if (id !== 'viewExercise') stopSpeaking();
  ['viewHome', 'viewCategory', 'viewExercise'].forEach(v => {
    document.getElementById(v).classList.toggle('hidden', v !== id);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goHome() {
  renderHome();
  showView('viewHome');
}

function goBackToCategory() {
  if (activeSpecialSheet && activeSpecialSheet.kind === 'exam') {
    goHome();
    return;
  }
  openCategory(currentCatIdx);
}

// ==================== LEVEL 1: HOME ====================
function renderHome() {
  let totalTopics = 0, totalSheets = 0, totalQuestions = 0;
  let sheetsDone = 0, totalPoints = 0;

  EXERCISES.forEach(cat => {
    totalTopics += cat.topics.length;
    cat.topics.forEach(t => {
      totalSheets += t.sheets.length;
      t.sheets.forEach((sh, si) => {
        totalQuestions += sh.questions.length;
        const entry = PROGRESS[getSheetKey(cat.slug, t.slug, si)];
        if (entry && entry.total > 0) {
          sheetsDone++;
          totalPoints += entry.correct * 10;
        }
      });
    });

    const catRevs = EXAMS_DATA.categoryReviews?.[cat.slug] || {};
    Object.entries(catRevs).forEach(([lvKey, sh]) => {
      totalSheets++;
      totalQuestions += sh.questions.length;
      const entry = PROGRESS[getReviewProgressKey(cat.slug, lvKey)];
      if (entry && entry.total > 0) {
        sheetsDone++;
        totalPoints += entry.correct * 10;
      }
    });
  });

  Object.entries(EXAMS_DATA.levelExams || {}).forEach(([lvKey, sh]) => {
    totalSheets++;
    totalQuestions += sh.questions.length;
    const entry = PROGRESS[getExamProgressKey(lvKey)];
    if (entry && entry.total > 0) {
      sheetsDone++;
      totalPoints += entry.correct * 10;
    }
  });

  const overallPct = totalSheets > 0 ? Math.round((sheetsDone / totalSheets) * 100) : 0;
  setRing('homeScoreRing', 'homeScorePct', overallPct, false);
  document.getElementById('homeSheetsDone').textContent = `${sheetsDone} of ${totalSheets} sheets done`;
  document.getElementById('homePoints').textContent = `${totalPoints.toLocaleString()} points reached`;
  document.getElementById('homeBadgeTopics').textContent = `${totalTopics} topics`;
  document.getElementById('homeBadgeQuestions').textContent = `${totalQuestions.toLocaleString()} questions`;

  renderLevelExamsGrid();
  renderCategoryGrid();
}

function renderLevelExamsGrid() {
  const grid = document.getElementById('levelExamsGrid');
  const section = document.getElementById('levelExamsSection');
  if (!grid || !section) return;

  const exams = EXAMS_DATA.levelExams || {};
  const keys = ['A1', 'A2', 'B1', 'B2'].filter(k => exams[k] && (currentLevel === 'all' || currentLevel === k));
  if (!keys.length) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');
  grid.innerHTML = '';

  keys.forEach(lvKey => {
    const sh = exams[lvKey];
    const pct = getSpecialPct(getExamProgressKey(lvKey));
    const catCount = (sh.categories || []).length;
    const card = document.createElement('div');
    card.className = 'exam-card';
    card.onclick = () => openLevelExam(lvKey);
    card.innerHTML = `
      ${ringHtml(pct, true)}
      <div class="exam-card-body">
        <div class="exam-card-top">
          <span class="exam-level-badge">${escapeHtml(lvKey)}</span>
          <span class="exam-card-title">Examen ${escapeHtml(lvKey)}</span>
        </div>
        <div class="exam-card-meta">${sh.questions.length} preguntas &middot; ${catCount} categorías</div>
      </div>
    `;
    grid.appendChild(card);
  });
}

function renderCategoryGrid(searchQuery = '') {
  const grid = document.getElementById('catGrid');
  grid.innerHTML = '';
  const q = searchQuery.trim().toLowerCase();

  EXERCISES.forEach((cat, ci) => {
    const meta = CATEGORY_META[cat.slug] || { desc: 'Grammar exercises and practice sheets.', tag: 'all' };
    if (currentFilter !== 'all' && meta.tag !== currentFilter) return;

    const levelTopics = getCategoryTopicsByLevel(cat, currentLevel);
    if (!levelTopics.length) return;

    if (q) {
      const catMatch = cat.category.toLowerCase().includes(q) || meta.desc.toLowerCase().includes(q);
      const topicMatch = levelTopics.some(t => t.title.toLowerCase().includes(q));
      if (!catMatch && !topicMatch) return;
    }

    const sheetCount = levelTopics.reduce((s, t) => s + t.sheets.length, 0);
    const pct = getCategoryPctByLevel(cat, currentLevel);

    const card = document.createElement('div');
    card.className = 'cat-card';
    card.onclick = () => openCategory(ci);
    card.innerHTML = `
      ${ringHtml(pct, true)}
      <div class="cat-card-body">
        <h3 class="cat-card-title">${escapeHtml(cat.category)}</h3>
        <p class="cat-card-desc">${escapeHtml(meta.desc)}</p>
        <div class="cat-card-meta">
          <span>${levelTopics.length} ${levelTopics.length === 1 ? 'topic' : 'topics'} &middot; ${sheetCount} ${sheetCount === 1 ? 'sheet' : 'sheets'}</span>
          <span class="cat-arrow">&rarr;</span>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });

  if (!grid.children.length) {
    grid.innerHTML = `<div class="topics-empty" style="grid-column:1/-1">No hay categorías con temas de nivel <strong>${escapeHtml(currentLevel)}</strong> para este filtro.<div><button type="button" onclick="filterLevel('all')">Ver todos los niveles</button></div></div>`;
  }
}

function filterHome(filter, btn) {
  currentFilter = filter;
  document.querySelectorAll('.jump-pill').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderCategoryGrid(document.getElementById('homeSearch').value);
}

function filterLevel(level) {
  currentLevel = level;
  document.querySelectorAll('.level-pill').forEach(p => {
    p.classList.toggle('active', p.dataset.level === level);
  });
  const inCat = !document.getElementById('viewCategory').classList.contains('hidden');
  if (inCat) {
    openCategory(currentCatIdx);
  } else {
    renderLevelExamsGrid();
    renderCategoryGrid(document.getElementById('homeSearch').value);
  }
}

function searchHome(val) {
  renderCategoryGrid(val);
}

// ==================== LEVEL 2: CATEGORY ====================
function openCategory(ci) {
  currentCatIdx = ci;
  const cat = EXERCISES[ci];
  const meta = CATEGORY_META[cat.slug] || { desc: '' };

  document.getElementById('catBreadcrumb').textContent = cat.category;
  document.getElementById('catTitle').textContent = `German ${cat.category.toLowerCase()}`;
  document.getElementById('catDesc').textContent = meta.desc;

  renderCategoryReviews(ci);

  const list = document.getElementById('topicCardsList');
  list.innerHTML = '';

  let shown = 0;
  cat.topics.forEach((topic, ti) => {
    const level = getTopicLevel(topic);
    if (currentLevel !== 'all' && level !== currentLevel) return;
    shown++;

    const pct = getTopicPct(cat, topic);
    const qCount = topic.sheets.reduce((s, sh) => s + sh.questions.length, 0);

    const card = document.createElement('div');
    card.className = 'topic-card';
    card.onclick = () => openExercise(ci, ti, 0);
    card.innerHTML = `
      ${ringHtml(pct, true)}
      <div class="topic-card-body">
        <div class="topic-card-title">${escapeHtml(topic.title)}</div>
        <div class="topic-card-desc">${qCount} interactive questions &middot; ${topic.sheets[0]?.questions[0]?.type === 'multiple-choice' ? 'Multiple choice' : 'Fill in the blanks'}</div>
      </div>
      <div class="topic-card-right">
        ${level ? `<span class="topic-level-pill">${escapeHtml(level)}</span>` : ''}
        <span class="topic-free-pill">FREE</span>
        <span class="topic-sheets-count">${topic.sheets.length} ${topic.sheets.length === 1 ? 'sheet' : 'sheets'}</span>
        <span class="topic-chevron">&rsaquo;</span>
      </div>
    `;
    list.appendChild(card);
  });

  if (shown === 0) {
    list.innerHTML = `<div class="topics-empty">No hay temas de nivel <strong>${escapeHtml(currentLevel)}</strong> en esta categoría.<div><button type="button" onclick="filterLevel('all')">Ver todos los niveles</button></div></div>`;
  }

  showView('viewCategory');
}

function renderCategoryReviews(ci) {
  const section = document.getElementById('catReviewsSection');
  const grid = document.getElementById('catReviewsGrid');
  if (!section || !grid) return;

  const cat = EXERCISES[ci];
  const reviews = EXAMS_DATA.categoryReviews?.[cat.slug] || {};
  const orderedKeys = ['A1', 'A2', 'B1', 'B2', 'global'].filter(k => {
    if (!reviews[k]) return false;
    if (currentLevel === 'all') return true;
    return k === currentLevel || k === 'global';
  });

  if (!orderedKeys.length) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');
  grid.innerHTML = '';

  orderedKeys.forEach(lvKey => {
    const sh = reviews[lvKey];
    const pct = getSpecialPct(getReviewProgressKey(cat.slug, lvKey));
    const isGlobal = lvKey === 'global';
    const card = document.createElement('div');
    card.className = `cat-review-card ${isGlobal ? 'cat-review-card--global' : ''}`;
    card.onclick = () => openCategoryReview(ci, lvKey);
    card.innerHTML = `
      ${ringHtml(pct, true)}
      <div class="cat-review-info">
        <div class="cat-review-title">${escapeHtml(sh.title.replace(/:\s*.*$/, ''))}${isGlobal ? ' 🌐' : ''}</div>
        <div class="cat-review-meta">${sh.questions.length} preguntas inéditas</div>
      </div>
    `;
    grid.appendChild(card);
  });
}

function openCategoryReview(ci, levelKey) {
  currentCatIdx = ci;
  generatedSheet = null;
  const cat = EXERCISES[ci];
  const sheet = EXAMS_DATA.categoryReviews?.[cat.slug]?.[levelKey];
  if (!sheet) return;

  activeSpecialSheet = {
    kind: 'review',
    progressKey: getReviewProgressKey(cat.slug, levelKey),
    catIdx: ci,
    levelKey,
    sheet
  };

  document.getElementById('exBreadcrumbCat').textContent = cat.category;
  document.getElementById('exBreadcrumbTopic').textContent = sheet.title;
  document.getElementById('exPageTitle').textContent = sheet.title;
  document.getElementById('exSheetTitle').textContent = sheet.description || sheet.title;
  document.getElementById('resultPanel').classList.add('hidden');

  renderTopicTheory(null);
  renderSpecialSidebar();
  renderQuestions(sheet);
  showView('viewExercise');
}

function openLevelExam(levelKey) {
  generatedSheet = null;
  const sheet = EXAMS_DATA.levelExams?.[levelKey];
  if (!sheet) return;

  activeSpecialSheet = {
    kind: 'exam',
    progressKey: getExamProgressKey(levelKey),
    catIdx: -1,
    levelKey,
    sheet
  };

  document.getElementById('exBreadcrumbCat').textContent = 'Exámenes por nivel';
  document.getElementById('exBreadcrumbTopic').textContent = sheet.title;
  document.getElementById('exPageTitle').textContent = sheet.title;
  document.getElementById('exSheetTitle').textContent = sheet.description || sheet.title;
  document.getElementById('resultPanel').classList.add('hidden');

  renderTopicTheory(null);
  renderSpecialSidebar();
  renderQuestions(sheet);
  showView('viewExercise');
}

function renderSpecialSidebar() {
  if (!activeSpecialSheet) return;
  const list = document.getElementById('wsSheetsList');
  list.innerHTML = '';

  if (activeSpecialSheet.kind === 'review') {
    const cat = EXERCISES[activeSpecialSheet.catIdx];
    const reviews = EXAMS_DATA.categoryReviews?.[cat.slug] || {};
    const keys = ['A1', 'A2', 'B1', 'B2', 'global'].filter(k => reviews[k]);
    let doneCount = 0, sumPct = 0;
    keys.forEach((k, idx) => {
      const sh = reviews[k];
      const pct = getSpecialPct(getReviewProgressKey(cat.slug, k));
      if (pct > 0) doneCount++;
      sumPct += pct;
      const item = document.createElement('div');
      item.className = `ws-sheet-item ${k === activeSpecialSheet.levelKey ? 'active' : ''}`;
      item.onclick = () => openCategoryReview(activeSpecialSheet.catIdx, k);
      item.innerHTML = `
        <span class="ws-sheet-num">${idx + 1}</span>
        <div class="ws-sheet-info">
          <div class="ws-sheet-name">${escapeHtml(sh.title.replace(/:\s*.*$/, ''))}</div>
          <div class="ws-sheet-meta">✏️ ${sh.questions.length} questions &middot; ${pct}%</div>
          <div class="ws-mini-bar"><div class="ws-mini-bar-fill" style="width:${pct}%"></div></div>
        </div>
      `;
      list.appendChild(item);
    });
    const avg = keys.length ? Math.round(sumPct / keys.length) : 0;
    setRing('topicScoreRing', 'topicScorePct', avg, false);
    document.getElementById('topicSheetsStarted').textContent = `${doneCount} of ${keys.length} tests done`;
  } else {
    const exams = EXAMS_DATA.levelExams || {};
    const keys = ['A1', 'A2', 'B1', 'B2'].filter(k => exams[k]);
    let doneCount = 0, sumPct = 0;
    keys.forEach((k, idx) => {
      const sh = exams[k];
      const pct = getSpecialPct(getExamProgressKey(k));
      if (pct > 0) doneCount++;
      sumPct += pct;
      const item = document.createElement('div');
      item.className = `ws-sheet-item ${k === activeSpecialSheet.levelKey ? 'active' : ''}`;
      item.onclick = () => openLevelExam(k);
      item.innerHTML = `
        <span class="ws-sheet-num">${k}</span>
        <div class="ws-sheet-info">
          <div class="ws-sheet-name">${escapeHtml(sh.title)}</div>
          <div class="ws-sheet-meta">✏️ ${sh.questions.length} questions &middot; ${pct}%</div>
          <div class="ws-mini-bar"><div class="ws-mini-bar-fill" style="width:${pct}%"></div></div>
        </div>
      `;
      list.appendChild(item);
    });
    const avg = keys.length ? Math.round(sumPct / keys.length) : 0;
    setRing('topicScoreRing', 'topicScorePct', avg, false);
    document.getElementById('topicSheetsStarted').textContent = `${doneCount} of ${keys.length} exams done`;
  }
}

// ==================== LEVEL 3: EXERCISE WORKSHEET ====================
function openExercise(ci, ti, si) {
  currentCatIdx = ci;
  currentTopicIdx = ti;
  currentSheetIdx = si;
  generatedSheet = null;
  activeSpecialSheet = null;

  const cat = EXERCISES[ci];
  const topic = cat.topics[ti];
  const sheet = topic.sheets[si];

  document.getElementById('exBreadcrumbCat').textContent = cat.category;
  document.getElementById('exBreadcrumbTopic').textContent = topic.title;
  document.getElementById('exPageTitle').textContent = topic.title;
  document.getElementById('exSheetTitle').textContent = sheet.title;
  document.getElementById('resultPanel').classList.add('hidden');

  renderTopicTheory(topic);
  renderSheetSidebar(cat, topic, si);
  renderQuestions(sheet);
  showView('viewExercise');
}

function renderTopicTheory(topic) {
  const wrap = document.getElementById('topicTheoryWrap');
  const body = document.getElementById('topicTheoryBody');
  const levelEl = document.getElementById('topicTheoryLevel');
  const toggleBtn = document.getElementById('topicTheoryToggle');
  if (!wrap || !body || !toggleBtn) return;

  const th = topic && topic.theory;
  if (!th) {
    wrap.hidden = true;
    body.innerHTML = '';
    return;
  }

  wrap.hidden = false;
  if (topic.level) {
    levelEl.textContent = topic.level;
    levelEl.hidden = false;
  } else {
    levelEl.hidden = true;
  }

  let html = '';
  if (th.summary) {
    html += `<p class="theory-summary">${escapeHtml(th.summary)}</p>`;
  }
  if (Array.isArray(th.points) && th.points.length) {
    html += '<ul class="theory-points">';
    th.points.forEach(p => { html += `<li>${escapeHtml(p)}</li>`; });
    html += '</ul>';
  }
  if (th.table && Array.isArray(th.table.headers) && Array.isArray(th.table.rows)) {
    html += '<div class="theory-table-wrap"><table class="theory-table"><thead><tr>';
    th.table.headers.forEach(h => { html += `<th>${escapeHtml(h)}</th>`; });
    html += '</tr></thead><tbody>';
    th.table.rows.forEach(row => {
      html += '<tr>';
      row.forEach(cell => { html += `<td>${escapeHtml(cell)}</td>`; });
      html += '</tr>';
    });
    html += '</tbody></table></div>';
  }
  if (Array.isArray(th.examples) && th.examples.length) {
    html += '<div class="theory-examples">';
    th.examples.forEach(ex => {
      html += `<div class="theory-example"><span class="theory-ex-pt">${escapeHtml(ex.pt)}</span><span class="theory-ex-es">${escapeHtml(ex.es)}</span></div>`;
    });
    html += '</div>';
  }

  body.innerHTML = html;
  toggleBtn.onclick = () => {
    const isHidden = body.style.display === 'none';
    body.style.display = isHidden ? 'block' : 'none';
    toggleBtn.textContent = isHidden ? 'Ocultar' : 'Mostrar';
    toggleBtn.setAttribute('aria-expanded', isHidden);
  };
}

function getActiveSheet() {
  return generatedSheet || activeSpecialSheet?.sheet || EXERCISES[currentCatIdx].topics[currentTopicIdx].sheets[currentSheetIdx];
}

function renderSheetSidebar(cat, topic, activeSi) {
  const topicPct = getTopicPct(cat, topic);
  setRing('topicScoreRing', 'topicScorePct', topicPct, false);

  let doneCount = 0;
  topic.sheets.forEach((_, si) => {
    if (getSheetPct(cat.slug, topic.slug, si) > 0) doneCount++;
  });
  document.getElementById('topicSheetsStarted').textContent = `${doneCount} of ${topic.sheets.length} sheets done`;

  const list = document.getElementById('wsSheetsList');
  list.innerHTML = '';

  topic.sheets.forEach((sh, si) => {
    const pct = getSheetPct(cat.slug, topic.slug, si);
    const item = document.createElement('div');
    item.className = `ws-sheet-item ${si === activeSi ? 'active' : ''}`;
    item.onclick = () => openExercise(currentCatIdx, currentTopicIdx, si);
    item.innerHTML = `
      <span class="ws-sheet-num">${si + 1}</span>
      <div class="ws-sheet-info">
        <div class="ws-sheet-name">${sh.title.replace(/^Sheet \d+:\s*/i, '')}</div>
        <div class="ws-sheet-meta">✏️ ${sh.questions.length} questions &middot; ${pct}%</div>
        <div class="ws-mini-bar"><div class="ws-mini-bar-fill" style="width:${pct}%"></div></div>
      </div>
    `;
    list.appendChild(item);
  });
}

function renderQuestions(sheet) {
  disableQuestionAudio();
  const container = document.getElementById('questionsList');
  container.innerHTML = '';

  sheet.questions.forEach((q, i) => {
    const row = document.createElement('div');
    row.className = 'question-row';
    row.id = `q-card-${i}`;

    let html = `<span class="q-num-badge">${q.num || i + 1}</span><div class="q-content">`;
    const parts = q.sentence.split('___');

    if (q.type === 'multiple-choice' && q.options && q.options.length > 0) {
      parts.forEach((part, pi) => {
        if (part.trim()) html += `<span>${part}</span>`;
        if (pi < parts.length - 1 && q.options[pi]) {
          const opts = q.options[pi].options || [];
          html += `<select class="blank-select" id="blank-${i}-${pi}">
            <option value="">—</option>
            ${opts.map((o, oi) => `<option value="${oi}">${o}</option>`).join('')}
          </select>`;
        }
      });
    } else {
      let blankIdx = 0;
      parts.forEach((part, pi) => {
        if (part.trim()) html += `<span>${part}</span>`;
        if (pi < parts.length - 1) {
          html += `<input class="blank-input" type="text" id="blank-${i}-${blankIdx}"
            autocomplete="off" autocorrect="off" autocapitalize="off"
            onkeydown="handleBlankKey(event, ${i}, ${blankIdx})" />`;
          blankIdx++;
        }
      });
      if (q.hints && q.hints.length > 0) {
        html += `<span class="q-hint">(${q.hints.join(' / ')})</span>`;
      }
    }

    html += `<div class="q-solution" id="sol-${i}"></div></div>`;
    html += `<button type="button" class="q-speak-btn" id="speak-${i}" onclick="speakQuestion(${i}, this)" disabled title="Corrige el ejercicio para escuchar la frase" aria-label="Escuchar frase ${i + 1}">🔊</button>`;
    row.innerHTML = html;
    container.appendChild(row);
  });

  const first = document.getElementById('blank-0-0');
  if (first) first.focus();
}

function handleBlankKey(event, qi, bi) {
  if (event.key === 'Enter') {
    event.preventDefault();
    const next = document.getElementById(`blank-${qi}-${bi + 1}`) ||
                 document.getElementById(`blank-${qi + 1}-0`);
    if (next) next.focus();
  }
}

// ==================== GERMAN CHARS: ß/ss + VIRTUAL KEYBOARD ====================
// Normalize answers so "ß" and "ss" are accepted as equivalent (Spanish keyboards
// often can't type ß, and both spellings are accepted in modern German orthography).
function normalizeGerman(str) {
  return (str || '').trim().replace(/\s+/g, ' ').toLowerCase().replace(/ß/g, 'ss');
}

function getAcceptedAnswers(q, bi) {
  const answers = Array.isArray(q.answers) ? q.answers : [];
  const main = answers[bi];
  const alts = Array.isArray(q.alternatives?.[bi]) ? q.alternatives[bi] : [];
  return [main, ...alts].map(a => String(a ?? '').trim()).filter(Boolean);
}

function isAnswerAccepted(userVal, acceptedList) {
  const normUser = normalizeGerman(userVal);
  if (!normUser) return false;
  return acceptedList.some(a => normalizeGerman(a) === normUser);
}

function formatQuestionSolution(q) {
  const answers = Array.isArray(q.answers) ? q.answers : [];
  return answers.map((ans, bi) => {
    const alts = Array.isArray(q.alternatives?.[bi])
      ? q.alternatives[bi].filter(a => normalizeGerman(a) !== normalizeGerman(ans))
      : [];
    return alts.length > 0 ? `${ans} (${alts.join(' / ')})` : ans;
  }).join(' / ');
}

let kbTarget = null;
const KB_CHARS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

function ensureUmlautKeyboard() {
  let kb = document.getElementById('umlautKeyboard');
  if (kb) return kb;
  kb = document.createElement('div');
  kb.id = 'umlautKeyboard';
  kb.className = 'umlaut-kb hidden';
  kb.innerHTML = KB_CHARS.map(c =>
    `<button type="button" class="umlaut-kb-key" data-char="${c}">${c}</button>`
  ).join('') +
  `<button type="button" class="umlaut-kb-close" onclick="toggleUmlautKeyboard()" title="Cerrar teclado">✕</button>`;

  // Keep focus on the text field while clicking keys
  kb.addEventListener('mousedown', e => {
    if (e.target.closest('.umlaut-kb-key')) e.preventDefault();
  });
  kb.addEventListener('click', e => {
    const btn = e.target.closest('.umlaut-kb-key');
    if (btn) insertGermanChar(btn.dataset.char);
  });
  document.body.appendChild(kb);
  return kb;
}

function toggleUmlautKeyboard() {
  const kb = ensureUmlautKeyboard();
  const btn = document.getElementById('btnUmlautKb');
  kb.classList.toggle('hidden');
  if (btn) btn.classList.toggle('active', !kb.classList.contains('hidden'));
}

function insertGermanChar(ch) {
  let target = document.activeElement;
  const isTextField = el => el && el.classList &&
    (el.classList.contains('blank-input') || el.id === 'tutorInput');
  if (!isTextField(target)) target = kbTarget;
  if (!isTextField(target)) return;

  const s = target.selectionStart ?? target.value.length;
  const e = target.selectionEnd ?? target.value.length;
  target.value = target.value.slice(0, s) + ch + target.value.slice(e);
  target.selectionStart = target.selectionEnd = s + ch.length;
  target.dispatchEvent(new Event('input', { bubbles: true }));
  target.focus();
}

// ---- CHECK ANSWERS ----
function checkAnswers() {
  const cat = EXERCISES[currentCatIdx];
  const topic = cat?.topics?.[currentTopicIdx];
  const sheet = getActiveSheet();

  let correct = 0, total = 0;

  sheet.questions.forEach((q, i) => {
    const row = document.getElementById(`q-card-${i}`);
    const solDiv = document.getElementById(`sol-${i}`);
    const answers = Array.isArray(q.answers) ? q.answers : [];
    let qCorrect = true;

    if (q.type === 'multiple-choice' && q.options) {
      q.options.forEach((_, bi) => {
        const sel = document.getElementById(`blank-${i}-${bi}`);
        if (!sel) return;
        total++;
        const selectedText = sel.selectedIndex > 0 ? sel.options[sel.selectedIndex].text : '';
        const accepted = getAcceptedAnswers(q, bi);
        if (accepted.length > 0 && isAnswerAccepted(selectedText, accepted)) {
          sel.classList.remove('wrong'); sel.classList.add('correct');
          correct++;
        } else {
          sel.classList.remove('correct'); sel.classList.add('wrong');
          qCorrect = false;
        }
      });
    } else {
      const blanks = q.blanks || (q.sentence.match(/___/g) || []).length || answers.length;
      for (let bi = 0; bi < blanks; bi++) {
        const inp = document.getElementById(`blank-${i}-${bi}`);
        if (!inp) continue;
        total++;
        const accepted = getAcceptedAnswers(q, bi);
        if (accepted.length > 0 && isAnswerAccepted(inp.value, accepted)) {
          inp.classList.remove('wrong', 'shown'); inp.classList.add('correct');
          correct++;
        } else {
          inp.classList.remove('correct', 'shown'); inp.classList.add('wrong');
          qCorrect = false;
        }
      }
    }

    row.classList.remove('correct', 'wrong', 'shown');
    solDiv.innerHTML = '';
    const tagHtml = q.tag ? `<span class="q-tag-badge">${escapeHtml(q.tag)}</span>` : '';
    if (answers.length > 0) {
      row.classList.add(qCorrect ? 'correct' : 'wrong');
      if (!qCorrect) {
        solDiv.innerHTML = `${escapeHtml('✓ Solución: ' + formatQuestionSolution(q))}${tagHtml}`;
      } else if (tagHtml) {
        solDiv.innerHTML = tagHtml;
      }
    }
  });

  // Save progress only for built-in sheets (not ephemeral AI-generated practice sheets)
  if (!generatedSheet) {
    if (activeSpecialSheet) {
      PROGRESS[activeSpecialSheet.progressKey] = { correct, total };
      localStorage.setItem('deutschapp_progress', JSON.stringify(PROGRESS));
      saveProgressToCloud();
      renderSpecialSidebar();
    } else {
      PROGRESS[getSheetKey(cat.slug, topic.slug, currentSheetIdx)] = { correct, total };
      localStorage.setItem('deutschapp_progress', JSON.stringify(PROGRESS));
      saveProgressToCloud();
      renderSheetSidebar(cat, topic, currentSheetIdx);
    }
  }

  enableQuestionAudio();

  // Show result
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  document.getElementById('resultScore').textContent = `${correct} / ${total} (${pct}%)`;
  const msgs = [
    [90, '¡Ausgezeichnet! 🏆 Excelente dominio.'],
    [70, '¡Sehr gut! 👍 Muy buen resultado.'],
    [50, '¡Gut! 📚 Vas por buen camino.'],
    [0,  '¡Üben macht den Meister! 💪 Repasa las soluciones e inténtalo de nuevo.']
  ];
  document.getElementById('resultMessage').textContent = msgs.find(([t]) => pct >= t)[1];
  document.getElementById('resultPanel').classList.remove('hidden');
  document.getElementById('resultPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function showSolutions() {
  const sheet = getActiveSheet();
  sheet.questions.forEach((q, i) => {
    const answers = Array.isArray(q.answers) ? q.answers : [];
    const row = document.getElementById(`q-card-${i}`);
    const solDiv = document.getElementById(`sol-${i}`);
    row.classList.remove('correct', 'wrong');
    row.classList.add('shown');

    if (q.type === 'multiple-choice' && q.options) {
      q.options.forEach((_, bi) => {
        const sel = document.getElementById(`blank-${i}-${bi}`);
        const expected = normalizeGerman(answers[bi]);
        if (sel && expected) {
          for (let oi = 0; oi < sel.options.length; oi++) {
            if (normalizeGerman(sel.options[oi].text) === expected) {
              sel.selectedIndex = oi; sel.classList.add('correct'); break;
            }
          }
        }
      });
    } else {
      answers.forEach((ans, bi) => {
        const inp = document.getElementById(`blank-${i}-${bi}`);
        if (inp && !inp.value.trim()) {
          inp.value = ans; inp.classList.add('shown');
        }
      });
    }
    const tagHtml = q.tag ? `<span class="q-tag-badge">${escapeHtml(q.tag)}</span>` : '';
    if (answers.length > 0) solDiv.innerHTML = `${escapeHtml('✓ Solución: ' + formatQuestionSolution(q))}${tagHtml}`;
  });
  enableQuestionAudio();
}

function resetExercise() {
  disableQuestionAudio();
  document.querySelectorAll('.blank-input').forEach(i => { i.value = ''; i.className = 'blank-input'; });
  document.querySelectorAll('.blank-select').forEach(s => { s.value = ''; s.className = 'blank-select'; });
  document.querySelectorAll('.question-row').forEach(r => r.classList.remove('correct', 'wrong', 'shown'));
  document.querySelectorAll('.q-solution').forEach(s => s.textContent = '');
  document.getElementById('resultPanel').classList.add('hidden');
  const first = document.getElementById('blank-0-0');
  if (first) first.focus();
}

// ==================== TEXT-TO-SPEECH (AUDIO POR FRASE) ====================
function initTtsRateButton() {
  const btn = document.getElementById('btnTtsRate');
  if (!btn) return;
  btn.textContent = ttsRate < 1 ? '🐢 0.8x' : '🐇 1.0x';
}

function toggleTtsRate() {
  ttsRate = ttsRate < 1 ? 1 : 0.8;
  localStorage.setItem('tts_rate', String(ttsRate));
  initTtsRateButton();
  showToast(ttsRate < 1 ? '🐢 Velocidad de audio: lenta (0.8x)' : '🐇 Velocidad de audio: normal (1.0x)');
}

function pickBestGermanVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const deVoices = voices.filter(v => /^de([-_]|$)/i.test(v.lang));
  if (!deVoices.length) {
    cachedGermanVoice = null;
    return null;
  }
  const scoreVoice = (v) => {
    let s = 0;
    if (/^de[-_]DE$/i.test(v.lang)) s += 10;
    if (/natural|neural|online/i.test(v.name)) s += 30;
    if (/google deutsch/i.test(v.name)) s += 25;
    if (/katja|conrad|amala|florian|seraphina|anna|petra|markus/i.test(v.name)) s += 15;
    return s;
  };
  deVoices.sort((a, b) => scoreVoice(b) - scoreVoice(a));
  cachedGermanVoice = deVoices[0];
  return cachedGermanVoice;
}

function buildSpokenSentence(q) {
  let raw = String(q.sentence || '');
  if (raw.includes('->')) {
    raw = raw.split('->').pop();
  }
  const answers = Array.isArray(q.answers) ? q.answers : [];
  let bi = 0;
  let filled = raw.replace(/___/g, () => {
    const ans = answers[bi] !== undefined ? String(answers[bi]).trim() : '';
    bi++;
    return ans;
  });
  // Strip parenthetical grammar hints like (ein), (der/die/das), (1.)
  filled = filled.replace(/\s*\([^)]*\)/g, '');
  // Clean whitespace and punctuation spacing
  filled = filled.replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').trim();
  return filled;
}

function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (activeSpeakBtn) {
    activeSpeakBtn.classList.remove('is-speaking');
    activeSpeakBtn = null;
  }
}

function enableQuestionAudio() {
  ttsEnabledForSheet = true;
  document.querySelectorAll('.q-speak-btn').forEach(btn => {
    btn.disabled = false;
    btn.title = 'Escuchar frase completa';
  });
}

function disableQuestionAudio() {
  ttsEnabledForSheet = false;
  stopSpeaking();
  document.querySelectorAll('.q-speak-btn').forEach(btn => {
    btn.disabled = true;
    btn.title = 'Corrige el ejercicio para escuchar la frase';
  });
}

function speakQuestion(qi, btn) {
  if (!ttsEnabledForSheet) {
    showToast('Corrige el ejercicio primero para poder escucharlo.');
    return;
  }
  if (!('speechSynthesis' in window)) {
    showToast('⚠️ Tu navegador no soporta síntesis de voz.');
    return;
  }

  const wasSameBtn = activeSpeakBtn === btn && window.speechSynthesis.speaking;
  stopSpeaking();
  if (wasSameBtn) return;

  const sheet = getActiveSheet();
  const q = sheet?.questions?.[qi];
  if (!q) return;

  const text = buildSpokenSentence(q);
  if (!text) return;

  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'de-DE';
  utter.rate = ttsRate;
  const voice = cachedGermanVoice || pickBestGermanVoice();
  if (voice) utter.voice = voice;

  activeSpeakBtn = btn;
  btn.classList.add('is-speaking');
  utter.onend = () => {
    if (activeSpeakBtn === btn) {
      btn.classList.remove('is-speaking');
      activeSpeakBtn = null;
    }
  };
  utter.onerror = () => {
    if (activeSpeakBtn === btn) {
      btn.classList.remove('is-speaking');
      activeSpeakBtn = null;
    }
  };

  window.speechSynthesis.speak(utter);
}

function nextSheet() {
  if (activeSpecialSheet) {
    if (activeSpecialSheet.kind === 'review') {
      const cat = EXERCISES[activeSpecialSheet.catIdx];
      const reviews = EXAMS_DATA.categoryReviews?.[cat.slug] || {};
      const keys = ['A1', 'A2', 'B1', 'B2', 'global'].filter(k => reviews[k]);
      const idx = keys.indexOf(activeSpecialSheet.levelKey);
      if (idx >= 0 && idx + 1 < keys.length) {
        openCategoryReview(activeSpecialSheet.catIdx, keys[idx + 1]);
      } else {
        showToast('¡Has completado todos los tests de repaso de esta categoría! 🎉');
      }
    } else {
      const exams = EXAMS_DATA.levelExams || {};
      const keys = ['A1', 'A2', 'B1', 'B2'].filter(k => exams[k]);
      const idx = keys.indexOf(activeSpecialSheet.levelKey);
      if (idx >= 0 && idx + 1 < keys.length) {
        openLevelExam(keys[idx + 1]);
      } else {
        showToast('¡Has completado todos los exámenes por nivel! 🎉');
      }
    }
    return;
  }
  const cat = EXERCISES[currentCatIdx];
  const topic = cat.topics[currentTopicIdx];
  if (currentSheetIdx + 1 < topic.sheets.length) {
    openExercise(currentCatIdx, currentTopicIdx, currentSheetIdx + 1);
  } else if (currentTopicIdx + 1 < cat.topics.length) {
    openExercise(currentCatIdx, currentTopicIdx + 1, 0);
  } else {
    showToast('¡Has completado todos los temas de esta categoría! 🎉');
  }
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1] :
        1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
  return dp[a.length][b.length];
}

// ==================== AI TUTOR ====================
function openTutor() {
  document.body.classList.toggle('tutor-open');
  const needsKey = (aiProvider === 'gemini' && !apiKey) || (aiProvider === 'groq' && !groqKey);
  if (document.body.classList.contains('tutor-open') && needsKey) {
    document.getElementById('tutorApiNote').classList.remove('hidden');
  }
}

function closeTutor() {
  document.body.classList.remove('tutor-open');
}

function clearTutorChat() {
  document.getElementById('tutorMessages').innerHTML = `
    <div class="message message-bot">
      <div class="message-bubble markdown-body">
        <p>👋 ¡Hola! Soy el <strong>Profesor Klaus</strong>. Pregúntame cualquier duda de gramática, vocabulario o sobre el ejercicio que estás haciendo en pantalla.</p>
      </div>
    </div>`;
}

function toggleTutorSettings() {
  document.getElementById('tutorApiNote').classList.toggle('hidden');
}

function onProviderChange() {
  const sel = document.getElementById('aiProviderSelect').value;
  const keyGroup = document.getElementById('apiKeyGroup');
  const ollamaGroup = document.getElementById('ollamaGroup');
  const label = document.getElementById('apiKeyLabel');
  const input = document.getElementById('apiKeyInput');

  if (sel === 'ollama') {
    keyGroup.classList.add('hidden');
    ollamaGroup.classList.remove('hidden');
  } else {
    keyGroup.classList.remove('hidden');
    ollamaGroup.classList.add('hidden');
    if (sel === 'groq') {
      label.innerHTML = 'Groq API Key (<a href="https://console.groq.com/keys" target="_blank">obtener gratis</a>):';
      input.placeholder = 'gsk_...';
      input.value = groqKey;
    } else {
      label.innerHTML = 'Gemini API Key (<a href="https://aistudio.google.com/app/apikey" target="_blank">obtener gratis</a>):';
      input.placeholder = 'AIza...';
      input.value = apiKey;
    }
  }
}

function saveTutorSettings() {
  aiProvider = document.getElementById('aiProviderSelect').value;
  localStorage.setItem('ai_provider', aiProvider);

  const key = document.getElementById('apiKeyInput').value.trim();
  if (aiProvider === 'gemini' && key) {
    apiKey = key;
    localStorage.setItem('gemini_api_key', key);
  } else if (aiProvider === 'groq' && key) {
    groqKey = key;
    localStorage.setItem('groq_api_key', key);
  }

  ollamaModel = document.getElementById('ollamaModelInput').value.trim() || 'llama3.2';
  localStorage.setItem('ollama_model', ollamaModel);

  customPrompt = document.getElementById('customPromptInput').value.trim();
  localStorage.setItem('gemini_custom_prompt', customPrompt);
  saveProgressToCloud();

  document.getElementById('tutorApiNote').classList.add('hidden');
  showToast(`✅ Proveedor guardado: ${aiProvider.toUpperCase()}`);
}

async function callGeminiWithFallback(fullPrompt, options = {}) {
  const { maxTokens = 1500, temperature = 0.7, jsonMode = false } = options;
  const models = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
  let lastError = 'Error desconocido';

  for (const model of models) {
    const attempt = async (useJsonMime) => {
      const generationConfig = { temperature, maxOutputTokens: maxTokens };
      if (useJsonMime) generationConfig.responseMimeType = 'application/json';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: fullPrompt }] }],
            generationConfig
          })
        }
      );
      return await res.json();
    };

    let data = await attempt(jsonMode);
    if (data.error && jsonMode && /responseMimeType|mime|json/i.test(data.error.message || '')) {
      data = await attempt(false);
    }
    if (!data.error) {
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No pude generar respuesta.';
    }
    lastError = data.error.message;
  }
  throw new Error(lastError);
}

async function callAI(systemInstructions, userMessage, maxTokens = 1500, options = {}) {
  if ((aiProvider === 'gemini' && !apiKey) || (aiProvider === 'groq' && !groqKey)) {
    throw new Error(`Falta configurar tu API Key de ${aiProvider.toUpperCase()} en ⚙️.`);
  }

  const { temperature = 0.7, jsonMode = false } = options;

  if (aiProvider === 'gemini') {
    return await callGeminiWithFallback(`${systemInstructions}\n\n${userMessage}`, {
      maxTokens,
      temperature,
      jsonMode
    });
  } else if (aiProvider === 'groq') {
    const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { 'Authorization': `Bearer ${groqKey}` }
    });
    const modelsData = await modelsRes.json();
    if (modelsData.error) throw new Error(modelsData.error.message);

    const available = (modelsData.data || [])
      .map(m => m.id)
      .filter(id => !/whisper|tts|guard|safeguard|prompt-guard/i.test(id));

    const preferred = [
      'llama-3.3-70b-versatile',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'openai/gpt-oss-120b',
      'llama-3.1-8b-instant',
      'qwen/qwen3-32b'
    ];
    const chosenModel = preferred.find(p => available.includes(p)) || available[0];
    if (!chosenModel) throw new Error('No hay modelos de chat disponibles en tu cuenta de Groq.');

    const attemptGroq = async (useJsonFormat) => {
      const payload = {
        model: chosenModel,
        messages: [
          { role: 'system', content: systemInstructions },
          { role: 'user', content: userMessage }
        ],
        temperature,
        max_tokens: maxTokens
      };
      if (useJsonFormat) payload.response_format = { type: 'json_object' };
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${groqKey}`
        },
        body: JSON.stringify(payload)
      });
      return await res.json();
    };

    let data = await attemptGroq(jsonMode);
    if (data.error && jsonMode && /response_format|json/i.test(data.error.message || '')) {
      data = await attemptGroq(false);
    }
    if (data.error) throw new Error(data.error.message);
    return data?.choices?.[0]?.message?.content || '';
  } else if (aiProvider === 'ollama') {
    const body = {
      model: ollamaModel,
      stream: false,
      options: { temperature },
      messages: [
        { role: 'system', content: systemInstructions },
        { role: 'user', content: userMessage }
      ]
    };
    if (jsonMode) body.format = 'json';
    const res = await fetch('http://localhost:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data?.message?.content || '';
  }
  throw new Error('Proveedor de IA no válido.');
}

function getLiveContext(includeSolutions = false) {
  if (document.getElementById('viewExercise').classList.contains('hidden')) {
    if (!document.getElementById('viewCategory').classList.contains('hidden')) {
      const cat = EXERCISES[currentCatIdx];
      return `El estudiante está viendo los temas de la categoría "${cat?.category}".`;
    }
    return 'El estudiante está en la pantalla principal viendo las 12 categorías de gramática.';
  }

  const cat = EXERCISES[currentCatIdx];
  const topic = cat?.topics?.[currentTopicIdx];
  const sheet = getActiveSheet();
  if (!sheet) return '';

  const lines = sheet.questions.map((q, i) => {
    const userAnswers = [];
    const blanks = q.blanks || (q.sentence.match(/___/g) || []).length;
    for (let bi = 0; bi < blanks; bi++) {
      const el = document.getElementById(`blank-${i}-${bi}`);
      if (!el) continue;
      if (el.tagName === 'SELECT') {
        userAnswers.push(el.selectedIndex > 0 ? el.options[el.selectedIndex].text.trim() : '(vacío)');
      } else {
        userAnswers.push(el.value.trim() || '(vacío)');
      }
    }
    const hintsTxt = q.hints?.length ? ` [Pistas: ${q.hints.join(' / ')}]` : '';
    const optsTxt = q.options?.length ? ` [Opciones: ${q.options.map(o => o.options.join('/')).join(' | ')}]` : '';
    const solTxt = includeSolutions && q.answers?.length ? ` [Clave esperada: ${q.answers.join(' / ')}]` : '';
    const row = document.getElementById(`q-card-${i}`);
    const status = row?.classList.contains('correct') ? ' [CORRECTA]'
                 : row?.classList.contains('wrong')   ? ' [INCORRECTA]' : '';
    return `${i + 1}. "${q.sentence}"${hintsTxt}${optsTxt}${solTxt} | Respuesta del alumno: [${userAnswers.join(', ')}]${status}`;
  });

  return `Categoría: ${cat.category} | Tema: ${topic.title} | Hoja actual: ${sheet.title}\nEjercicios actualmente en pantalla:\n${lines.join('\n')}`;
}

async function sendTutorMessage() {
  const input = document.getElementById('tutorInput');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';
  appendMessage(msg, 'user');

  if ((aiProvider === 'gemini' && !apiKey) || (aiProvider === 'groq' && !groqKey)) {
    document.getElementById('tutorApiNote').classList.remove('hidden');
    appendMessage(`Configura tu API Key de ${aiProvider.toUpperCase()} arriba (⚙️) para empezar.`, 'bot');
    return;
  }

  const context = getLiveContext();
  const systemInstructions = customPrompt ||
    'Eres el Profesor Klaus, un profesor de alemán amable, paciente y experto. Responde en español con ejemplos claros en alemán.';

  const loadingEl = appendMessage('Escribiendo...', 'bot');

  try {
    const reply = await callAI(
      systemInstructions,
      `CONTEXTO EN VIVO DE LA WEB:\n${context}\n\nPREGUNTA DEL ESTUDIANTE: ${msg}`,
      1500
    );
    loadingEl.remove();
    appendMessage(reply || 'No pude generar respuesta.', 'bot');
  } catch (e) {
    loadingEl.remove();
    appendMessage(`⚠️ Error (${aiProvider.toUpperCase()}): ${e.message}`, 'bot');
  }
}

async function reviewWithAI() {
  if ((aiProvider === 'gemini' && !apiKey) || (aiProvider === 'groq' && !groqKey)) {
    document.body.classList.add('tutor-open');
    document.getElementById('tutorApiNote').classList.remove('hidden');
    showToast('⚙️ Configura primero tu API Key en el panel de Profesor IA');
    return;
  }

  document.body.classList.add('tutor-open');
  const context = getLiveContext(true);
  appendMessage('🤖 Por favor, revisa mis respuestas de este ejercicio y dime si alguna respuesta marcada como incorrecta podría ser válida.', 'user');
  const loadingEl = appendMessage('Analizando tus respuestas...', 'bot');

  const sys = customPrompt ||
    'Eres el Profesor Klaus, un profesor de alemán muy preciso. Evalúa gramaticalmente las respuestas del estudiante en alemán sin confiar ciegamente en la clave si esta tuviera un error o hubiera otra forma igualmente correcta.';
  const prompt = `${context}

Revisa las respuestas del alumno ejercicio por ejercicio:
1. Si todas están bien, felicítalo brevemente.
2. Para cada ejercicio marcado como [INCORRECTA]:
   - Comprueba primero según la gramática alemana real si la respuesta del alumno es correcta o aceptable aunque difiera de la clave esperada; si lo es, indícalo claramente.
   - Si realmente es un error, explica de forma breve y clara en español por qué es incorrecta y cuál es la regla.`;

  try {
    const reply = await callAI(sys, prompt, 2000, { temperature: 0.3 });
    loadingEl.remove();
    appendMessage(reply || 'No pude completar la revisión.', 'bot');
  } catch (e) {
    loadingEl.remove();
    appendMessage(`⚠️ Error (${aiProvider.toUpperCase()}): ${e.message}`, 'bot');
  }
}

function cleanAIRawText(raw) {
  return String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```(?:json)?\s*/gi, '')
    .replace(/```/g, '')
    .trim();
}

function extractBalancedJsonSlice(text) {
  const firstObj = text.indexOf('{');
  const firstArr = text.indexOf('[');
  let start = -1;
  if (firstObj === -1) start = firstArr;
  else if (firstArr === -1) start = firstObj;
  else start = Math.min(firstObj, firstArr);
  if (start === -1) return null;

  const stack = [];
  let inStr = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '{' || ch === '[') {
      stack.push(ch === '{' ? '}' : ']');
    } else if (ch === '}' || ch === ']') {
      const expected = stack.pop();
      if (ch !== expected) return null;
      if (stack.length === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function salvageTruncatedQuestions(text) {
  const arrStart = text.indexOf('[');
  if (arrStart === -1) return [];
  const items = [];
  let inStr = false;
  let escaped = false;
  let depth = 0;
  let objStart = -1;

  for (let i = arrStart + 1; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      if (depth > 0) depth--;
      if (depth === 0 && objStart !== -1) {
        const chunk = text.slice(objStart, i + 1).replace(/,\s*([}\]])/g, '$1');
        try {
          items.push(JSON.parse(chunk));
        } catch (_) { /* skip malformed partial item */ }
        objStart = -1;
      }
    }
  }
  return items;
}

function unwrapQuestionsPayload(parsed) {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    for (const key of ['questions', 'exercises', 'items', 'ejercicios']) {
      if (Array.isArray(parsed[key])) return parsed[key];
    }
    const firstArr = Object.values(parsed).find(v => Array.isArray(v));
    if (firstArr) return firstArr;
  }
  return null;
}

function extractExercisesFromAI(raw) {
  const cleaned = cleanAIRawText(raw);
  if (!cleaned) throw new Error('La IA devolvió una respuesta vacía.');

  const tryParse = (txt) => {
    try {
      return JSON.parse(txt);
    } catch (_) {
      return JSON.parse(txt.replace(/,\s*([}\]])/g, '$1'));
    }
  };

  let lastParseErr = null;
  try {
    const direct = unwrapQuestionsPayload(tryParse(cleaned));
    if (direct && direct.length > 0) return direct;
  } catch (e) {
    lastParseErr = e;
  }

  const balanced = extractBalancedJsonSlice(cleaned);
  if (balanced) {
    try {
      const extracted = unwrapQuestionsPayload(tryParse(balanced));
      if (extracted && extracted.length > 0) return extracted;
    } catch (e) {
      lastParseErr = e;
    }
  }

  const salvaged = salvageTruncatedQuestions(cleaned);
  if (salvaged.length >= 3) return salvaged;

  throw new Error(lastParseErr ? lastParseErr.message : 'La IA no devolvió un JSON válido.');
}

function resolveGenerationMode(specialSheet, cat, topic, baseSheet) {
  const inspectQuestions = (qs) => {
    let hasMC = false;
    let hasFill = false;
    (qs || []).forEach(q => {
      if (q.type === 'multiple-choice') hasMC = true;
      else if (q.type === 'fill-in') hasFill = true;
    });
    return { hasMC, hasFill };
  };

  // Use the actual sheet's question types first (so mixed tests like Test Global Adverbs stay mixed)
  const { hasMC, hasFill } = inspectQuestions(baseSheet?.questions);
  if (hasMC && hasFill) return 'mixed';
  if (hasMC && !hasFill) return 'mc-only';
  if (hasFill && !hasMC) return 'fill-in';

  if (specialSheet?.kind === 'review') {
    const srcCat = EXERCISES[specialSheet.catIdx];
    const lvKey = specialSheet.levelKey;
    const topics = (srcCat?.topics || []).filter(t => lvKey === 'global' || t.level === lvKey);
    const pool = topics.length ? topics : (srcCat?.topics || []);
    const allQs = pool.flatMap(t => (t.sheets || []).flatMap(s => s.questions || []));
    const src = inspectQuestions(allQs);
    if (src.hasMC && src.hasFill) return 'mixed';
    if (!src.hasFill) return 'mc-only';
    return 'fill-in';
  }

  if (specialSheet?.kind === 'exam') return 'mixed';
  return topic?.sheets?.[0]?.questions?.[0]?.type === 'multiple-choice' ? 'mc-only' : 'fill-in';
}

function normalizeAndValidateQuestion(q, mode) {
  if (!q || typeof q.sentence !== 'string') return null;

  let sentence = q.sentence
    .replace(/_{2,}/g, '___')
    .replace(/\s+/g, ' ')
    .trim();

  const blanks = (sentence.match(/___/g) || []).length;
  if (blanks === 0) return null;

  const rawAnswers = Array.isArray(q.answers) ? q.answers : [];
  if (rawAnswers.length !== blanks) return null;
  const answers = rawAnswers.map(a => String(a ?? '').trim());
  if (answers.some(a => !a)) return null;

  // Reject exercises where the answer leaked right next to "___" (e.g. "Die ___ schlaue Katze")
  const parts = sentence.split('___');
  const stripPunct = s => s.replace(/^[.,!?;:()\[\]"'«»„“\-–—]+|[.,!?;:()\[\]"'«»„“\-–—]+$/g, '');
  const FUNCTION_WORDS = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'sie', 'es', 'ihr', 'wir']);
  for (let i = 0; i < blanks; i++) {
    const beforePart = parts[i].trim();
    const afterPart = parts[i + 1].trim();
    const beforeWord = stripPunct(beforePart.split(/\s+/).pop() || '');
    const afterWord = stripPunct(afterPart.split(/\s+/).shift() || '');
    const ansTokens = answers[i].split(/\s+/).map(t => normalizeGerman(stripPunct(t))).filter(Boolean);
    const firstAns = ansTokens[0] || '';
    const lastAns = ansTokens[ansTokens.length - 1] || '';

    if (afterWord && firstAns && normalizeGerman(afterWord) === firstAns) {
      const hasClausePunctBefore = /[,;]\s*$/.test(beforePart);
      if (!(FUNCTION_WORDS.has(firstAns) && hasClausePunctBefore)) return null;
    }
    if (beforeWord && lastAns && normalizeGerman(beforeWord) === lastAns) {
      const hasClausePunctBefore = /[,;.:!?]\s*$/.test(beforePart);
      if (!hasClausePunctBefore) return null;
    }
  }

  const hasValidOptions = Array.isArray(q.options) && q.options.length === blanks;
  const wantsMC = mode === 'mc-only' || (mode === 'mixed' && (q.type === 'multiple-choice' || hasValidOptions));

  if (wantsMC) {
    if (!hasValidOptions) return null;
    // Multiple-choice questions must NEVER show parenthetical hints after blanks
    sentence = sentence.replace(/___\s*\([^)]*\)/g, '___').replace(/\s+/g, ' ').trim();
    if ((sentence.match(/___/g) || []).length !== blanks) return null;

    const normOpts = [];
    for (let i = 0; i < blanks; i++) {
      const entry = q.options[i];
      const list = Array.isArray(entry) ? entry
                 : (entry && Array.isArray(entry.options)) ? entry.options
                 : null;
      if (!list) return null;

      const seen = new Set();
      const deduped = [];
      for (const opt of list) {
        const cleanOpt = String(opt ?? '').trim();
        const key = normalizeGerman(cleanOpt);
        if (cleanOpt && !seen.has(key)) {
          seen.add(key);
          deduped.push(cleanOpt);
        }
      }
      if (deduped.length < 2) return null;

      const ansKey = normalizeGerman(answers[i]);
      const matchedOpt = deduped.find(o => normalizeGerman(o) === ansKey);
      if (!matchedOpt) return null;
      answers[i] = matchedOpt;
      normOpts.push({ options: deduped });
    }
    return {
      type: 'multiple-choice',
      sentence,
      hints: [],
      options: normOpts,
      answers,
      alternatives: [],
      blanks
    };
  }

  if (mode === 'mc-only') return null;

  const hints = Array.isArray(q.hints) ? q.hints.map(h => String(h ?? '').trim()).filter(Boolean) : [];
  const hasInlineHint = /\([^)]+\)/.test(sentence);
  const isNumberOrPlural = /Schreib die Zahl|Plural/i.test(sentence);
  // Require a hint or explicit conversion so fill-in questions never force blind guessing
  if (hints.length === 0 && !hasInlineHint && !isNumberOrPlural) return null;

  const alternatives = Array.isArray(q.alternatives) && q.alternatives.length === blanks
    ? q.alternatives.map(arr => Array.isArray(arr) ? arr.map(x => String(x ?? '').trim()).filter(Boolean) : [])
    : [];

  return {
    type: 'fill-in',
    sentence,
    hints,
    options: [],
    answers,
    alternatives,
    blanks
  };
}

async function generateNewExercises() {
  const btn = document.getElementById('btnGenerateNew');
  if ((aiProvider === 'gemini' && !apiKey) || (aiProvider === 'groq' && !groqKey)) {
    document.body.classList.add('tutor-open');
    document.getElementById('tutorApiNote').classList.remove('hidden');
    showToast('⚙️ Configura primero tu API Key en el panel de Profesor IA');
    return;
  }

  const specialSheet = activeSpecialSheet;
  const cat = specialSheet?.kind === 'exam'
    ? null
    : EXERCISES[specialSheet ? specialSheet.catIdx : currentCatIdx];
  const topic = specialSheet ? null : cat?.topics?.[currentTopicIdx];
  const baseSheet = specialSheet
    ? specialSheet.sheet
    : topic?.sheets?.[currentSheetIdx];

  if (!baseSheet || !Array.isArray(baseSheet.questions) || baseSheet.questions.length === 0) {
    showToast('⚠️ No se encontró la hoja base para generar ejercicios.');
    return;
  }

  const mode = resolveGenerationMode(specialSheet, cat, topic, baseSheet);
  const categoryLabel = specialSheet?.kind === 'exam'
    ? 'Examen global de nivel'
    : (cat?.category || 'Alemán');
  const topicLabel = specialSheet ? baseSheet.title : (topic?.title || baseSheet.title);

  const byLongest = (arr) => [...arr].sort((a, b) => (b.sentence || '').length - (a.sentence || '').length);
  const levelLabel = specialSheet?.levelKey || topic?.level || '';

  let samplePool;
  if (mode === 'mc-only') {
    samplePool = byLongest(baseSheet.questions.filter(q => q.type === 'multiple-choice')).slice(0, 3);
  } else if (mode === 'mixed') {
    const mcSamples = byLongest(baseSheet.questions.filter(q => q.type === 'multiple-choice')).slice(0, 2);
    const fillSamples = byLongest(baseSheet.questions.filter(q => q.type === 'fill-in')).slice(0, 2);
    samplePool = [...mcSamples, ...fillSamples];
  } else {
    samplePool = byLongest(baseSheet.questions).slice(0, 3);
  }
  const sampleQs = (samplePool.length ? samplePool : byLongest(baseSheet.questions).slice(0, 3)).map(q => ({
    type: q.type,
    sentence: q.sentence,
    hints: q.hints?.length ? q.hints : undefined,
    options: q.options?.length ? q.options.map(o => ({ options: o.options })) : undefined,
    answers: q.answers
  }));

  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = '⏳ Generando...';

  const mcSchema = `tipo "multiple-choice" con:
  - "num": 1..12
  - "type": "multiple-choice"
  - "sentence": frase en alemán donde "___" REEMPLAZA a la palabra faltante SIN NINGUNA pista entre paréntesis (ej: "Die ___ Katze schläft.")
  - "options": array con un objeto {"options": ["op1","op2","op3","op4"]} por cada "___" (solo UNA opción debe ser gramaticalmente correcta en esa frase)
  - "answers": array con la opción exacta correcta por cada "___" (idéntica a una de las de "options")`;

  const fillSchema = `tipo "fill-in" con:
  - "num": 1..12
  - "type": "fill-in"
  - "sentence": frase en alemán donde "___" REEMPLAZA a la palabra faltante. Si la respuesta no es una conjugación/declinación obvia de "hints", añade la traducción al español entre paréntesis justo después del hueco (ej: "Ich war ___ (ayer) im Kino.")
  - "hints": array con la(s) palabra(s) base entre paréntesis (ej: ["kommen", "sein"]) o [] si ya pusiste la traducción entre paréntesis en "sentence"
  - "answers": array con la respuesta exacta conjugada/declinada por cada "___"
  - "alternatives": array de arrays con otras respuestas igualmente válidas por hueco si existieran (o [] si solo hay una)`;

  const schemaDesc = mode === 'mc-only'
    ? `TODOS los objetos dentro de "questions" deben ser ${mcSchema}`
    : mode === 'fill-in'
      ? `TODOS los objetos dentro de "questions" deben ser ${fillSchema}`
      : `OBLIGATORIO: Genera una MEZCLA equilibrada de ambos tipos (aproximadamente 4-5 de tipo "multiple-choice" y 7-8 de tipo "fill-in", NUNCA todos del mismo tipo).\n\nFormato para ${mcSchema}\n\nFormato para ${fillSchema}`;

  const prompt = `Genera 12 ejercicios NUEVOS y variados en alemán para practicar:
Categoría: ${categoryLabel}
Tema: ${topicLabel}${levelLabel ? `\nNivel CEFR: ${levelLabel}` : ''}
Nivel, longitud y complejidad idéntica a estos ejemplos reales (evita frases demasiado cortas o triviales):
${JSON.stringify(sampleQs, null, 2)}

${schemaDesc}

REGLAS ESTRICTAS DE CALIDAD:
1. "___" SUSTITUYE a la palabra que el alumno debe responder. NUNCA dejes la respuesta escrita al lado de "___" (PROHIBIDO: "Die ___ schlaue Katze"; CORRECTO: "Die ___ Katze").
2. La cantidad de "___" en "sentence" debe coincidir exactamente con la longitud de "answers"${mode === 'mc-only' ? ' y de "options"' : ''}.
3. En ejercicios "multiple-choice", NUNCA pongas pistas ni traducciones entre paréntesis tras "___" (PROHIBIDO: "___ (ayer)" o "___ (heute/jetzt)"). Las pistas entre paréntesis son EXCLUSIVAS de "fill-in".
4. En ejercicios "fill-in", NUNCA dejes un hueco sin pista: siempre incluye "hints" (verbo/adjetivo base) o la traducción al español entre paréntesis tras "___" para que solo haya una respuesta esperada.
5. Revisa la concordancia gramatical alemana (género, caso, número, tiempo verbal y orden de palabras) antes de responder.
6. No uses comillas dobles sin escapar dentro de las frases en alemán.
7. Devuelve ÚNICAMENTE un objeto JSON válido con la forma {"questions": [ ... ]} (sin markdown ni texto adicional).`;

  const sysPrompt = 'Eres un generador experto y riguroso de ejercicios de gramática alemana. Respondes exclusivamente con JSON válido.';

  try {
    let validQuestions = [];
    let lastErr = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const extraNote = attempt === 1
          ? `\n\nATENCIÓN: En el intento anterior faltaron ejercicios válidos${mode === 'mixed' ? ' o no mezclaste ambos tipos ("multiple-choice" y "fill-in")' : ''}. Asegúrate de que "___" reemplace la palabra, que los "multiple-choice" NO lleven paréntesis de pista y que los "fill-in" SÍ lleven pista.`
          : '';
        const raw = await callAI(sysPrompt, prompt + extraNote, 4096, { temperature: 0.65, jsonMode: true });
        const candidates = extractExercisesFromAI(raw);
        validQuestions = candidates
          .map(q => normalizeAndValidateQuestion(q, mode))
          .filter(Boolean);
        const hasBothInMixed = mode !== 'mixed' || (
          validQuestions.some(q => q.type === 'multiple-choice') &&
          validQuestions.some(q => q.type === 'fill-in')
        );
        if (validQuestions.length >= 6 && hasBothInMixed) break;
      } catch (e) {
        lastErr = e;
      }
    }

    if (validQuestions.length === 0) {
      throw lastErr || new Error('Ninguno de los ejercicios generados pasó la validación.');
    }

    const finalQuestions = validQuestions.slice(0, 10).map((q, idx) => ({
      num: idx + 1,
      ...q
    }));

    generatedSheet = {
      title: `${baseSheet.title} (✨ Práctica extra IA)`,
      questions: finalQuestions
    };

    document.getElementById('exSheetTitle').textContent = generatedSheet.title;
    document.getElementById('resultPanel').classList.add('hidden');
    renderQuestions(generatedSheet);
    showToast(`✨ ¡${finalQuestions.length} nuevos ejercicios generados!`);
  } catch (e) {
    showToast(`⚠️ Error al generar: ${e.message}`, 4500);
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
}

function renderMarkdown(text) {
  if (window.marked && typeof window.marked.parse === 'function') {
    return window.marked.parse(text, { breaks: true, gfm: true });
  }
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>');
}

function appendMessage(text, role) {
  const container = document.getElementById('tutorMessages');
  const div = document.createElement('div');
  div.className = `message message-${role}`;
  if (role === 'bot') {
    div.innerHTML = `<div class="message-bubble markdown-body">${renderMarkdown(text)}</div>`;
  } else {
    const safe = text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    div.innerHTML = `<div class="message-bubble">${safe.replace(/\n/g, '<br>')}</div>`;
  }
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function showToast(msg, duration = 3000) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), duration);
}
