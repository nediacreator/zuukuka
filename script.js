/* ==========================================
   ZUUKUKA — SCRIPT (Production Edition)
   ========================================== */

let state = {
  username: localStorage.getItem('zuukuka_username') || '',
  theme: localStorage.getItem('zuukuka_theme') || 'dark',
  alarms: JSON.parse(localStorage.getItem('zuukuka_alarms')) || [],
  notifEnabled: localStorage.getItem('zuukuka_notif') === 'true',
  lastReminderDate: localStorage.getItem('zuukuka_last_reminder') || ''
};

let customAudioDataUrl = null;
let customAudioName = '';
let currentFrequency = 'once';
let selectedDays = [];
let activeRingingAlarm = null;
let lastTriggeredMinute = '';

// Audio Synthesizer & Player (Restored very first classic alarm sound)
let audioCtx = null;
let synthInterval = null;
let customAudioPlayer = new Audio();
customAudioPlayer.loop = true;

// Stopwatch State
let swRunning = false;
let swStartTime = 0;
let swElapsed = 0;
let swInterval = null;
let laps = [];

// DOM Elements
const setupModal = document.getElementById('setup-modal');
const initialUsernameInput = document.getElementById('initial-username');
const allowNotifBtn = document.getElementById('allow-notif-btn');
const saveSetupBtn = document.getElementById('save-setup-btn');

const ringingOverlay = document.getElementById('ringing-overlay');
const ringingTimeEl = document.getElementById('ringing-time');
const ringingLabelEl = document.getElementById('ringing-label');
const requiredNameHint = document.getElementById('required-name-hint');
const dismissInput = document.getElementById('dismiss-input');
const dismissError = document.getElementById('dismiss-error');
const dismissBtn = document.getElementById('dismiss-btn');

const liveClockEl = document.getElementById('live-clock');
const greetingTextEl = document.getElementById('greeting-text');

const pickHour = document.getElementById('pick-hour');
const pickMinute = document.getElementById('pick-minute');
const pickAmPm = document.getElementById('pick-ampm');
const alarmLabelInput = document.getElementById('alarm-label-input');
const freqChips = document.querySelectorAll('.freq-chip');
const daysSelectorRow = document.getElementById('days-selector-row');
const dayChips = document.querySelectorAll('.day-chip');

const soundSelect = document.getElementById('sound-select');
const previewSoundBtn = document.getElementById('preview-sound-btn');
const customAudioInput = document.getElementById('custom-audio-input');
const customAudioNameEl = document.getElementById('custom-audio-name');
const addAlarmBtn = document.getElementById('add-alarm-btn');
const alarmsListEl = document.getElementById('alarms-list');

const swDisplay = document.getElementById('stopwatch-display');
const swStartBtn = document.getElementById('sw-start-btn');
const swLapBtn = document.getElementById('sw-lap-btn');
const swResetBtn = document.getElementById('sw-reset-btn');
const lapsListEl = document.getElementById('laps-list');

const updateUsernameInput = document.getElementById('update-username-input');
const updateUsernameBtn = document.getElementById('update-username-btn');
const usernameFeedback = document.getElementById('username-feedback');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const settingsNotifBtn = document.getElementById('settings-notif-btn');
const notifStatusText = document.getElementById('notif-status-text');
const testAlarmBtn = document.getElementById('test-alarm-btn');

const navItems = document.querySelectorAll('.nav-item');
const tabPanels = document.querySelectorAll('.tab-panel');

function init() {
  applyTheme(state.theme);
  populateTimeWheels();
  renderAlarms();
  updateNotifUI();
  updateGreeting();

  if (!state.username) {
    setupModal.classList.remove('hidden');
  } else {
    updateUsernameInput.value = state.username;
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  updateClock();
  setInterval(updateClock, 1000);
}

function saveState() {
  localStorage.setItem('zuukuka_username', state.username);
  localStorage.setItem('zuukuka_theme', state.theme);
  localStorage.setItem('zuukuka_alarms', JSON.stringify(state.alarms));
  localStorage.setItem('zuukuka_notif', state.notifEnabled);
  localStorage.setItem('zuukuka_last_reminder', state.lastReminderDate);
}

function updateGreeting() {
  const hour = new Date().getHours();
  let greet = 'Hello';
  if (hour >= 4 && hour < 12) greet = 'Good morning';
  else if (hour >= 12 && hour < 17) greet = 'Good afternoon';
  else if (hour >= 17 && hour < 22) greet = 'Good evening';
  else greet = 'Hello night owl';

  const name = state.username ? `, ${state.username}` : '';
  greetingTextEl.textContent = `${greet}${name}`;
}

allowNotifBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) return;
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    state.notifEnabled = true;
    allowNotifBtn.textContent = 'Allowed ✓';
    allowNotifBtn.disabled = true;
    saveState();
    updateNotifUI();
  }
});

