/* ============================================================
   SUPABASE INIT
   ============================================================ */
const SUPABASE_URL = 'https://fvjggbojwwxjxkqbxdra.supabase.co';       // ← Replace with your Supabase project URL
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ2amdnYm9qd3d4anhrcWJ4ZHJhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NzczMTQsImV4cCI6MjA5NDI1MzMxNH0.TaXP3c-HECLXcR7tvfgyNHS4fengR1ZvIl0LvWQ1-24';                          // ← Replace with your Supabase anon key
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

/* ============================================================
   STATE
   ============================================================ */
let currentUser   = null;
let timerSecs     = 1800;   // default 30 min
let timerTotal    = 1800;
let timerRunning  = false;
let timerInterval = null;

// Time-picker values (12-hour, 1-12)
const TP = { sh:8, sm:0, ss:0, eh:9, em:0, es:0 };

let schedDate  = todayStr();   // date used in the create-task form
let tasksDate  = todayStr();   // date used for the task list view
let progDate   = todayStr();   // progress page date

const TIMER_C  = 2 * Math.PI * 120;   // circumference r=120 → 753.98
const RING_C   = 2 * Math.PI * 32;    // circumference r=32  → 201.06
const MAX_MINS = 120;                  // max timer minutes via drag

const QUOTES = [
  { t:"The secret of getting ahead is getting started.",             a:"Mark Twain" },
  { t:"It always seems impossible until it's done.",                 a:"Nelson Mandela" },
  { t:"Don't watch the clock; do what it does. Keep going.",         a:"Sam Levenson" },
  { t:"The future depends on what you do today.",                    a:"Mahatma Gandhi" },
  { t:"Believe you can and you're halfway there.",                   a:"Theodore Roosevelt" },
  { t:"Success is the sum of small efforts repeated day in and out.",a:"Robert Collier" },
  { t:"A year from now you may wish you had started today.",         a:"Karen Lamb" },
];

/* ============================================================
   UTILITIES
   ============================================================ */
function pad(n) { return String(n).padStart(2,'0'); }

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}

function fmtDisplay(dateStr) {
  if (!dateStr) return '';
  const [y,m,d] = dateStr.split('-');
  return `${d} - ${m} - ${y}`;
}

function to24(h, ampm) {
  if (ampm === 'AM') return h === 12 ? 0 : h;
  return h === 12 ? 12 : h + 12;
}

function from24(h24) {
  if (h24 === 0)  return { h:12, ampm:'AM' };
  if (h24 < 12)   return { h:h24, ampm:'AM' };
  if (h24 === 12) return { h:12,  ampm:'PM' };
  return { h: h24 - 12, ampm:'PM' };
}

function fmtTime(timeStr) {
  if (!timeStr) return '';
  const parts = timeStr.split(':');
  const h24   = parseInt(parts[0]);
  const m     = parts[1] || '00';
  const s     = (parts[2] || '00').split('.')[0];
  const {h, ampm} = from24(h24);
  return `${pad(h)}:${m}:${s} ${ampm}`;
}

