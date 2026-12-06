const assert = require("assert");
const { parseQr, isValid } = require("../www/parser.js");

const a = parseQr(`Belgeyi üreten idare: Eğitim-Öğretim Şube
Müdürlüğü
Belge sayısı: E-25669789-300.001.001-1393324
Belge doğrulama adresi: https://turkiye.gov.tr/ebd
?eK=5477&eD=BS5HT1ASSZ&eS=1393324
Belge doğrulama kodu: BS5HT1ASSZ
Pin: 95403`);
assert.strictEqual(a.idare, "Eğitim-Öğretim Şube Müdürlüğü");
assert.strictEqual(a.belgeSayisi, "E-25669789-300.001.001-1393324");
assert.strictEqual(a.adres, "https://turkiye.gov.tr/ebd?eK=5477&eD=BS5HT1ASSZ&eS=1393324");
assert.strictEqual(a.kod, "BS5HT1ASSZ");
assert.strictEqual(a.pin, "95403");
assert(isValid(a));

// Belge sayisinin alt satira kaydigi ornek
const b = parseQr(`Belgeyi üreten idare: Eğitim-Öğretim Şube
Müdürlüğü
Belge sayısı:
E-25669789-302.01.10.01.01-1395650
Belge doğrulama adresi: https://turkiye.gov.tr/ebd
?eK=5477&eD=BSUHVL6Y6Z&eS=1395650
Belge doğrulama kodu: BSUHVL6Y6Z
Pin: 32692`);
assert.strictEqual(b.belgeSayisi, "E-25669789-302.01.10.01.01-1395650");
assert.strictEqual(b.kod, "BSUHVL6Y6Z");
assert.strictEqual(b.pin, "32692");

const c = parseQr(`Belgeyi üreten idare: Güneysınır Meslek
Yüksekokulu Müdürlüğü
Belge sayısı: E-59681437-900.001.001-1394583
Belge doğrulama adresi: https://turkiye.gov.tr/ebd
?eK=5477&eD=BS4HT94KNZ&eS=1394583
Belge doğrulama kodu: BS4HT94KNZ
Pin: 27192`);
assert.strictEqual(c.idare, "Güneysınır Meslek Yüksekokulu Müdürlüğü");
assert.strictEqual(c.pin, "27192");

// Bos ve gecersiz metin
assert(!isValid(parseQr("")));
assert(!isValid(parseQr("merhaba dunya")));

// Tek satirli (yapistirilmis) metin
const d = parseQr("Belgeyi üreten idare: X Belge sayısı: E-1-2-3 Belge doğrulama adresi: https://turkiye.gov.tr/ebd?eK=1&eD=ABC123&eS=3 Belge doğrulama kodu: ABC123 Pin: 11111");
assert.strictEqual(d.belgeSayisi, "E-1-2-3");
assert.strictEqual(d.pin, "11111");

console.log("Tum ayristirici testleri gecti.");
