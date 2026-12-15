(() => {
  "use strict";

  const API_BASE = "https://mental-score-prediction-4e3i.onrender.com";
  const RING = 503;

  const $ = (id) => document.getElementById(id);
  const form = $("predict-form");
  const steps = [...document.querySelectorAll(".step")];
  const dots = [...document.querySelectorAll(".dot")];
  const backBtn = $("back-btn");
  const nextBtn = $("next-btn");
  const submitBtn = $("submit-btn");
  const states = {
    idle: $("state-idle"),
    loading: $("state-loading"),
    result: $("state-result"),
    error: $("state-error"),
  };
  const stressInput = $("stress_level");
  let cur = 0;

  // ---------- steps ----------
  function showStep(i) {
    cur = i;
    steps.forEach((s, n) => (s.hidden = n !== i));
    dots.forEach((d, n) => {
      d.classList.toggle("now", n === i);
      d.classList.toggle("done", n < i);
    });
    $("progress-fill").style.width = ((i + 1) / steps.length) * 100 + "%";
    backBtn.hidden = i === 0;
    nextBtn.hidden = i === steps.length - 1;
    submitBtn.hidden = i !== steps.length - 1;
  }

  // ---------- errors ----------
  const wrap = (el) => el.closest(".field");

  function setError(el, msg) {
    const w = wrap(el);
    if (!w) return;
    w.classList.add("field-error");
    w.querySelector(".error-msg").textContent = msg;
  }

  function clearError(el) {
    const w = wrap(el);
    if (!w) return;
    w.classList.remove("field-error");
    w.querySelector(".error-msg").textContent = "";
  }

  // ---------- validation (one step at a time) ----------
  function validateStep(i) {
    let first = null;
    steps[i].querySelectorAll("input[name], select[name]").forEach((el) => {
      const v = el.value.trim();
      let msg = "";
      if (v === "") {
        msg = el.id === "stress_level" ? "Pick a stress level." : "This field is required.";
      } else if (el.type === "number") {
        const n = Number(v);
        const min = el.min !== "" ? Number(el.min) : -Infinity;
        const max = el.max !== "" ? Number(el.max) : Infinity;
        if (Number.isNaN(n) || n < min || n > max) {
          msg = max === Infinity ? `Must be ${min} or more.` : `Must be between ${min} and ${max}.`;
        }
      }
      if (msg) {
        setError(el, msg);
        if (!first && el.type !== "hidden") first = el;
      }
    });
    if (first) first.focus();
    return !first && ![...steps[i].querySelectorAll(".field-error")].length;
  }

  function validateAll() {
    for (let i = 0; i < steps.length; i++) {
      if (!validateStep(i)) {
        showStep(i);
        return false;
      }
    }
    return true;
  }

  // ---------- stress chips ----------
  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      stressInput.value = chip.dataset.value;
      clearError(stressInput);
    });
  });

  form.querySelectorAll("input, select").forEach((el) => {
    el.addEventListener("input", () => clearError(el));
    el.addEventListener("change", () => clearError(el));
  });

  // ---------- nav ----------
  nextBtn.addEventListener("click", () => {
    if (validateStep(cur)) showStep(cur + 1);
  });
  backBtn.addEventListener("click", () => showStep(cur - 1));

  // ---------- result panel ----------
  function showState(name) {
    Object.entries(states).forEach(([k, el]) => (el.hidden = k !== name));
  }

  function bandFor(score) {
    if (score < 4)
      return { key: "low", label: "Signal: strained", context: "Your answers show some strain right now. Small changes in sleep or screen time can help a lot." };
    if (score < 7)
      return { key: "mid", label: "Signal: balanced", context: "Your rhythm looks steady, with some room to rest and reset." };
    return { key: "high", label: "Signal: strong", context: "Your habits point to a healthy, resilient base. Keep it up." };
  }

  function renderResult(score) {
    const s = Math.max(0, Math.min(10, score));
    const band = bandFor(s);
    const ring = $("ring-fill");
    const num = $("score-number");

    $("score-band").textContent = band.label;
    $("score-context").textContent = band.context;
    document.body.dataset.band = band.key;

    showState("result");

    ring.style.transition = "none";
    ring.style.strokeDashoffset = RING;
    void ring.getBoundingClientRect();
    ring.style.transition = "";
    ring.style.strokeDashoffset = RING * (1 - s / 10);

    // count up
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / 1100);
      num.textContent = (s * (1 - Math.pow(1 - p, 3))).toFixed(2);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function renderError(label, copy) {
    $("error-label").textContent = label;
    $("error-copy").textContent = copy;
    showState("error");
  }

  // ---------- server errors (422) ----------
  function applyServerErrors(detail) {
    if (!Array.isArray(detail)) return false;
    let jumped = false;
    detail.forEach((err) => {
      const field = Array.isArray(err.loc) ? err.loc[err.loc.length - 1] : null;
      const el = field && $(field);
      if (!el) return;
      setError(el, err.msg || "Invalid value.");
      if (!jumped) {
        const idx = steps.findIndex((s) => s.contains(el));
        if (idx >= 0) showStep(idx);
        jumped = true;
      }
    });
    return jumped;
  }

  // ---------- submit ----------
  function collectPayload() {
    const fd = new FormData(form);
    const num = (k, int) => {
      const v = fd.get(k);
      return v === "" ? NaN : int ? parseInt(v, 10) : parseFloat(v);
    };
    return {
      age: num("age", true),
      gender: fd.get("gender") || "",
      country: (fd.get("country") || "").trim(),
      academic_level: fd.get("academic_level") || "",
      most_used_platform: fd.get("most_used_platform") || "",
      purpose_of_use: fd.get("purpose_of_use") || "",
      avg_daily_usage_hours: num("avg_daily_usage_hours"),
      daily_unlocks: num("daily_unlocks", true),
      study_hours: num("study_hours"),
      physical_activity_hours: num("physical_activity_hours"),
      sleep_hours_per_night: num("sleep_hours_per_night"),
      stress_level: fd.get("stress_level") || "",
    };
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    // Enter key on steps 1 and 2 just moves forward
    if (cur < steps.length - 1) {
      if (validateStep(cur)) showStep(cur + 1);
      return;
    }
    if (!validateAll()) return;

    submitBtn.disabled = true;
    submitBtn.classList.add("loading");
    showState("loading");

    try {
      const res = await fetch(`${API_BASE}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(collectPayload()),
      });

      if (res.status === 422) {
        const body = await res.json().catch(() => null);
        const matched = body && applyServerErrors(body.detail);
        renderError(
          "Check your inputs",
          matched
            ? "The API rejected a few fields. They are marked on the form."
            : "The API rejected this submission. Please check your answers and try again."
        );
        return;
      }

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        renderError(
          "Prediction failed",
          body && typeof body.detail === "string" ? body.detail : `The API responded with status ${res.status}.`
        );
        return;
      }

      const data = await res.json();
      if (typeof data.predicted_mental_health_score !== "number") {
        renderError("Unexpected response", "The API answered, but the score is missing or wrong.");
        return;
      }
      renderResult(data.predicted_mental_health_score);
    } catch (err) {
      console.error("Prediction request failed:", err);
      renderError("Can't reach the server", `Could not connect to ${API_BASE}. Make sure the FastAPI backend is running.`);
    } finally {
      submitBtn.disabled = false;
      submitBtn.classList.remove("loading");
    }
  });

  // ---------- reset / retry ----------
  $("reset-btn").addEventListener("click", () => {
    delete document.body.dataset.band;
    showState("idle");
    showStep(0);
  });
  $("error-retry-btn").addEventListener("click", () => showState("idle"));

  showStep(0);
})();
