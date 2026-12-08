// Evrak Takip - Google Apps Script (iki yönlü eşitleme: evrak, personel, görevlendirme)
// Kurulum: tabloyu açın, Uzantılar > Apps Script, bu kodun tamamını yapıştırın, kaydedin.
// Dağıt > Yeni dağıtım > Web uygulaması: "Şu kullanıcı olarak çalıştır: Ben", "Erişimi olanlar: Herkes".
// Güncelleme için: Dağıt > Dağıtımları yönet > kalem simgesi > Sürüm: Yeni sürüm > Dağıt (adres değişmez).

// ---------------- Sayfa tanımları ----------------
var BELGE_BASLIK = ["Belge Sayısı", "İdare", "Doğrulama Kodu", "Pin", "Doğrulama Adresi",
  "Geliş Tarihi", "Cevap Süresi (gün)", "Son Cevap Tarihi", "Not", "Durum",
  "Cevap Belge Sayısı", "Cevap Tarihi", "Kalan Gün", "Güncelleme (ms)", "Cevap Kodu", "Cevap Pin",
  "İlgilenenler", "Tekrar (ay;N;gün | gun;N)", "Dönem Tarihi", "Cevap Geçmişi"];
var GOREV_BASLIK = ["Görev No", "Görev Adı", "Tür", "Başlangıç", "Bitiş", "Akışa Düşme (gün önce)",
  "Dayanak Belge Sayısı", "Dayanak Kod", "Dayanak Pin", "Dayanak İdare", "Dayanak Adres",
  "Kişiler (rol)", "Not", "Durum", "Güncelleme (ms)"];
var KISI_BASLIK = ["Ad Soyad", "Durum", "Güncelleme (ms)"];

var TIPLER = {
  belge: { sayfa: "Belgeler", baslik: BELGE_BASLIK, guncel: 14, oku: belgeNesne_, yaz: belgeSatir_ },
  gorev: { sayfa: "Görevlendirmeler", baslik: GOREV_BASLIK, guncel: 15, oku: gorevNesne_, yaz: gorevSatir_ },
  kisi:  { sayfa: "Personel", baslik: KISI_BASLIK, guncel: 3, oku: kisiNesne_, yaz: kisiSatir_ }
};

function sayfa_(tip) {
  var T = TIPLER[tip], ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(T.sayfa) || ss.insertSheet(T.sayfa);
  var n = T.baslik.length;
  var mevcut = sh.getLastRow() > 0 ? sh.getRange(1, 1, 1, n).getValues()[0].join("|") : "";
  if (mevcut !== T.baslik.join("|")) {
    sh.getRange(1, 1, 1, n).setNumberFormat("@").setValues([T.baslik]).setFontWeight("bold");
    sh.setFrozenRows(1);
    if (tip === "belge") {
      ["A:A", "C:D", "O:P", "R:R", "T:T"].forEach(function (a) { sh.getRange(a).setNumberFormat("@"); });
      ["F:F", "H:H", "L:L", "S:S"].forEach(function (a) { sh.getRange(a).setNumberFormat("dd.MM.yyyy"); });
      sh.getRange("N:N").setNumberFormat("0");
      var alan = [sh.getRange("A2:T1000")];
      var k0 = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$J2="Silindi"')
        .setBackground("#e3e3e3").setFontColor("#888888").setRanges(alan).build();
      var k1 = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($J2<>"Cevaplandı",$M2<>"",$M2<0)')
        .setBackground("#f8d7d3").setRanges(alan).build();
      var k2 = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($J2<>"Cevaplandı",$M2<>"",$M2>=0,$M2<=3)')
        .setBackground("#fdebc8").setRanges(alan).build();
      var k3 = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$J2="Cevaplandı"')
        .setBackground("#d9f0e1").setRanges(alan).build();
      sh.setConditionalFormatRules([k0, k1, k2, k3]);
    } else if (tip === "gorev") {
      ["A:A", "G:I"].forEach(function (a) { sh.getRange(a).setNumberFormat("@"); });
      ["D:E"].forEach(function (a) { sh.getRange(a).setNumberFormat("dd.MM.yyyy"); });
      sh.getRange("O:O").setNumberFormat("0");
      var g1 = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$N2="Silindi"')
        .setBackground("#e3e3e3").setFontColor("#888888").setRanges([sh.getRange("A2:O1000")]).build();
      var g2 = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$N2="Bitti"')
        .setBackground("#d9f0e1").setRanges([sh.getRange("A2:O1000")]).build();
      sh.setConditionalFormatRules([g1, g2]);
    } else {
      sh.getRange("A:A").setNumberFormat("@");
      sh.getRange("C:C").setNumberFormat("0");
    }
  }
  return sh;
}