function showToast(msg, type='info') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className   = `toast show ${type}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.className = 'toast'; }, 3200);
}

function showLoad()  { document.getElementById('loading').classList.remove('hidden'); }
function hideLoad()  { document.getElementById('loading').classList.add('hidden'); }

/* ============================================================
   AUTH
   ============================================================ */
async function handleLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pass  = document.getElementById('login-password').value;
  if (!email || !pass) { showToast('Please fill in all fields','error'); return; }
  showLoad();
  const { error } = await db.auth.signInWithPassword({ email, password: pass });
  hideLoad();
  if (error) { showToast(error.message,'error'); return; }
}

async function handleSignup() {
  const email   = document.getElementById('signup-email').value.trim();
  const pass    = document.getElementById('signup-password').value;
  const confirm = document.getElementById('signup-confirm').value;
  if (!email || !pass || !confirm) { showToast('Please fill in all fields','error'); return; }
  if (pass !== confirm)            { showToast('Passwords do not match','error'); return; }
  if (pass.length < 6)             { showToast('Password must be at least 6 characters','error'); return; }
  showLoad();
  const { data, error } = await db.auth.signUp({ email, password: pass });
  hideLoad();
  if (error) { showToast(error.message,'error'); return; }
  if (data.user?.identities?.length === 0) { showToast('Email already registered. Please login.','error'); return; }
  showToast('Account created! You can now log in.','success');
  switchTab('login');
}

async function handleLogout() {
  await db.auth.signOut();
  currentUser = null;
  stopTimer();
  document.getElementById('app').classList.add('hidden');
  document.getElementById('page-auth').classList.remove('hidden');
  switchTab('login');
  showToast('Logged out','info');
}

async function handleForgotPassword() {
  const email = document.getElementById('forgot-email').value.trim();
  if (!email) { showToast('Please enter your email','error'); return; }
  showLoad();
  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin
  });
  hideLoad();
  if (error) { showToast(error.message,'error'); return; }
  showToast('Reset link sent! Check your email.','success');
  switchTab('login');
}

function togglePass(id, btn) {
  const inp = document.getElementById(id);
  inp.type  = inp.type === 'password' ? 'text' : 'password';
}

function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
  if (tab === 'login') {
    document.querySelector('[data-tab="login"]').classList.add('active');
    document.getElementById('login-form').classList.add('active');
  } else if (tab === 'signup') {
    document.querySelector('[data-tab="signup"]').classList.add('active');
    document.getElementById('signup-form').classList.add('active');
  } else if (tab === 'forgot') {
    document.getElementById('forgot-form').classList.add('active');
  }
}

/* ============================================================
   NAVIGATION
   ============================================================ */
function showPage(page) {
  document.querySelectorAll('.app-page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`page-${page}`).classList.add('active');
  const btn = document.querySelector(`.nav-btn[data-page="${page}"]`);
  if (btn) btn.classList.add('active');
  if (page === 'schedule') loadTasks();
  if (page === 'progress') loadProgress();
  if (page === 'profile')  loadProfile();
}

/* ============================================================
   TIMER
   ============================================================ */
function initTimer() {
  timerSecs = timerTotal = 1800;
  timerRunning = false;
  renderTimer(1);

  const svg   = document.getElementById('timer-svg');
  const knob  = document.getElementById('timer-knob');
  let dragging = false;

  function svgCoords(e) {
    const rect = svg.getBoundingClientRect();
    const cx   = e.touches ? e.touches[0].clientX : e.clientX;
    const cy   = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((cx - rect.left) / rect.width)  * 300 - 150,
      y: ((cy - rect.top)  / rect.height) * 300 - 150,
    };
  }

  function applyDrag(e) {
    if (!dragging || timerRunning) return;
    e.preventDefault();
    const { x, y } = svgCoords(e);
    let angle = Math.atan2(y, x) + Math.PI / 2;  // 0 = top, clockwise
    if (angle < 0)          angle += 2 * Math.PI;
    if (angle > 2 * Math.PI) angle -= 2 * Math.PI;
    const mins    = Math.max(1, Math.round((angle / (2 * Math.PI)) * MAX_MINS));
    timerSecs = timerTotal = mins * 60;
    renderTimer(1);
  }

  knob.addEventListener('mousedown',  e => { dragging = true; e.preventDefault(); }, { passive:false });
  knob.addEventListener('touchstart', e => { dragging = true; e.preventDefault(); }, { passive:false });
  document.addEventListener('mousemove',  applyDrag);
  document.addEventListener('touchmove',  applyDrag, { passive:false });
  document.addEventListener('mouseup',  () => { dragging = false; });
  document.addEventListener('touchend', () => { dragging = false; });
}

function renderTimer(ratio) {
  // Arc
  const offset = TIMER_C * (1 - ratio);
  document.getElementById('timer-arc').style.strokeDashoffset = offset;

  // Knob — sits at the END of the arc (clockwise from top)
  const angle = -Math.PI / 2 + ratio * 2 * Math.PI;
  const kx = 150 + 120 * Math.cos(angle);
  const ky = 150 + 120 * Math.sin(angle);
  document.getElementById('timer-knob').setAttribute('cx', kx);
  document.getElementById('timer-knob').setAttribute('cy', ky);

  // Display
  const m = Math.floor(timerSecs / 60);
  const s = timerSecs % 60;
  document.getElementById('timer-display').textContent = `${pad(m)}:${pad(s)}`;
}

function toggleTimer() {
  timerRunning ? pauseTimer() : startTimer();
}

function startTimer() {
  if (timerSecs <= 0) { resetTimer(); return; }
  timerRunning = true;
  document.getElementById('timer-play-btn').classList.add('running');
  document.getElementById('play-icon').innerHTML = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';
  timerInterval = setInterval(() => {
    timerSecs--;
    renderTimer(timerSecs / timerTotal);
    if (timerSecs <= 0) {
      clearInterval(timerInterval);
      timerRunning = false;
      document.getElementById('timer-play-btn').classList.remove('running');
      document.getElementById('play-icon').innerHTML = '<path d="M8 5v14l11-7z"/>';
      showToast('⏰ Time\'s up!','success');
    }
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerInterval);
  timerRunning = false;
  document.getElementById('timer-play-btn').classList.remove('running');
  document.getElementById('play-icon').innerHTML = '<path d="M8 5v14l11-7z"/>';
}

function stopTimer() {
  clearInterval(timerInterval);
  timerRunning = false;
}

function resetTimer() {
  clearInterval(timerInterval);
  timerRunning = false;
  timerSecs = timerTotal;
  document.getElementById('timer-play-btn').classList.remove('running');
  document.getElementById('play-icon').innerHTML = '<path d="M8 5v14l11-7z"/>';
  renderTimer(1);
}

function adjustTimer(mins) {
  if (timerRunning) { showToast('Pause first to adjust','error'); return; }
  timerSecs  = Math.max(60, timerSecs + mins * 60);
  timerTotal = timerSecs;
  renderTimer(1);
}

/* ============================================================
   SCHEDULE — TIME PICKERS
   ============================================================ */
function adjTime(field, dir) {
  const isHour = field.endsWith('h');
  const isSec  = field.endsWith('s');
  let val = TP[field];
  if (isHour) {
    val = ((val - 1 + dir + 12) % 12) + 1;   // 1-12
  } else {
    val = (val + dir + 60) % 60;              // 0-59
  }
  TP[field] = val;
  document.getElementById(field).textContent = pad(val);
}

function toggleAmPm(id) {
  const btn = document.getElementById(id);
  btn.textContent = btn.textContent === 'AM' ? 'PM' : 'AM';
}

function getTimeStr(prefix) {
  const hKey  = prefix === 's' ? 'sh' : 'eh';
  const mKey  = prefix === 's' ? 'sm' : 'em';
  const sKey  = prefix === 's' ? 'ss' : 'es';
  const amKey = prefix === 's' ? 's-ampm' : 'e-ampm';
  const ampm  = document.getElementById(amKey).textContent;
  const h24   = to24(TP[hKey], ampm);
  return `${pad(h24)}:${pad(TP[mKey])}:${pad(TP[sKey])}`;
}

function setToday() {
  schedDate = todayStr();
  document.getElementById('sched-date').value         = schedDate;
  document.getElementById('sched-date-display').textContent = fmtDisplay(schedDate);
}

function onSchedDateChange() {
  schedDate = document.getElementById('sched-date').value;
  document.getElementById('sched-date-display').textContent = fmtDisplay(schedDate);
}

function onTasksDateChange() {
  tasksDate = document.getElementById('tasks-date-inp').value;
  document.getElementById('tasks-date-lbl').textContent = fmtDisplay(tasksDate);
  loadTasks();
}

/* ============================================================
   SCHEDULE — TASK CRUD
   ============================================================ */
async function loadTasks() {
  if (!currentUser) return;
  document.getElementById('tasks-date-inp').value         = tasksDate;
  document.getElementById('tasks-date-lbl').textContent   = fmtDisplay(tasksDate);

  const { data, error } = await db
    .from('tasks')
    .select('*')
    .eq('user_id', currentUser.id)
    .eq('task_date', tasksDate)
    .order('start_time', { ascending:true });

  if (error) { showToast('Error loading tasks','error'); return; }
  renderTasks(data || []);
}

function renderTasks(tasks) {
  const el    = document.getElementById('tasks-list');
  const isPast = tasksDate < todayStr();

  if (!tasks.length) {
    el.innerHTML = '<p class="empty-msg">No tasks for this day</p>';
    return;
  }

  el.innerHTML = tasks.map(t => {
    const done   = t.status === 'finished';
    const status = (isPast && t.status === 'remaining') ? 'backlog' : t.status;
    const color  = done ? '#00c853' : status === 'backlog' ? '#ff5252' : '#ffa726';

    return `<div class="task-item" id="ti-${t.id}">
      <div class="task-color-bar" style="background:${color}"></div>
      <button class="task-check ${done ? 'done' : ''}" onclick="toggleTask('${t.id}','${t.status}')">
        ${done ? '<svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>' : ''}
      </button>
      <div class="task-info">
        <p class="task-name ${done ? 'done' : ''}">${escHtml(t.task_name)}</p>
        <p class="task-time">
          <svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11">
            <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7z"/>
          </svg>
          ${fmtTime(t.start_time)} – ${fmtTime(t.end_time)}
        </p>
      </div>
      <button class="task-del" onclick="deleteTask('${t.id}')">
        <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
          <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
        </svg>
      </button>
    </div>`;
  }).join('');
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function addTask() {
  const name = document.getElementById('task-name').value.trim();
  if (!name)           { showToast('Please enter a task name','error'); return; }
  if (schedDate < todayStr()) { showToast('Cannot add tasks to past dates','error'); return; }

  const st = getTimeStr('s');
  const et = getTimeStr('e');
  if (st >= et) { showToast('End time must be after start time','error'); return; }

  showLoad();
  const { error } = await db.from('tasks').insert({
    user_id:   currentUser.id,
    task_name: name,
    start_time: st,
    end_time:   et,
    task_date:  schedDate,
    status:    'remaining',
  });
  hideLoad();

  if (error) { showToast('Error: ' + error.message,'error'); return; }
  document.getElementById('task-name').value = '';
  showToast('Task added!','success');
  if (tasksDate === schedDate) loadTasks();
}

async function toggleTask(id, currentStatus) {
  if (tasksDate < todayStr()) { showToast('Cannot modify past tasks','error'); return; }
  const next = currentStatus === 'finished' ? 'remaining' : 'finished';
  const { error } = await db.from('tasks').update({ status:next }).eq('id',id).eq('user_id',currentUser.id);
  if (error) { showToast('Update failed','error'); return; }
  loadTasks();
}

async function deleteTask(id) {
  if (tasksDate < todayStr()) { showToast('Cannot delete past tasks','error'); return; }
  if (!confirm('Delete this task?')) return;
  const { error } = await db.from('tasks').delete().eq('id',id).eq('user_id',currentUser.id);
  if (error) { showToast('Delete failed','error'); return; }
  showToast('Task deleted','info');
  loadTasks();
}

/* ============================================================
   PROGRESS
   ============================================================ */
function onProgDateChange() {
  progDate = document.getElementById('prog-date').value || todayStr();
  loadProgress();
}

async function loadProgress() {
  // Random quote
  const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  document.getElementById('quote-text').textContent   = q.t;
  document.getElementById('quote-author').textContent = '— ' + q.a;

  document.getElementById('prog-date').value = progDate;
  if (!currentUser) return;

  showLoad();
  const { data, error } = await db
    .from('tasks')
    .select('*')
    .eq('user_id', currentUser.id)
    .eq('task_date', progDate);
  hideLoad();

  if (error) { showToast('Error loading progress','error'); return; }

  const tasks  = data || [];
  const isPast = progDate < todayStr();
  let finished = 0, remaining = 0, backlog = 0;

  tasks.forEach(t => {
    if (t.status === 'finished')                              finished++;
    else if (t.status === 'backlog')                          backlog++;
    else if (t.status === 'remaining' && isPast)              backlog++;
    else if (t.status === 'remaining' && !isPast)             remaining++;
  });

  const total = finished + remaining + backlog || 1; // avoid /0

  const fp = Math.round((finished  / total) * 100);
  const rp = Math.round((remaining / total) * 100);
  const bp = Math.round((backlog   / total) * 100);

  document.getElementById('finished-count').textContent  = finished;
  document.getElementById('remaining-count').textContent = remaining;
  document.getElementById('backlog-count').textContent   = backlog;
  document.getElementById('finished-pct').textContent    = fp + '%';
  document.getElementById('remaining-pct').textContent   = rp + '%';
  document.getElementById('backlog-pct').textContent     = bp + '%';

  setRing('finished-ring',  fp);
  setRing('remaining-ring', rp);
  setRing('backlog-ring',   bp);
}

function setRing(id, pct) {
  const offset = RING_C * (1 - pct / 100);
  document.getElementById(id).style.strokeDashoffset = offset;
}

/* ============================================================
   PROFILE
   ============================================================ */
async function loadProfile() {
  if (!currentUser) return;
  document.getElementById('prof-email').value = currentUser.email || '';

  const { data, error } = await db
    .from('profiles')
    .select('*')
    .eq('id', currentUser.id)
    .maybeSingle();

  if (error) { showToast('Error loading profile','error'); return; }
  if (data) {
    document.getElementById('prof-name').value     = data.full_name     || '';
    document.getElementById('prof-phone').value    = data.mobile_number || '';
    document.getElementById('prof-category').value = data.category      || '';
    document.getElementById('prof-gender').value   = data.gender        || '';
  }
}

async function saveProfile() {
  if (!currentUser) return;
  const full_name      = document.getElementById('prof-name').value.trim();
  const mobile_number  = document.getElementById('prof-phone').value.trim();
  const category       = document.getElementById('prof-category').value;
  const gender         = document.getElementById('prof-gender').value;
  const newPass        = document.getElementById('prof-password').value;

  showLoad();

  const { error: pe } = await db.from('profiles').upsert({
    id: currentUser.id, full_name, mobile_number, category, gender,
    updated_at: new Date().toISOString(),
  });

  if (pe) { hideLoad(); showToast('Error: ' + pe.message,'error'); return; }

  if (newPass) {
    if (newPass.length < 6) { hideLoad(); showToast('Password must be 6+ chars','error'); return; }
    const { error: passErr } = await db.auth.updateUser({ password: newPass });
    if (passErr) { hideLoad(); showToast('Password error: ' + passErr.message,'error'); return; }
    document.getElementById('prof-password').value = '';
  }

  hideLoad();
  showToast('Profile saved!','success');
}

function previewAvatar(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = document.getElementById('avatar-img');
    img.src   = ev.target.result;
    img.classList.remove('hidden');
    document.getElementById('avatar-svg').classList.add('hidden');
  };
  reader.readAsDataURL(file);
}

/* ============================================================
   AUTO-BACKLOG  (run once on login)
   ============================================================ */
async function syncBacklog() {
  if (!currentUser) return;
  await db.from('tasks')
    .update({ status:'backlog' })
    .eq('user_id', currentUser.id)
    .eq('status', 'remaining')
    .lt('task_date', todayStr());
}

/* ============================================================
   BOOT
   ============================================================ */
document.addEventListener('DOMContentLoaded', async () => {

  // --- Set default dates ---
  schedDate = tasksDate = progDate = todayStr();
  document.getElementById('sched-date').value          = schedDate;
  document.getElementById('sched-date-display').textContent = fmtDisplay(schedDate);
  document.getElementById('tasks-date-inp').value      = tasksDate;
  document.getElementById('tasks-date-lbl').textContent = fmtDisplay(tasksDate);
  document.getElementById('prog-date').value           = progDate;

  // --- Time pickers init ---
  ['sh','sm','ss','eh','em','es'].forEach(k => {
    document.getElementById(k).textContent = pad(TP[k]);
  });

  // --- Auth state ---
  const { data: { session } } = await db.auth.getSession();
  if (session) await bootApp(session.user);

  db.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_IN'  && session) await bootApp(session.user);
    if (event === 'SIGNED_OUT')            exitApp();
  });
});

async function bootApp(user) {
  currentUser = user;
  await syncBacklog();
  document.getElementById('page-auth').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  initTimer();
  showPage('timer');
}

function exitApp() {
  currentUser = null;
  stopTimer();
  document.getElementById('app').classList.add('hidden');
  document.getElementById('page-auth').classList.remove('hidden');
}
