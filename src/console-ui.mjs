import {
  decodeRoomPath, exitBridgeCoordinate, formatFactorization, isFilmRoom, neighbor, roomHazard
} from './lattice.mjs';

export function setupFullscreen(root, find) {
  const viewer = root.querySelector('.viewer');
  const button = find('fullscreen');
  const fab = find('fullscreen-fab');
  const hudToggle = find('fullscreen-hud');
  const fabExit = find('fullscreen-exit');
  const viewerTop = viewer.querySelector('.viewer-top');
  const viewerBottom = viewer.querySelector('.viewer-bottom');
  const coordinates = find('fullscreen-room');
  const isNativeFullscreen = () => document.fullscreenElement === viewer;
  const isExpanded = () => viewer.classList.contains('is-expanded');
  let changing = false;
  let hudHidden = false;
  let hudTimer = 0;

  function applyHudState() {
    const active = isNativeFullscreen() || isExpanded();
    const hidden = active && hudHidden;
    viewer.classList.toggle('is-hud-hidden', hidden);
    if (hudToggle) {
      hudToggle.setAttribute('aria-pressed', String(hidden));
      hudToggle.textContent = hidden ? 'Show UI' : 'Hide UI';
    }
  }

  function scheduleHudHide() {
    clearTimeout(hudTimer);
    if (!(isNativeFullscreen() || isExpanded()) || hudHidden) return;
    const delay = viewer.classList.contains('is-presenting') ? 2200 : 3000;
    hudTimer = setTimeout(() => {
      hudHidden = true;
      applyHudState();
    }, delay);
  }

  function syncControls() {
    const active = isNativeFullscreen() || isExpanded();
    viewer.classList.toggle('is-fullscreen', active);
    button.textContent = active ? 'Exit full screen' : 'Full screen';
    button.hidden = active;
    if (fab) fab.hidden = !active;
    coordinates.hidden = !active;
    if (!active) {
      clearTimeout(hudTimer);
      hudHidden = false;
    } else {
      scheduleHudHide();
    }
    applyHudState();
  }

  const settleWithin = (promise, ms = 250) => Promise.race([
    Promise.resolve(promise).then(() => true, () => false),
    new Promise(resolve => setTimeout(() => resolve(false), ms))
  ]);

  async function toggle() {
    if (changing) return;
    changing = true;
    try {
      if (isNativeFullscreen()) {
        await settleWithin(document.exitFullscreen());
      } else if (isExpanded()) {
        viewer.classList.remove('is-expanded');
      } else {
        const coarse = window.matchMedia?.('(pointer: coarse)').matches;
        const canNative = !coarse && document.fullscreenEnabled && typeof viewer.requestFullscreen === 'function';
        const enteredNative = canNative
          ? await settleWithin(viewer.requestFullscreen()) && isNativeFullscreen()
          : false;
        if (!enteredNative) viewer.classList.add('is-expanded');
      }
    } finally {
      changing = false;
      syncControls();
    }
  }

  hudToggle?.addEventListener('click', () => {
    hudHidden = !hudHidden;
    applyHudState();
    if (hudHidden) clearTimeout(hudTimer);
    else scheduleHudHide();
  });
  fabExit?.addEventListener('click', toggle);
  viewer.addEventListener('cube-fullscreen-tap', () => {
    if (!(isNativeFullscreen() || isExpanded())) return;
    hudHidden = !hudHidden;
    applyHudState();
    if (hudHidden) clearTimeout(hudTimer);
    else scheduleHudHide();
  });
  for (const bar of [viewerTop, viewerBottom]) {
    bar?.addEventListener('pointerdown', scheduleHudHide);
    bar?.addEventListener('input', scheduleHudHide);
  }
  button.addEventListener('click', toggle);
  document.addEventListener('fullscreenchange', syncControls);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.key !== 'Escape' || (!isExpanded() && !isNativeFullscreen())) return;
    if (isExpanded()) event.preventDefault();
    toggle();
    button.focus({ preventScroll: true });
  });
  button.disabled = false;
}

