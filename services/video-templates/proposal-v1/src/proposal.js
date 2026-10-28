// Shared content and motion for both proposal video formats.
// Values arrive as HyperFrames variables; defaults come from the declaration on <html>.
(function () {
  const declared = JSON.parse(document.documentElement.dataset.compositionVariables || "[]");
  const defaults = Object.fromEntries(declared.map((v) => [v.id, v.default]));
  const runtime = window.__hyperframes && window.__hyperframes.getVariables ? window.__hyperframes.getVariables() : {};
  const v = Object.assign({}, defaults, runtime);

  // Whole-number grouping without locale data, so every render formats the same way.
  const group = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const oneDecimal = (n) => (Math.round((Number(n) || 0) * 10) / 10).toFixed(1).replace(/\.0$/, "");
  const money = (n) => `${v.currency} ${group(n)}`;
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  set("customer", v.customerName);
  set("site", v.siteName);
  set("use-kwh", group(v.monthlyKwh));
  set("use-head", group(v.monthlyKwh));
  set("bill", money(v.monthlyBill));
  set("pv", oneDecimal(v.pvKwp));
  set("panels", `${group(v.panelCount)} panels`);
  set("battery", oneDecimal(v.batteryKwh));
  set("inverter", oneDecimal(v.inverterKw));
  set("cost", money(0));
  set("savings", money(0));
  set("payback", "0");
  set("tariff", `${v.tariffSource}, ${v.tariffDate}`);
  set("run-date", `Calculated ${v.runDate}.`);
  set("contact", v.contactName);
  set("contact-detail", v.contactDetail);
  // Email addresses run long; a smaller size keeps them on one line in the vertical frame.
  if (String(v.contactDetail).length > 26) document.getElementById("contact-detail").classList.add("long");
  set("ref", `Proposal ${v.proposalRef}`);
  set("sample", v.sampleLabel);

  const hasBattery = Number(v.batteryKwh) > 0;
  if (!hasBattery) document.getElementById("card-battery").remove();
  if (!v.sampleLabel) document.getElementById("sample").remove();
  if (!(Number(v.panelCount) > 0)) document.getElementById("panels").remove();
  const paybackText = String(v.paybackText || "");
  if (paybackText) {
    document.getElementById("payback-figure").remove();
    set("payback-text", paybackText);
  } else {
    document.getElementById("payback-text").remove();
  }

  // Payback bar: share of a 10-year scale, capped so long paybacks still fit.
  const paybackShare = paybackText ? 1 : Math.min(Number(v.paybackYears) || 0, 10) / 10;

  const tl = gsap.timeline({ paused: true });
  const ease = "power3.out";
  const rise = (sel, at, opts) => tl.fromTo(sel, { opacity: 0, y: 40 }, Object.assign({ opacity: 1, y: 0, duration: 0.7, ease }, opts), at);
  const leave = (sel, at) => tl.to(sel, { opacity: 0, duration: 0.4 }, at);
  const countTo = (id, to, format, at, duration) => {
    const state = { n: 0 };
    tl.to(state, { n: Number(to) || 0, duration, ease: "power2.out", onUpdate: () => set(id, format(state.n)) }, at);
  };

  // 1. Title, 0-4s
  tl.fromTo("#s1-path", { strokeDasharray: 260, strokeDashoffset: 260 }, { strokeDashoffset: 0, duration: 1.1, ease: "power2.inOut" }, 0.2);
  rise("#s1 .eyebrow", 0.9);
  rise("#customer", 1.2);
  rise("#site", 1.6);
  leave("#s1 .inner", 3.55);

  // 2. Power today, 4-10s
  rise("#s2 .eyebrow", 4.15);
  rise("#s2 h2", 4.4);
  rise("#s2 .card", 5.1, { stagger: 0.25 });
  leave("#s2 .inner", 9.55);

  // 3. System, 10-18s
  rise("#s3 .eyebrow", 10.15);
  rise("#s3 h2", 10.4);
  rise("#s3 .card", 11.2, { stagger: 0.35 });
  leave("#s3 .inner", 17.55);

  // 4. Cost, 18-24s
  rise("#s4 .eyebrow", 18.15);
  rise("#s4 .label", 18.4);
  rise("#cost", 18.6);
  countTo("cost", v.upfrontCost, money, 18.7, 2.2);
  rise("#s4 .note", 20.4);
  leave("#s4 .inner", 23.55);

  // 5. Savings and payback, 24-33s
  rise("#s5 .eyebrow", 24.15);
  rise("#s5-savings", 24.5);
  countTo("savings", v.year1Savings, money, 24.6, 2.2);
  rise("#s5-payback", 26.6);
  if (!paybackText) countTo("payback", v.paybackYears, oneDecimal, 26.7, 1.8);
  tl.fromTo("#s5-fill", { scaleX: 0 }, { scaleX: paybackShare, duration: 1.8, ease: "power2.out" }, 26.7);
  leave("#s5 .inner", 32.55);

  // 6. Good to know, 33-38s
  rise("#s6 .eyebrow", 33.15);
  rise("#s6 li", 33.4, { stagger: 0.3 });
  leave("#s6 .inner", 37.55);

  // 7. Next step, 38-45s
  tl.fromTo("#s7-path", { strokeDasharray: 260, strokeDashoffset: 260 }, { strokeDashoffset: 0, duration: 1.0, ease: "power2.inOut" }, 38.2);
  rise("#s7 h2", 38.7);
  rise("#s7 .contact", 39.3, { stagger: 0.2 });
  rise("#s7 .credit", 40.2);

  window.__timelines = window.__timelines || {};
  window.__timelines["main"] = tl;
})();
