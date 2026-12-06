// Evrak Takip - Google Apps Script
// Kullanım: tabloyu açın, Uzantılar > Apps Script, bu kodun tamamını yapıştırın,
// Dağıt > Yeni dağıtım > Web uygulaması: "Şu kullanıcı olarak çalıştır: Ben",
// "Erişimi olanlar: Herkes" seçip dağıtın, çıkan /exec adresini uygulamaya yazın.

var SAYFA = "Belgeler";
var BASLIK = ["Belge Sayısı", "İdare", "Doğrulama Kodu", "Pin", "Doğrulama Adresi",
  "Geliş Tarihi", "Cevap Süresi (gün)", "Son Cevap Tarihi", "Not", "Durum",
  "Cevap Belge Sayısı", "Cevap Tarihi", "Kalan Gün"];

function sayfa_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SAYFA);
  if (!sh) {
    sh = ss.insertSheet(SAYFA);
  }
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, BASLIK.length).setValues([BASLIK]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.getRange("F:F").setNumberFormat("dd.MM.yyyy");
    sh.getRange("H:H").setNumberFormat("dd.MM.yyyy");
    sh.getRange("L:L").setNumberFormat("dd.MM.yyyy");
    var kural = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($J2<>"Cevaplandı",$M2<>"",$M2<0)')
      .setBackground("#f8d7d3").setRanges([sh.getRange("A2:M1000")]).build();
    var kural2 = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($J2<>"Cevaplandı",$M2<>"",$M2>=0,$M2<=3)')
      .setBackground("#fdebc8").setRanges([sh.getRange("A2:M1000")]).build();
    var kural3 = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$J2="Cevaplandı"')
      .setBackground("#d9f0e1").setRanges([sh.getRange("A2:M1000")]).build();
    sh.setConditionalFormatRules([kural, kural2, kural3]);
  }
  return sh;
}

function tarih_(s) {
  if (!s) return "";
  var p = String(s).split("-");
  if (p.length !== 3) return s;
  return new Date(+p[0], +p[1] - 1, +p[2]);
}

function cevap_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var kilit = LockService.getScriptLock();
  try {
    kilit.waitLock(20000);
    var veri = JSON.parse(e.postData.contents);
    if (veri.action !== "upsert" || !veri.row || !veri.row.belgeSayisi) {
      return cevap_({ ok: false, error: "Geçersiz istek" });
    }
    var r = veri.row, sh = sayfa_();
    var satir = [
      r.belgeSayisi, r.idare, r.kod, r.pin, r.adres,
      tarih_(r.gelisTarihi), r.sureGun, tarih_(r.sonTarih), r.not, r.durum,
      r.cevapBelgeSayisi, tarih_(r.cevapTarihi)
    ];
    var son = sh.getLastRow(), hedef = 0;
    if (son > 1) {
      var no = sh.getRange(2, 1, son - 1, 1).getValues();
      for (var i = 0; i < no.length; i++) {
        if (String(no[i][0]) === String(r.belgeSayisi)) { hedef = i + 2; break; }
      }
    }
    if (!hedef) hedef = son + 1;
    sh.getRange(hedef, 1, 1, satir.length).setValues([satir]);
    sh.getRange(hedef, 13).setFormula('=IF(OR(J' + hedef + '="Cevaplandı",H' + hedef + '=""),"",H' + hedef + '-TODAY())');
    return cevap_({ ok: true, satir: hedef });
  } catch (err) {
    return cevap_({ ok: false, error: String(err) });
  } finally {
    try { kilit.releaseLock(); } catch (x) {}
  }
}

// Tarayıcıdan adres açılınca çalıştığını görmek için
function doGet() {
  return cevap_({ ok: true, mesaj: "Evrak Takip betiği çalışıyor." });
}