export function setupBezelControls({ pipeline, audio, draw }) {
  const phosphorButtons = [...document.querySelectorAll('[data-phosphor-option]')];
  const audioButton = document.querySelector('[data-audio-toggle]');
  const validPhosphor = v => v === 'green' || v === 'amber' || v === 'blue';

  function applyPhosphor(next, announce = false) {
    const theme = validPhosphor(next) ? next : 'green';
    document.documentElement.dataset.phosphor = theme;
    for (const btn of phosphorButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.phosphorOption === theme));
    }
    pipeline.setPhosphor(theme);
    try { localStorage.setItem('cube-phosphor', theme); } catch {}
    if (announce) {
      pipeline.triggerGlitch(0.35);
      audio.click();
      audio.glitch();
      draw();
    }
  }

  let savedPhosphor;
  try { savedPhosphor = localStorage.getItem('cube-phosphor'); } catch {}
  applyPhosphor(savedPhosphor ?? document.documentElement.dataset.phosphor ?? 'green');

  for (const btn of phosphorButtons) {
    btn.addEventListener('click', () => applyPhosphor(btn.dataset.phosphorOption, true));
  }

  let savedAudio = null;
  try { savedAudio = localStorage.getItem('cube-audio'); } catch {}
  let audioDesired = savedAudio !== 'off';

  function syncAudioButton(on) {
    if (!audioButton) return;
    audioButton.setAttribute('aria-pressed', String(on));
    audioButton.textContent = on ? 'Audio: On' : 'Audio: Off';
  }

  function removeUnlockListeners() {
    window.removeEventListener('pointerdown', unlockAudioOnGesture, true);
    window.removeEventListener('keydown', unlockAudioOnGesture, true);
  }

  function unlockAudioOnGesture(event) {
    if (!audioDesired) {
      removeUnlockListeners();
      return;
    }
    if (audioButton && (event.target === audioButton || audioButton.contains(event.target))) return;
    removeUnlockListeners();
    if (!audio.isEnabled()) {
      const on = audio.setEnabled(true);
      syncAudioButton(on || audioDesired);
    }
  }

  syncAudioButton(audioDesired);
  if (audioDesired) {
    if (typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive) {
      audio.setEnabled(true);
    } else {
      window.addEventListener('pointerdown', unlockAudioOnGesture, true);
      window.addEventListener('keydown', unlockAudioOnGesture, true);
    }
  }

  audioButton?.addEventListener('click', () => {
    audioDesired = !audioDesired;
    removeUnlockListeners();
    try { localStorage.setItem('cube-audio', audioDesired ? 'on' : 'off'); } catch {}
    const on = audio.setEnabled(audioDesired);
    syncAudioButton(audioDesired ? (on || audioDesired) : false);
    if (on) audio.powerOn();
  });
}

export function formatInspectorHazard(hazard, trapNames, survivalMode = false) {
  if (survivalMode) {
    return {
      trapped: false,
      statusText: 'Survival mode · verify prime powers manually',
      factorText: () => 'Hidden in Survival',
      showExitClue: false
    };
  }
  const sensorTag = hazard.sensorType ? ' (' + hazard.sensorType + ' sensor)' : '';
  return {
    trapped: hazard.trapped,
    statusText: hazard.trapped
      ? 'Trapped · ' + trapNames[hazard.trapType] + sensorTag
      : 'Safe · no prime power',
    factorText: entry => (entry.primePower ? formatFactorization(entry) + ' (prime power)' : formatFactorization(entry)),
    showExitClue: true
  };
}

export function renderRoomInspector({
  room, find, codeFields, sumFields, factorFields, coordinateFields,
  hazardStatus, doors, enterButton, inspectorToggle, inRoom, isBusy, chamber, trapNames,
  survivalMode = false
}) {
  const hazard = roomHazard(room);
  const view = formatInspectorHazard(hazard, trapNames, survivalMode);
  const codes = hazard.axes.map(entry => entry.code);
  const decodedPath = decodeRoomPath(codes);
  const bridgeCoord = exitBridgeCoordinate(room);

  chamber.setColor(room);
  if (!isBusy) chamber.setTrap(hazard.trapType);

  find('source').textContent = isFilmRoom(room)
    ? 'Design reference example'
    : (bridgeCoord && view.showExitClue ? 'Exit dock · Bridge contact' : 'Generated hatch code');
  find('fullscreen-room').textContent = 'Room (' + room.join(', ') + ')';
  inspectorToggle.textContent = 'Room (' + room.join(', ') + ')';
  inspectorToggle.dataset.trapped = String(view.trapped);
  find('decoded-path').textContent = decodedPath.map(slot => '(' + slot.join(', ') + ')').join(' → ');

  const exitClue = find('exit-clue');
  exitClue.hidden = !bridgeCoord || !view.showExitClue;
  if (bridgeCoord && view.showExitClue) {
    exitClue.textContent = 'BRIDGE CONTACT · SLOT (' + bridgeCoord.join(', ') + ') IN SHELL GAP — OPEN OUTWARD HATCH TO EXIT';
  }

  for (const [axis, entry] of hazard.axes.entries()) {
    codeFields[axis].textContent = entry.code;
    sumFields[axis].textContent = [...entry.code].join(' + ');
    factorFields[axis].textContent = view.factorText(entry);
    factorFields[axis].dataset.primePower = String(!survivalMode && entry.primePower);
    coordinateFields[axis].textContent = room[axis];
  }

  hazardStatus.dataset.trapped = String(view.trapped);
  hazardStatus.textContent = view.statusText;

  enterButton.hidden = Boolean(survivalMode);
  if (!inRoom) {
    enterButton.textContent = view.trapped ? 'Enter threshold (trapped)' : 'Enter selected room';
    enterButton.dataset.trapped = String(view.trapped);
  } else {
    enterButton.textContent = 'Return to overview';
    enterButton.dataset.trapped = 'false';
  }

  for (const [index, button] of doors.entries()) {
    const open = neighbor(room, index) !== null;
    const targetCoord = room.map((v, i) => (i === Math.floor(index / 2) ? v + (index % 2 ? 1 : -1) : v));
    const isBridgeDoor = !open && Boolean(bridgeCoord) && targetCoord.every((v, i) => v === bridgeCoord[i]);
    button.disabled = Boolean(isBusy);
    button.dataset.edge = String(!open);
    button.dataset.bridge = String(isBridgeDoor);
    button.title = isBridgeDoor
      ? 'Docked Bridge — opens to outer shell exit'
      : (open ? '' : 'Outer edge — opens to 15.5 ft shell void');
    chamber.setHatch(index, open || isBridgeDoor);
    button.setAttribute('aria-label', button.textContent + (isBridgeDoor ? ' bridge exit' : (open ? ' hatch' : ' outer edge void')));
  }
}

