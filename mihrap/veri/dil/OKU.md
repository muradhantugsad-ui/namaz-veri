# Diller

Uygulama sekiz dilde açılır: Türkçe (koddaki hâli) ve en, id, ur, bn, ar, fa, ha.

- Türkçe sayfa `assets/salat-web.js` içindedir. Yazılar `LL("Türkçe yazı")` ile sarılıdır; dil paketi yoksa Türkçe yazı olduğu gibi çıkar.
- Her dilin paketi `assets/dil/<dil>.js`, meal dipnotları `assets/dil/<dil>-not.js`, telefon pencereleri `assets/dil/app.js` içindedir. Web sürümünde aynı paketler `dil/<dil>.js` olarak durur.
- Çevirilerin kaynağı bu klasörde: `ui.json` (Türkçe yazı → çeviri), `ek.json` (sureler, dualar, aylar, gizlilik), `sehir.json` (şehir adları).
- Türkçe bir yazı değişirse çevirisi kendiliğinden düşer ve o dilde Türkçe görünür. Yeni yazı `ui.json` dosyalarına ve paketlere de eklenmelidir.
- Mealler `meal/<dil>.json`, kaynak QuranEnc.com. Metin değiştirilmez, kaynak ve sürüm uygulamada yazar. Arapçada meal yoktur.
- Türkçe dışındaki dillerde namaz rehberi ve Günün Sözü yoktur.
- Farsçada dinî günler İran'a göredir (`LP.ir`, `IRN()`): Mevlid 17 Rebiülevvel, 27 Recep bi'set günü, Kadir geceleri 19, 21 ve 23, Aşure orucu önerilmez, teravih hatırlatması kapalı başlar. Seçilen yer Afganistan, Tacikistan ya da Özbekistan ise genel hâli kalır.
