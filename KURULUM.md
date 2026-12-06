# Evrak Takip — kurulum

Android uygulaması: QR ile evrak ve cevap kaydı, cevap süresi takibi, bildirim ve Google Sheets'e aktarım.

## 1. Google tablosu (5 dakika)
1. Google Drive'da yeni bir **Google E-Tablo** açın (adı: Belge Takip).
2. **Uzantılar > Apps Script**'i açın, içindeki kodu silip `google/Kod.gs` dosyasının tamamını yapıştırın, kaydedin.
3. **Dağıt > Yeni dağıtım > Web uygulaması** seçin:
   - Şu kullanıcı olarak çalıştır: **Ben**
   - Erişimi olanlar: **Herkes**
4. Dağıtın, izinleri onaylayın, çıkan **/exec ile biten adresi** kopyalayın.
5. Uygulamada sağ üstteki ⚙ Ayarlar'a yapıştırın.

Not: Adresi bilen herkes tabloya satır ekleyebilir. Adresi kimseyle paylaşmayın.

## 2. APK'yı GitHub'da derletme
1. GitHub'da boş bir depo açın (gizli olsun).
2. Bu klasörün içeriğini depoya yükleyin (`.github` klasörü dahil, `node_modules` ve `android` hariç).
3. Depoda **Actions** sekmesine girin. "APK derle" çalışır (yaklaşık 5-10 dakika). Çalışmazsa **Run workflow** düğmesine basın.
4. Bitince çalışmanın sayfasında **Artifacts > evrak-takip-apk** dosyasını indirin, zip'ten `app-debug.apk` çıkar.
5. APK'yı telefona aktarıp açın. "Bilinmeyen kaynaklardan kurulum"a izin vermeniz gerekir.

## 3. İlk açılışta
- Bildirim iznini verin.
- Ayarlar > **Alarm izni**: tam zamanlı alarm kapalıysa açın.
- Ayarlar > **Deneme bildirimi** ile bildirimin geldiğini görün.
- Xiaomi/MIUI telefonlarda uygulamaya **otomatik başlatma** ve **pil kısıtlaması yok** izni verin, yoksa bildirimler gecikebilir.

## Kullanım
- **Evrak gir**: Kamera açılır, QR'ı okutun. Cevap süresini gün veya tarih olarak girin.
- **Cevap gir**: Cevap belgesinin QR'ını okutun, hangi evraka cevap olduğunu seçin (tek açık evrak varsa o önerilir; onaylamak için ikinci kez dokunun).
- Kamera çalışmazsa QR okuyucusundaki "Metni kopyala" ile kopyalanan metni yapıştırabilirsiniz.
- Aynı belge ikinci kez okutulursa "zaten kayıtlı" uyarısı çıkar.
- Cevaplanan evrakın hatırlatmaları otomatik silinir.

## Bilinen sınırlar
- Resmi tatiller hesaba katılmaz; "iş günü" seçeneği yalnızca hafta sonlarını atlar.
- Silinen kayıt Google tablosundan silinmez.
- Bu sürüm "debug" APK'dır (Play Store için uygun değildir, kişisel kullanım içindir).
- Kayıtlar telefonda tutulur. Uygulama silinirse kayıtlar gider; Google tablosu yedek olur.
