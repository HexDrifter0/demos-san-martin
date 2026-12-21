/* Reservas, citas y encargos de las demos de HexDrifter.
   Sin servidor: arma un mensaje ordenado para el negocio (WhatsApp o llamada)
   y un aviso de calendario (.ics) para el cliente. Config en window.BK.
   Con BK.api = { base, business, privacy } la reserva va además al panel del
   negocio (sistema Reservas). Si la API no responde, sigue el flujo de siempre. */
(function () {
  "use strict";
  var C = window.BK;
  if (!C || window.__bk2) return;
  window.__bk2 = true;

  var DAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
  var MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var K = C.kind || "mesa";
  var T = {
    mesa: { title: "Reservar mesa", ok: "Reserva lista", go: "Confirmar reserva", trig: /reservar/i, what: "reserva" },
    cita: { title: "Pedir cita", ok: "Cita pedida", go: "Pedir cita", trig: /pedir cita|reservar/i, what: "cita" },
    encargo: { title: "Hacer un encargo", ok: "Encargo listo", go: "Enviar encargo", trig: /encargar/i, what: "encargo" },
    taller: { title: "Pedir cita en el taller", ok: "Cita pedida", go: "Pedir cita", trig: /pedir cita|presupuesto/i, what: "cita" },
    tienda: { title: "¿Lo tenéis?", ok: "Consulta lista", go: "Preguntar", trig: /lo tenéis|preguntar/i, what: "consulta" },
    llevar: { title: "Pedir para llevar", ok: "Pedido listo", go: "Hacer pedido", trig: /para llevar|pedir por teléfono/i, what: "pedido" }
  }[K];

  /* ---------- fechas y horas (hora de Madrid) ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function mins(t) { var a = t.split(":"); return +a[0] * 60 + +a[1]; }
  function hhmm(m) { m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
  function now() { return new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Madrid" })); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var a = s.split("-"); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function wd(d) { return (d.getDay() + 6) % 7; }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function nice(s) { var d = parse(s); return DAYS[wd(d)] + " " + d.getDate() + " de " + MONTHS[d.getMonth()]; }
  function leadMin() { return (C.leadHours || 0) * 60; }

  /* Horas libres de un día según el horario real; respeta antelación mínima. */
  function slots(s, dur) {
    dur = dur || C.slotDur || 60;
    var iv = (C.H || [])[wd(parse(s))] || [], out = [], n = now();
    var nowAbs = Math.round((n - parse(iso(n))) / 60000), dayAbs = Math.round((parse(s) - parse(iso(n))) / 60000);
    var earliest = nowAbs + Math.max(30, leadMin());
    iv.forEach(function (r) {
      var p = r.split("-"), a = mins(p[0]), b = mins(p[1]);
      if (b <= a) b += 1440;
      for (var m = a; m <= b - dur; m += 30) if (dayAbs + m > earliest) out.push(hhmm(m));
    });
    return out;
  }
  function firstOpen(dur) {
    var s = iso(now());
    for (var i = 0; i < 21; i++) { if (slots(s, dur).length) return s; s = addDays(s, 1); }
    return iso(now());
  }

  /* ---------- utilidades DOM ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(sel, root) { return (root || box).querySelector(sel); }
  function chipRow(id, items, sel, multi, label) {
    return '<div class="bk-chips" role="group" aria-labelledby="' + id + '-l" data-g="' + id + '"' + (multi ? ' data-m="1"' : "") + ">" +
      items.map(function (it) { var v = typeof it === "string" ? it : it.n; var on = multi ? sel.indexOf(v) >= 0 : sel === v;
        return '<button type="button" data-v="' + esc(v) + '" aria-pressed="' + on + '">' + esc(v) + "</button>"; }).join("") + "</div>";
  }
  function lab(id, txt, opt) { return '<p class="bk-l" id="' + id + '-l">' + esc(txt) + (opt ? ' <span class="bk-o">(opcional)</span>' : "") + "</p>"; }

  /* ---------- estilos ---------- */
  var css = document.createElement("style");
  css.textContent =
    ".bk-ov{position:fixed;inset:0;z-index:9999;background:rgba(10,8,6,.55);display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .2s ease-out}" +
    ".bk-ov.on{opacity:1}" +
    ".bk{background:var(--surface,#fff);color:var(--ink,#111);font-family:var(--fb,system-ui);width:100%;max-width:460px;max-height:92vh;max-height:92dvh;overflow:auto;overscroll-behavior:contain;border-radius:18px 18px 0 0;padding:20px 18px calc(22px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.3);transform:translateY(24px);transition:transform .24s cubic-bezier(.16,1,.3,1)}" +
    ".bk-ov.on .bk{transform:none}" +
    "@media(min-width:640px){.bk-ov{align-items:center}.bk{border-radius:18px}}" +
    "@media(prefers-reduced-motion:reduce){.bk-ov,.bk{transition:none}.bk-shake{animation:none!important}}" +
    ".bk h2{margin:0 0 2px;font-family:var(--fd,inherit);font-size:1.35rem;line-height:1.2;text-wrap:balance}.bk .bk-sub{margin:0 0 6px;color:var(--muted,#666);font-size:.92rem}" +
    ".bk-l{font-weight:700;font-size:.9rem;margin:16px 0 8px}.bk-o{font-weight:400;color:var(--muted,#666)}" +
    ".bk input,.bk textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;min-height:44px;padding:10px 12px;border:1px solid var(--line,#ccc);border-radius:10px;background:var(--bg,#fff);color:var(--ink,#111)}" +
    ".bk input:focus-visible,.bk textarea:focus-visible,.bk button:focus-visible,.bk a:focus-visible{outline:2px solid var(--accentText,var(--accent,#333));outline-offset:2px}" +
    ".bk textarea{min-height:64px;resize:vertical}" +
    ".bk-chips{display:flex;flex-wrap:wrap;gap:8px}.bk-chips button{font:inherit;font-size:.95rem;font-variant-numeric:tabular-nums;min-height:44px;min-width:44px;padding:8px 13px;border-radius:999px;border:1px solid var(--line,#ccc);background:var(--bg,#fff);color:var(--ink,#111);cursor:pointer}" +
    ".bk-chips button[aria-pressed=true]{background:var(--accent,#333);color:var(--accentInk,#fff);border-color:var(--accent,#333)}" +
    ".bk-chips button:disabled{opacity:.45;cursor:not-allowed}" +
    ".bk-hint{font-size:.85rem;color:var(--muted,#666);margin:8px 0 0}" +
    ".bk-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}" +
    ".bk-xtra{border:1px solid var(--line,#ccc);border-radius:12px;padding:12px;margin-top:8px}.bk-xtra label{display:flex;gap:10px;align-items:center;min-height:44px;font-weight:600;cursor:pointer}.bk-xtra input[type=checkbox]{width:22px;height:22px;min-height:0;flex:none;accent-color:var(--accent,#333)}" +
    ".bk-go{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;margin-top:18px;padding:13px;border:0;border-radius:12px;background:var(--accent,#333);color:var(--accentInk,#fff);font:inherit;font-weight:700;font-size:1rem;cursor:pointer;text-decoration:none;box-sizing:border-box}" +
    ".bk-go:active{transform:scale(.98)}.bk-go.alt{background:transparent;color:var(--ink,#111);border:1px solid var(--line,#ccc);margin-top:10px;font-weight:600}" +
    ".bk-x{float:right;border:0;background:none;font-size:1.7rem;line-height:1;color:var(--muted,#666);cursor:pointer;min-width:44px;min-height:44px;margin:-10px -8px 0 0}" +
    ".bk-err{color:#c0262d;font-size:.9rem;margin:10px 0 0;min-height:1.2em}" +
    ".bk-ok{border:1px solid var(--line,#ccc);border-radius:12px;padding:12px 14px;margin:12px 0;background:var(--bg,#fff);font-variant-numeric:tabular-nums}.bk-ok p{margin:3px 0}" +
    ".bk-tip{font-size:.88rem;margin:12px 0 0;padding:10px 12px;border-radius:10px;background:var(--bg,#fff);border-left:3px solid var(--line,#ccc)}" +
    ".bk details{margin-top:14px;border:1px dashed var(--line,#ccc);border-radius:12px;padding:0 12px}.bk summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600;font-size:.92rem}" +
    ".bk pre{white-space:pre-wrap;font:inherit;font-size:.86rem;margin:0 0 12px;padding:10px;border-radius:8px;background:var(--bg,#fff)}" +
    ".bk-note{font-size:.82rem;color:var(--muted,#666);margin:14px 0 0;text-wrap:pretty}" +
    ".bk-shake{animation:bkS .3s}@keyframes bkS{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}";
  document.head.appendChild(css);

  var ov, box, lastFocus, st;
  function close() {
    if (!ov) return; ov.classList.remove("on"); var o = ov; ov = null;
    setTimeout(function () { o.remove(); }, 220);
    document.removeEventListener("keydown", onKey); document.documentElement.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(e) {
    if (e.key === "Escape") return close();
    if (e.key !== "Tab" || !box) return;
    var f = box.querySelectorAll("button:not(:disabled),input,textarea,a[href],summary");
    if (!f.length) return;
    var a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }

  /* ---------- estado inicial por tipo ---------- */
  function fresh(preset) {
    preset = preset || {};
    var s = { ppl: 2, chips: [], extras: {}, any: false, services: [], items: [], call: true };
    if (K === "cita" && C.services) s.services = preset.service ? [preset.service] : [];
    if (K === "encargo") { s.item = preset.item || (C.items && C.items[0]); s.size = null; }
    if (K === "taller") s.reasons = preset.reason ? [preset.reason] : [];
    if (K === "llevar") s.mode = "Recoger";
    if (preset.extra) s.extras[preset.extra] = true;
    if (preset.group) s.ppl = 0;
    if (preset.share && preset.share.length) s.share = preset.share;
    s.date = preset.date && slots(preset.date, dur(s)).length ? preset.date : firstOpen(dur(s));
    if (preset.franja) s.franja = preset.franja;
    return s;
  }
  function dur(s) { return K === "cita" ? (C.slotDur || 30) : K === "encargo" ? 30 : K === "taller" ? 30 : K === "llevar" ? 30 : 60; }

  function open(preset) {
    lastFocus = document.activeElement;
    st = fresh(preset);
    ov = document.createElement("div"); ov.className = "bk-ov";
    box = document.createElement("div"); box.className = "bk";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "bk-t");
    ov.appendChild(box);
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    document.documentElement.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    form();
    requestAnimationFrame(function () { ov && ov.classList.add("on"); });
  }

  /* ---------- formulario ---------- */
  function dateBlock(hint) {
    var min = iso(now()), max = addDays(min, 60);
    return lab("bk-d", K === "encargo" ? "¿Para qué día?" : K === "taller" ? "¿Qué día puedes traerlo?" : K === "llevar" ? "¿Para cuándo?" : "Día") +
      '<input id="bk-d" type="date" aria-labelledby="bk-d-l" min="' + min + '" max="' + max + '" value="' + st.date + '">' +
      (hint ? '<p class="bk-hint">' + esc(hint) + "</p>" : "") +
      lab("bk-h", K === "encargo" ? "Hora de recogida" : "Hora") + '<div class="bk-slots" aria-live="polite"></div>';
  }
  function who() {
    return lab("bk-n", "Nombre") + '<input id="bk-n" aria-labelledby="bk-n-l" autocomplete="name" maxlength="60" value="' + esc(st.name || "") + '">' +
      lab("bk-tel", "Teléfono") + '<input id="bk-tel" aria-labelledby="bk-tel-l" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" value="' + esc(st.tel || "") + '">' +
      (useApi() ? '<div class="bk-xtra"><label><input type="checkbox" id="bk-ok"' + (st.ok ? " checked" : "") + ">Acepto que " + esc(C.short || C.name) + " use estos datos solo para gestionar esta " + esc(T.what) + ". Se borran solos a los pocos meses." +
        "</label>" + (C.api.privacy ? '<p class="bk-hint" style="margin:4px 0 0"><a href="' + esc(C.api.privacy) + '" target="_blank" rel="noopener">Cómo se tratan tus datos</a></p>' : "") + "</div>" : "");
  }

  /* ---------- envío al panel del negocio (opcional) ---------- */
  function useApi() { return !!(C.api && C.api.base && C.api.business && (K === "mesa" || K === "cita" || K === "encargo")); }
  /* Lo que el panel no sabe guardar (grupos, cualquier hora) sigue por el flujo de siempre. */
  function apiFits() { return useApi() && !!st.time && !(K === "mesa" && st.ppl === 0) && !(K === "cita" && st.any); }
  function apiBody() {
    var extra = [], b = { date: st.date, time: st.time, name: st.name, phone: st.tel, consent: true, party: 1, chips: [], extras: [] };
    st.chips.forEach(function (c) { if ((C.chips || []).indexOf(c) >= 0) b.chips.push(c); else extra.push(c); });
    if (K === "mesa") {
      b.party = st.ppl;
      if (st.zone) b.zone = st.zone;
      (C.extras || []).forEach(function (x) { if (st.extras[x.id]) b.extras.push({ id: x.id, qty: st["q_" + x.id] || x.qty[0] }); });
      if (st.share && st.share.length) extra.push("Para compartir: " + st.share.join(", "));
    } else if (K === "cita") {
      b.service = st.services[0];
      if (st.services.length > 1) extra.push("También: " + st.services.slice(1).join(", "));
    } else {
      b.service = st.item;
      extra.push((C.sizeShort || "Para") + ": " + st.size);
      if (st.msg) extra.push("Texto: «" + st.msg + "»");
    }
    if (st.note) extra.push(st.note);
    b.notes = extra.join(" · ").slice(0, 300);
    return b;
  }
  function apiSend() {
    var go = $(".bk-go"), err = $(".bk-err");
    go.disabled = true; go.textContent = "Enviando…";
    var ctl = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { ctl && ctl.abort(); }, 9000);
    fetch(C.api.base + "/api/t/" + encodeURIComponent(C.api.business) + "/bookings", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(apiBody()), signal: ctl ? ctl.signal : undefined, credentials: "omit"
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) { return { s: res.status, d: d }; });
    }).then(function (r) {
      clearTimeout(timer);
      if (r.s === 201) return doneApi(r.d);
      var e = r.d && r.d.error, f = r.d && r.d.field;
      var msg = e === "slot_unavailable" || e === "full" ? "Esa hora se acaba de quedar sin sitio. Elige otra." :
        e === "too_many_active" ? "Ya tienes varias reservas abiertas con este teléfono. Llama para cambiarlas." :
        e === "invalid" && f === "phone" ? "Pon un teléfono válido." :
        e === "invalid" && f === "name" ? "Pon tu nombre." : "";
      if (!msg) return done();
      go.disabled = false; go.textContent = T.go; err.textContent = msg;
      if (e === "slot_unavailable" || e === "full") { st.time = null; drawSlots(); }
    }).catch(function () { clearTimeout(timer); done(); });
  }
  function doneApi(r) {
    var cal = ics(), ok = r.status === "confirmed";
    var link = C.api.base + "/b/#" + encodeURIComponent(r.id) + "." + encodeURIComponent(r.token);
    box.innerHTML = '<button class="bk-x" type="button" aria-label="Cerrar">×</button>' +
      '<h2 id="bk-t" tabindex="-1">' + (ok ? "¡Confirmada!" : "Recibida") + '</h2><p class="bk-sub">' + esc(C.name) + "</p>" +
      '<div class="bk-ok">' + lines().map(function (l) { return "<p><strong>" + esc(l[0]) + ":</strong> " + esc(l[1]) + "</p>"; }).join("") + "</div>" +
      '<p class="bk-tip">' + (ok ? "Tu " + esc(T.what) + " está confirmada." : esc(C.short || C.name) + " ya la tiene en su panel y te avisa para confirmarla.") + "</p>" +
      (cal ? '<button class="bk-go bk-cal" type="button">Añadir a mi calendario</button>' : "") +
      '<a class="bk-go alt" href="' + esc(link) + '" target="_blank" rel="noopener">Ver o cancelar</a>' +
      '<a class="bk-go alt bk-wa" href="https://wa.me/?text=' + encodeURIComponent((K === "mesa" ? "Mi reserva" : K === "encargo" ? "Mi encargo" : "Mi cita") + " en " + C.name + ":\n" + lines().filter(function (l) { return l[0] !== "Nombre" && l[0] !== "Teléfono"; }).map(function (l) { return "• " + l[0] + ": " + l[1]; }).join("\n") + (C.addr ? "\n" + C.addr : "") + "\nVer o cancelar: " + link) + '" target="_blank" rel="noopener">Enviármelo por WhatsApp</a>' +
      (C.wa ? '<a class="bk-go alt" href="https://wa.me/' + encodeURIComponent(C.wa) + "?text=" + encodeURIComponent("Hola, acabo de " + (K === "mesa" ? "reservar" : K === "encargo" ? "hacer un encargo" : "pedir cita") + " desde la web (ref. " + String(r.id).slice(0, 6).toUpperCase() + "): " + nice(st.date) + (st.time ? " a las " + st.time : "") + ", a nombre de " + st.name + ".") + '" target="_blank" rel="noopener">Escribir a ' + esc(C.short || C.name) + "</a>" : "") +
      '<p class="bk-note">Guarda el enlace de «Ver o cancelar»: sirve para anularla sin llamar.' + (C.api.demo ? " Esto es una demo: la " + esc(T.what) + " ha llegado de verdad al panel de prueba del negocio." : "") + "</p>";
    $(".bk-x").onclick = close;
    var c = $(".bk-cal");
    if (c) c.onclick = function () {
      var blob = new Blob([cal], { type: "text/calendar;charset=utf-8" }), url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = (C.short || "reserva").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".ics";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    };
    $("#bk-t").focus();
  }
  function note(ph) {
    return lab("bk-c", "Algo más", true) + '<textarea id="bk-c" aria-labelledby="bk-c-l" maxlength="400" placeholder="' + esc(ph) + '">' + esc(st.note || "") + "</textarea>";
  }

  function form() {
    var h = '<button class="bk-x" type="button" aria-label="Cerrar">×</button><h2 id="bk-t">' + esc(T.title) + '</h2><p class="bk-sub">' + esc(C.name) + "</p>";
    if (K === "mesa") {
      var ppl = []; for (var i = 1; i <= 8; i++) ppl.push(String(i));
      ppl.push(C.groupLabel || "9 o más");
      h += lab("bk-p", "¿Cuántos sois?") + chipRow("bk-p", ppl, st.ppl === 0 ? ppl[8] : String(st.ppl), false);
      h += '<div class="bk-grp"' + (st.ppl === 0 ? "" : " hidden") + '><p class="bk-l" id="bk-gn-l">Número de personas</p><input id="bk-gn" aria-labelledby="bk-gn-l" type="number" inputmode="numeric" min="9" max="200" value="' + esc(st.gn || "") + '">' +
        (C.groupChips ? lab("bk-gc", "Para el grupo", true) + chipRow("bk-gc", C.groupChips, st.chips, true) : "") +
        '<p class="bk-hint">' + esc(C.groupNote || "Para grupos os llaman para cerrar el menú.") + "</p></div>";
      h += dateBlock();
      if (C.zones) h += lab("bk-z", "¿Dónde?", true) + chipRow("bk-z", C.zones, st.zone || "", false);
      if (st.share && st.share.length) h += lab("bk-s", "Para compartir") + '<p class="bk-hint" style="margin-top:0">' + esc(st.share.join(", ")) + "</p>";
      (C.extras || []).forEach(function (x, j) {
        h += '<div class="bk-xtra"><label><input type="checkbox" data-x="' + j + '"' + (st.extras[x.id] ? " checked" : "") + ">" + esc(x.n) + "</label>" +
          '<p class="bk-hint" style="margin-top:2px">' + esc(x.hint) + '</p><div class="bk-xq" data-xq="' + j + '"' + (st.extras[x.id] ? "" : " hidden") + ">" +
          lab("bk-xq" + j, x.qtyLabel || "Raciones") + chipRow("bk-xq" + j, x.qty, st["q_" + x.id] || x.qty[0], false) + "</div></div>";
      });
      if (C.chips) h += lab("bk-k", "Tenlo en cuenta", true) + chipRow("bk-k", C.chips, st.chips, true);
      h += who() + note("Alergias, cumpleaños, hora de llegada aproximada…");
    } else if (K === "cita") {
      h += lab("bk-sv", "¿Qué te hacemos?") + chipRow("bk-sv", C.services, st.services, true);
      h += '<p class="bk-hint">Puedes elegir más de uno.</p>' + dateBlock();
      h += '<div class="bk-xtra"><label><input type="checkbox" id="bk-any"' + (st.any ? " checked" : "") + ">Me vale cualquier hora ese día</label></div>";
      if (C.chips) h += lab("bk-k", "Tenlo en cuenta", true) + chipRow("bk-k", C.chips, st.chips, true);
      h += who() + note(C.notePh || "Largo del pelo, tono que buscas, alergias…");
    } else if (K === "encargo") {
      h += lab("bk-i", "¿Qué quieres encargar?") + chipRow("bk-i", C.items, st.item, false);
      h += lab("bk-sz", C.sizeLabel || "¿Para cuántas personas?") + chipRow("bk-sz", C.sizes, st.size || "", false);
      h += dateBlock(C.leadHours ? "Con " + (C.leadHours >= 24 ? (C.leadHours / 24) + (C.leadHours === 24 ? " día" : " días") : C.leadHours + " h") + " de antelación como mínimo, para hacerlo con tiempo." : "");
      h += '<div class="bk-msg"' + (/tarta/i.test(st.item || "") ? "" : " hidden") + ">" + lab("bk-m", "Texto en la tarta", true) + '<input id="bk-m" aria-labelledby="bk-m-l" maxlength="40" placeholder="Feliz cumple, Lucía" value="' + esc(st.msg || "") + '"></div>';
      if (C.chips) h += lab("bk-k", "Alergias o preferencias", true) + chipRow("bk-k", C.chips, st.chips, true);
      h += who() + note("Sabor, relleno, decoración…");
    } else if (K === "taller") {
      h += lab("bk-r", "¿Qué le pasa?") + chipRow("bk-r", C.reasons, st.reasons, true);
      h += '<div class="bk-row"><div>' + lab("bk-mt", "Matrícula", true) + '<input id="bk-mt" aria-labelledby="bk-mt-l" maxlength="10" autocapitalize="characters" value="' + esc(st.plate || "") + '"></div><div>' +
        lab("bk-car", "Marca y modelo") + '<input id="bk-car" aria-labelledby="bk-car-l" maxlength="40" placeholder="Seat León 2016" value="' + esc(st.car || "") + '"></div></div>';
      if (C.insurance) h += lab("bk-ins", "¿Va por el seguro?") + chipRow("bk-ins", ["Sí", "No", "No lo sé"], st.ins || "", false);
      h += dateBlock();
      h += '<div class="bk-xtra"><label><input type="checkbox" id="bk-call"' + (st.call ? " checked" : "") + ">Llamadme con el precio antes de empezar</label></div>";
      h += who() + note(C.notePh || "Cuándo empezó, si hace ruido al frenar…");
    } else if (K === "tienda") {
      h += lab("bk-b", "¿Qué buscas?") + '<input id="bk-b" aria-labelledby="bk-b-l" maxlength="120" placeholder="Broca a izquierdas de 6 mm" value="' + esc(st.busco || "") + '">' +
        lab("bk-q", "Cantidad o medida", true) + '<input id="bk-q" aria-labelledby="bk-q-l" maxlength="40" placeholder="2 unidades, 3 m…" value="' + esc(st.qty || "") + '">';
      h += lab("bk-md", "Si lo tenéis…") + chipRow("bk-md", C.modes, st.mode || "", false);
      h += '<div class="bk-when"' + (st.mode && st.mode !== C.modes[0] ? "" : " hidden") + ">" + dateBlock() + "</div>";
      if (C.chips) h += lab("bk-k", "Además", true) + chipRow("bk-k", C.chips, st.chips, true);
      h += who() + '<p class="bk-hint">¿Tienes foto de la pieza? Mándala en el mismo WhatsApp: así te dicen seguro si es esa.</p>';
    } else if (K === "llevar") {
      h += lab("bk-it", "¿Qué te preparamos?") + chipRow("bk-it", C.menu, st.items, true);
      h += lab("bk-md", "¿Cómo?") + chipRow("bk-md", ["Recoger", "A domicilio"], st.mode, false);
      h += '<div class="bk-addr"' + (st.mode === "A domicilio" ? "" : " hidden") + ">" + lab("bk-a", "Dirección") + '<input id="bk-a" aria-labelledby="bk-a-l" autocomplete="street-address" maxlength="120" value="' + esc(st.addr || "") + '"></div>';
      h += dateBlock() + who() + note("Sin cebolla, cantidades, cubiertos…");
    }
    h += '<p class="bk-err" aria-live="assertive"></p><button class="bk-go" type="button">' + esc(T.go) + "</button>";
    box.innerHTML = h;
    wire();
  }

  function wire() {
    $(".bk-x").onclick = close;
    var dIn = $("#bk-d");
    if (dIn) dIn.addEventListener("change", function () { if (dIn.value) { st.date = dIn.value; drawSlots(); } });
    box.addEventListener("click", function (e) {
      var b = e.target.closest(".bk-chips button"); if (!b || b.disabled) return;
      var g = b.parentNode, id = g.dataset.g, v = b.dataset.v, multi = !!g.dataset.m;
      if (multi) b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true");
      else [].forEach.call(g.children, function (c) { c.setAttribute("aria-pressed", c === b && (id === "bk-p" || id === "bk-i" || id === "bk-md" || c.getAttribute("aria-pressed") !== "true")); });
      var on = [].filter.call(g.children, function (c) { return c.getAttribute("aria-pressed") === "true"; }).map(function (c) { return c.dataset.v; });
      if (id === "bk-p") { st.ppl = /\D/.test(v) ? 0 : +v; $(".bk-grp").hidden = st.ppl !== 0; if (!st.ppl) setTimeout(function () { $("#bk-gn").focus(); }, 30); }
      else if (id === "bk-sv") { st.services = on; drawSlots(); }
      else if (id === "bk-r") st.reasons = on;
      else if (id === "bk-k" || id === "bk-gc") { st.chips = [].map.call(box.querySelectorAll('[data-g="bk-k"] [aria-pressed=true],[data-g="bk-gc"] [aria-pressed=true]'), function (c) { return c.dataset.v; }); }
      else if (id === "bk-z") st.zone = on[0] || "";
      else if (id === "bk-i") { st.item = v; var m = $(".bk-msg"); if (m) m.hidden = !/tarta/i.test(v); }
      else if (id === "bk-sz") st.size = on[0] || null;
      else if (id === "bk-ins") st.ins = on[0] || "";
      else if (id === "bk-it") st.items = on;
      else if (id === "bk-md") {
        st.mode = v;
        var w = $(".bk-when"); if (w) w.hidden = v === C.modes[0];
        var a = $(".bk-addr"); if (a) a.hidden = v !== "A domicilio";
        drawSlots();
      } else if (id.indexOf("bk-xq") === 0) { var x = C.extras[+id.slice(5)]; st["q_" + x.id] = on[0] || x.qty[0]; }
      else if (id === "bk-h") { st.time = v; }
    });
    box.querySelectorAll("[data-x]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var x = C.extras[+cb.dataset.x]; st.extras[x.id] = cb.checked;
        box.querySelector('[data-xq="' + cb.dataset.x + '"]').hidden = !cb.checked;
        drawSlots();
      });
    });
    var any = $("#bk-any"); if (any) any.addEventListener("change", function () { st.any = any.checked; drawSlots(); });
    var call = $("#bk-call"); if (call) call.addEventListener("change", function () { st.call = call.checked; });
    drawSlots();
    $(".bk-go").onclick = submit;
    setTimeout(function () { var f = box.querySelector(".bk-chips button,input"); f && f.focus({ preventScroll: true }); }, 60);
  }

  /* Antelación extra: un encargo de cocina (paella, arroz) pide reservar con días. */
  function minDate() {
    var d = 0;
    (C.extras || []).forEach(function (x) { if (st.extras[x.id]) d = Math.max(d, x.minDays || 0); });
    return addDays(iso(now()), d);
  }
  function drawSlots() {
    var sl = $(".bk-slots"); if (!sl) return;
    var md = minDate(), dIn = $("#bk-d");
    if (dIn) dIn.min = md;
    var tooSoon = st.date < md;
    var s = tooSoon ? [] : slots(st.date, dur(st));
    if (s.indexOf(st.time) < 0) st.time = null;
    if (K === "cita" && st.any) { sl.innerHTML = '<p class="bk-hint" style="margin-top:0">Te proponen la primera hora libre de ese día.</p>'; return; }
    if (!s.length) {
      sl.innerHTML = '<p class="bk-hint" style="margin-top:0">' + (tooSoon ? "Ese encargo necesita más antelación. Elige a partir del " + esc(nice(md)) + "." : "Ese día está cerrado o ya no quedan horas. Prueba otro día.") + "</p>";
      return;
    }
    sl.innerHTML = '<div class="bk-chips" role="group" aria-labelledby="bk-h-l" data-g="bk-h">' + s.map(function (t) { return '<button type="button" data-v="' + t + '" aria-pressed="' + (t === st.time) + '">' + t + "</button>"; }).join("") + "</div>";
  }

  function val(id) { var e = $(id); return e ? e.value.trim() : ""; }
  function submit() {
    st.name = val("#bk-n"); st.tel = val("#bk-tel"); st.note = val("#bk-c");
    st.gn = val("#bk-gn"); st.msg = val("#bk-m"); st.plate = val("#bk-mt").toUpperCase(); st.car = val("#bk-car");
    st.busco = val("#bk-b"); st.qty = val("#bk-q"); st.addr = val("#bk-a");
    var okBox = $("#bk-ok"); st.ok = !!(okBox && okBox.checked);
    var needTime = !(K === "cita" && st.any) && !(K === "tienda" && (!st.mode || st.mode === C.modes[0]));
    var e =
      K === "mesa" && st.ppl === 0 && !(+st.gn >= 9) ? "Dinos cuántas personas sois (9 o más)." :
      K === "cita" && !st.services.length ? "Elige qué te hacemos." :
      K === "encargo" && !st.size ? "Elige para cuántas personas." :
      K === "taller" && !st.reasons.length ? "Dinos qué le pasa al coche." :
      K === "taller" && !st.car ? "Pon la marca y el modelo." :
      K === "taller" && C.insurance && !st.ins ? "Dinos si va por el seguro." :
      K === "tienda" && !st.busco ? "Dinos qué buscas." :
      K === "tienda" && !st.mode ? "Elige qué hacemos si lo tienen." :
      K === "llevar" && !st.items.length ? "Elige al menos una cosa." :
      K === "llevar" && st.mode === "A domicilio" && !st.addr ? "Pon la dirección de entrega." :
      needTime && !st.time ? "Elige una hora." :
      !st.name ? "Pon tu nombre." :
      st.tel.replace(/\D/g, "").length < 9 ? "Pon un teléfono válido." :
      apiFits() && !st.ok ? "Marca la casilla para poder enviarla." : "";
    if (e) {
      var p = $(".bk-err"); p.textContent = e; box.classList.remove("bk-shake"); void box.offsetWidth; box.classList.add("bk-shake");
      return;
    }
    if (apiFits()) apiSend(); else done();
  }

  /* ---------- resumen, mensaje y calendario ---------- */
  function pplTxt() { var n = st.ppl === 0 ? +st.gn : st.ppl; return n + (n === 1 ? " persona" : " personas"); }
  function lines() {
    var L = [], when = st.time ? nice(st.date) + " a las " + st.time : nice(st.date) + (K === "cita" && st.any ? ", a cualquier hora" : "");
    if (K === "mesa") {
      L.push(["Día", when], ["Personas", pplTxt() + (st.ppl === 0 ? " (grupo)" : "")]);
      if (st.zone) L.push(["Zona", st.zone]);
      if (st.share && st.share.length) L.push(["Para compartir", st.share.join(", ")]);
      (C.extras || []).forEach(function (x) { if (st.extras[x.id]) L.push(["Encargo", x.n.replace(/^Encargar /i, "") + " · " + (st["q_" + x.id] || x.qty[0]) + " " + (x.unit || "")]); });
    } else if (K === "cita") { L.push(["Servicio", st.services.join(", ")], ["Día", when]); }
    else if (K === "encargo") { L.push(["Encargo", st.item], [C.sizeShort || "Para", st.size], ["Recogida", when]); if (st.msg) L.push(["Texto", "«" + st.msg + "»"]); }
    else if (K === "taller") { L.push(["Motivo", st.reasons.join(", ")], ["Coche", st.car + (st.plate ? " · " + st.plate : "")]); if (st.ins) L.push(["Seguro", st.ins]); L.push(["Lo trae", when], ["Presupuesto", st.call ? "llamar antes de empezar" : "pueden empezar"]); }
    else if (K === "tienda") { L.push(["Busca", st.busco]); if (st.qty) L.push(["Cantidad", st.qty]); L.push(["Si lo hay", st.mode + (st.time ? " · " + when : "")]); }
    else if (K === "llevar") { L.push(["Pedido", st.items.join(", ")], [st.mode === "A domicilio" ? "Entrega" : "Recoge", when]); if (st.addr) L.push(["Dirección", st.addr]); }
    if (st.chips.length) L.push(["Tener en cuenta", st.chips.join(", ")]);
    if (st.note) L.push(["Nota", st.note]);
    L.push(["Nombre", st.name], ["Teléfono", st.tel]);
    return L.filter(function (l) { return l[1]; });
  }
  function message() {
    var intro = { mesa: "quiero reservar mesa", cita: "quiero pedir cita", encargo: "quiero hacer un encargo", taller: "quiero pedir cita para el coche", tienda: "¿tenéis esto?", llevar: "quiero hacer un pedido" }[K];
    return "Hola, " + intro + " (desde la web):\n" + lines().map(function (l) { return "• " + l[0] + ": " + l[1]; }).join("\n");
  }
  function icsEsc(s) { return String(s).replace(/[\\;,]/g, function (c) { return "\\" + c; }).replace(/\r?\n|\r/g, "\\n"); }
  function ics() {
    if (!st.time) return null;
    var a = st.date.replace(/-/g, "") + "T" + st.time.replace(":", "") + "00";
    var len = K === "mesa" ? 90 : K === "cita" ? Math.max(45, 45 * st.services.length) : 30;
    var endM = mins(st.time) + len, end = addDays(st.date, Math.floor(endM / 1440)).replace(/-/g, "") + "T" + hhmm(endM).replace(":", "") + "00";
    var title = { mesa: "Mesa en ", cita: "Cita en ", encargo: "Recoger encargo en ", taller: "Llevar el coche a ", tienda: "Recoger en ", llevar: "Pedido de " }[K] + C.name;
    var alarm = K === "mesa" || K === "llevar" ? "-PT2H" : "-P1D";
    var body = lines().slice(0, -2).map(function (l) { return l[0] + ": " + l[1]; }).join("\n") + "\nSi no puedes ir, avisa al " + C.tel + ".";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HexDrifter//Demo//ES", "BEGIN:VEVENT",
      "UID:" + Date.now() + "@hexdrifter", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART;TZID=Europe/Madrid:" + a, "DTEND;TZID=Europe/Madrid:" + end,
      "SUMMARY:" + icsEsc(title), "LOCATION:" + icsEsc(C.addr || C.name), "DESCRIPTION:" + icsEsc(body),
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(title), "TRIGGER:" + alarm, "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  }

  function done() {
    var msg = message(), cal = ics();
    var waMsg = msg + (K === "tienda" ? "\n(Te mando foto ahora si la tengo)" : K === "taller" && C.insurance ? "\n(Ahora te mando fotos del daño)" : "");
    var act = C.wa
      ? '<a class="bk-go" target="_blank" rel="noopener" href="https://wa.me/' + encodeURIComponent(C.wa) + "?text=" + encodeURIComponent(waMsg) + '">Enviar por WhatsApp</a>'
      : '<a class="bk-go" href="tel:' + esc(C.tel) + '">Llamar para confirmar</a>';
    var tip = {
      mesa: "Si os surge algo, avisad aunque sea a última hora: la mesa queda libre para otra familia.",
      cita: "Si no puedes venir, avisa con tiempo: tu hueco se lo dan a otra persona.",
      encargo: "Te confirman el encargo y, si hace falta, el precio antes de prepararlo.",
      taller: st.call ? "No tocan nada sin llamarte antes con el precio." : "Si ven algo más, te avisan antes de seguir.",
      tienda: "Si no lo tienen, te dicen si lo pueden pedir y cuándo llega.",
      llevar: "Te avisan si algo se va a retrasar."
    }[K];
    var h = '<button class="bk-x" type="button" aria-label="Cerrar">×</button>' +
      '<h2 id="bk-t" tabindex="-1">' + esc(T.ok) + '</h2><p class="bk-sub">' + esc(C.name) + "</p>" +
      '<div class="bk-ok">' + lines().map(function (l) { return "<p><strong>" + esc(l[0]) + ":</strong> " + esc(l[1]) + "</p>"; }).join("") + "</div>" +
      act +
      (cal ? '<button class="bk-go alt bk-cal" type="button">Añadir a mi calendario</button>' : "") +
      '<button class="bk-go alt bk-edit" type="button">Cambiar algo</button>' +
      '<p class="bk-tip">' + esc(tip) + "</p>" +
      "<details><summary>Así le llega a " + esc(C.short || C.name) + "</summary><pre>" + esc(msg) + "</pre></details>" +
      '<p class="bk-note">Esto es una demo. En la web final, cada ' + esc(T.what) + " le llega a " + esc(C.short || C.name) + " al momento" + (C.wa ? " por WhatsApp" : " por WhatsApp o email") +
      ", con todo ordenado y sin coger el teléfono en plena faena. Y el cliente se la apunta en el calendario con aviso.</p>";
    box.innerHTML = h;
    $(".bk-x").onclick = close;
    $(".bk-edit").onclick = form;
    var c = $(".bk-cal");
    if (c) c.onclick = function () {
      var blob = new Blob([cal], { type: "text/calendar;charset=utf-8" }), url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = (C.short || "reserva").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".ics";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    };
    $("#bk-t").focus();
  }

  /* ---------- disparadores ---------- */
  function share() { return [].map.call(document.querySelectorAll(".chips button[aria-pressed=true][data-n]"), function (b) { return b.dataset.n; }); }
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-bk],a");
    if (!t) return;
    var p = t.dataset.bk;
    if (p == null) {
      var h = t.getAttribute("href") || "";
      if (!T.trig.test(t.textContent) || (h.indexOf("tel:") !== 0 && h.indexOf("wa.me") < 0 && h.charAt(0) !== "#")) return;
    }
    e.preventDefault();
    var pre = {};
    if (p) p.split(";").forEach(function (kv) { var a = kv.split("="); pre[a[0]] = a[1] == null ? true : decodeURIComponent(a[1]); });
    if (pre.share) pre.share = share();
    open(pre);
  });
  /* Los formularios de la página abren la ficha con lo ya elegido. */
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f.matches || !f.matches("form[data-intro]")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var pre = {}, g = function (n) { var x = f.querySelector('[name="' + n + '"]'); return x ? x.value : ""; };
    if (g("Servicio")) pre.service = g("Servicio");
    if (g("Encargo")) pre.item = g("Encargo");
    if (g("Día")) pre.date = g("Día");
    lastFocus = f.querySelector("button");
    open(pre);
    if (g("Nombre")) { st.name = g("Nombre"); var n = $("#bk-n"); if (n) n.value = st.name; }
    if (g("Busco")) { st.busco = g("Busco"); var b = $("#bk-b"); if (b) b.value = st.busco; }
    if (g("Coche")) { st.car = g("Coche"); var c = $("#bk-car"); if (c) c.value = st.car; }
    if (g("Daño")) { st.note = g("Daño"); var d = $("#bk-c"); if (d) d.value = st.note; }
  }, true);

  window.BKopen = open;
})();
