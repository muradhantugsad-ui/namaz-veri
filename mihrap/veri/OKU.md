# İlçe haritası

`ilce.json` uygulamadaki ilçe bulucunun verisidir (salat-web.js içinde aynısı gömülü).

- `ilceler`: ad, il sırası, Diyanet listesindeki sırası (boşsa il merkezi vakti kullanılır), enlem, boylam. Ayraç `;`
- `harita`: 0,01 derecelik kareler, 35,80 K / 25,60 D köşesinden başlar. Satırlar `|` ile ayrılır. Her parça: ilçe no (64'lük iki karakter), uzunluk (32'den küçükse bir, değilse iki karakter).

Kaynak: © OpenStreetMap katkıcıları, geoBoundaries TUR ADM2 (2021) üzerinden. Bu veri Open Database License (ODbL) 1.0 altındadır: https://opendatacommons.org/licenses/odbl/1-0/

## Yurt dışı vakitleri
- `yurtdisi/yurtdisi.js`: sayfadaki yurt dışı bölümünün okunur kopyası. `yurtdisi/gomulu.py`: sayfaya gömülü büyük şehir listesini (YDG) `dunya` dalındaki `yer/` listelerinden üretir.
- Şehir adları, konumlar ve saat dilimleri: GeoNames (CC BY 4.0).
- Uygulama `dunya` dalından `yer/` listelerini ve seçilen şehrin `times/` tablosunu indirir. Tablo yoksa hesap kullanılır.
