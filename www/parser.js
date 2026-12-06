// QR metnini alanlara ayirir. Tarayicida window.EvrakParser, Node'da module.exports olarak calisir.
(function (root) {
  function norm(s) {
    return String(s || "").replace(/\r/g, "\n").replace(/[ \t ]+/g, " ").trim();
  }

  function parseQr(text) {
    var t = norm(text);
    var out = { idare: "", belgeSayisi: "", adres: "", kod: "", pin: "" };
    if (!t) return out;

    // Basliklar bazen alt satira kayabilir; once tum metni tek satira indirip basliklara gore boluyoruz.
    var flat = t.replace(/\n+/g, " ");
    var labels = [
      ["idare", /Belgeyi\s+üreten\s+idare\s*:/i],
      ["belgeSayisi", /Belge\s+sayısı\s*:/i],
      ["adres", /Belge\s+doğrulama\s+adresi\s*:/i],
      ["kod", /Belge\s+doğrulama\s+kodu\s*:/i],
      ["pin", /\bPin\s*:/i]
    ];
    var hits = [];
    labels.forEach(function (l) {
      var m = l[1].exec(flat);
      if (m) hits.push({ key: l[0], start: m.index, end: m.index + m[0].length });
    });
    hits.sort(function (a, b) { return a.start - b.start; });
    hits.forEach(function (h, i) {
      var to = i + 1 < hits.length ? hits[i + 1].start : flat.length;
      out[h.key] = flat.slice(h.end, to).trim();
    });

    // Adres icindeki bosluklari kaldir (satir kaymasindan olusabilir).
    out.adres = out.adres.replace(/\s+/g, "");
    out.belgeSayisi = out.belgeSayisi.replace(/\s+/g, "");
    out.kod = out.kod.replace(/\s+/g, "");
    out.pin = out.pin.replace(/\s+/g, "");

    // Etiket yoksa ama metin dogrudan bir dogrulama adresiyse kodu adresten al.
    if (!out.adres) {
      var u = /https?:\/\/turkiye\.gov\.tr\/ebd\?[^\s]+/i.exec(flat);
      if (u) out.adres = u[0];
    }
    if (out.adres && !out.kod) {
      var k = /[?&]eD=([A-Za-z0-9]+)/.exec(out.adres);
      if (k) out.kod = k[1];
    }
    if (out.adres && !out.belgeSayisi) {
      // belge sayisi adresten uretilemez; bos birakilir.
    }
    return out;
  }

  function isValid(p) {
    return !!(p && p.belgeSayisi && p.kod);
  }

  var api = { parseQr: parseQr, isValid: isValid };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.EvrakParser = api;
})(typeof window !== "undefined" ? window : globalThis);
