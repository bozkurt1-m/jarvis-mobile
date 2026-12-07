# JARVIS Mobile

Telefonunuzda **internetsiz** çalışan, kişisel yapay zekâ asistanı. Sohbet, ses tanıma ve seslendirmenin tamamı telefonun kendi işlemcisinde çalışır; konuşmalarınız ve notlarınız telefondan çıkmaz.

> **Durum: ilk sürüm (0.1.0).** Kod yazıldı, derleme ve paketleme denetimleri geçti; ancak **henüz gerçek bir telefonda denenmedi.** Ayrıntılar için [PROGRESS.md](PROGRESS.md) dosyasına bakın.

## Neler yapar?

- Türkçe sohbet (Qwen 3.5, cihaz üzerinde), yanıtlar yazıldıkça akar, istediğiniz an durdurabilirsiniz
- Mikrofon düğmesiyle konuşma (Whisper, Türkçe) ve yanıtı sesli okuma (Piper Türkçe)
- Kalıcı hafıza: tercihleriniz, notlarınız, görevleriniz, hatırlatıcılarınız ve konuşma geçmişiniz telefonda saklanır; görüntüleyebilir, düzenleyebilir, silebilirsiniz
- Telefonda işlem: not, görev, hatırlatıcı, bildirim, alarm/zamanlayıcı (yalnızca Android), takvim, uygulama açma, pil ve depolama bilgisi. Yapay zekâ komutları doğrudan çalıştırmaz; yalnızca önceden tanımlı ve doğrulanmış işlemler çalışır, hassas olanlar için sizden onay istenir
- Telefonunuza göre uygun modeli kendisi önerir

## Gerekenler

