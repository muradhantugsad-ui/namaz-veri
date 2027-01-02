# İlçe haritası

`ilce.json` uygulamadaki ilçe bulucunun verisidir (salat-web.js içinde aynısı gömülü).

- `ilceler`: ad, il sırası, Diyanet listesindeki sırası (boşsa il merkezi vakti kullanılır), enlem, boylam. Ayraç `;`
- `harita`: 0,01 derecelik kareler, 35,80 K / 25,60 D köşesinden başlar. Satırlar `|` ile ayrılır. Her parça: ilçe no (64'lük iki karakter), uzunluk (32'den küçükse bir, değilse iki karakter).

Kaynak: © OpenStreetMap katkıcıları, geoBoundaries TUR ADM2 (2021) üzerinden. Bu veri Open Database License (ODbL) 1.0 altındadır: https://opendatacommons.org/licenses/odbl/1-0/

## Yurt dışı vakitleri
- `yurtdisi/yurtdisi.js`: sayfadaki yurt dışı bölümünün okunur kopyası. `yurtdisi/gomulu.py`: sayfaya gömülü büyük şehir listesini (YDG) `dunya` dalındaki `yer/` listelerinden üretir.
- Şehir adları, konumlar ve saat dilimleri: GeoNames (CC BY 4.0).
- Uygulama `dunya` dalından `yer/` listelerini ve seçilen şehrin `times/` tablosunu indirir. Tablo yoksa hesap kullanılır.

## Ezan sesi
- `assets/sounds/ezan_sabah.mp3`: sabah ezanı, Mardin, 5 dakika. Kaynak: Freesound 168652, emrahddd, CC0 1.0; gürültüsü temizlendi. Web sürümünde `ses/sabah-ezani.mp3` olarak durur.
- Ayarlarda kullanıcı "Ezan"ı seçerse o vaktin bildirimi bu sesle gelir (kanal `ezansabah1`). Seçmeyende hiçbir şey değişmez.
- Başka vaktin ezanını eklemek için: sesi `assets/sounds/` altına ve `app.json` "sounds" listesine, kanalını `App.js` içindeki `EZAN`a, web yolunu sayfadaki `EZSES`e ekle; "Sabah için “Ezan” seçersen…" yazısını ve çevirilerini güncelle.
- Android'de kanalın sesi sonradan değişmez: kayıt değişirse kanal adını da değiştir. iPhone 30 saniyeden uzun bildirim sesi çalmaz, orada seçenek gizlidir. Farsça sürümde (İran) kayıt Sünnî ezanı olduğu için gizlidir.
