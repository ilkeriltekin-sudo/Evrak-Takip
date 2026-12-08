(function () {
  "use strict";
  var P = window.EvrakParser, R = window.EvrakRules;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Depolama ----------
  var KEY = "evrak.v1", KEY_S = "evrak.settings.v1";
  var docs = [];       // gelen evraklar
  var orphans = [];    // eslesmemis cevaplar
  var people = [];     // personel
  var gorevler = [];   // gorevlendirmeler
  var settings = { url: "", gunler: "3,1,0", saat: "09:00", isGunu: false };
  var filter = "open", gfilter = "all", tab = "e";

  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || "{}");
      docs = d.docs || []; orphans = d.orphans || []; people = d.people || []; gorevler = d.gorevler || [];
      var now = Date.now();
      docs.forEach(function (x) {
        if (!x.updatedAt) x.updatedAt = now;
        if (!x.ilgili) x.ilgili = [];
        if (!x.gecmis) x.gecmis = [];
      });
      people.forEach(function (x) { if (!x.updatedAt) x.updatedAt = now; });
      gorevler.forEach(function (x) { if (!x.updatedAt) x.updatedAt = now; });
      var s = JSON.parse(localStorage.getItem(KEY_S) || "{}");
      for (var k in s) settings[k] = s[k];
    } catch (e) { docs = []; orphans = []; people = []; gorevler = []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ docs: docs, orphans: orphans, people: people, gorevler: gorevler })); }
    catch (e) { toast("Kayıt yazılamadı: " + e.message); }
  }
  function saveSettings() { try { localStorage.setItem(KEY_S, JSON.stringify(settings)); } catch (e) {} }

  // ---------- Tarih yardimcilari ----------
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  var iso = R.iso, parseD = R.parseD, addDays = R.addDays, diffDays = R.diffDays;
  function today() { return iso(new Date()); }
  function addBusiness(s, n) {
    var d = parseD(s);
    while (n > 0) { d.setDate(d.getDate() + 1); var w = d.getDay(); if (w !== 0 && w !== 6) n--; }
    return iso(d);
  }
  function tr(s) { if (!s) return "—"; var p = s.split("-"); return p[2] + "." + p[1] + "." + p[0]; }
  function calcSon(gelis, gun) { return settings.isGunu ? addBusiness(gelis, gun) : addDays(gelis, gun); }

  // ---------- Arayuz yardimcilari ----------
  var toastT;
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function ask(title, msg) { return window.confirm(title + (msg ? "\n\n" + msg : "")); }
  function errMsg(e) {
    if (!e) return "bilinmeyen hata";
    return String(e.message || e.errorMessage || (typeof e === "string" ? e : JSON.stringify(e))).slice(0, 140);
  }
  function initials(n) {
    var p = String(n).trim().split(/\s+/);
    return ((p[0] || "").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toLocaleUpperCase("tr");
  }
  function chip(ad, rol) {
    return '<span class="pchip"><i>' + esc(initials(ad)) + "</i>" + esc(ad) + (rol ? " <small>· " + esc(rol) + "</small>" : "") + "</span>";
  }
  function activeNames() {
    return people.filter(function (p) { return p.durum !== "Silindi"; }).map(function (p) { return p.ad; })
      .sort(function (a, b) { return a.localeCompare(b, "tr"); });
  }

  // ---------- Durum: evrak ----------
  function kalan(d) { return d.sonTarih ? diffDays(d.sonTarih, today()) : null; }
  function isOpen(d) { return d.durum !== "Cevaplandı" && d.durum !== "Silindi"; }
  function alive(d) { return d.durum !== "Silindi"; }
  function touch(d) { d.updatedAt = Date.now(); d.synced = false; }
  function isLate(d) { var k = kalan(d); return isOpen(d) && k !== null && k < 0; }
  function find(no) { for (var i = 0; i < docs.length; i++) if (docs[i].belgeSayisi === no) return docs[i]; return null; }

  function badge(d) {
    if (!isOpen(d)) {
      var geç = d.sonTarih && d.cevapTarihi && d.cevapTarihi > d.sonTarih;
      return '<span class="badge ' + (geç ? "late" : "ok") + '">' + (geç ? "Gecikmeli cevaplandı" : "Cevaplandı") + "</span>";
    }
    var k = kalan(d);
    if (k === null) return '<span class="badge">Süre yok</span>';
    if (k < 0) return '<span class="badge late">' + (-k) + " gün gecikti</span>";
    if (k === 0) return '<span class="badge late">Bugün son gün</span>';
    return '<span class="badge ' + (k <= 3 ? "soon" : "") + '">' + k + " gün kaldı</span>";
  }

  // ---------- Durum: gorevlendirme ----------
  function gAlive(g) { return g.durum !== "Silindi"; }
  function gKalan(g) { return g.sureli && g.bitis ? diffDays(g.bitis, today()) : null; }
  function gDolan(g) { var k = gKalan(g); return g.durum === "Açık" && k !== null && k < 0; }
  function gAkista(g) { return R.akistaMi(g, today()); }
  function findG(id) { for (var i = 0; i < gorevler.length; i++) if (gorevler[i].id === id) return gorevler[i]; return null; }
  function gBadge(g) {
    if (g.durum === "Bitti") return '<span class="badge">Bitti</span>';
    if (!g.sureli) return '<span class="tag n">Süresiz</span>';
    var k = gKalan(g);
    if (k === null) return '<span class="badge">Süreli</span>';
    if (k < 0) return '<span class="badge late">' + (-k) + " gün önce bitti</span>";
    if (k === 0) return '<span class="badge late">Bugün bitiyor</span>';
    return '<span class="badge ' + (k <= 3 ? "soon" : "") + '">' + k + " gün kaldı</span>";
  }
  function gNames(g) { return (g.kisiler || []).map(function (k) { return k.ad; }); }

  // ---------- Kartlar ----------
  function evrakCard(d) {
    var tags = (d.tekrar ? '<span class="tag">↻ ' + esc(R.tekrarMetni(d.tekrar)) + "</span>" : "") +
      (d.ilgili || []).map(function (n) { return chip(n); }).join("");
    return '<div class="item" data-id="' + esc(d.belgeSayisi) + '"><div class="top"><div><div class="idare">' +
      esc(d.idare || "—") + '</div><div class="no">' + esc(d.belgeSayisi) + "</div></div>" + badge(d) +
      '</div><div class="meta">Geliş: ' + tr(d.gelisTarihi) + " · Son: " + tr(d.sonTarih) +
      (d.not ? " · " + esc(d.not) : "") + (d.synced === false ? " · tabloya gönderilmedi" : "") + "</div>" +
      (tags ? '<div class="who">' + tags + "</div>" : "") + "</div>";
  }
  function gorevCard(g, flow) {
    var meta = g.sureli ? "Süreli · " + tr(g.baslangic) + " - " + tr(g.bitis) : "Süresiz · başlangıç " + tr(g.baslangic);
    if (flow) meta = "Görev bitişi: " + tr(g.bitis) + (g.akisGun ? " · akışa " + g.akisGun + " gün önce düştü" : "");
    var no = g.dayanak && g.dayanak.belgeSayisi ? '<div class="no">Dayanak: ' + esc(g.dayanak.belgeSayisi) + "</div>" : "";
    return '<div class="item gorev" data-gid="' + esc(g.id) + '"><div class="top"><div><span class="tag g">Görevlendirme</span><div class="idare">' +
      esc(g.ad) + "</div>" + (flow ? "" : no) + "</div>" + gBadge(g) + '</div><div class="meta">' + esc(meta) +
      (g.synced === false ? " · tabloya gönderilmedi" : "") + (g.not ? " · " + esc(g.not) : "") + "</div>" +
      '<div class="who">' + (g.kisiler || []).map(function (k) { return chip(k.ad, k.rol); }).join("") + "</div>" +
      (flow || gDolan(g) ? '<div class="btns"><button type="button" data-act="uzat" data-gid="' + esc(g.id) + '">Uzat</button>' +
        '<button type="button" data-act="bitir" data-gid="' + esc(g.id) + '">Bitir</button>' +
        (flow && !gDolan(g) ? '<button type="button" data-act="kalsin" data-gid="' + esc(g.id) + '">Kalsın</button>' : "") + "</div>" : "") +
      "</div>";
  }

  // ---------- Evrak listesi (ana akis) ----------
  function render() { renderE(); renderG(); }

  function renderE() {
    var open = docs.filter(isOpen), late = docs.filter(isLate);
    var flowG = gorevler.filter(function (g) { return gAlive(g) && gAkista(g); });
    var soon = open.filter(function (d) { var k = kalan(d); return k !== null && k >= 0 && k <= 3; })
      .length + flowG.filter(function (g) { var k = gKalan(g); return k !== null && k >= 0 && k <= 3; }).length;
    $("summary").innerHTML =
      "<div><b>" + (open.length + flowG.length) + "</b><span>Açık</span></div>" +
      "<div><b>" + soon + "</b><span>3 gün içinde</span></div>" +
      "<div><b>" + (late.length + flowG.filter(gDolan).length) + "</b><span>Geciken</span></div>";

    var q = $("search").value.trim().toLocaleLowerCase("tr");
    if (filter === "orphan") {
      var os = orphans.map(function (o, i) { return { o: o, i: i }; });
      $("list").innerHTML = os.length ? os.map(function (x) {
        return '<div class="item" data-orphan="' + x.i + '"><div class="top"><div><div class="idare">' +
          esc(x.o.idare || "Cevap belgesi") + '</div><div class="no">' + esc(x.o.belgeSayisi) +
          '</div></div><span class="badge">Eşleşmemiş</span></div><div class="meta">Okutulma: ' +
          tr(x.o.tarih) + " · dokunun: eşleştir veya sil</div></div>";
      }).join("") : '<div class="empty">Eşleşmemiş cevap yok.</div>';
      return;
    }
    var items = [];
    docs.forEach(function (d) {
      if (!alive(d)) return;
      if (filter === "open" && !isOpen(d)) return;
      if (filter === "late" && !isLate(d)) return;
      if (filter === "done" && isOpen(d)) return;
      if (q) {
        var hay = (d.idare + " " + d.belgeSayisi + " " + (d.not || "") + " " + (d.cevapBelgeSayisi || "") + " " + (d.ilgili || []).join(" ")).toLocaleLowerCase("tr");
        if (hay.indexOf(q) < 0) return;
      }
      items.push({ key: d.sonTarih || "9999-12-31", html: evrakCard(d) });
    });
    gorevler.forEach(function (g) {
      if (!gAlive(g) || !gAkista(g)) return;
      if (filter === "done") return;
      if (filter === "late" && !gDolan(g)) return;
      if (q) {
        var h2 = (g.ad + " " + gNames(g).join(" ") + " " + ((g.dayanak && g.dayanak.belgeSayisi) || "") + " " + (g.not || "")).toLocaleLowerCase("tr");
        if (h2.indexOf(q) < 0) return;
      }
      items.push({ key: g.bitis || "9999-12-31", html: gorevCard(g, true) });
    });
    items.sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
    $("list").innerHTML = items.length ? items.map(function (x) { return x.html; }).join("") : '<div class="empty">Kayıt yok.</div>';
  }

  // ---------- Gorevlendirmeler sayfasi ----------
  function renderG() {
    var q = $("gsearch").value.trim().toLocaleLowerCase("tr");
    var list = gorevler.filter(function (g) {
      if (!gAlive(g)) return false;
      if (gfilter === "sureli" && !(g.sureli && g.durum === "Açık")) return false;
      if (gfilter === "suresiz" && !(!g.sureli && g.durum === "Açık")) return false;
      if (gfilter === "dolan" && !gDolan(g)) return false;
      if (gfilter === "bitti" && g.durum !== "Bitti") return false;
      if (q) {
        var h = (g.ad + " " + gNames(g).join(" ") + " " + ((g.dayanak && g.dayanak.belgeSayisi) || "") + " " + (g.not || "")).toLocaleLowerCase("tr");
        if (h.indexOf(q) < 0) return false;
      }
      return true;
    });
    list.sort(function (a, b) {
      var ka = a.durum === "Bitti" ? "z" + a.ad : (a.sureli && a.bitis ? a.bitis : "9999-" + a.ad);
      var kb = b.durum === "Bitti" ? "z" + b.ad : (b.sureli && b.bitis ? b.bitis : "9999-" + b.ad);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    $("glist").innerHTML = list.length ? list.map(function (g) { return gorevCard(g, false); }).join("") :
      '<div class="empty">Görevlendirme yok.</div>';
  }

  // ---------- Bilesenler: ilgilenenler secici, tekrar ayari, kisi listesi ----------
  function mountPicker(host, selected) {
    var sel = (selected || []).slice(), names = activeNames();
    sel.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    host.innerHTML = '<div class="muted" style="margin-bottom:4px">İlgilenenler</div>' +
      '<details class="picker"><summary><span class="sum"></span><span aria-hidden="true">▾</span></summary><div class="opts"></div></details>';
    var opts = host.querySelector(".opts"), sum = host.querySelector(".sum");
    opts.innerHTML = names.length ? names.map(function (n) {
      return '<label><input type="checkbox" value="' + esc(n) + '"' + (sel.indexOf(n) >= 0 ? " checked" : "") + ">" + esc(n) + "</label>";
    }).join("") : '<div class="muted" style="padding:10px 12px">Personel listesi boş. Ayarlar &gt; Personel bölümünden ekleyin.</div>';
    function get() {
      return Array.prototype.map.call(opts.querySelectorAll("input:checked"), function (i) { return i.value; });
    }
    function paint() { var s = get(); sum.innerHTML = s.length ? s.map(function (n) { return chip(n); }).join("") : '<span class="ph">Seçilmedi</span>'; }
    opts.onchange = paint; paint();
    return { get: get };
  }

  var tekrarSeq = 0;
  function mountTekrar(host, init) {
    var id = "tk" + (++tekrarSeq), manual = false;
    host.innerHTML = '<div class="tekrar"><label class="hdr"><input type="checkbox" class="tOn"> Tekrar eden evrak</label>' +
      '<div class="opts" hidden>' +
      '<div class="seg"><label class="on"><input type="radio" name="' + id + '" value="ay" checked>Her N ayda bir</label>' +
      '<label><input type="radio" name="' + id + '" value="gun">Her N günde bir</label></div>' +
      '<div class="grid"><label><span class="u">Kaç ayda bir</span><input type="number" class="tN" min="1" value="1" inputmode="numeric"></label>' +
      '<label class="gl">Ayın kaçı<input type="number" class="tGun" min="1" max="31" value="1" inputmode="numeric"></label></div>' +
      '<label class="inline gl"><input type="checkbox" class="tSon"> Ayın son günü</label>' +
      '<label>İlk dönem tarihi (son cevap günü)<input type="date" class="tIlk"></label>' +
      '<p class="muted tInfo"></p></div></div>';
    var box = host.querySelector(".tekrar"), on = host.querySelector(".tOn"), op = host.querySelector(".opts"),
      N = host.querySelector(".tN"), G = host.querySelector(".tGun"), S = host.querySelector(".tSon"),
      I = host.querySelector(".tIlk"), info = host.querySelector(".tInfo");
    function tur() { return host.querySelector('input[name="' + id + '"]:checked').value; }
    function cur() {
      var n = Math.max(parseInt(N.value, 10) || 1, 1);
      return tur() === "gun" ? { tur: "gun", n: n } : { tur: "ay", n: n, gun: S.checked ? "son" : Math.min(Math.max(parseInt(G.value, 10) || 1, 1), 31) };
    }
    function update() {
      var t = tur();
      host.querySelectorAll(".seg label").forEach(function (l) { l.classList.toggle("on", l.querySelector("input").value === t); });
      host.querySelector(".u").textContent = t === "gun" ? "Kaç günde bir" : "Kaç ayda bir";
      host.querySelectorAll(".gl").forEach(function (e) { e.hidden = t === "gun"; });
      G.disabled = S.checked;
      box.classList.toggle("on", on.checked); op.hidden = !on.checked;
      if (!manual && on.checked) I.value = R.firstPeriod(cur(), today());
      if (on.checked && I.value) {
        info.textContent = R.tekrarMetni(cur()) + ". İlk son cevap günü: " + tr(R.adjustWeekend(I.value)) +
          (R.adjustWeekend(I.value) !== I.value ? " (hafta sonuna denk geldiği için önceki cuma)" : "") + ".";
      } else info.textContent = "";
    }
    host.addEventListener("input", function (e) { if (e.target === I) manual = true; update(); });
    host.addEventListener("change", update);
    if (init && init.tekrar) {
      on.checked = true; manual = true;
      var t0 = init.tekrar;
      host.querySelector('input[value="' + t0.tur + '"]').checked = true;
      N.value = t0.n;
      if (t0.tur === "ay") { if (t0.gun === "son") S.checked = true; else G.value = t0.gun; }
      I.value = init.donem || R.firstPeriod(t0, today());
    }
    update();
    return { get: function () { return { on: on.checked, tekrar: cur(), ilk: I.value || R.firstPeriod(cur(), today()) }; } };
  }

  function mountKisiler(host, init) {
    var list = (init || []).map(function (k) { return { ad: k.ad, rol: k.rol || "" }; });
    host.innerHTML = '<div class="muted" style="margin-bottom:4px">Görevlendirilenler</div><div class="kl"></div><select class="kadd"></select>';
    var kl = host.querySelector(".kl"), sel = host.querySelector(".kadd");
    function paint() {
      kl.innerHTML = list.length ? list.map(function (k, i) {
        return '<div class="krow"><span class="kad">' + esc(k.ad) + '</span><input list="roller" data-i="' + i + '" value="' + esc(k.rol) +
          '" placeholder="Rol"><button type="button" class="ghost" data-del="' + i + '" aria-label="Kaldır">×</button></div>';
      }).join("") : '<p class="muted">Henüz kimse eklenmedi.</p>';
      var used = list.map(function (k) { return k.ad; });
      var avail = activeNames().filter(function (n) { return used.indexOf(n) < 0; });
      sel.innerHTML = '<option value="">' + (activeNames().length ? "Personel listesinden kişi ekle…" : "Önce Ayarlar > Personel'e kişi ekleyin") + "</option>" +
        avail.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + "</option>"; }).join("");
    }
    kl.addEventListener("input", function (e) { var i = e.target.getAttribute("data-i"); if (i !== null) list[+i].rol = e.target.value.trim(); });
    kl.addEventListener("click", function (e) {
      var b = e.target.closest("[data-del]"); if (!b) return; list.splice(+b.getAttribute("data-del"), 1); paint();
    });
    sel.addEventListener("change", function () { if (sel.value) { list.push({ ad: sel.value, rol: "" }); paint(); } });
    paint();
    return { get: function () { return list.map(function (k) { return { ad: k.ad, rol: k.rol }; }); } };
  }

  // ---------- Tarama ----------
  var Scanner = null, pluginErr = "";
  function plugin(name) {
    var C = window.Capacitor;
    if (!C) { pluginErr = "Capacitor yok"; return null; }
    try { if (C.Plugins && C.Plugins[name]) return C.Plugins[name]; } catch (e) { pluginErr = errMsg(e); }
    try {
      if (typeof C.registerPlugin === "function") return C.registerPlugin(name);
      pluginErr = "registerPlugin yok";
    } catch (e) { pluginErr = errMsg(e); }
    try { pluginErr += " [kayıtlı: " + Object.keys(C.Plugins || {}).join(",") + "]"; } catch (e) {}
    return null;
  }
  async function scanText() {
    var why = "";
    Scanner = Scanner || plugin("BarcodeScanner");
    var isNat = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
    if (!isNat) why = "uygulama kipinde çalışmıyor";
    else if (!Scanner) why = "tarayıcı eklentisi bulunamadı " + pluginErr;
    else {
      try {
        try {
          var av = await Scanner.isGoogleBarcodeScannerModuleAvailable();
          if (!av.available) {
            try {
              await Scanner.installGoogleBarcodeScannerModule();
              toast("Tarayıcı modülü indiriliyor, yarım dakika sonra tekrar deneyin.");
              return null;
            } catch (e2) { why = "modül indirilemedi: " + errMsg(e2); throw e2; }
          }
        } catch (e1) { if (!why) why = ""; }
        var res = await Scanner.scan({ formats: ["QR_CODE"] });
        if (res && res.barcodes && res.barcodes.length) return res.barcodes[0].rawValue || res.barcodes[0].displayValue || "";
        why = "QR bulunamadı";
      } catch (e) {
        var m = errMsg(e);
        if (/cancel/i.test(m)) return null;
        why = why || m;
      }
    }
    return pasteText(why ? "Kamera açılamadı: " + why : "QR metnini yapıştır");
  }
  function pasteText(title) {
    return new Promise(function (resolve) {
      var dlg = $("dlgPaste"); $("pasteTitle").textContent = title; $("pasteText").value = "";
      $("imgPick").hidden = !window.jsQR; $("imgInfo").textContent = ""; $("pasteImg").value = "";
      var done = false;
      function fin(v) { if (done) return; done = true; $("pasteOk").onclick = null; dlg.onclose = null; resolve(v); }
      $("pasteOk").onclick = function (e) { e.preventDefault(); var v = $("pasteText").value; fin(v); dlg.close(); };
      $("pasteManual").onclick = function () { fin("__MANUAL__"); dlg.close(); };
      dlg.onclose = function () { fin(null); };
      dlg.showModal();
    });
  }
  function decodeImage(file) {
    if (!file || !window.jsQR) return;
    $("imgInfo").textContent = "Okunuyor...";
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var best = null, any = null;
      [1, 0.5, 2, 0.35].forEach(function (sc) {
        if (best) return;
        var w = Math.round(img.width * sc), h = Math.round(img.height * sc);
        if (w < 60 || h < 60 || w > 5000) return;
        var c = document.createElement("canvas"); c.width = w; c.height = h;
        var x = c.getContext("2d"); x.drawImage(img, 0, 0, w, h);
        for (var n = 0; n < 6 && !best; n++) {
          var id = x.getImageData(0, 0, w, h);
          var r = window.jsQR(id.data, w, h, { inversionAttempts: "attemptBoth" });
          if (!r || !r.data) break;
          if (P.isValid(P.parseQr(r.data))) best = r.data;
          else {
            any = any || r.data;
            var L = r.location, xs = [L.topLeftCorner, L.topRightCorner, L.bottomLeftCorner, L.bottomRightCorner];
            var x0 = Math.min.apply(null, xs.map(function (p) { return p.x; })), x1 = Math.max.apply(null, xs.map(function (p) { return p.x; }));
            var y0 = Math.min.apply(null, xs.map(function (p) { return p.y; })), y1 = Math.max.apply(null, xs.map(function (p) { return p.y; }));
            x.fillStyle = "#fff"; x.fillRect(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12);
          }
        }
      });
      URL.revokeObjectURL(url);
      if (best) { $("pasteText").value = best; $("imgInfo").textContent = "QR okundu. Tamam'a basın."; }
      else if (any) { $("pasteText").value = any; $("imgInfo").textContent = "Yalnızca belge bilgisi içermeyen bir QR bulundu. Belgenin doğrulama QR'ını ayrıca kesip deneyin."; }
      else $("imgInfo").textContent = "Görüntüde QR bulunamadı. QR'ı daha büyük ve net kesip deneyin.";
    };
    img.onerror = function () { $("imgInfo").textContent = "Görüntü açılamadı."; };
    img.src = url;
  }
  function askManual(cb) {
    var dlg = $("dlgManual");
    ["mIdare", "mNo", "mKod", "mPin"].forEach(function (i) { $(i).value = ""; });
    $("mOk").onclick = function (e) {
      e.preventDefault();
      var no = $("mNo").value.trim();
      if (!no) { toast("Belge sayısı / evrak no yazın."); return; }
      dlg.close();
      cb({ idare: $("mIdare").value.trim() || "—", belgeSayisi: no, kod: $("mKod").value.trim(), pin: $("mPin").value.trim(), adres: "" });
    };
    dlg.showModal();
  }
  // QR metni: "__MANUAL__" ise elle giris, gecersizse elle girmeyi sorar. Sonuc: p veya null
  function resolveInput(text, cb) {
    if (text === "__MANUAL__") { askManual(cb); return; }
    var p = P.parseQr(text);
    if (P.isValid(p)) { cb(p); return; }
    if (ask("Bu QR bir e-belge doğrulama kodu içermiyor.", "Evrakı elle girmek ister misiniz?")) askManual(cb);
  }
  function askDate(title, initial) {
    return new Promise(function (resolve) {
      var dlg = $("dlgDate"); $("dateTitle").textContent = title; $("dateInput").value = initial || "";
      var done = false;
      function fin(v) { if (done) return; done = true; $("dateOk").onclick = null; dlg.onclose = null; resolve(v); }
      $("dateOk").onclick = function (e) {
        e.preventDefault(); var v = $("dateInput").value;
        if (!v) { toast("Tarih seçin."); return; }
        dlg.close(); fin(v);
      };
      dlg.onclose = function () { fin(null); };
      dlg.showModal();
    });
  }

  // ---------- Evrak gir ----------
  async function evrakGir() {
    var text = await scanText(); if (!text) return;
    resolveInput(text, function (p) {
      var ex = find(p.belgeSayisi);
      if (ex && alive(ex)) { toast("Bu belge zaten kayıtlı."); openDetail(ex.belgeSayisi); return; }
      if (ex) docs = docs.filter(function (x) { return x !== ex; });
      askNew(p);
    });
  }

  function askNew(p) {
    var dlg = $("dlgNew");
    $("newInfo").innerHTML = "<b>" + esc(p.idare) + "</b><br>" + esc(p.belgeSayisi) + "<br>Kod: " + esc(p.kod) + " · Pin: " + esc(p.pin);
    $("newGelis").value = today(); $("newGun").value = ""; $("newTarih").value = ""; $("newNot").value = "";
    document.querySelector('input[name=sureTur][value=gun]').checked = true;
    var tk = mountTekrar($("newTekrarHost"), null), pk = mountPicker($("newIlgiliHost"), []);
    function sureGoster() { $("fsSure").hidden = tk.get().on; }
    $("newTekrarHost").onchange = sureGoster; $("newTekrarHost").oninput = sureGoster; sureGoster();
    syncSure();
    dlg.onclose = null;
    $("newOk").onclick = function (e) {
      e.preventDefault();
      var gelis = $("newGelis").value || today(), gun = null, son = null, tekrar = null, donem = "";
      var t = tk.get();
      if (t.on) {
        tekrar = t.tekrar; donem = t.ilk; son = R.adjustWeekend(donem); gun = diffDays(son, gelis);
      } else {
        var tur = document.querySelector("input[name=sureTur]:checked").value;
        if (tur === "gun") {
          gun = parseInt($("newGun").value, 10);
          if (!(gun > 0)) { toast("Gün sayısını girin."); return; }
          son = calcSon(gelis, gun);
        } else if (tur === "tarih") {
          son = $("newTarih").value;
          if (!son) { toast("Son tarihi seçin."); return; }
          gun = diffDays(son, gelis);
        }
      }
      var d = { idare: p.idare, belgeSayisi: p.belgeSayisi, adres: p.adres, kod: p.kod, pin: p.pin,
        gelisTarihi: gelis, sureGun: gun, sonTarih: son, not: $("newNot").value.trim(),
        durum: "Bekliyor", cevapBelgeSayisi: "", cevapTarihi: "", cevapKod: "", cevapPin: "",
        ilgili: pk.get(), tekrar: tekrar, donemTarihi: donem, gecmis: [], updatedAt: Date.now(), synced: false };
      docs.push(d); save(); dlg.close(); tab = "e"; filter = "open"; markChips(); setTab("e"); render();
      toast("Kaydedildi" + (son ? ". Son tarih: " + tr(son) : "."));
      afterChange();
    };
    dlg.showModal();
  }
  function syncSure() {
    var tur = document.querySelector("input[name=sureTur]:checked").value;
    $("newGun").hidden = tur !== "gun"; $("newTarih").hidden = tur !== "tarih";
    var h = "";
    if (tur === "gun" && parseInt($("newGun").value, 10) > 0) {
      h = "Son cevap tarihi: " + tr(calcSon($("newGelis").value || today(), parseInt($("newGun").value, 10))) +
        (settings.isGunu ? " (iş günü)" : " (takvim günü)");
    }
    $("newHesap").textContent = h;
  }

  // ---------- Tekrarli evrakta donem ilerletme ----------
  function advanceDoc(d, entry) {
    var g = d.gecmis = d.gecmis || [];
    g.push({ donem: d.donemTarihi, sonGun: d.sonTarih, cevapTarihi: entry.atlandi ? "" : today(),
      cevapBelge: entry.cevapBelge || "", atlandi: !!entry.atlandi });
    var a = R.advance(d.donemTarihi, d.tekrar, today());
    a.skipped.forEach(function (s) {
      g.push({ donem: s.donem, sonGun: s.sonGun, cevapTarihi: "", cevapBelge: "", atlandi: true, sebep: "cevap yok" });
    });
    d.donemTarihi = a.donem; d.sonTarih = a.son;
    if (!entry.atlandi) {
      d.cevapBelgeSayisi = entry.cevapBelge || ""; d.cevapKod = entry.cevapKod || ""; d.cevapPin = entry.cevapPin || ""; d.cevapTarihi = today();
    }
    touch(d);
    return a;
  }
  function isReplyUsed(no) {
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i]; if (!alive(d)) continue;
      if (d.cevapBelgeSayisi === no) return d;
      var g = d.gecmis || [];
      for (var j = 0; j < g.length; j++) if (g[j].cevapBelge === no) return d;
    }
    return null;
  }

  // ---------- Cevap gir ----------
  async function cevapGir() {
    var text = await scanText(); if (!text) return;
    resolveInput(text, function (p) {
      var used = isReplyUsed(p.belgeSayisi);
      if (used) { toast("Bu cevap zaten bir evraka bağlı."); openDetail(used.belgeSayisi); return; }
      var own = find(p.belgeSayisi);
      if (own && alive(own)) { toast("Bu bir gelen evrak; cevap değil."); openDetail(own.belgeSayisi); return; }
      askMatch(p, -1);
    });
  }
  function askMatch(p, orphanIndex) {
    var open = docs.filter(isOpen), dlg = $("dlgMatch"), sel = open.length === 1 ? open[0].belgeSayisi : null;
    $("matchInfo").innerHTML = "<b>" + esc(p.idare) + "</b><br>" + esc(p.belgeSayisi);
    function paint() {
      $("matchList").innerHTML = open.length ? open.map(function (d) {
        return '<div class="item' + (d.belgeSayisi === sel ? " sel" : "") + '" data-no="' + esc(d.belgeSayisi) +
          '"><div class="idare">' + esc(d.idare) + '</div><div class="no">' + esc(d.belgeSayisi) +
          '</div><div class="meta">' + badge(d) + " Son: " + tr(d.sonTarih) + (d.not ? " · " + esc(d.not) : "") +
          (d.tekrar ? " · ↻ " + esc(R.tekrarMetni(d.tekrar)) : "") + "</div></div>";
      }).join("") : '<div class="empty">Cevap bekleyen evrak yok.</div>';
    }
    paint();
    $("matchList").onclick = function (e) {
      var it = e.target.closest(".item"); if (!it) return;
      var no = it.getAttribute("data-no");
      if (sel === no) { confirmMatch(no); return; }
      sel = no; paint(); toast("Seçildi. Onaylamak için tekrar dokunun.");
    };
    function confirmMatch(no) {
      var d = find(no); if (!d) return;
      dlg.close();
      var msg;
      if (d.tekrar) {
        var eski = d.sonTarih, a = advanceDoc(d, { cevapBelge: p.belgeSayisi, cevapKod: p.kod, cevapPin: p.pin });
        msg = "Eşleşti. " + tr(eski) + " dönemi cevaplandı; sonraki son gün: " + tr(a.son);
      } else {
        d.durum = "Cevaplandı"; d.cevapBelgeSayisi = p.belgeSayisi; d.cevapKod = p.kod; d.cevapPin = p.pin;
        d.cevapTarihi = today(); touch(d);
        msg = "Eşleşti: " + d.belgeSayisi + (d.sonTarih && d.cevapTarihi > d.sonTarih ? " (gecikmeli cevap)" : "");
      }
      if (orphanIndex >= 0) orphans.splice(orphanIndex, 1);
      save(); render(); toast(msg); afterChange();
    }
    $("matchSaveOrphan").onclick = function (e) {
      e.preventDefault(); dlg.close();
      if (orphanIndex < 0) {
        orphans.push({ idare: p.idare, belgeSayisi: p.belgeSayisi, kod: p.kod, pin: p.pin, adres: p.adres, tarih: today() });
        save(); filter = "orphan"; markChips(); render(); toast("Eşleşmemiş cevap olarak kaydedildi.");
      }
    };
    dlg.onclose = null;
    dlg.showModal();
  }

  // ---------- WhatsApp metni ----------
  function kalanMetni(k) {
    if (k === null) return "";
    if (k < 0) return " (" + (-k) + " gün gecikti)";
    if (k === 0) return " (bugün son gün)";
    return " (" + k + " gün kaldı)";
  }
  function evrakMesaj(d) {
    var k = kalan(d), k0 = k !== null && k < 0;
    var who = (d.ilgili || []).length ? "Sayın " + d.ilgili.join(", ") + "," : "Merhaba,";
    return who + "\n\n" + (k0 ? "Aşağıdaki evrakın cevap süresi geçmiştir." : "Aşağıdaki evrakın cevap süresi yaklaşmaktadır.") + "\n\n" +
      "Gönderen: " + (d.idare || "—") + "\nBelge sayısı: " + d.belgeSayisi + "\n" +
      (d.not ? "Konu: " + d.not + "\n" : "") +
      "Son cevap tarihi: " + tr(d.sonTarih) + kalanMetni(k) + "\n" +
      (d.tekrar ? "Tekrar: " + R.tekrarMetni(d.tekrar) + "\n" : "") +
      "\nBilgilerinize.";
  }
  function gorevMesaj(g) {
    var k = gKalan(g), k0 = k !== null && k < 0;
    var who = gNames(g).length ? "Sayın " + gNames(g).join(", ") + "," : "Merhaba,";
    return who + "\n\n" + (k0 ? "Aşağıdaki görevlendirmenin süresi dolmuştur." : "Aşağıdaki görevlendirmenin bitiş tarihi yaklaşmaktadır.") + "\n\n" +
      "Görev: " + g.ad + "\n" + (g.dayanak && g.dayanak.belgeSayisi ? "Dayanak evrak: " + g.dayanak.belgeSayisi + "\n" : "") +
      "Bitiş tarihi: " + tr(g.bitis) + kalanMetni(k) + "\n" + (g.not ? "Not: " + g.not + "\n" : "") +
      "\nBilgilerinize.";
  }
  function showMsg(text) {
    $("msgText").value = text; $("dlgMsg").showModal();
  }

  // ---------- Evrak ayrintisi ----------
  function openDetail(no) {
    var d = find(no); if (!d) return;
    var f = $("detail"), open = isOpen(d), rec = !!d.tekrar;
    var hist = (d.gecmis || []).slice().reverse().map(function (h) {
      var t = h.atlandi ? (h.sebep === "cevap yok" ? "cevap verilmedi" : "atlandı") :
        tr(h.cevapTarihi) + " tarihinde cevaplandı" + (h.cevapTarihi && h.sonGun && h.cevapTarihi > h.sonGun ? " (gecikmeli)" : "");
      return "<div><b>" + tr(h.donem) + " dönemi</b> · " + esc(t) + (h.cevapBelge ? "<small>" + esc(h.cevapBelge) + "</small>" : "") + "</div>";
    }).join("");
    f.innerHTML = "<h2>" + esc(d.idare) + "</h2><div>" + badge(d) + (rec ? ' <span class="tag">↻ ' + esc(R.tekrarMetni(d.tekrar)) + "</span>" : "") +
      "</div><dl class='kv' style='margin-top:10px'>" +
      "<dt>Belge sayısı</dt><dd>" + esc(d.belgeSayisi) + "</dd>" +
      "<dt>Kod</dt><dd>" + esc(d.kod) + "</dd><dt>Pin</dt><dd>" + esc(d.pin) + "</dd>" +
      "<dt>Geliş</dt><dd>" + tr(d.gelisTarihi) + "</dd>" +
      "<dt>Son tarih</dt><dd>" + tr(d.sonTarih) + (rec ? " (" + tr(d.donemTarihi) + " dönemi)" : (d.sureGun ? " (" + d.sureGun + " gün)" : "")) + "</dd>" +
      "<dt>Durum</dt><dd>" + esc(d.durum) + "</dd>" +
      "<dt>Son cevap</dt><dd>" + esc(d.cevapBelgeSayisi || "—") + (d.cevapTarihi ? " · " + tr(d.cevapTarihi) : "") + "</dd></dl>" +
      "<div id='dIlgili' style='margin-top:10px'></div>" +
      "<label>Not <input type='text' id='dNot' value='" + esc(d.not || "") + "'></label>" +
      (open ? "<label>Son tarihi değiştir <input type='date' id='dSon' value='" + esc(d.sonTarih || "") + "'></label><div id='dTekrar'></div>" : "") +
      (hist ? "<fieldset><legend>Cevap geçmişi</legend><div class='hist'>" + hist + "</div></fieldset>" : "") +
      "<div class='row wrap'>" +
      (open ? "<button type='button' id='dMsg' class='ghost'>WhatsApp metni</button>" : "") +
      (d.adres ? "<button type='button' id='dOpen' class='ghost'>Doğrulama sayfası</button>" : "") +
      (open ? "<button type='button' id='dDone' class='ghost'>" + (rec ? "Bu dönemi cevaplandı say" : "Cevaplandı yap") + "</button>" : "<button type='button' id='dReopen' class='ghost'>Tekrar aç</button>") +
      (open && rec ? "<button type='button' id='dSkip' class='ghost'>Bu dönemi atla</button><button type='button' id='dStop' class='ghost'>Tekrarı bitir</button>" : "") +
      "<button type='button' id='dDel' class='ghost danger'>Sil</button></div>" +
      "<div class='row'><button value='cancel' class='ghost'>Kapat</button><button type='button' id='dSave' class='primary'>Kaydet</button></div>";
    var dlg = $("dlgDetail"), pk = mountPicker($("dIlgili"), d.ilgili || []);
    var tk = open ? mountTekrar($("dTekrar"), { tekrar: d.tekrar, donem: d.donemTarihi }) : null;
    var tk0 = open ? JSON.stringify(tk.get()) : "";
    $("dSave").onclick = function () {
      d.not = $("dNot").value.trim(); d.ilgili = pk.get();
      if (tk && JSON.stringify(tk.get()) !== tk0) {
        var t = tk.get();
        if (t.on) { d.tekrar = t.tekrar; d.donemTarihi = t.ilk; d.sonTarih = R.adjustWeekend(t.ilk); d.sureGun = diffDays(d.sonTarih, d.gelisTarihi); }
        else { d.tekrar = null; d.donemTarihi = ""; }
      }
      if ($("dSon") && $("dSon").value !== (d.sonTarih || "") && !(tk && JSON.stringify(tk.get()) !== tk0)) {
        d.sonTarih = $("dSon").value || null; d.sureGun = d.sonTarih ? diffDays(d.sonTarih, d.gelisTarihi) : null;
      }
      touch(d); save(); dlg.close(); render(); afterChange();
    };
    if ($("dMsg")) $("dMsg").onclick = function () { showMsg(evrakMesaj(d)); };
    if ($("dOpen")) $("dOpen").onclick = function () { window.open(d.adres, "_blank"); };
    if ($("dDone")) $("dDone").onclick = function () {
      if (!ask(rec ? "Bu dönem cevaplandı sayılsın mı?" : "Cevaplandı olarak işaretlensin mi?", "Cevap belgesi okutulmadan işaretlenecek.")) return;
      if (rec) advanceDoc(d, {});
      else { d.durum = "Cevaplandı"; d.cevapTarihi = today(); touch(d); }
      save(); dlg.close(); render(); afterChange();
    };
    if ($("dSkip")) $("dSkip").onclick = function () {
      if (!ask("Bu dönem atlansın mı?", tr(d.sonTarih) + " dönemi cevapsız geçilecek, sonraki döneme geçilecek.")) return;
      var a = advanceDoc(d, { atlandi: true }); save(); dlg.close(); render(); afterChange(); toast("Sonraki son gün: " + tr(a.son));
    };
    if ($("dStop")) $("dStop").onclick = function () {
      if (!ask("Tekrar bitirilsin mi?", "Evrak, mevcut son tarihiyle tek seferlik evrak olarak kalır.")) return;
      d.tekrar = null; d.donemTarihi = ""; touch(d); save(); dlg.close(); render(); afterChange();
    };
    if ($("dReopen")) $("dReopen").onclick = function () {
      d.durum = "Bekliyor"; d.cevapTarihi = ""; d.cevapBelgeSayisi = ""; touch(d); save(); dlg.close(); render(); afterChange();
    };
    $("dDel").onclick = function () {
      if (!ask("Bu kayıt silinsin mi?", d.belgeSayisi + "\n(Eşitlenen diğer telefonlarda da silinir.)")) return;
      d.durum = "Silindi"; touch(d); save(); dlg.close(); render(); afterChange();
    };
    dlg.showModal();
  }

  // ---------- Gorevlendirme: yeni ve ayrinti ----------
  function newId() { return "G" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }

  function openGorev(id) {
    var g = id ? findG(id) : null;
    if (id && !g) return;
    var f = $("gform"), dlg = $("dlgGorev"), dayanak = g && g.dayanak ? JSON.parse(JSON.stringify(g.dayanak)) : null;
    f.innerHTML = "<h2>" + (g ? esc(g.ad) : "Yeni görevlendirme") + "</h2>" +
      (g ? "<div>" + gBadge(g) + "</div>" : "") +
      "<label>Görev adı / konusu<input type='text' id='gAd' value='" + esc(g ? g.ad : "") + "' placeholder='Örn. Sınav gözetmenliği komisyonu'></label>" +
      "<div class='seg' id='gTur'><label class='on'><input type='radio' name='gtur' value='sureli' checked>Süreli</label><label><input type='radio' name='gtur' value='suresiz'>Süresiz</label></div>" +
      "<div class='grid' style='display:grid;grid-template-columns:1fr 1fr;gap:8px'><label>Başlangıç<input type='date' id='gBas' value='" + esc(g ? g.baslangic : today()) + "'></label>" +
      "<label id='gBitL'>Bitiş<input type='date' id='gBit' value='" + esc(g ? g.bitis || "" : "") + "'></label></div>" +
      "<label id='gAkisL'>Bitişten kaç gün önce akışa düşsün?<input type='number' id='gAkis' min='0' inputmode='numeric' value='" + esc(g && g.akisGun != null ? g.akisGun : 7) + "'></label>" +
      "<p class='muted' id='gAkisInfo'></p>" +
      "<div class='muted'>Dayanak evrak</div><div class='dayanak'><button type='button' id='gQr' class='primary'>QR okut</button><div class='txt' id='gDay'></div></div>" +
      "<div id='gKisiler'></div>" +
      "<label>Not <input type='text' id='gNot' value='" + esc(g ? g.not || "" : "") + "'></label>" +
      (g ? "<div class='row wrap'>" + (g.sureli ? "<button type='button' id='gUzat' class='ghost'>Uzat</button>" : "") +
        (g.durum === "Açık" ? "<button type='button' id='gBitir' class='ghost'>Bitir</button>" : "<button type='button' id='gAc' class='ghost'>Tekrar aç</button>") +
        (g.sureli && g.durum === "Açık" ? "<button type='button' id='gSuresiz' class='ghost'>Süresiz yap</button>" : "") +
        (g.sureli ? "<button type='button' id='gMsg' class='ghost'>WhatsApp metni</button>" : "") +
        (dayanak && dayanak.adres ? "<button type='button' id='gDogru' class='ghost'>Doğrulama sayfası</button>" : "") +
        "<button type='button' id='gSil' class='ghost danger'>Sil</button></div>" : "") +
      "<div class='row'><button value='cancel' class='ghost'>Kapat</button><button type='button' id='gSave' class='purple primary' style='background:var(--purple);border-color:var(--purple)'>Kaydet</button></div>";
    var kk = mountKisiler($("gKisiler"), g ? g.kisiler : []);
    function dayYaz() {
      $("gDay").innerHTML = dayanak ? esc(dayanak.belgeSayisi) + ' <b style="color:var(--success)">okundu</b>' : "Okutulmadı (isteğe bağlı)";
    }
    function turGoster() {
      var sureli = document.querySelector("input[name=gtur]:checked").value === "sureli";
      document.querySelectorAll("#gTur label").forEach(function (l) { l.classList.toggle("on", l.querySelector("input").checked); });
      $("gBitL").hidden = !sureli; $("gAkisL").hidden = !sureli; $("gAkisInfo").hidden = !sureli;
      var b = $("gBit").value, n = parseInt($("gAkis").value, 10);
      $("gAkisInfo").textContent = sureli && b && n >= 0 ? tr(addDays(b, -n)) + " tarihinden itibaren ana listede görünür ve bildirim gelir." : "";
    }
    if (g && !g.sureli) document.querySelector("input[name=gtur][value=suresiz]").checked = true;
    dayYaz(); turGoster();
    $("gTur").onchange = turGoster; $("gBit").oninput = turGoster; $("gAkis").oninput = turGoster;
    $("gQr").onclick = async function () {
      var text = await scanText(); if (!text) return;
      resolveInput(text, function (p) {
        dayanak = { belgeSayisi: p.belgeSayisi, kod: p.kod, pin: p.pin, idare: p.idare, adres: p.adres }; dayYaz();
      });
    };
    $("gSave").onclick = function () {
      var ad = $("gAd").value.trim(), sureli = document.querySelector("input[name=gtur]:checked").value === "sureli";
      var kisiler = kk.get(), bit = $("gBit").value;
      if (!ad) { toast("Görev adını yazın."); return; }
      if (!kisiler.length) { toast("En az bir kişi ekleyin."); return; }
      if (sureli && !bit) { toast("Bitiş tarihini seçin."); return; }
      var v = { ad: ad, sureli: sureli, baslangic: $("gBas").value || today(), bitis: sureli ? bit : "",
        akisGun: sureli ? Math.max(parseInt($("gAkis").value, 10) || 0, 0) : 0, dayanak: dayanak, kisiler: kisiler, not: $("gNot").value.trim() };
      if (g) { for (var k in v) g[k] = v[k]; touch(g); }
      else { g = { id: newId(), durum: "Açık" }; for (var k2 in v) g[k2] = v[k2]; touch(g); gorevler.push(g); }
      save(); dlg.close(); setTab("g"); render(); toast("Görevlendirme kaydedildi."); afterChange();
    };
    if (g) {
      if ($("gUzat")) $("gUzat").onclick = async function () {
        var nb = await askDate("Yeni bitiş tarihi", g.bitis); if (!nb) return;
        g.bitis = nb; if (g.durum !== "Açık") g.durum = "Açık"; touch(g); save(); dlg.close(); render(); afterChange(); toast("Bitiş tarihi: " + tr(nb));
      };
      if ($("gBitir")) $("gBitir").onclick = function () {
        if (!ask("Görevlendirme bitirilsin mi?", g.ad)) return; g.durum = "Bitti"; touch(g); save(); dlg.close(); render(); afterChange();
      };
      if ($("gAc")) $("gAc").onclick = function () { g.durum = "Açık"; touch(g); save(); dlg.close(); render(); afterChange(); };
      if ($("gSuresiz")) $("gSuresiz").onclick = function () {
        if (!ask("Süresiz yapılsın mı?", "Ana listeden kalkar, görevlendirmeler sayfasında durur.")) return;
        g.sureli = false; g.bitis = ""; touch(g); save(); dlg.close(); render(); afterChange();
      };
      if ($("gMsg")) $("gMsg").onclick = function () { showMsg(gorevMesaj(g)); };
      if ($("gDogru")) $("gDogru").onclick = function () { window.open(dayanak.adres, "_blank"); };
      $("gSil").onclick = function () {
        if (!ask("Görevlendirme silinsin mi?", g.ad + "\n(Eşitlenen diğer telefonlarda da silinir.)")) return;
        g.durum = "Silindi"; touch(g); save(); dlg.close(); render(); afterChange();
      };
    }
    dlg.showModal();
  }

  async function gorevAksiyon(act, id) {
    var g = findG(id); if (!g) return;
    if (act === "uzat") {
      var nb = await askDate("Yeni bitiş tarihi", g.bitis); if (!nb) return;
      g.bitis = nb; touch(g); save(); render(); afterChange(); toast("Bitiş tarihi: " + tr(nb));
    } else if (act === "bitir") {
      if (!ask("Görevlendirme bitirilsin mi?", g.ad)) return;
      g.durum = "Bitti"; touch(g); save(); render(); afterChange();
    } else if (act === "kalsin") {
      if (!ask("Süresiz olarak kalsın mı?", "Ana listeden kalkar, görevlendirmeler sayfasında süresiz olarak durur.")) return;
      g.sureli = false; g.bitis = ""; touch(g); save(); render(); afterChange();
    }
  }

  // ---------- Personel (Ayarlar) ----------
  function renderPeople() {
    var names = activeNames();
    $("peopleList").innerHTML = names.length ? '<div class="plist">' + names.map(function (n) {
      return '<div class="prow"><span>' + chip(n) + '</span><button type="button" class="ghost danger" data-pdel="' + esc(n) + '">Sil</button></div>';
    }).join("") + "</div>" : '<p class="muted">Henüz kimse eklenmedi.</p>';
  }
  function addPerson() {
    var ad = $("pAd").value.replace(/\s+/g, " ").trim();
    if (!ad) return;
    var low = ad.toLocaleLowerCase("tr"), ex = null;
    people.forEach(function (p) { if (p.ad.toLocaleLowerCase("tr") === low) ex = p; });
    if (ex && ex.durum !== "Silindi") { toast("Bu kişi zaten listede."); return; }
    if (ex) { ex.durum = "Aktif"; ex.ad = ad === ex.ad ? ex.ad : ex.ad; touch(ex); }
    else people.push({ ad: ad, durum: "Aktif", updatedAt: Date.now(), synced: false });
    $("pAd").value = ""; save(); renderPeople(); toast(ad + " eklendi."); $("pAd").focus(); afterChange();
  }

  // ---------- Bildirimler ----------
  var LN = null;
  function ln() { LN = LN || plugin("LocalNotifications"); return LN; }
  function native() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return Math.abs(h) % 200000; }
  function at(dateStr, hhmm) {
    var t = (hhmm || "09:00").split(":"), p = dateStr.split("-");
    return new Date(+p[0], +p[1] - 1, +p[2], +t[0] || 9, +t[1] || 0, 0, 0);
  }
  function offsets() {
    var a = String(settings.gunler || "").split(",").map(function (x) { return parseInt(x.trim(), 10); }).filter(function (n) { return n >= 0; });
    return a.length ? a : [3, 1, 0];
  }
  async function ensurePerm() {
    var L = ln(); if (!native() || !L) return false;
    try {
      var s = await L.checkPermissions();
      if (s.display !== "granted") s = await L.requestPermissions();
      return s.display === "granted";
    } catch (e) { return false; }
  }
  function buildNotifications(now) {
    var items = [];
    docs.filter(isOpen).forEach(function (d) {
      if (!d.sonTarih) return;
      var base = hash(d.belgeSayisi) * 10, idx = 0, who = (d.ilgili || []).length ? " · " + d.ilgili.join(", ") : "";
      var body = d.idare + " · " + d.belgeSayisi + (d.not ? " · " + d.not : "") + who;
      offsets().forEach(function (o) {
        var when = at(addDays(d.sonTarih, -o), settings.saat);
        if (when > now && idx < 8) items.push({ id: base + idx, title: o === 0 ? "Bugün son gün" : o + " gün kaldı", body: body, schedule: { at: when, allowWhileIdle: true } });
        idx++;
      });
      var after = at(addDays(d.sonTarih, 1), settings.saat);
      var first = after > now ? after : at(addDays(today(), 1), settings.saat);
      items.push({ id: base + 9, title: "Cevap süresi geçti", body: body, schedule: { at: first, every: "day", allowWhileIdle: true } });
    });
    gorevler.filter(function (g) { return gAlive(g) && g.durum === "Açık" && g.sureli && g.bitis; }).forEach(function (g) {
      var base = hash("G" + g.id) * 10, idx = 0, seen = {};
      var body = g.ad + " · " + gNames(g).join(", ");
      var dates = [addDays(g.bitis, -(parseInt(g.akisGun, 10) || 0))];
      offsets().forEach(function (o) { dates.push(addDays(g.bitis, -o)); });
      dates.forEach(function (ds) {
        if (seen[ds]) return; seen[ds] = 1;
        var when = at(ds, settings.saat);
        if (when > now && idx < 8) {
          var k = diffDays(g.bitis, ds);
          items.push({ id: base + idx, title: ds === dates[0] && k > 0 ? "Görevlendirme akışa düştü" : (k === 0 ? "Görevlendirme bugün bitiyor" : "Görevlendirme: " + k + " gün kaldı"),
            body: body, schedule: { at: when, allowWhileIdle: true } });
        }
        idx++;
      });
      var after = at(addDays(g.bitis, 1), settings.saat);
      var first = after > now ? after : at(addDays(today(), 1), settings.saat);
      items.push({ id: base + 9, title: "Görevlendirme süresi geçti", body: body, schedule: { at: first, every: "day", allowWhileIdle: true } });
    });
    return items;
  }
  async function scheduleAll() {
    var L = ln(); if (!native() || !L) return;
    try {
      if (!(await ensurePerm())) return;
      var pend = await L.getPending();
      if (pend.notifications && pend.notifications.length) await L.cancel({ notifications: pend.notifications.map(function (n) { return { id: n.id }; }) });
      var items = buildNotifications(new Date());
      if (items.length) await L.schedule({ notifications: items.slice(0, 60) });
    } catch (e) { toast("Bildirim kurulamadı: " + errMsg(e).slice(0, 60)); }
  }

  // ---------- Google Sheets (iki yonlu esitleme) ----------
  var syncing = false, lastSync = 0, syncErr = "";
  function call(body) {
    return fetch(settings.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || "Beklenmeyen yanıt"); return j; });
  }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function normDoc(r) {
    return { idare: r.idare || "", belgeSayisi: r.belgeSayisi, adres: r.adres || "", kod: r.kod || "", pin: r.pin || "",
      gelisTarihi: r.gelisTarihi || today(), sureGun: (r.sureGun === "" || r.sureGun == null) ? null : Number(r.sureGun),
      sonTarih: r.sonTarih || null, not: r.not || "",
      durum: ["Bekliyor", "Cevaplandı", "Silindi"].indexOf(r.durum) >= 0 ? r.durum : "Bekliyor",
      cevapBelgeSayisi: r.cevapBelgeSayisi || "", cevapTarihi: r.cevapTarihi || "", cevapKod: r.cevapKod || "", cevapPin: r.cevapPin || "",
      ilgili: arr(r.ilgili), tekrar: r.tekrar || null, donemTarihi: r.donemTarihi || "", gecmis: arr(r.gecmis),
      updatedAt: Number(r.updatedAt) || 0, synced: true };
  }
  function normPerson(r) { return { ad: r.ad, durum: r.durum === "Silindi" ? "Silindi" : "Aktif", updatedAt: Number(r.updatedAt) || 0, synced: true }; }
  function normGorev(r) {
    return { id: r.id, ad: r.ad || "", sureli: r.sureli !== false, baslangic: r.baslangic || today(), bitis: r.bitis || "",
      akisGun: Number(r.akisGun) || 0, dayanak: r.dayanak || null, kisiler: arr(r.kisiler), not: r.not || "",
      durum: ["Açık", "Bitti", "Silindi"].indexOf(r.durum) >= 0 ? r.durum : "Açık", updatedAt: Number(r.updatedAt) || 0, synced: true };
  }
  function rowOf(d) {
    return { belgeSayisi: d.belgeSayisi, idare: d.idare, kod: d.kod, pin: d.pin, adres: d.adres,
      gelisTarihi: d.gelisTarihi, sureGun: d.sureGun == null ? "" : d.sureGun, sonTarih: d.sonTarih || "",
      not: d.not || "", durum: d.durum, cevapBelgeSayisi: d.cevapBelgeSayisi || "", cevapTarihi: d.cevapTarihi || "",
      cevapKod: d.cevapKod || "", cevapPin: d.cevapPin || "", updatedAt: d.updatedAt || 0,
      ilgili: d.ilgili || [], tekrar: d.tekrar || null, donemTarihi: d.donemTarihi || "", gecmis: d.gecmis || [] };
  }
  function gRowOf(g) {
    return { id: g.id, ad: g.ad, sureli: !!g.sureli, baslangic: g.baslangic || "", bitis: g.bitis || "", akisGun: g.akisGun || 0,
      dayanak: g.dayanak || null, kisiler: g.kisiler || [], not: g.not || "", durum: g.durum, updatedAt: g.updatedAt || 0 };
  }
  function pRowOf(p) { return { ad: p.ad, durum: p.durum, updatedAt: p.updatedAt || 0 }; }

  var SPECS = [
    { tip: "belge", rows: "rows", arr: function () { return docs; }, key: function (x) { return x.belgeSayisi; }, norm: normDoc, row: rowOf },
    { tip: "kisi", rows: "kisiler", arr: function () { return people; }, key: function (x) { return x.ad; }, norm: normPerson, row: pRowOf },
    { tip: "gorev", rows: "gorevler", arr: function () { return gorevler; }, key: function (x) { return x.id; }, norm: normGorev, row: gRowOf }
  ];
  function applyRemote(sp, r) {
    var rec = sp.norm(r), k = sp.key(rec), list = sp.arr(), l = null;
    for (var i = 0; i < list.length; i++) if (sp.key(list[i]) === k) { l = list[i]; break; }
    if (!l) { list.push(rec); return true; }
    if (rec.updatedAt > (l.updatedAt || 0)) { for (var f in rec) l[f] = rec[f]; return true; }
    return false;
  }
  async function fullSync(show) {
    if (!settings.url) { if (show) toast("Önce Ayarlar'dan Apps Script adresini girin."); updateSyncInfo(); return; }
    if (syncing) return;
    syncing = true;
    var changed = false, fail = 0;
    try {
      var j = await call({ action: "list" });
      SPECS.forEach(function (sp) {
        var seen = {};
        arr(j[sp.rows]).forEach(function (r) {
          var k = sp.key(r); if (!k) return;
          seen[k] = 1; if (applyRemote(sp, r)) changed = true;
        });
        sp.arr().forEach(function (x) { if (!seen[sp.key(x)]) x.synced = false; });
      });
      for (var s = 0; s < SPECS.length; s++) {
        var sp2 = SPECS[s], pend = sp2.arr().filter(function (x) { return x.synced === false; });
        for (var i = 0; i < pend.length; i++) {
          var x = pend[i], u = x.updatedAt;
          try {
            var res = await call({ action: "upsert", tip: sp2.tip, row: sp2.row(x) });
            if (res.skipped && res.row) { if (applyRemote(sp2, res.row)) changed = true; }
            else if (x.updatedAt === u) x.synced = true;
          } catch (e) { fail++; syncErr = errMsg(e); }
        }
      }
      if (!fail) syncErr = "";
      lastSync = Date.now();
    } catch (e) {
      syncErr = errMsg(e);
      if (show) toast("Eşitlenemedi: " + syncErr.slice(0, 60));
    } finally { syncing = false; }
    save(); render(); updateSyncInfo(); if (!$("dlgSettings").open === false) renderPeople();
    if (changed) scheduleAll();
    if (show && !syncErr) toast("Eşitlendi.");
  }
  function pendingCount() {
    var n = 0; SPECS.forEach(function (sp) { n += sp.arr().filter(function (x) { return x.synced === false; }).length; }); return n;
  }
  function updateSyncInfo() {
    var el = $("syncInfo"); if (!el) return;
    if (!settings.url) { el.textContent = "Tablo bağlantısı kurulmadı; kayıtlar yalnızca bu telefonda tutuluyor."; return; }
    var n = pendingCount(), t = lastSync ? new Date(lastSync) : null;
    el.textContent = (t ? "Son eşitleme: " + pad(t.getHours()) + ":" + pad(t.getMinutes()) + ". " : "Henüz eşitlenmedi. ") +
      (n ? n + " kayıt gönderilmeyi bekliyor. " : "") + (syncErr ? "Son hata: " + syncErr.slice(0, 80) : "");
  }
  function afterChange() { scheduleAll(); if (settings.url) fullSync(false); }

  // ---------- CSV ----------
  function csv() {
    var head = ["Belge Sayısı", "İdare", "Doğrulama Kodu", "Pin", "Doğrulama Adresi", "Geliş Tarihi", "Cevap Süresi (gün)",
      "Son Cevap Tarihi", "Not", "Durum", "Cevap Belge Sayısı", "Cevap Tarihi", "İlgilenenler", "Tekrar"];
    function q(v) { v = String(v == null ? "" : v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = [head.join(",")];
    docs.forEach(function (d) {
      if (!alive(d)) return;
      var r = rowOf(d);
      lines.push([r.belgeSayisi, r.idare, r.kod, r.pin, r.adres, r.gelisTarihi, r.sureGun, r.sonTarih, r.not, r.durum,
        r.cevapBelgeSayisi, r.cevapTarihi, (d.ilgili || []).join("; "), d.tekrar ? R.tekrarMetni(d.tekrar) : ""].map(q).join(","));
    });
    return lines.join("\n");
  }

  // ---------- Olaylar ----------
  function markChips() {
    document.querySelectorAll("#chips button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-f") === filter); });
    document.querySelectorAll("#gchips button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-f") === gfilter); });
  }
  function setTab(t) {
    tab = t;
    $("viewE").hidden = t !== "e"; $("viewG").hidden = t !== "g";
    document.querySelectorAll("#tabs button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-tab") === t); });
  }
  function bind() {
    $("pasteImg").onchange = function () { decodeImage(this.files[0]); };
    $("dlgPaste").addEventListener("paste", function (e) {
      var items = (e.clipboardData && e.clipboardData.items) || [];
      for (var i = 0; i < items.length; i++) if (items[i].type.indexOf("image") === 0) { e.preventDefault(); decodeImage(items[i].getAsFile()); return; }
    });
    $("btnIn").onclick = evrakGir;
    $("btnOut").onclick = cevapGir;
    $("btnGNew").onclick = function () { openGorev(null); };
    $("search").oninput = renderE; $("gsearch").oninput = renderG;
    $("tabs").onclick = function (e) { var b = e.target.closest("button"); if (b) { setTab(b.getAttribute("data-tab")); render(); } };
    $("chips").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; filter = b.getAttribute("data-f"); markChips(); renderE(); };
    $("gchips").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; gfilter = b.getAttribute("data-f"); markChips(); renderG(); };
    function listClick(e) {
      var act = e.target.closest("[data-act]");
      if (act) { gorevAksiyon(act.getAttribute("data-act"), act.getAttribute("data-gid")); return; }
      var it = e.target.closest(".item"); if (!it) return;
      if (it.hasAttribute("data-orphan")) {
        var i = +it.getAttribute("data-orphan"), o = orphans[i];
        if (ask("Bu cevabı bir evrakla eşleştirelim mi?", "İptal derseniz silme seçeneği sorulur.")) askMatch(o, i);
        else if (ask("Eşleşmemiş cevap silinsin mi?", o.belgeSayisi)) { orphans.splice(i, 1); save(); render(); }
        return;
      }
      if (it.hasAttribute("data-gid")) { openGorev(it.getAttribute("data-gid")); return; }
      openDetail(it.getAttribute("data-id"));
    }
    $("list").onclick = listClick; $("glist").onclick = listClick;
    document.querySelectorAll("input[name=sureTur]").forEach(function (r) { r.onchange = syncSure; });
    $("newGun").oninput = syncSure; $("newGelis").onchange = syncSure;

    $("btnSettings").onclick = function () {
      $("setUrl").value = settings.url; $("setGunler").value = settings.gunler; $("setSaat").value = settings.saat;
      $("setIsGunu").checked = !!settings.isGunu; renderPeople(); updateSyncInfo(); $("dlgSettings").showModal();
    };
    $("pAdd").onclick = addPerson;
    $("pAd").onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); addPerson(); } };
    $("peopleList").onclick = function (e) {
      var b = e.target.closest("[data-pdel]"); if (!b) return;
      var ad = b.getAttribute("data-pdel");
      if (!ask("Kişi silinsin mi?", ad + "\nEski evraklarda adı kalır, yeni kayıtlarda seçilemez.")) return;
      people.forEach(function (p) { if (p.ad === ad) { p.durum = "Silindi"; touch(p); } });
      save(); renderPeople(); afterChange();
    };
    $("setOk").onclick = function (e) {
      e.preventDefault();
      settings.url = $("setUrl").value.trim(); settings.gunler = $("setGunler").value.trim() || "3,1,0";
      settings.saat = $("setSaat").value || "09:00"; settings.isGunu = $("setIsGunu").checked;
      saveSettings(); $("dlgSettings").close(); toast("Ayarlar kaydedildi."); scheduleAll();
      if (settings.url) fullSync(false);
    };
    $("btnSync").onclick = function () { settings.url = $("setUrl").value.trim(); saveSettings(); fullSync(true); };
    $("btnTest").onclick = async function () {
      var L = ln(); if (!native() || !L) { toast("Bildirim yalnızca uygulamada çalışır."); return; }
      if (!(await ensurePerm())) { toast("Bildirim izni verilmedi. Telefon ayarlarından açın."); return; }
      try {
        await L.schedule({ notifications: [{ id: 1, title: "Evrak Takip", body: "Deneme bildirimi çalışıyor.", schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] });
        toast("5 saniye içinde bildirim gelecek.");
      } catch (e) { toast("Hata: " + errMsg(e).slice(0, 60)); }
    };
    $("btnExact").onclick = async function () {
      var L = ln(); if (!native() || !L) { toast("Yalnızca uygulamada çalışır."); return; }
      try {
        var s = await L.checkExactNotificationSetting();
        if (s.exact_alarm === "granted") toast("Tam zamanlı alarm izni zaten açık.");
        else { await L.changeExactNotificationSetting(); }
      } catch (e) { toast("Bu telefonda ayrıca izin gerekmiyor olabilir."); }
    };
    $("msgCopy").onclick = function () {
      var t = $("msgText"); t.select();
      try { navigator.clipboard.writeText(t.value).then(function () { toast("Kopyalandı."); }, function () { document.execCommand("copy"); toast("Kopyalandı."); }); }
      catch (e) { try { document.execCommand("copy"); toast("Kopyalandı."); } catch (e2) { toast("Metni elle seçip kopyalayın."); } }
    };
    $("msgWa").onclick = function () { window.open("https://wa.me/?text=" + encodeURIComponent($("msgText").value), "_blank"); };
    $("btnCsv").onclick = function () { $("csvText").value = csv(); $("dlgCsv").showModal(); };
    $("csvCopy").onclick = function () {
      var t = $("csvText"); t.select();
      try { navigator.clipboard.writeText(t.value).then(function () { toast("Kopyalandı."); }, function () { document.execCommand("copy"); toast("Kopyalandı."); }); }
      catch (e) { try { document.execCommand("copy"); toast("Kopyalandı."); } catch (e2) { toast("Metni elle seçip kopyalayın."); } }
    };
    document.addEventListener("visibilitychange", function () { if (!document.hidden) { render(); if (settings.url) fullSync(false); } });
  }

  window.EvrakApp = {
    fullSync: fullSync, render: render, advanceDoc: advanceDoc, buildNotifications: buildNotifications, evrakMesaj: evrakMesaj, gorevMesaj: gorevMesaj,
    state: function () { return { docs: docs, people: people, gorevler: gorevler, orphans: orphans }; },
    settings: settings, setTab: setTab
  };
  setInterval(function () { if (!document.hidden && settings.url) fullSync(false); }, 90000);
  load(); bind(); setTab("e"); render(); markChips();
  scheduleAll();
  if (settings.url) fullSync(false);
})();