saveSetupBtn.addEventListener('click', () => {
  const name = initialUsernameInput.value.trim();
  if (!name) {
    alert('Please enter a username.');
    return;
  }
  state.username = name;
  updateUsernameInput.value = name;
  saveState();
  setupModal.classList.add('hidden');
  updateGreeting();
});

function updateNotifUI() {
  if (state.notifEnabled && Notification.permission === 'granted') {
    settingsNotifBtn.textContent = 'Enabled ✓';
    notifStatusText.textContent = 'Active: Alerts at 7:00 PM if no alarm set';
  } else {
    settingsNotifBtn.textContent = 'Enable';
    notifStatusText.textContent = 'Alerts you at 7:00 PM if no alarm is set';
  }
}

settingsNotifBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) return;
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    state.notifEnabled = !state.notifEnabled;
    saveState();
    updateNotifUI();
  }
});

function updateClock() {
  const now = new Date();
  let h24 = now.getHours();
  const m = now.getMinutes();
  const s = now.getSeconds();
  const dayOfWeek = now.getDay();

  const ampm = h24 >= 12 ? 'PM' : 'AM';
  let h12 = h24 % 12;
  h12 = h12 ? h12 : 12;

  const hStr = String(h12).padStart(2, '0');
  const mStr = String(m).padStart(2, '0');
  const sStr = String(s).padStart(2, '0');

  liveClockEl.textContent = `${hStr}:${mStr}:${sStr} ${ampm}`;
  updateGreeting();

  const currentMinuteKey = `${now.toDateString()}-${h24}:${m}`;

  const todayStr = now.toDateString();
  if (h24 === 19 && m === 0 && state.lastReminderDate !== todayStr) {
    const hasActive = state.alarms.some(a => a.enabled);
    if (!hasActive && state.notifEnabled && Notification.permission === 'granted') {
      new Notification('Zuukuka Reminder', {
        body: `Hey ${state.username || 'Student'}, it's 7:00 PM and you haven't set an alarm for tomorrow!`,
        icon: 'icon.png'
      });
    }
    state.lastReminderDate = todayStr;
    saveState();
  }

  if (lastTriggeredMinute !== currentMinuteKey && !activeRingingAlarm) {
    state.alarms.forEach(alarm => {
      if (!alarm.enabled) return;
      if (alarm.hour === hStr && alarm.minute === mStr && alarm.ampm === ampm) {
        let shouldRing = false;
        if (alarm.freq === 'once') shouldRing = true;
        if (alarm.freq === 'always') shouldRing = true;
        if (alarm.freq === 'custom' && alarm.days.includes(dayOfWeek)) shouldRing = true;

        if (shouldRing) {
          lastTriggeredMinute = currentMinuteKey;
          triggerAlarm(alarm);
          if (alarm.freq === 'once') {
            alarm.enabled = false;
            saveState();
            renderAlarms();
          }
        }
      }
    });
  }
}

// Restored Very First Classic Alarm Sound (from chat beginning)
function startAlarmSound(type, customUrl) {
  stopAlarmSound();
  if (type === 'custom' && customUrl) {
    customAudioPlayer.src = customUrl;
    customAudioPlayer.play().catch(() => playSynthBeat('default'));
    return;
  }
  playSynthBeat(type);
}

function playSynthBeat(type) {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const playTone = (freq, duration, wave = 'sine') => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  };

  if (type === 'gentle') {
    const notes = [523.25, 659.25, 783.99, 1046.50];
    let step = 0;
    synthInterval = setInterval(() => {
      playTone(notes[step % notes.length], 0.4, 'sine');
      step++;
    }, 450);
  } else if (type === 'pulse') {
    synthInterval = setInterval(() => {
      playTone(980, 0.12, 'sawtooth');
      setTimeout(() => playTone(980, 0.12, 'sawtooth'), 160);
    }, 500);
  } else {
    // Original first default audio beep loop
    synthInterval = setInterval(() => {
      playTone(880, 0.2, 'sine');
      setTimeout(() => playTone(1174.66, 0.2, 'sine'), 250);
    }, 600);
  }
}

function stopAlarmSound() {
  if (synthInterval) {
    clearInterval(synthInterval);
    synthInterval = null;
  }
  customAudioPlayer.pause();
  customAudioPlayer.currentTime = 0;
}

