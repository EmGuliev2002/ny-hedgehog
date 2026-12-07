const TZ_KEY = 'ny_hedgehog_tz';

const pluralRules = new Intl.PluralRules('ru-RU');
const UNIT_FORMS = {
  days: { one: 'День', few: 'Дня', many: 'Дней', other: 'Дней' },
  hours: { one: 'Час', few: 'Часа', many: 'Часов', other: 'Часов' },
  minutes: { one: 'Минута', few: 'Минуты', many: 'Минут', other: 'Минут' },
  seconds: { one: 'Секунда', few: 'Секунды', many: 'Секунд', other: 'Секунд' },
};

const els = {
  titleRow: document.querySelector('.title-row'),
  targetYear: document.getElementById('target-year'),
  celebratedYear: document.getElementById('celebrated-year'),
  grid: document.getElementById('countdown-grid'),
  banner: document.getElementById('celebration-banner'),
  nextYearBtn: document.getElementById('next-year-btn'),
  tzSelect: document.getElementById('tz-select'),
  snowToggle: document.getElementById('snow-toggle'),
  snowToggleLabel: document.getElementById('snow-toggle-label'),
  canvas: document.getElementById('snow-canvas'),
  values: {
    days: document.getElementById('val-days'),
    hours: document.getElementById('val-hours'),
    minutes: document.getElementById('val-minutes'),
    seconds: document.getElementById('val-seconds'),
  },
  labels: {
    days: document.getElementById('lbl-days'),
    hours: document.getElementById('lbl-hours'),
    minutes: document.getElementById('lbl-minutes'),
    seconds: document.getElementById('lbl-seconds'),
  },
};

const state = {
  tz: localStorage.getItem(TZ_KEY) || null,
  forceNextYear: false,
  lastValues: {},
  snowRunning: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};

function formatUnitLabel(unit, value) {
  const category = pluralRules.select(value);
  return UNIT_FORMS[unit][category] || UNIT_FORMS[unit].many;
}

function padTwo(num) {
  return String(Math.max(0, num)).padStart(2, '0');
}

function updateValue(unit, value) {
  const formatted = unit === 'days' ? String(Math.max(0, value)) : padTwo(value);
  const el = els.values[unit];
  if (state.lastValues[unit] !== formatted) {
    el.textContent = formatted;
    el.classList.remove('is-ticking');
    // Перезапускаем анимацию только при фактическом изменении цифры
    void el.offsetWidth;
    el.classList.add('is-ticking');
    state.lastValues[unit] = formatted;
  }
  els.labels[unit].textContent = formatUnitLabel(unit, Math.max(0, value));
}

function resolveTimeZone() {
  if (!state.tz) {
    state.tz = Temporal.Now.timeZoneId();
  }
  return state.tz;
}

function formatOffsetLabel(offsetStr) {
  if (offsetStr === '+00:00' || offsetStr === '-00:00' || offsetStr === 'Z') {
    return 'UTC';
  }
  return `UTC${offsetStr.replace(/:00$/, '').replace(/([+-])0(\d)/, '$1$2')}`;
}

function populateTimeZones(activeTz) {
  const zones = typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('timeZone')
    : [activeTz];

  const uniqueZones = zones.includes(activeTz) ? zones : [activeTz, ...zones];
  const nowInstant = Temporal.Now.instant();

  const items = uniqueZones.map((tz) => {
    const zdt = nowInstant.toZonedDateTimeISO(tz);
    const offsetNs = zdt.offsetNanoseconds;
    const city = tz.split('/').slice(1).join(' / ').replace(/_/g, ' ') || tz;
    return {
      tz,
      offsetNs,
      label: `${city} (${formatOffsetLabel(zdt.offset)})`,
    };
  });

  items.sort((a, b) => a.offsetNs - b.offsetNs || a.label.localeCompare(b.label));

  const frag = document.createDocumentFragment();
  for (const item of items) {
    const opt = document.createElement('option');
    opt.value = item.tz;
    opt.textContent = item.label;
    frag.appendChild(opt);
  }
  els.tzSelect.appendChild(frag);
  els.tzSelect.value = activeTz;
}