export function createDebugHud({ find, pipeline, getTelemetry }) {
  const hud = find('debug-hud');
  const fields = {};
  if (hud) {
    const dl = document.createElement('dl');
    for (const [key, label] of [
      ['fps', 'FPS'],
      ['calls', 'CALLS'],
      ['tris', 'TRIS'],
      ['passes', 'PASSES'],
      ['mode', 'MODE'],
      ['room', 'ROOM'],
      ['shift', 'SHIFT']
    ]) {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = '—';
      dl.append(dt, dd);
      fields[key] = dd;
    }
    hud.append(dl);
  }

  let visible = false;
  let lastFrameTime = null;
  let lastRefreshTime = -Infinity;
  let avgDt = 0;

  function formatPasses(stats) {
    const tags = stats.passes > 1 ? ['HDR', 'FXAA', 'Bloom', 'Streak', 'CRT'] : ['Direct'];
    if (stats.motionBlur) tags.push('MB');
    return `${stats.passes} · ${tags.join('·')}`;
  }

  function refresh(now = performance.now()) {
    if (!visible || !hud) return;
    lastRefreshTime = now;
    const stats = pipeline.getStats();
    const telemetry = getTelemetry();
    const dtSinceLast = lastFrameTime === null ? Infinity : now - lastFrameTime;

    fields.fps.textContent = (dtSinceLast > 500 || avgDt <= 0) ? 'idle' : String(Math.round(1000 / avgDt));
    fields.calls.textContent = `${stats.totalCalls} (${stats.sceneCalls} scene)`;
    fields.tris.textContent = stats.sceneTriangles.toLocaleString('en-US');
    fields.passes.textContent = formatPasses(stats);
    fields.mode.textContent = telemetry.mode;
    fields.room.textContent = `(${telemetry.room.join(', ')})`;
    fields.shift.textContent = telemetry.shiftText;
  }

  function recordFrame(time = performance.now()) {
    if (!visible || !hud) return;
    if (lastFrameTime !== null) {
      const dt = time - lastFrameTime;
      if (dt > 0 && dt < 500) {
        avgDt = avgDt > 0 ? avgDt * 0.8 + dt * 0.2 : dt;
      } else {
        avgDt = 0;
      }
    }
    lastFrameTime = time;
    if (time - lastRefreshTime >= 180) {
      refresh(time);
    }
  }

  function toggle() {
    if (!hud) return false;
    visible = !visible;
    hud.hidden = !visible;
    if (visible) {
      lastRefreshTime = -Infinity;
      refresh(performance.now());
    } else {
      lastFrameTime = null;
      avgDt = 0;
    }
    return visible;
  }

  return {
    toggle,
    isVisible: () => visible,
    recordFrame,
    refresh
  };
}


const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

function toSuperscript(exponent) {
  return String(exponent)
    .split('')
    .map(digit => SUPERSCRIPTS[Number(digit)] ?? digit)
    .join('');
}

