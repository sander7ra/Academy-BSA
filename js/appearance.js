(() => {
  const key = "sba.appearance";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const defaults = { theme: "system", scale: 100 };
  const limits = Object.freeze({ min: 90, max: 130, step: 10 });
  const themes = ["system", "light", "dark"];
  let prefs = { ...defaults };

  const normalize = value => ({
    theme: themes.includes(value?.theme) ? value.theme : defaults.theme,
    scale: Number.isInteger(value?.scale) && value.scale >= limits.min &&
      value.scale <= limits.max && value.scale % limits.step === 0 ? value.scale : defaults.scale
  });
  try {
    const stored = localStorage.getItem(key);
    const legacy = stored === null ? localStorage.getItem("bsa.appearance") : null;
    prefs = normalize(JSON.parse(stored ?? legacy));
    if (legacy !== null) localStorage.setItem(key, JSON.stringify(prefs));
  } catch {}

  function apply() {
    const dark = prefs.theme === "dark" || (prefs.theme === "system" && system.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.style.setProperty("--app-scale", `${prefs.scale}%`);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#17151d" : "#f5eedf");
  }

  function update(value) {
    prefs = normalize({ ...prefs, ...value });
    try { localStorage.setItem(key, JSON.stringify(prefs)); } catch {}
    apply();
    return { ...prefs };
  }
  window.sbaAppearance = Object.freeze({ limits, get: () => ({ ...prefs }), update, reset: () => update(defaults) });
  system.addEventListener("change", apply);
  apply();
})();