| Ne | Neden |
|---|---|
| Bilgisayar (Windows, Mac veya Linux) | Uygulamayı derlemeyi başlatmak için |
| [Node.js](https://nodejs.org) (LTS sürümü) | Proje araçlarını çalıştırır |
| Ücretsiz [Expo hesabı](https://expo.dev/signup) | Derlemeyi Expo'nun bulut sunucularında yapmak için |
| Android telefon (Android 8 veya üstü, en az 4 GB RAM önerilir) | Uygulamayı çalıştırmak için |
| iPhone için ek olarak ücretli Apple Developer hesabı | Apple, uygulamayı kendi telefonunuza kurmak için bunu şart koşar |

## Android'e kurulum (adım adım)

1. Bu projeyi bilgisayarınıza indirin ve klasörü açın (GitHub sayfasında **Code → Download ZIP**, sonra zip'i açın).
2. Klasörün içinde bir komut penceresi açın.
   - Windows: klasörün içindeyken adres çubuğuna `cmd` yazıp Enter'a basın.
   - Mac: klasöre sağ tıklayıp **Klasörde Yeni Terminal** seçin.
3. Şu komutu yazıp Enter'a basın, bitmesini bekleyin:
   ```
   npm install
   ```
4. Expo hesabınıza giriş yapın. Şifrenizi **yalnızca bu pencereye kendiniz yazın**, kimseyle paylaşmayın:
   ```
   npx eas-cli login
   ```
5. Projeyi hesabınıza bağlayın (sorulara `Y` yazıp Enter'a basın):
   ```
   npx eas-cli init
   ```
6. Derlemeyi başlatın:
   ```
   npx eas-cli build --platform android --profile preview
   ```
   Derleme yaklaşık 15–30 dakika sürer. Bitince ekranda bir indirme bağlantısı ve QR kod çıkar.
7. Telefonunuzdan bu bağlantıyı açıp `.apk` dosyasını indirin. Android "bilinmeyen kaynaklardan yükleme" izni isteyecektir; izin verip kurun.
8. Uygulama kurulduktan sonra bilgisayara veya sunucuya bağlı kalmadan tek başına açılır.

## iPhone'a kurulum

Apple Developer hesabınız varsa:

```
npx eas-cli device:create
npx eas-cli build --platform ios --profile preview
```

İlk komut telefonunuzu kaydetmek için bir bağlantı verir; telefonda açıp profili yüklersiniz. Apple kimlik bilgilerinizi EAS komutu sizden **kendi penceresinde** ister, başka yere yazmayın. Uygulama kimliği (`com.jarvismobile.app`) Apple'da başkası tarafından alınmışsa `app.json` dosyasındaki `bundleIdentifier` değerini benzersiz bir şeyle değiştirin.

## İlk açılış

1. Telefonu Wi‑Fi'ye bağlayın.
2. **Panel** ekranında **Önerilen modelleri indir** düğmesine dokunun. Uygulama telefonunuza uygun sohbet modelini, Whisper ses tanıma modelini ve Türkçe sesi indirir (toplam yaklaşık 0,8–3 GB). İndirme yarıda kalırsa Model yönetimi ekranından devam edebilirsiniz.
3. İndirme bitince internet bağlantısını kapatabilirsiniz; her şey çevrimdışı çalışır.

## Modeller ve kaynakları

| Model | Dosya | Kaynak | Bağlantı doğrulama |
|---|---|---|---|
| Qwen 3.5 0.8B / 2B / 4B (GGUF, Q4_K_M) | `Qwen3.5-*-Q4_K_M.gguf` | huggingface.co/unsloth/Qwen3.5-*-GGUF | Geliştirme ortamından doğrulanamadı; uygulama indirmeden önce sunucuya sorar |
| Whisper Tiny / Base / Small (çok dilli, q5_1) | `ggml-*-q5_1.bin` | huggingface.co/ggerganov/whisper.cpp | Geliştirme ortamından doğrulanamadı; uygulama indirmeden önce sunucuya sorar |
| Piper Türkçe (dfki, fahrettin, fettah; int8) | `vits-piper-tr_TR-*-medium-int8.tar.bz2` | github.com/k2-fsa/sherpa-onnx (tts-models) | Doğrulandı (dosya adı ve boyut GitHub'dan alındı) |

İndirilen dosyaların boyutu ve biçimi (GGUF/ggml başlığı, Türkçe ses paketi içeriği) otomatik doğrulanır. Bağlantı çalışmazsa uygulama anlaşılır bir hata gösterir. Piper seslerinin lisans koşullarını kullanmadan önce kaynak sayfalarından kontrol edin.

## Telefonda deneyin (test listesi)

Aşağıdakileri sırayla deneyin ve çalışmayanı not edin:

- [ ] Uygulama açılıyor, Panel'de donanım bilgisi (Sistem sekmesi) görünüyor
- [ ] Önerilen modeller iniyor, ilerleme çubuğu ilerliyor, duraklat/devam çalışıyor
- [ ] Sohbet modeli yükleniyor, "Çevrimdışı kullanıma hazır" yazısı çıkıyor
- [ ] **Uçak modunu açın**, sohbette Türkçe bir soru sorun: yanıt akarak geliyor
- [ ] Yanıt sürerken durdur düğmesi işe yarıyor
- [ ] Mikrofon düğmesi izin istiyor; konuşunca metin ekranda görünüyor ve JARVIS yanıtlıyor
- [ ] Yanıt sesli okunuyor; okurken mikrofona dokununca okuma duruyor
- [ ] "Adımı Ahmet olarak hatırla" deyin; Hafıza sekmesinde kayıt görünüyor; uygulamayı kapatıp açınca duruyor
- [ ] "Yarın saat 9 için alarm kur" (Android): onay penceresi çıkıyor, alarm kuruluyor
- [ ] "10 dakika sonra su içmemi hatırlat": bildirim izni isteniyor ve bildirim geliyor
- [ ] Telefonu yan çevirin: ekranlar düzgün görünüyor
- [ ] Ayarlar → Hafıza → **Hepsini sil** çalışıyor

## Sorun giderme

- **"Bağlantı doğrulanamadı":** İnternet bağlantınızı kontrol edin. Sorun sürerse model bağlantısı değişmiş olabilir; lütfen bildirin.
- **Model yüklenirken uygulama kapanıyor:** Bir sonraki açılışta GPU otomatik kapanır ve daha küçük model önerilir. Ayarlar'dan bağlam uzunluğunu 1024 yapmayı deneyin.
- **Yanıtlar çok yavaş:** Model yönetiminden bir alt boyuta geçin (4B → 2B → 0.8B).
- **Mikrofon çalışmıyor:** Telefon Ayarları → Uygulamalar → JARVIS Mobile → İzinler bölümünden mikrofona izin verin.

## Teknik özet (geliştiriciler için)

Sabitlenmiş ana sürümler: Expo SDK 58 (`expo@58.1.1`), React Native 0.88.1, React 19.3.0, `llama.rn@0.12.9` (kararlı sürüm; llama.cpp build 10256, Qwen 3.5 mimarisini içerir), `whisper.rn@0.7.4`, `react-native-sherpa-onnx@0.4.4`, `expo-sqlite@58.0.18`. Tüm Expo modülleri SDK 58'in `bundledNativeModules.json` tablosuna göre sabitlenmiştir.

Uyumluluk kararları:

- **Seslendirme:** Sherpa-ONNX 2.0 sürümü Piper'ın kullandığı espeak-ng'yi kaldırdığı için, Sherpa 1.12.35 tabanlı `react-native-sherpa-onnx@0.4.4` kullanıldı. Bu paket arka plan indirici istediği için `@kesha-antonov/react-native-background-downloader@4.8.0` (4.x şart) ve `@dr.pogodin/react-native-fs` eklendi.
- **Mikrofon:** `expo-audio` Android'de WAV kaydedemediği için ham PCM akışı `@fugood/react-native-audio-pcm-stream` ile alınıp WAV'a çevrilir ve Whisper'a verilir.
- **`whisper.rn`:** Paketin `exports` alanı kök içe aktarmayı listelemediğinden Metro bir uyarı verip dosya tabanlı çözümlemeye geçer; bu çalışır. TypeScript için `tsconfig.json` içinde yol eşlemesi vardır.

Klasörler: `src/services` (donanım, öneri, indirme, LLM, STT, TTS, araçlar), `src/db` (SQLite), `src/state/jarvis.ts` (merkezi yönetici), `src/screens`, `src/components`.

Komutlar: `npm run typecheck` (TypeScript denetimi), `npm run build:android`, `npm run build:ios`.