// ---------------- Dönüştürücüler ----------------
function tarihGirdi_(s) {
  if (!s) return "";
  var p = String(s).split("-");
  if (p.length !== 3) return s;
  return new Date(+p[0], +p[1] - 1, +p[2]);
}
function tarihCikti_(v) {
  if (!v) return "";
  if (Object.prototype.toString.call(v) === "[object Date]") {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  var m = /^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/.exec(String(v).trim());
  if (m) return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
  return String(v);
}
function metin_(v) { return v === null || v === undefined ? "" : String(v); }

function tekrarYaz_(t) {
  if (!t) return "";
  return t.tur === "gun" ? "gun;" + t.n : "ay;" + t.n + ";" + t.gun;
}
function tekrarOku_(s) {
  var p = metin_(s).split(";");
  if (p[0] === "gun" && Number(p[1]) > 0) return { tur: "gun", n: Number(p[1]) };
  if (p[0] === "ay" && Number(p[1]) > 0) return { tur: "ay", n: Number(p[1]), gun: p[2] === "son" ? "son" : (Number(p[2]) || 1) };
  return null;
}
function listeOku_(s) {
  return metin_(s).split(",").map(function (x) { return x.trim(); }).filter(function (x) { return x; });
}

// --- belge ---
function belgeSatir_(r) {
  return [r.belgeSayisi, r.idare, r.kod, r.pin, r.adres,
    tarihGirdi_(r.gelisTarihi), r.sureGun, tarihGirdi_(r.sonTarih), r.not, r.durum,
    r.cevapBelgeSayisi, tarihGirdi_(r.cevapTarihi), "", Number(r.updatedAt) || Date.now(),
    r.cevapKod || "", r.cevapPin || "",
    (r.ilgili || []).join(", "), tekrarYaz_(r.tekrar), tarihGirdi_(r.donemTarihi),
    (r.gecmis && r.gecmis.length) ? JSON.stringify(r.gecmis) : ""];
}
function belgeNesne_(v) {
  var gecmis = [];
  try { gecmis = v[19] ? JSON.parse(v[19]) : []; } catch (e) { gecmis = []; }
  return {
    belgeSayisi: metin_(v[0]), idare: v[1], kod: metin_(v[2]), pin: metin_(v[3]), adres: v[4],
    gelisTarihi: tarihCikti_(v[5]), sureGun: v[6], sonTarih: tarihCikti_(v[7]), not: v[8], durum: v[9],
    cevapBelgeSayisi: metin_(v[10]), cevapTarihi: tarihCikti_(v[11]),
    updatedAt: Number(v[13]) || 0, cevapKod: metin_(v[14]), cevapPin: metin_(v[15]),
    ilgili: listeOku_(v[16]), tekrar: tekrarOku_(v[17]), donemTarihi: tarihCikti_(v[18]), gecmis: gecmis
  };
}

// --- görevlendirme ---
function kisilerYaz_(k) {
  return (k || []).map(function (x) { return x.ad + (x.rol ? " (" + x.rol + ")" : ""); }).join("; ");
}
function kisilerOku_(s) {
  return metin_(s).split(";").map(function (x) { return x.trim(); }).filter(function (x) { return x; }).map(function (x) {
    var m = /^(.*?)\s*\((.*)\)\s*$/.exec(x);
    return m ? { ad: m[1], rol: m[2] } : { ad: x, rol: "" };
  });
}
function gorevSatir_(r) {
  var d = r.dayanak || {};
  return [r.id, r.ad, r.sureli ? "Süreli" : "Süresiz", tarihGirdi_(r.baslangic), tarihGirdi_(r.bitis),
    r.akisGun === undefined || r.akisGun === null ? "" : r.akisGun,
    d.belgeSayisi || "", d.kod || "", d.pin || "", d.idare || "", d.adres || "",
    kisilerYaz_(r.kisiler), r.not || "", r.durum, Number(r.updatedAt) || Date.now()];
}
function gorevNesne_(v) {
  var dayanak = v[6] ? { belgeSayisi: metin_(v[6]), kod: metin_(v[7]), pin: metin_(v[8]), idare: metin_(v[9]), adres: metin_(v[10]) } : null;
  return { id: metin_(v[0]), ad: metin_(v[1]), sureli: v[2] !== "Süresiz", baslangic: tarihCikti_(v[3]), bitis: tarihCikti_(v[4]),
    akisGun: v[5] === "" ? 0 : Number(v[5]), dayanak: dayanak, kisiler: kisilerOku_(v[11]), not: metin_(v[12]),
    durum: v[13] || "Açık", updatedAt: Number(v[14]) || 0 };
}

// --- personel ---
function kisiSatir_(r) { return [r.ad, r.durum || "Aktif", Number(r.updatedAt) || Date.now()]; }
function kisiNesne_(v) { return { ad: metin_(v[0]), durum: v[1] || "Aktif", updatedAt: Number(v[2]) || 0 }; }

// ---------------- Kalan Gün formülü (yalnızca Belgeler) ----------------
function kalanFormulu_(n, v) {
  var J = "J" + n, H = "H" + n;
  if (v === 0) return '=IF(OR(' + J + '="Cevaplandı",' + J + '="Silindi",' + H + '=""),"",' + H + '-TODAY())';
  if (v === 1) return '=IF(OR(' + J + '="Cevaplandı";' + J + '="Silindi";' + H + '="");"";' + H + '-TODAY())';
  return '=EĞER(VEYA(' + J + '="Cevaplandı";' + J + '="Silindi";' + H + '="");"";' + H + '-BUGÜN())';
}
function formulSurum_(sh) {
  var props = PropertiesService.getScriptProperties();
  var kayit = props.getProperty("FORMUL");
  if (kayit !== null) return Number(kayit);
  var deneme = ['=IF(1=1,"a","b")', '=IF(1=1;"a";"b")', '=EĞER(1=1;"a";"b")'];
  var test = sh.getRange(1, BELGE_BASLIK.length + 2), bulunan = -1;
  for (var v = 0; v < deneme.length && bulunan < 0; v++) {
    try {
      test.setFormula(deneme[v]);
      SpreadsheetApp.flush();
      if (test.getDisplayValue() === "a") bulunan = v;
    } catch (e) {}
  }
  test.clearContent();
  props.setProperty("FORMUL", String(bulunan));
  return bulunan;
}
function kalanYaz_(sh, satir1, satir2) {
  if (satir2 < satir1) return;
  var v = formulSurum_(sh), n = satir2 - satir1 + 1;
  var aralik = sh.getRange(satir1, 13, n, 1);
  aralik.setNumberFormat("0");
  if (v >= 0) {
    var f = [];
    for (var r = satir1; r <= satir2; r++) f.push([kalanFormulu_(r, v)]);
    aralik.setFormulas(f);
  } else {
    var jh = sh.getRange(satir1, 8, n, 3).getValues(), bugun = new Date(), out = [];
    bugun.setHours(0, 0, 0, 0);
    for (var i = 0; i < n; i++) {
      var h = jh[i][0], d = jh[i][2];
      if (!h || d === "Cevaplandı" || d === "Silindi" || Object.prototype.toString.call(h) !== "[object Date]") out.push([""]);
      else out.push([Math.round((h - bugun) / 86400000)]);
    }
    aralik.setValues(out);
  }
}
function bakim_(sh) {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty("M_SURUM") === "4") return;
  var son = sh.getLastRow();
  if (son > 1) kalanYaz_(sh, 2, son);
  props.setProperty("M_SURUM", "4");
}

