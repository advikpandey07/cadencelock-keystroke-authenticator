(() => {
  "use strict";

  const STORAGE_KEY = "cadencelock.profile.v1";
  const HISTORY_KEY = "cadencelock.history.v1";
  const $ = (id) => document.getElementById(id);

  const enrollInput = $("enrollInput");
  const verifyInput = $("verifyInput");
  const tolerance = $("tolerance");
  const modeToggle = $("modeToggle");

  let profile = loadProfile();
  let enrollmentPassphrase = "";
  let enrollmentSamples = [];
  let enrollTimes = [];
  let verifyTimes = [];
  let history = loadHistory();

  function loadProfile() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); }
    catch { return null; }
  }
  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; }
    catch { return []; }
  }
  function saveProfile(value) {
    profile = value;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    updateProfileUI();
  }
  function intervals(times) {
    return times.slice(1).map((time, index) => time - times[index]);
  }
  function clearInputState(input, times) {
    input.value = "";
    times.length = 0;
    renderLiveChart();
    updateInputCounters();
  }

  // Keep the timestamp array aligned with the editable text. Modifier keys
  // (Shift/Ctrl/etc.) do not create characters; Backspace removes matching times.
  function bindRhythmInput(input, times) {
    input.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && ["v", "V"].includes(event.key)) {
        event.preventDefault();
        return;
      }
      if (event.key === "Backspace") {
        if (event.repeat) { event.preventDefault(); return; }
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        if (start !== end) {
          times.splice(start, end - start);
        } else if (start > 0) {
          times.splice(start - 1, 1);
        }
        // Let the browser perform the matching text edit, then reconcile.
        queueMicrotask(() => reconcile(input, times));
        return;
      }
      if (event.key === "Delete") {
        if (event.repeat) { event.preventDefault(); return; }
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        if (start !== end) times.splice(start, end - start);
        else times.splice(start, 1);
        queueMicrotask(() => reconcile(input, times));
        return;
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (event.repeat) { event.preventDefault(); return; }
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        // For a selection replacement, discard the old character timestamps.
        if (start !== end) times.splice(start, end - start);
        // Timestamp is inserted at the caret position. Shift is a modifier,
        // so Shift+A records only the printable "A" keydown.
        times.splice(start, 0, performance.now());
        queueMicrotask(() => reconcile(input, times));
      }
    });
    input.addEventListener("paste", (event) => event.preventDefault());
    input.addEventListener("drop", (event) => event.preventDefault());
    input.addEventListener("input", () => {
      reconcile(input, times);
      updateInputCounters();
      renderLiveChart();
    });
  }

  function reconcile(input, times) {
    const length = input.value.length;
    if (length === 0) times.length = 0;
    else if (times.length > length) times.splice(length);
    // Browser-generated input (e.g. mobile keyboard/autofill) gets a safe
    // timestamp rather than leaving text and timing arrays out of sync.
    while (times.length < length) times.push(performance.now());
    updateInputCounters();
    renderLiveChart();
  }

  bindRhythmInput(enrollInput, enrollTimes);
  bindRhythmInput(verifyInput, verifyTimes);

  $("enrollForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const phrase = enrollInput.value;
    const captured = intervals(enrollTimes);
    if (phrase.length < 3 || captured.length < 2) {
      showEnrollMessage("Use at least 3 characters and type the phrase naturally.");
      return;
    }
    if (!enrollmentPassphrase) enrollmentPassphrase = phrase;
    if (phrase !== enrollmentPassphrase) {
      enrollmentPassphrase = "";
      enrollmentSamples = [];
      updateEnrollmentProgress();
      showEnrollMessage("Passphrase changed. Start the three captures again using one consistent phrase.");
      clearInputState(enrollInput, enrollTimes);
      return;
    }
    enrollmentSamples.push(captured);
    const count = enrollmentSamples.length;
    updateEnrollmentProgress();
    clearInputState(enrollInput, enrollTimes);
    if (count === 3) {
      const average = captured.map((_, index) => {
        const values = enrollmentSamples.map(sample => sample[index]).filter(Number.isFinite);
        return values.reduce((sum, value) => sum + value, 0) / values.length;
      });
      // All captures must contain the same number of intervals.
      if (enrollmentSamples.some(sample => sample.length !== captured.length)) {
        enrollmentSamples = [];
        enrollmentPassphrase = "";
        updateEnrollmentProgress();
        showEnrollMessage("The phrase length changed between captures. Please enroll again.");
        return;
      }
      saveProfile({
        phrase,
        intervals: average,
        createdAt: new Date().toISOString(),
        sampleCount: 3
      });
      enrollmentSamples = [];
      enrollmentPassphrase = "";
      updateEnrollmentProgress();
      showEnrollMessage("Profile saved locally. You can now verify your rhythm.");
      $("resultTitle").textContent = "Profile ready";
      $("resultText").textContent = "Your passphrase and average cadence are enrolled.";
      $("resultBox").dataset.state = "idle";
      $("resultIcon").textContent = "✓";
    } else {
      showEnrollMessage(`Capture ${count} of 3 saved. Type the same phrase again.`);
    }
  });

  $("verifyForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!profile) {
      showResult("denied", "No profile found", "Enroll a passphrase three times before verifying.", null);
      clearInputState(verifyInput, verifyTimes);
      return;
    }
    const typed = verifyInput.value;
    const actual = intervals(verifyTimes);
    if (typed !== profile.phrase) {
      recordAttempt(0, false);
      showResult("denied", "Passphrase incorrect", "The entered phrase does not match your enrolled phrase.", 0);
    } else if (actual.length !== profile.intervals.length || actual.length === 0) {
      recordAttempt(0, false);
      showResult("denied", "Rhythm incomplete", "The number of captured intervals does not match the profile.", 0);
    } else {
      const score = scoreRhythm(profile.intervals, actual, Number(tolerance.value), modeToggle.checked);
      const threshold = 70;
      const unlocked = score >= threshold;
      recordAttempt(score, unlocked);
      showResult(unlocked ? "success" : "denied",
        unlocked ? "Identity confirmed" : "Access denied",
        unlocked ? "Your phrase and typing cadence match the enrolled profile." : `Your rhythm score is below the ${threshold}% unlock threshold.`,
        score);
    }
    renderChart(profile ? profile.intervals : [], actual);
    clearInputState(verifyInput, verifyTimes);
  });

  // Score per interval = max(0, 100 × (1 − relative deviation / tolerance)).
  // Example: 200ms expected vs 300ms actual = 50% deviation. At 60% tolerance:
  // 100 × (1 − 0.50 / 0.60) = 16.7 points for that interval.
  function scoreRhythm(expected, actual, allowedDeviation, normalized) {
    let exp = expected.slice();
    let act = actual.slice();
    if (normalized) {
      const meanExp = exp.reduce((a, b) => a + b, 0) / exp.length;
      const meanAct = act.reduce((a, b) => a + b, 0) / act.length;
      if (!meanExp || !meanAct) return 0;
      exp = exp.map(value => value / meanExp);
      act = act.map(value => value / meanAct);
    }
    const toleranceRatio = allowedDeviation / 100;
    const scores = exp.map((value, index) => {
      const deviation = Math.abs(act[index] - value) / Math.max(Math.abs(value), 1);
      return Math.max(0, 100 * (1 - deviation / toleranceRatio));
    });
    return scores.reduce((sum, value) => sum + value, 0) / scores.length;
  }

  function showResult(state, title, message, score) {
    $("resultBox").dataset.state = state;
    $("resultIcon").textContent = state === "success" ? "✓" : state === "denied" ? "×" : "◌";
    $("resultTitle").textContent = title;
    $("resultText").textContent = message;
    $("scoreValue").textContent = score === null ? "—" : `${Math.round(score)}%`;
  }
  function showEnrollMessage(message) { $("enrollMessage").textContent = message; }
  function updateEnrollmentProgress() {
    const count = enrollmentSamples.length;
    $("enrollCount").textContent = `${count} / 3 CAPTURES`;
    $("captureProgress").style.width = `${count / 3 * 100}%`;
    $("capturePercent").textContent = `${Math.round(count / 3 * 100)}%`;
    $("captureLabel").textContent = count === 0 ? "Awaiting first capture" : count === 3 ? "Profile complete" : `Capture ${count + 1} of 3 next`;
  }
  function updateInputCounters() {
    $("verifyProgress").textContent = `${Math.max(0, verifyTimes.length - 1)} INTERVALS`;
  }
  function updateProfileUI() {
    const exists = Boolean(profile);
    $("profileStatus").textContent = exists ? "PROFILE ACTIVE" : "NO PROFILE";
    $("storageLabel").textContent = exists ? `Saved · ${profile.intervals.length} intervals` : "No profile enrolled";
  }

  function renderLiveChart() {
    if (profile && verifyTimes.length > 1) renderChart(profile.intervals, intervals(verifyTimes));
    else if (verifyTimes.length > 1) renderChart([], intervals(verifyTimes));
    else if (!profile) {
      $("cadenceChart").innerHTML = '<div class="chart-empty">Enroll a profile, then type to see your cadence.</div>';
      $("chartCaption").textContent = "0 timing intervals captured";
    }
  }
  function renderChart(expected, actual) {
    const chart = $("cadenceChart");
    const count = Math.max(expected.length, actual.length);
    if (!count) {
      chart.innerHTML = '<div class="chart-empty">No intervals to compare yet.</div>';
      $("chartCaption").textContent = "0 timing intervals captured";
      return;
    }
    const maxValue = Math.max(1, ...expected, ...actual);
    chart.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const group = document.createElement("div");
      group.className = "bar-group";
      const pair = document.createElement("div");
      pair.className = "bar-pair";
      const exp = document.createElement("div");
      exp.className = "bar expected";
      const act = document.createElement("div");
      act.className = "bar actual";
      exp.style.height = `${expected[i] ? Math.max(3, expected[i] / maxValue * 82) : 2}px`;
      act.style.height = `${actual[i] ? Math.max(3, actual[i] / maxValue * 82) : 2}px`;
      exp.title = expected[i] ? `Expected ${Math.round(expected[i])} ms` : "No expected interval";
      act.title = actual[i] ? `Actual ${Math.round(actual[i])} ms` : "No actual interval";
      pair.append(exp, act);
      const label = document.createElement("span");
      label.className = "bar-index";
      label.textContent = String(i + 1).padStart(2, "0");
      group.append(pair, label);
      chart.append(group);
    }
    $("chartCaption").textContent = `${actual.length} actual · ${expected.length} expected intervals`;
  }

  function recordAttempt(score, unlocked) {
    history.unshift({ score: Math.round(score), unlocked, at: new Date().toISOString() });
    history = history.slice(0, 5);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    renderHistory();
  }
  function renderHistory() {
    const list = $("historyList");
    list.innerHTML = "";
    if (!history.length) {
      list.innerHTML = '<div class="history-empty">No attempts recorded yet.</div>';
      return;
    }
    history.forEach(item => {
      const row = document.createElement("div");
      row.className = "history-item";
      const status = document.createElement("span");
      status.textContent = item.unlocked ? "Access granted" : "Access denied";
      const time = document.createElement("time");
      time.textContent = new Date(item.at).toLocaleString();
      const score = document.createElement("strong");
      score.className = `history-score${item.unlocked ? "" : " bad"}`;
      score.textContent = `${item.score}%`;
      row.append(status, time, score);
      list.append(row);
    });
  }

  tolerance.addEventListener("input", () => {
    $("toleranceValue").textContent = `${tolerance.value}%`;
    const percent = (Number(tolerance.value) - 10) / 90 * 100;
    tolerance.style.background = `linear-gradient(90deg,var(--cyan) 0 ${percent}%,#2b3850 ${percent}%)`;
  });
  $("resetBtn").addEventListener("click", () => {
    if (!confirm("Delete the enrolled profile and attempt history from this browser?")) return;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(HISTORY_KEY);
    profile = null;
    history = [];
    enrollmentSamples = [];
    enrollmentPassphrase = "";
    clearInputState(enrollInput, enrollTimes);
    clearInputState(verifyInput, verifyTimes);
    updateProfileUI();
    updateEnrollmentProgress();
    renderHistory();
    renderLiveChart();
    showEnrollMessage("Local profile and attempt history reset.");
    showResult("idle", "Awaiting verification", "Your match score will appear here.", null);
  });

  updateProfileUI();
  updateEnrollmentProgress();
  renderHistory();
  tolerance.dispatchEvent(new Event("input"));
  renderLiveChart();
})();
