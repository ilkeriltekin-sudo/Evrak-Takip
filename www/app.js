(function () {
  "use strict";
  var P = window.EvrakParser;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Depolama ----------
  var KEY = "evrak.v1", KEY_S = "evrak.settings.v1";
  var docs = [];      // gelen evraklar
  var orphans = [];   // eslesmemis cevaplar
  var settings = { url: "", gunler: "3,1,0", saat: "09:00", isGunu: false };
  var filter = "open";

  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || "{}");
      docs = d.docs || []; orphans = d.orphans || [];
      docs.forEach(function (x) { if (!x.updatedAt) x.updatedAt = Date.now(); });
      var s = JSON.parse(localStorage.getItem(KEY_S) || "{}");
      for (var k in s) settings[k] = s[k];
    } catch (e) { docs = []; orphans = []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ docs: docs, orphans: orphans })); }
    catch (e) { toast("Kayıt yazılamadı: " + e.message); }
  }
  function saveSettings() {
    try { localStorage.setItem(KEY_S, JSON.stringify(settings)); } catch (e) {}
  }

  // ---------- Tarih yardimcilari (yerel saat) ----------
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseD(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function today() { return iso(new Date()); }
  function addDays(s, n) { var d = parseD(s); d.setDate(d.getDate() + n); return iso(d); }
  function addBusiness(s, n) {
    var d = parseD(s);
    while (n > 0) { d.setDate(d.getDate() + 1); var w = d.getDay(); if (w !== 0 && w !== 6) n--; }
    return iso(d);
  }
  function diffDays(a, b) { return Math.round((parseD(a) - parseD(b)) / 86400000); }
  function tr(s) { if (!s) return "—"; var p = s.split("-"); return p[2] + "." + p[1] + "." + p[0]; }
  function calcSon(gelis, gun) {
    return settings.isGunu ? addBusiness(gelis, gun) : addDays(gelis, gun);
  }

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

  // ---------- Durum ----------
  function kalan(d) { return d.sonTarih ? diffDays(d.sonTarih, today()) : null; }
  function isOpen(d) { return d.durum !== "Cevaplandı" && d.durum !== "Silindi"; }
  function alive(d) { return d.durum !== "Silindi"; }
  function touch(d) { d.updatedAt = Date.now(); d.synced = false; }
  function isLate(d) { var k = kalan(d); return isOpen(d) && k !== null && k < 0; }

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

  // ---------- Liste ----------
  function render() {
    var open = docs.filter(isOpen), late = docs.filter(isLate);
    var soon = open.filter(function (d) { var k = kalan(d); return k !== null && k >= 0 && k <= 3; });
    $("summary").innerHTML =
      "<div><b>" + open.length + "</b><span>Açık</span></div>" +
      "<div><b>" + soon.length + "</b><span>3 gün içinde</span></div>" +
      "<div><b>" + late.length + "</b><span>Geciken</span></div>";

    var q = $("search").value.trim().toLocaleLowerCase("tr");
    var list;
    if (filter === "orphan") {
      list = orphans.map(function (o, i) { return { o: o, i: i }; });
      $("list").innerHTML = list.length ? list.map(function (x) {
        return '<div class="item" data-orphan="' + x.i + '"><div class="top"><div><div class="idare">' +
          esc(x.o.idare || "Cevap belgesi") + '</div><div class="no">' + esc(x.o.belgeSayisi) +
          '</div></div><span class="badge">Eşleşmemiş</span></div><div class="meta">Okutulma: ' +
          tr(x.o.tarih) + " · dokunun: eşleştir veya sil</div></div>";
      }).join("") : '<div class="empty">Eşleşmemiş cevap yok.</div>';
      return;
    }
    list = docs.filter(function (d) {
      if (!alive(d)) return false;
      if (filter === "open" && !isOpen(d)) return false;
      if (filter === "late" && !isLate(d)) return false;
      if (filter === "done" && isOpen(d)) return false;
      if (q) {
        var hay = (d.idare + " " + d.belgeSayisi + " " + (d.not || "") + " " + (d.cevapBelgeSayisi || "")).toLocaleLowerCase("tr");
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    list.sort(function (a, b) {
      var ka = a.sonTarih || "9999-12-31", kb = b.sonTarih || "9999-12-31";
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    $("list").innerHTML = list.length ? list.map(function (d) {
      return '<div class="item" data-id="' + esc(d.belgeSayisi) + '"><div class="top"><div><div class="idare">' +
        esc(d.idare || "—") + '</div><div class="no">' + esc(d.belgeSayisi) + "</div></div>" + badge(d) +
        '</div><div class="meta">Geliş: ' + tr(d.gelisTarihi) + " · Son: " + tr(d.sonTarih) +
        (d.not ? " · " + esc(d.not) : "") + (d.synced === false ? " · tabloya gönderilmedi" : "") + "</div></div>";
    }).join("") : '<div class="empty">Kayıt yok.</div>';
  }

  // ---------- Tarama ----------
  var Scanner = null;
  var pluginErr = "";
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
  function errMsg(e) {
    if (!e) return "bilinmeyen hata";
    return String(e.message || e.errorMessage || (typeof e === "string" ? e : JSON.stringify(e))).slice(0, 140);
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
      var done = false;
      function fin(v) { if (done) return; done = true; $("pasteOk").onclick = null; dlg.onclose = null; resolve(v); }
      $("pasteOk").onclick = function (e) { e.preventDefault(); var v = $("pasteText").value; dlg.close(); fin(v); };
      dlg.onclose = function () { fin(null); };
      dlg.showModal();
    });
  }

  // ---------- Evrak gir ----------
  async function evrakGir() {
    var text = await scanText(); if (!text) return;
    var p = P.parseQr(text);
    if (!P.isValid(p)) { toast("Bu QR bir e-belge doğrulama kodu gibi görünmüyor."); return; }
    var ex = find(p.belgeSayisi);
    if (ex && alive(ex)) { toast("Bu belge zaten kayıtlı."); openDetail(ex.belgeSayisi); return; }
    if (ex) docs = docs.filter(function (x) { return x !== ex; });
    askNew(p);
  }
  function find(no) { for (var i = 0; i < docs.length; i++) if (docs[i].belgeSayisi === no) return docs[i]; return null; }

  function askNew(p) {
    var dlg = $("dlgNew");
    $("newInfo").innerHTML = "<b>" + esc(p.idare) + "</b><br>" + esc(p.belgeSayisi) +
      "<br>Kod: " + esc(p.kod) + " · Pin: " + esc(p.pin);
    $("newGelis").value = today(); $("newGun").value = ""; $("newTarih").value = ""; $("newNot").value = "";
    document.querySelector('input[name=sureTur][value=gun]').checked = true;
    syncSure();
    dlg.onclose = null;
    $("newOk").onclick = function (e) {
      e.preventDefault();
      var tur = document.querySelector("input[name=sureTur]:checked").value;
      var gelis = $("newGelis").value || today(), gun = null, son = null;
      if (tur === "gun") {
        gun = parseInt($("newGun").value, 10);
        if (!(gun > 0)) { toast("Gün sayısını girin."); return; }
        son = calcSon(gelis, gun);
      } else if (tur === "tarih") {
        son = $("newTarih").value;
        if (!son) { toast("Son tarihi seçin."); return; }
        gun = diffDays(son, gelis);
      }
      var d = { idare: p.idare, belgeSayisi: p.belgeSayisi, adres: p.adres, kod: p.kod, pin: p.pin,
        gelisTarihi: gelis, sureGun: gun, sonTarih: son, not: $("newNot").value.trim(),
        durum: "Bekliyor", cevapBelgeSayisi: "", cevapTarihi: "", cevapKod: "", cevapPin: "", updatedAt: Date.now(), synced: false };
      docs.push(d); save(); dlg.close(); filter = "open"; markChips(); render();
      toast("Kaydedildi" + (son ? ". Son tarih: " + tr(son) : "."));
      afterChange(d);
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

  // ---------- Cevap gir ----------
  async function cevapGir() {
    var text = await scanText(); if (!text) return;
    var p = P.parseQr(text);
    if (!P.isValid(p)) { toast("Bu QR bir e-belge doğrulama kodu gibi görünmüyor."); return; }
    for (var i = 0; i < docs.length; i++) {
      if (!alive(docs[i])) continue;
      if (docs[i].cevapBelgeSayisi === p.belgeSayisi) { toast("Bu cevap zaten bir evraka bağlı."); openDetail(docs[i].belgeSayisi); return; }
      if (docs[i].belgeSayisi === p.belgeSayisi) { toast("Bu bir gelen evrak; cevap değil."); openDetail(docs[i].belgeSayisi); return; }
    }
    askMatch(p, -1);
  }
  // orphanIndex >= 0 ise eslesmemis listesinden gelinmistir
  function askMatch(p, orphanIndex) {
    var open = docs.filter(isOpen), dlg = $("dlgMatch"), sel = open.length === 1 ? open[0].belgeSayisi : null;
    $("matchInfo").innerHTML = "<b>" + esc(p.idare) + "</b><br>" + esc(p.belgeSayisi);
    function paint() {
      $("matchList").innerHTML = open.length ? open.map(function (d) {
        return '<div class="item' + (d.belgeSayisi === sel ? " sel" : "") + '" data-no="' + esc(d.belgeSayisi) +
          '"><div class="idare">' + esc(d.idare) + '</div><div class="no">' + esc(d.belgeSayisi) +
          '</div><div class="meta">' + badge(d) + " Son: " + tr(d.sonTarih) + (d.not ? " · " + esc(d.not) : "") + "</div></div>";
      }).join("") : '<div class="empty">Cevap bekleyen evrak yok.</div>';
    }
    paint();
    $("matchList").onclick = function (e) {
      var it = e.target.closest(".item"); if (!it) return;
      var no = it.getAttribute("data-no");
      if (sel === no) { confirmMatch(no); return; }      // ikinci dokunus onaylar
      sel = no; paint(); toast("Seçildi. Onaylamak için tekrar dokunun.");
    };
    function confirmMatch(no) {
      var d = find(no); if (!d) return;
      dlg.close();
      d.durum = "Cevaplandı"; d.cevapBelgeSayisi = p.belgeSayisi; d.cevapKod = p.kod; d.cevapPin = p.pin;
      d.cevapTarihi = today(); touch(d);
      if (orphanIndex >= 0) orphans.splice(orphanIndex, 1);
      save(); render();
      var geç = d.sonTarih && d.cevapTarihi > d.sonTarih;
      toast("Eşleşti: " + d.belgeSayisi + (geç ? " (gecikmeli cevap)" : ""));
      afterChange(d);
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

  // ---------- Ayrinti ----------
  function openDetail(no) {
    var d = find(no); if (!d) return;
    var f = $("detail");
    f.innerHTML = "<h2>" + esc(d.idare) + "</h2><div>" + badge(d) + "</div><dl class='kv' style='margin-top:10px'>" +
      "<dt>Belge sayısı</dt><dd>" + esc(d.belgeSayisi) + "</dd>" +
      "<dt>Kod</dt><dd>" + esc(d.kod) + "</dd><dt>Pin</dt><dd>" + esc(d.pin) + "</dd>" +
      "<dt>Geliş</dt><dd>" + tr(d.gelisTarihi) + "</dd>" +
      "<dt>Son tarih</dt><dd>" + tr(d.sonTarih) + (d.sureGun ? " (" + d.sureGun + " gün)" : "") + "</dd>" +
      "<dt>Durum</dt><dd>" + esc(d.durum) + "</dd>" +
      "<dt>Cevap belgesi</dt><dd>" + esc(d.cevapBelgeSayisi || "—") + "</dd>" +
      "<dt>Cevap tarihi</dt><dd>" + tr(d.cevapTarihi) + "</dd></dl>" +
      "<label style='margin-top:10px'>Not <input type='text' id='dNot' value='" + esc(d.not || "") + "'></label>" +
      (isOpen(d) ? "<label>Son tarihi değiştir <input type='date' id='dSon' value='" + esc(d.sonTarih || "") + "'></label>" : "") +
      "<div class='row wrap'>" +
      (d.adres ? "<button type='button' id='dOpen' class='ghost'>Doğrulama sayfası</button>" : "") +
      (isOpen(d) ? "<button type='button' id='dDone' class='ghost'>Cevaplandı yap</button>" : "<button type='button' id='dReopen' class='ghost'>Tekrar aç</button>") +
      "<button type='button' id='dDel' class='ghost danger'>Sil</button></div>" +
      "<div class='row'><button value='cancel' class='ghost'>Kapat</button><button type='button' id='dSave' class='primary'>Kaydet</button></div>";
    var dlg = $("dlgDetail");
    $("dSave").onclick = function () {
      d.not = $("dNot").value.trim();
      if ($("dSon") && $("dSon").value !== (d.sonTarih || "")) {
        d.sonTarih = $("dSon").value || null; d.sureGun = d.sonTarih ? diffDays(d.sonTarih, d.gelisTarihi) : null;
      }
      touch(d); save(); dlg.close(); render(); afterChange(d);
    };
    if ($("dOpen")) $("dOpen").onclick = function () { window.open(d.adres, "_blank"); };
    if ($("dDone")) $("dDone").onclick = function () {
      if (!ask("Cevaplandı olarak işaretlensin mi?", "Cevap belgesi okutulmadan işaretlenecek.")) return;
      d.durum = "Cevaplandı"; d.cevapTarihi = today(); touch(d); save(); dlg.close(); render(); afterChange(d);
    };
    if ($("dReopen")) $("dReopen").onclick = function () {
      d.durum = "Bekliyor"; d.cevapTarihi = ""; d.cevapBelgeSayisi = ""; touch(d); save(); dlg.close(); render(); afterChange(d);
    };
    $("dDel").onclick = function () {
      if (!ask("Bu kayıt silinsin mi?", d.belgeSayisi + "\n(Eşitlenen diğer telefonlarda da silinir.)")) return;
      d.durum = "Silindi"; touch(d); save(); dlg.close(); render(); afterChange(d);
    };
    dlg.showModal();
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
    var a = String(settings.gunler || "").split(",").map(function (x) { return parseInt(x.trim(), 10); })
      .filter(function (n) { return n >= 0; });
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
  async function scheduleAll() {
    var L = ln(); if (!native() || !L) return;
    try {
      if (!(await ensurePerm())) return;
      var pend = await L.getPending();
      if (pend.notifications && pend.notifications.length) await L.cancel({ notifications: pend.notifications.map(function (n) { return { id: n.id }; }) });
      var items = [], now = new Date();
      docs.filter(isOpen).forEach(function (d) {
        if (!d.sonTarih) return;
        var base = hash(d.belgeSayisi) * 10, idx = 0;
        offsets().forEach(function (o) {
          var when = at(addDays(d.sonTarih, -o), settings.saat);
          if (when > now && idx < 8) {
            items.push({ id: base + idx, title: o === 0 ? "Bugün son gün" : o + " gün kaldı",
              body: d.idare + " · " + d.belgeSayisi + (d.not ? " · " + d.not : ""),
              schedule: { at: when, allowWhileIdle: true } });
          }
          idx++;
        });
        // Gecikmis veya gecikecek evrak icin her gun hatirlat
        var after = at(addDays(d.sonTarih, 1), settings.saat);
        var first = after > now ? after : at(addDays(today(), 1), settings.saat);
        items.push({ id: base + 9, title: "Cevap süresi geçti",
          body: d.idare + " · " + d.belgeSayisi, schedule: { at: first, every: "day", allowWhileIdle: true } });
      });
      if (items.length) await L.schedule({ notifications: items.slice(0, 60) });
    } catch (e) { toast("Bildirim kurulamadı: " + String(e.message || e).slice(0, 60)); }
  }

  // ---------- Google Sheets ----------
  function rowOf(d) {
    return { belgeSayisi: d.belgeSayisi, idare: d.idare, kod: d.kod, pin: d.pin, adres: d.adres,
      gelisTarihi: d.gelisTarihi, sureGun: d.sureGun == null ? "" : d.sureGun, sonTarih: d.sonTarih || "",
      not: d.not || "", durum: d.durum, cevapBelgeSayisi: d.cevapBelgeSayisi || "", cevapTarihi: d.cevapTarihi || "",
      cevapKod: d.cevapKod || "", cevapPin: d.cevapPin || "", updatedAt: d.updatedAt || 0 };
  }
  var syncing = false, lastSync = 0, syncErr = "";
  function call(body) {
    return fetch(settings.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || "Beklenmeyen yanıt"); return j; });
  }
  function applyRemote(r) {
    var rec = { idare: r.idare || "", belgeSayisi: r.belgeSayisi, adres: r.adres || "", kod: r.kod || "", pin: r.pin || "",
      gelisTarihi: r.gelisTarihi || today(), sureGun: (r.sureGun === "" || r.sureGun == null) ? null : Number(r.sureGun),
      sonTarih: r.sonTarih || null, not: r.not || "",
      durum: ["Bekliyor", "Cevaplandı", "Silindi"].indexOf(r.durum) >= 0 ? r.durum : "Bekliyor",
      cevapBelgeSayisi: r.cevapBelgeSayisi || "", cevapTarihi: r.cevapTarihi || "",
      cevapKod: r.cevapKod || "", cevapPin: r.cevapPin || "", updatedAt: Number(r.updatedAt) || 0, synced: true };
    var l = find(r.belgeSayisi);
    if (!l) { docs.push(rec); return true; }
    if (rec.updatedAt > (l.updatedAt || 0)) { for (var k in rec) l[k] = rec[k]; return true; }
    return false;
  }
  async function fullSync(show) {
    if (!settings.url) { if (show) toast("Önce Ayarlar'dan Apps Script adresini girin."); updateSyncInfo(); return; }
    if (syncing) return;
    syncing = true;
    var changed = false, fail = 0;
    try {
      var j = await call({ action: "list" });
      var seen = {};
      (j.rows || []).forEach(function (r) {
        if (!r.belgeSayisi) return;
        seen[r.belgeSayisi] = 1;
        if (applyRemote(r)) changed = true;
      });
      docs.forEach(function (d) { if (!seen[d.belgeSayisi]) d.synced = false; });
      var pend = docs.filter(function (d) { return d.synced === false; });
      for (var i = 0; i < pend.length; i++) {
        var d = pend[i], u = d.updatedAt;
        try {
          var res = await call({ action: "upsert", row: rowOf(d) });
          if (res.skipped && res.row) { if (applyRemote(res.row)) changed = true; }
          else if (d.updatedAt === u) d.synced = true;
        } catch (e) { fail++; syncErr = errMsg(e); }
      }
      if (!fail) syncErr = "";
      lastSync = Date.now();
    } catch (e) {
      syncErr = errMsg(e);
      if (show) toast("Eşitlenemedi: " + syncErr.slice(0, 60));
    } finally { syncing = false; }
    save(); render(); updateSyncInfo();
    if (changed) scheduleAll();
    if (show && !syncErr) toast("Eşitlendi.");
  }
  function updateSyncInfo() {
    var el = $("syncInfo"); if (!el) return;
    if (!settings.url) { el.textContent = "Tablo bağlantısı kurulmadı; kayıtlar yalnızca bu telefonda tutuluyor."; return; }
    var n = docs.filter(function (d) { return d.synced === false; }).length;
    var t = lastSync ? new Date(lastSync) : null;
    el.textContent = (t ? "Son eşitleme: " + pad(t.getHours()) + ":" + pad(t.getMinutes()) + ". " : "Henüz eşitlenmedi. ") +
      (n ? n + " kayıt gönderilmeyi bekliyor. " : "") + (syncErr ? "Son hata: " + syncErr.slice(0, 80) : "");
  }
  function afterChange(d) { scheduleAll(); if (settings.url) fullSync(false); }

  // ---------- CSV ----------
  function csv() {
    var head = ["Belge Sayısı", "İdare", "Doğrulama Kodu", "Pin", "Doğrulama Adresi", "Geliş Tarihi", "Cevap Süresi (gün)",
      "Son Cevap Tarihi", "Not", "Durum", "Cevap Belge Sayısı", "Cevap Tarihi"];
    function q(v) { v = String(v == null ? "" : v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = [head.join(",")];
    docs.forEach(function (d) {
      if (!alive(d)) return;
      var r = rowOf(d);
      lines.push([r.belgeSayisi, r.idare, r.kod, r.pin, r.adres, r.gelisTarihi, r.sureGun, r.sonTarih, r.not, r.durum, r.cevapBelgeSayisi, r.cevapTarihi].map(q).join(","));
    });
    return lines.join("\n");
  }

  // ---------- Olaylar ----------
  function markChips() {
    document.querySelectorAll("#chips button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-f") === filter); });
  }
  function bind() {
    $("btnIn").onclick = evrakGir;
    $("btnOut").onclick = cevapGir;
    $("search").oninput = render;
    $("chips").onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return; filter = b.getAttribute("data-f"); markChips(); render();
    };
    $("list").onclick = function (e) {
      var it = e.target.closest(".item"); if (!it) return;
      if (it.hasAttribute("data-orphan")) {
        var i = +it.getAttribute("data-orphan"), o = orphans[i];
        if (ask("Bu cevabı bir evrakla eşleştirelim mi?", "İptal derseniz silme seçeneği sorulur.")) askMatch(o, i);
        else if (ask("Eşleşmemiş cevap silinsin mi?", o.belgeSayisi)) { orphans.splice(i, 1); save(); render(); }
        return;
      }
      openDetail(it.getAttribute("data-id"));
    };
    document.querySelectorAll("input[name=sureTur]").forEach(function (r) { r.onchange = syncSure; });
    $("newGun").oninput = syncSure; $("newGelis").onchange = syncSure;

    $("btnSettings").onclick = function () {
      $("setUrl").value = settings.url; $("setGunler").value = settings.gunler; $("setSaat").value = settings.saat;
      $("setIsGunu").checked = !!settings.isGunu; updateSyncInfo(); $("dlgSettings").showModal();
    };
    $("setOk").onclick = function (e) {
      e.preventDefault();
      settings.url = $("setUrl").value.trim(); settings.gunler = $("setGunler").value.trim() || "3,1,0";
      settings.saat = $("setSaat").value || "09:00"; settings.isGunu = $("setIsGunu").checked;
      saveSettings(); $("dlgSettings").close(); toast("Ayarlar kaydedildi."); scheduleAll();
      if (settings.url) fullSync(false);
    };
    $("btnSync").onclick = function () {
      settings.url = $("setUrl").value.trim(); saveSettings(); fullSync(true);
    };
    $("btnTest").onclick = async function () {
      var L = ln(); if (!native() || !L) { toast("Bildirim yalnızca uygulamada çalışır."); return; }
      if (!(await ensurePerm())) { toast("Bildirim izni verilmedi. Telefon ayarlarından açın."); return; }
      try {
        await L.schedule({ notifications: [{ id: 1, title: "Evrak Takip", body: "Deneme bildirimi çalışıyor.", schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] });
        toast("5 saniye içinde bildirim gelecek.");
      } catch (e) { toast("Hata: " + String(e.message || e).slice(0, 60)); }
    };
    $("btnExact").onclick = async function () {
      var L = ln(); if (!native() || !L) { toast("Yalnızca uygulamada çalışır."); return; }
      try {
        var s = await L.checkExactNotificationSetting();
        if (s.exact_alarm === "granted") toast("Tam zamanlı alarm izni zaten açık.");
        else { await L.changeExactNotificationSetting(); }
      } catch (e) { toast("Bu telefonda ayrıca izin gerekmiyor olabilir."); }
    };
    $("btnCsv").onclick = function () { $("csvText").value = csv(); $("dlgCsv").showModal(); };
    $("csvCopy").onclick = function () {
      var t = $("csvText"); t.select();
      try { navigator.clipboard.writeText(t.value).then(function () { toast("Kopyalandı."); }, function () { document.execCommand("copy"); toast("Kopyalandı."); }); }
      catch (e) { try { document.execCommand("copy"); toast("Kopyalandı."); } catch (e2) { toast("Metni elle seçip kopyalayın."); } }
    };
    document.addEventListener("visibilitychange", function () { if (!document.hidden) { render(); if (settings.url) fullSync(false); } });
  }

  window.EvrakApp = { fullSync: fullSync, docs: function () { return docs; }, settings: settings, render: render };
  setInterval(function () { if (!document.hidden && settings.url) fullSync(false); }, 90000);
  load(); bind(); render(); markChips();
  scheduleAll();
  if (settings.url) fullSync(false);
})();