// ---------------- Liste / yazma ----------------
function cevap_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function tumSatirlar_(tip) {
  var T = TIPLER[tip], sh = sayfa_(tip), son = sh.getLastRow(), out = [];
  if (tip === "belge") bakim_(sh);
  if (son > 1) {
    var tum = sh.getRange(2, 1, son - 1, T.baslik.length).getValues();
    for (var i = 0; i < tum.length; i++) if (tum[i][0]) out.push(T.oku(tum[i]));
  }
  return out;
}

function anahtar_(tip, r) {
  return String(tip === "belge" ? r.belgeSayisi : tip === "gorev" ? r.id : r.ad);
}

function doPost(e) {
  var kilit = LockService.getScriptLock();
  try {
    kilit.waitLock(20000);
    var veri = JSON.parse(e.postData.contents);

    if (veri.action === "list") {
      return cevap_({ ok: true, rows: tumSatirlar_("belge"), gorevler: tumSatirlar_("gorev"), kisiler: tumSatirlar_("kisi") });
    }

    if (veri.action === "upsert" && veri.row) {
      var tip = veri.tip || "belge";
      if (!TIPLER[tip]) return cevap_({ ok: false, error: "Bilinmeyen tür" });
      var r = veri.row, key = anahtar_(tip, r);
      if (!key) return cevap_({ ok: false, error: "Anahtar yok" });
      var T = TIPLER[tip], sh = sayfa_(tip), son = sh.getLastRow(), hedef = 0, mevcut = null;
      if (son > 1) {
        var tum = sh.getRange(2, 1, son - 1, T.baslik.length).getValues();
        for (var j = 0; j < tum.length; j++) {
          if (String(tum[j][0]) === key) { hedef = j + 2; mevcut = tum[j]; break; }
        }
      }
      var gelen = Number(r.updatedAt) || 0;
      if (mevcut) {
        var eski = Number(mevcut[T.guncel - 1]) || 0;
        if (eski > gelen) return cevap_({ ok: true, skipped: true, tip: tip, row: T.oku(mevcut) });
      }
      if (!hedef) hedef = son + 1;
      var satir = T.yaz(r);
      sh.getRange(hedef, 1, 1, T.baslik.length).setValues([satir]);
      if (tip === "belge") kalanYaz_(sh, hedef, hedef);
      return cevap_({ ok: true, satir: hedef });
    }
    return cevap_({ ok: false, error: "Geçersiz istek" });
  } catch (err) {
    return cevap_({ ok: false, error: String(err) });
  } finally {
    try { kilit.releaseLock(); } catch (x) {}
  }
}

// Tabloda elle yapılan değişikliği uygulamaların görmesi için güncelleme zamanını işler.
// (Basit tetikleyicidir, ayrıca kurmanız gerekmez.)
function onEdit(e) {
  try {
    var sh = e.range.getSheet(), ad = sh.getName(), tip = null;
    for (var k in TIPLER) if (TIPLER[k].sayfa === ad) tip = k;
    if (!tip) return;
    var guncel = TIPLER[tip].guncel;
    var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    if (tip === "belge" && c1 >= 13 && c2 <= 14) return;      // Kalan Gün ve Güncelleme sütunları
    if (c1 === guncel && c2 === guncel) return;
    var r1 = Math.max(e.range.getRow(), 2), r2 = e.range.getLastRow();
    for (var r = r1; r <= r2; r++) sh.getRange(r, guncel).setValue(Date.now());
  } catch (x) {}
}

// Adres tarayıcıda açılınca çalıştığını görmek için
function doGet() {
  return cevap_({ ok: true, mesaj: "Evrak Takip betiği çalışıyor." });
}