function populateTimeWheels() {
  for (let h = 1; h <= 12; h++) {
    pickHour.innerHTML += `<option value="${String(h).padStart(2, '0')}">${String(h).padStart(2, '0')}</option>`;
  }
  for (let m = 0; m < 60; m++) {
    pickMinute.innerHTML += `<option value="${String(m).padStart(2, '0')}">${String(m).padStart(2, '0')}</option>`;
  }
  pickHour.value = '06';
  pickMinute.value = '30';
}

freqChips.forEach(chip => {
  chip.addEventListener('click', () => {
    freqChips.forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    currentFrequency = chip.dataset.freq;
    if (currentFrequency === 'custom') {
      daysSelectorRow.classList.remove('hidden');
    } else {
      daysSelectorRow.classList.add('hidden');
    }
  });
});

dayChips.forEach(chip => {
  chip.addEventListener('click', () => {
    const day = Number(chip.dataset.day);
    chip.classList.toggle('active');
    if (selectedDays.includes(day)) {
      selectedDays = selectedDays.filter(d => d !== day);
    } else {
      selectedDays.push(day);
    }
  });
});

soundSelect.addEventListener('change', () => {
  if (soundSelect.value === 'custom') {
    customAudioInput.click();
  } else {
    customAudioNameEl.classList.add('hidden');
  }
});

customAudioInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  customAudioName = file.name;
  const reader = new FileReader();
  reader.onload = (ev) => {
    customAudioDataUrl = ev.target.result;
    customAudioNameEl.textContent = `Selected: ${customAudioName}`;
    customAudioNameEl.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
});

let isPreviewing = false;
previewSoundBtn.addEventListener('click', () => {
  if (isPreviewing) {
    stopAlarmSound();
    previewSoundBtn.textContent = '▶';
    isPreviewing = false;
  } else {
    startAlarmSound(soundSelect.value, customAudioDataUrl);
    previewSoundBtn.textContent = '⏹';
    isPreviewing = true;
  }
});

addAlarmBtn.addEventListener('click', () => {
  if (isPreviewing) {
    stopAlarmSound();
    previewSoundBtn.textContent = '▶';
    isPreviewing = false;
  }

  const newAlarm = {
    id: Date.now(),
    hour: pickHour.value,
    minute: pickMinute.value,
    ampm: pickAmPm.value,
    label: alarmLabelInput.value.trim() || 'Study Alarm',
    freq: currentFrequency,
    days: [...selectedDays],
    sound: soundSelect.value,
    customUrl: soundSelect.value === 'custom' ? customAudioDataUrl : null,
    enabled: true
  };

  state.alarms.push(newAlarm);
  saveState();
  renderAlarms();
  alarmLabelInput.value = '';
});

function getIntervalText(alarm) {
  const now = new Date();
  let targetH = parseInt(alarm.hour);
  if (alarm.ampm === 'PM' && targetH < 12) targetH += 12;
  if (alarm.ampm === 'AM' && targetH === 12) targetH = 0;
  const targetM = parseInt(alarm.minute);

  let targetDate = new Date();
  targetDate.setHours(targetH, targetM, 0, 0);

  if (targetDate <= now) {
    targetDate.setDate(targetDate.getDate() + 1);
  }

  const diffMs = targetDate - now;
  const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  return `Rings in ${diffHrs}h ${diffMins}m`;
}

function renderAlarms() {
  if (state.alarms.length === 0) {
    alarmsListEl.innerHTML = `<p class="empty-state">No alarms set yet.</p>`;
    return;
  }

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  alarmsListEl.innerHTML = '';

  state.alarms.forEach(alarm => {
    let freqText = 'Once';
    if (alarm.freq === 'always') freqText = 'Everyday';
    if (alarm.freq === 'custom') freqText = alarm.days.sort().map(d => dayNames[d]).join(', ') || 'Custom';

    const intervalText = alarm.enabled ? getIntervalText(alarm) : 'Alarm is off';

    const item = document.createElement('div');
    item.className = 'alarm-item';
    item.innerHTML = `
      <div class="alarm-info">
        <h4>${alarm.hour}:${alarm.minute} <span style="font-size:0.8rem">${alarm.ampm}</span></h4>
        <p>${alarm.label} • ${freqText}</p>
        <span class="alarm-interval-tag">${intervalText}</span>
      </div>
      <div class="alarm-actions">
        <label class="switch">
          <input type="checkbox" ${alarm.enabled ? 'checked' : ''} data-id="${alarm.id}" class="toggle-alarm" />
          <span class="slider"></span>
        </label>
        <button type="button" class="delete-alarm-btn" data-id="${alarm.id}">✕</button>
      </div>
    `;
    alarmsListEl.appendChild(item);
  });

  document.querySelectorAll('.toggle-alarm').forEach(toggle => {
    toggle.addEventListener('change', (e) => {
      const id = Number(e.target.dataset.id);
      const target = state.alarms.find(a => a.id === id);
      if (target) {
        target.enabled = e.target.checked;
        saveState();
        renderAlarms();
      }
    });
  });

  document.querySelectorAll('.delete-alarm-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = Number(e.target.dataset.id);
      state.alarms = state.alarms.filter(a => a.id !== id);
      saveState();
      renderAlarms();
    });
  });
}