function updateCountdown() {
  const tz = resolveTimeZone();
  const now = Temporal.Now.zonedDateTimeISO(tz);
  const isNewYearDay = now.month === 1 && now.day === 1;

  if (isNewYearDay && !state.forceNextYear) {
    els.celebratedYear.textContent = String(now.year);
    els.titleRow.hidden = true;
    els.grid.hidden = true;
    els.banner.hidden = false;
    els.tzSelect.title = `Часовой пояс: ${tz}`;
    return;
  }

  els.titleRow.hidden = false;
  els.grid.hidden = false;
  els.banner.hidden = true;

  const targetYear = now.year + 1;
  els.targetYear.textContent = String(targetYear);

  const target = Temporal.ZonedDateTime.from({
    year: targetYear,
    month: 1,
    day: 1,
    hour: 0,
    minute: 0,
    second: 0,
    timeZone: tz,
  });

  const remaining = now.until(target, {
    largestUnit: 'day',
    smallestUnit: 'second',
    roundingMode: 'trunc',
  });

  updateValue('days', remaining.days);
  updateValue('hours', remaining.hours);
  updateValue('minutes', remaining.minutes);
  updateValue('seconds', remaining.seconds);

  els.tzSelect.title = `Часовой пояс: ${tz}`;
}

function initControls() {
  els.tzSelect.addEventListener('change', (e) => {
    state.tz = e.target.value;
    localStorage.setItem(TZ_KEY, state.tz);
    state.forceNextYear = false;
    updateCountdown();
  });

  els.nextYearBtn.addEventListener('click', () => {
    state.forceNextYear = true;
    updateCountdown();
  });
}

/* Снег на canvas */
function initSnow() {
  const canvas = els.canvas;
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let flakes = [];
  let rafId = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.min(110, Math.max(40, Math.floor((width * height) / 14000)));
    flakes = Array.from({ length: targetCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + Math.random() * 2.8,
      vy: 0.45 + Math.random() * 1.15,
      vx: (Math.random() - 0.5) * 0.45,
      alpha: 0.35 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  function frame() {
    if (!state.snowRunning) return;
    ctx.clearRect(0, 0, width, height);

    for (const f of flakes) {
      f.phase += 0.015;
      f.y += f.vy;
      f.x += f.vx + Math.sin(f.phase) * 0.25;

      if (f.y > height + 6) {
        f.y = -6;
        f.x = Math.random() * width;
      }
      if (f.x > width + 6) f.x = -6;
      if (f.x < -6) f.x = width + 6;

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.fill();
    }

    rafId = requestAnimationFrame(frame);
  }

  function syncSnowButton() {
    els.snowToggleLabel.textContent = state.snowRunning ? 'Эффекты: вкл' : 'Эффекты: пауза';
    els.snowToggle.setAttribute(
      'aria-label',
      state.snowRunning ? 'Поставить эффекты на паузу' : 'Возобновить эффекты'
    );
    els.snowToggle.classList.toggle('is-active', state.snowRunning);
    document.body.classList.toggle('fx-paused', !state.snowRunning);
  }

  function startSnow() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(frame);
  }

  function stopSnow() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    ctx.clearRect(0, 0, width, height);
  }

  els.snowToggle.addEventListener('click', () => {
    state.snowRunning = !state.snowRunning;
    syncSnowButton();
    if (state.snowRunning) {
      startSnow();
    } else {
      stopSnow();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (state.snowRunning) {
      startSnow();
    }
  });

  window.addEventListener('resize', resize);
  resize();
  syncSnowButton();
  if (state.snowRunning) {
    startSnow();
  }
}

async function bootstrap() {
  initControls();
  initSnow();

  if (typeof Temporal === 'undefined') {
    const module = await import('https://esm.sh/temporal-polyfill');
    globalThis.Temporal = module.Temporal;
  }

  populateTimeZones(resolveTimeZone());
  updateCountdown();
  // Синхронизируемся с началом следующей секунды, чтобы тик был ровным
  const msToNextSecond = 1000 - (Date.now() % 1000);
  setTimeout(() => {
    updateCountdown();
    setInterval(updateCountdown, 1000);
  }, msToNextSecond);
}

bootstrap();