export function evaluateScratchpadCode(rawCode) {
  const trimmed = String(rawCode ?? '').trim();
  if (!/^\d{1,3}$/.test(trimmed)) {
    return { valid: false, message: 'Enter a 3-digit threshold code (001-999).' };
  }
  const value = Number(trimmed);
  if (value < 1 || value > 999) {
    return { valid: false, message: 'Enter a 3-digit threshold code (001-999).' };
  }
  const code = String(value).padStart(3, '0');
  const digitSum = Number(code[0]) + Number(code[1]) + Number(code[2]);
  const factors = [];
  let remaining = value;
  for (let divisor = 2; divisor * divisor <= remaining; divisor += 1) {
    if (remaining % divisor !== 0) continue;
    let power = 0;
    while (remaining % divisor === 0) {
      remaining /= divisor;
      power += 1;
    }
    factors.push({ prime: divisor, power });
  }
  if (remaining > 1) {
    factors.push({ prime: remaining, power: 1 });
  }
  const factorization = factors.length === 0
    ? '1 (unit)'
    : factors.map(item => (item.power > 1 ? `${item.prime}${toSuperscript(item.power)}` : String(item.prime))).join(' × ');
  return {
    valid: true,
    code,
    value,
    digitSum,
    factors,
    factorization,
    distinctPrimes: factors.length
  };
}

export function setupScratchpad({ find, audio, onOpen } = {}) {
  const toggleButton = find?.('scratchpad-toggle') ?? null;
  const panel = find?.('scratchpad-panel') ?? null;
  const closeButton = find?.('scratchpad-close') ?? null;
  const form = find?.('scratchpad-form') ?? null;
  const input = find?.('scratchpad-input') ?? null;
  const clearButton = find?.('scratchpad-clear') ?? null;
  const resultEl = find?.('scratchpad-result') ?? null;
  const historyEl = find?.('scratchpad-history') ?? null;
  const history = [];

  function renderResult(evaluation) {
    if (!resultEl) return;
    if (!evaluation) {
      resultEl.textContent = 'Enter digits from a hatch plaque to factor.';
      delete resultEl.dataset.state;
      return;
    }
    if (!evaluation.valid) {
      resultEl.textContent = evaluation.message;
      resultEl.dataset.state = 'invalid';
      return;
    }
    const primeNoun = evaluation.distinctPrimes === 1 ? 'prime' : 'primes';
    resultEl.textContent = `${evaluation.code} = ${evaluation.factorization} · ${evaluation.distinctPrimes} distinct ${primeNoun} · Σ ${evaluation.digitSum}`;
    resultEl.dataset.state = 'valid';
  }

  function renderHistory() {
    if (!historyEl) return;
    historyEl.replaceChildren();
    for (const entry of history) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'plain-button scratchpad-chip';
      button.textContent = `${entry.code}: ${entry.factorization}`;
      button.title = `Reload ${entry.code} (Σ ${entry.digitSum})`;
      button.addEventListener('click', () => {
        if (input) input.value = entry.code;
        renderResult(entry);
        audio?.cue?.('ui');
      });
      historyEl.append(button);
    }
  }

  function setOpen(open) {
    if (!panel || !toggleButton) return false;
    const nextOpen = Boolean(open);
    const wasOpen = !panel.hidden;
    panel.hidden = !nextOpen;
    toggleButton.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (nextOpen && !wasOpen) {
      onOpen?.();
      audio?.cue?.('ui');
      if (input) {
        input.focus({ preventScroll: true });
        input.select();
      }
    } else if (!nextOpen && wasOpen) {
      audio?.cue?.('ui');
    }
    return nextOpen;
  }

  toggleButton?.addEventListener('click', () => {
    setOpen(panel?.hidden);
  });

  closeButton?.addEventListener('click', () => {
    setOpen(false);
    toggleButton?.focus({ preventScroll: true });
  });

  input?.addEventListener('input', () => {
    const trimmed = input.value.trim();
    if (!trimmed) {
      renderResult(null);
      return;
    }
    const evaluation = evaluateScratchpadCode(trimmed);
    if (evaluation.valid) {
      renderResult(evaluation);
    } else {
      resultEl.textContent = evaluation.message;
      resultEl.dataset.state = 'invalid';
    }
  });

  form?.addEventListener('submit', event => {
    event.preventDefault();
    const evaluation = evaluateScratchpadCode(input?.value ?? '');
    renderResult(evaluation);
    audio?.cue?.('ui');
    if (!evaluation.valid) return;
    if (input) input.value = evaluation.code;
    const existingIndex = history.findIndex(item => item.code === evaluation.code);
    if (existingIndex >= 0) history.splice(existingIndex, 1);
    history.unshift(evaluation);
    if (history.length > 6) history.length = 6;
    renderHistory();
  });

  clearButton?.addEventListener('click', () => {
    if (input) input.value = '';
    history.length = 0;
    renderResult(null);
    renderHistory();
    audio?.cue?.('ui');
    input?.focus({ preventScroll: true });
  });

  renderResult(null);

  return {
    isOpen: () => Boolean(panel && !panel.hidden),
    setOpen,
    toggle: () => setOpen(Boolean(panel?.hidden))
  };
}