function triggerAlarm(alarm) {
  activeRingingAlarm = alarm;
  ringingTimeEl.textContent = `${alarm.hour}:${alarm.minute} ${alarm.ampm}`;
  ringingLabelEl.textContent = alarm.label;
  requiredNameHint.textContent = `"${state.username}"`;
  dismissInput.value = '';
  dismissError.classList.add('hidden');
  ringingOverlay.classList.remove('hidden');

  startAlarmSound(alarm.sound, alarm.customUrl);
}

dismissBtn.addEventListener('click', () => {
  const typed = dismissInput.value.trim();
  if (typed.toLowerCase() === state.username.toLowerCase()) {
    stopAlarmSound();
    ringingOverlay.classList.add('hidden');
    activeRingingAlarm = null;
  } else {
    dismissError.classList.remove('hidden');
    dismissInput.focus();
  }
});

testAlarmBtn.addEventListener('click', () => {
  triggerAlarm({
    hour: '06',
    minute: '30',
    ampm: 'AM',
    label: 'Test Wake-Up Alarm',
    freq: 'once',
    sound: 'default',
    customUrl: null
  });
});

// Stopwatch
function formatStopwatch(ms) {
  const totalSecs = Math.floor(ms / 1000);
  const h = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
  const s = String(totalSecs % 60).padStart(2, '0');
  const cs = String(Math.floor((ms % 1000) / 10)).padStart(2, '0');
  return `${h}:${m}:${s}<span class="ms">.${cs}</span>`;
}

swStartBtn.addEventListener('click', () => {
  if (!swRunning) {
    swRunning = true;
    swStartTime = Date.now() - swElapsed;
    swInterval = setInterval(() => {
      swElapsed = Date.now() - swStartTime;
      swDisplay.innerHTML = formatStopwatch(swElapsed);
    }, 30);
    swStartBtn.textContent = 'Pause';
    swLapBtn.disabled = false;
    swResetBtn.disabled = false;
  } else {
    swRunning = false;
    clearInterval(swInterval);
    swStartBtn.textContent = 'Resume';
  }
});

swLapBtn.addEventListener('click', () => {
  if (!swRunning) return;
  laps.unshift({ number: laps.length + 1, time: swElapsed });
  renderLaps();
});

swResetBtn.addEventListener('click', () => {
  swRunning = false;
  clearInterval(swInterval);
  swElapsed = 0;
  laps = [];
  swDisplay.innerHTML = `00:00:00<span class="ms">.00</span>`;
  swStartBtn.textContent = 'Start';
  swLapBtn.disabled = true;
  swResetBtn.disabled = true;
  lapsListEl.innerHTML = `<p class="empty-state">Press Start to begin tracking your study session.</p>`;
});

function renderLaps() {
  lapsListEl.innerHTML = '';
  laps.forEach(lap => {
    const item = document.createElement('div');
    item.className = 'lap-item';
    item.innerHTML = `<span>Lap ${lap.number}</span><strong>${formatStopwatch(lap.time).replace(/<[^>]*>/g, '')}</strong>`;
    lapsListEl.appendChild(item);
  });
}

updateUsernameBtn.addEventListener('click', () => {
  const newName = updateUsernameInput.value.trim();
  if (!newName) return;
  state.username = newName;
  saveState();
  updateGreeting();
  usernameFeedback.classList.remove('hidden');
  setTimeout(() => usernameFeedback.classList.add('hidden'), 2500);
});

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const metaTheme = document.getElementById('theme-meta');
  if (theme === 'light') {
    themeToggleBtn.textContent = 'Dark Mode';
    metaTheme.setAttribute('content', '#FFFFFF');
  } else {
    themeToggleBtn.textContent = 'Light Mode';
    metaTheme.setAttribute('content', '#121212');
  }
}

themeToggleBtn.addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  applyTheme(state.theme);
  saveState();
});

navItems.forEach(item => {
  item.addEventListener('click', () => {
    navItems.forEach(n => n.classList.remove('active'));
    tabPanels.forEach(p => p.classList.remove('active'));
    item.classList.add('active');
    document.getElementById(item.dataset.target).classList.add('active');
  });
});

init();
