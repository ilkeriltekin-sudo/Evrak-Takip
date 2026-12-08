// Tarih ve tekrar kurallari (saf fonksiyonlar). Tarayicida window.EvrakRules, Node'da module.exports.
(function (root) {
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseD(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parseD(s); d.setDate(d.getDate() + n); return iso(d); }
  function diffDays(a, b) { return Math.round((parseD(a) - parseD(b)) / 86400000); }

  // Cumartesi veya pazar ise onceki cumaya ceker
  function adjustWeekend(s) {
    var w = parseD(s).getDay();
    if (w === 6) return addDays(s, -1);
    if (w === 0) return addDays(s, -2);
    return s;
  }

  // yil/ay (ay 0-11, tasmalar duzeltilir) icinde "gun" (1-31 veya "son") tarihi; ay kisaysa ayin son gunu
  function dateInMonth(year, month, gun) {
    var first = new Date(year, month, 1);
    var y = first.getFullYear(), m = first.getMonth();
    var last = new Date(y, m + 1, 0).getDate();
    var g = gun === "son" ? last : Math.min(Math.max(parseInt(gun, 10) || 1, 1), last);
    return iso(new Date(y, m, g));
  }

  // tekrar: {tur:"ay", n:1, gun:1|"son"}  veya  {tur:"gun", n:15}
  function nextPeriod(donem, t) {
    if (t.tur === "gun") return addDays(donem, Math.max(parseInt(t.n, 10) || 1, 1));
    var d = parseD(donem);
    return dateInMonth(d.getFullYear(), d.getMonth() + Math.max(parseInt(t.n, 10) || 1, 1), t.gun);
  }

  // from tarihinden (dahil) sonraki ilk donem tarihi
  function firstPeriod(t, from) {
    if (t.tur === "gun") return addDays(from, Math.max(parseInt(t.n, 10) || 1, 1));
    var d = parseD(from), c = dateInMonth(d.getFullYear(), d.getMonth(), t.gun), guard = 0;
    while (adjustWeekend(c) < from && guard++ < 240) {
      var cd = parseD(c);
      c = dateInMonth(cd.getFullYear(), cd.getMonth() + 1, t.gun);
    }
    return c;
  }

  // Cevap veya atlama sonrasi bir sonraki doneme gecis.
  // Siradaki donemin son gunu bugunden once kaldiysa, bugunden sonraki ilk doneme atlar;
  // aradaki donemler "cevapsiz" olarak skipped icinde doner.
  function advance(donem, t, today) {
    var next = nextPeriod(donem, t), skipped = [], guard = 0;
    while (adjustWeekend(next) < today && guard++ < 1200) {
      skipped.push({ donem: next, sonGun: adjustWeekend(next) });
      next = nextPeriod(next, t);
    }
    return { donem: next, son: adjustWeekend(next), skipped: skipped };
  }

  function tekrarMetni(t) {
    if (!t) return "";
    if (t.tur === "gun") return t.n === 7 ? "Her hafta" : "Her " + t.n + " günde bir";
    var g = t.gun === "son" ? "ayın son günü" : "ayın " + t.gun + "'i";
    return (t.n === 1 ? "Her " : "Her " + t.n + " ayda bir ") + g;
  }

  // Gorevlendirme ana akisa dusmeli mi? (suresi gecenler de akista kalir)
  function akistaMi(g, today) {
    if (!g || g.durum !== "Açık" || !g.sureli || !g.bitis) return false;
    return today >= addDays(g.bitis, -(parseInt(g.akisGun, 10) || 0));
  }

  var api = { iso: iso, parseD: parseD, addDays: addDays, diffDays: diffDays, adjustWeekend: adjustWeekend,
    dateInMonth: dateInMonth, nextPeriod: nextPeriod, firstPeriod: firstPeriod, advance: advance,
    tekrarMetni: tekrarMetni, akistaMi: akistaMi };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.EvrakRules = api;
})(typeof window !== "undefined" ? window : globalThis);
