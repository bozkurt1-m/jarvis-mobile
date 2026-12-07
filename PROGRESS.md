# İlerleme durumu

Son güncelleme: 7 Aralık 2026 · Sürüm 0.1.0

## Tamamlanan

- Expo SDK 58 + React Native + TypeScript proje iskeleti, sabitlenmiş sürümler, EAS profilleri (development / preview APK / production)
- Donanım analizi (RAM, mimari, depolama, OS, hızlandırıcılar) ve cihaza göre model öneri sistemi (dosya boyutu, bağlam, KV önbellek, boş alan, önceki yükleme hataları dikkate alınır)
- Model yönetimi: indirme (duraklat/devam, ilerleme), boyut ve biçim doğrulama, silme, değiştirme
- Yerel LLM (llama.rn): Türkçe sohbet, akış, durdurma, yeni sohbet, geçmiş, GPU→CPU geri dönüşü, çökme koruması, düşünme çıktısı kapalı
- STT (whisper.rn, çok dilli, Türkçe) ve TTS (Piper Türkçe, Sherpa-ONNX), mikrofon/seslendirme çakışma yönetimi
- SQLite hafıza: konuşmalar, tercihler, bilgiler, notlar, görevler, hatırlatıcılar; ilgili bağlam seçimi; görüntüle/düzenle/sil/tümünü sil
- Doğrulanmış araç çağrıları (13 araç), hassas işlemlerde onay
- 7 ekran, animasyonlu çekirdek, dalga, dikey/yatay yerleşim

## Doğrulananlar (bu geliştirme ortamında)

- `tsc --noEmit` temiz
- Metro ile Android ve iOS JS paketi başarıyla oluşturuldu
- `expo prebuild` Android ve iOS için çalıştı; izinler ve kullanım açıklamaları doğru
- Tüm native modüller Android'de otomatik bağlanıyor
- llama.rn içindeki llama.cpp, Qwen 3.5 mimarisini (`LLM_ARCH_QWEN35`) içeriyor
- Türkçe Piper arşivlerinin adı ve boyutu GitHub'dan doğrulandı

## Yapılamayan / doğrulanamayan

- **Hiçbir şey gerçek telefonda çalıştırılmadı.** Model yükleme, sohbet, ses tanıma, seslendirme, izinler, bildirimler, alarm, takvim ve uçak modu testleri bekliyor (README'deki test listesi)
- **EAS derlemesi yapılmadı** (Expo hesabı gerekir)
- **Qwen 3.5 GGUF ve Whisper bağlantıları doğrulanamadı** (Hugging Face bu ortamdan erişilemiyordu). Dosya adları tahmindir; uygulama indirme öncesi sunucuya sorar
- Piper ses lisansları doğrulanmadı
- GitHub'a gönderilemedi (kimlik bilgisi yok); kod yerel Git geçmişi ve zip olarak teslim edildi

## Kalan işler (öncelik sırasıyla)

1. Gerçek telefonda uçtan uca test ve hata düzeltme
2. Model bağlantılarını doğrulama / gerekirse düzeltme; Piper lisans kontrolü
3. Özel GGUF bağlantısı ekleme (katalog bağlantısı çalışmazsa yedek yol)
4. Anlık boş RAM için küçük native modül (Android `ActivityManager.MemoryInfo`, iOS `os_proc_available_memory`)
5. Isı durumu izleme (Android `PowerManager` thermal status, iOS `thermalState`) ve aşırı yükte yavaşlatma
6. Arka planda indirme (şu an uygulama açıkken)
7. Birim testleri (araç doğrulama, öneri, bağlam seçimi)
8. Ekran görüntüsü üzerinden tasarım gözden geçirmesi (yatay yerleşim dahil)
