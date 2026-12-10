<div align="center">

<img src="docs/icon.svg" width="96" alt="Parça Oturtucu ikonu">

# Parça Oturtucu

**Parça parça gelen 3B baskı modellerini yüzeylerine tıklayarak birleştir; renkli modelleri basılabilir parçalara böl.**<br>
3MF'teki filament atamaları ve fırça boyaması korunur. Parçalar renk renk tablalara dizilir, yanına montaj kılavuzu PDF'i çıkar. Kurulum yok, her şey tarayıcıda.

![Saf JS](https://img.shields.io/badge/saf-HTML_%2B_JS-f0a548?style=flat-square)
![Derleme yok](https://img.shields.io/badge/derleme-yok-8fa5b3?style=flat-square)
![three.js r128](https://img.shields.io/badge/three.js-r128-18232b?style=flat-square)
![Dil](https://img.shields.io/badge/dil-TR_%7C_EN-ff5fae?style=flat-square)

**Türkçe** · [English](README.en.md)


[**Siteyi aç →**](https://3mfstlbirlestirme.vercel.app)


</div>

## Neden var
 
Model sitelerinden inen figürler çoğu zaman kafa, kol, göz gibi ayrı parçalar halinde gelir. Tasarımcı parçaları birbirine oturacak şekilde yapmıştır, ama dosyada hepsi tablaya yan yana yatırılmış durur. Parça Oturtucu bu parçaları yerine oturtur ve dilimleyicide **tek nesne** olarak açılan bir dosya verir.
 
<p align="center"><img src="docs/how-it-works.svg" width="860" alt="Üç adım: parçalar ayrı, iki yüzeye tıklanır, parça yerine oturur"></p>
<p align="center"><sub><b>1</b> Parçalar ayrı gelir · <b>2</b> Birbirine değecek iki yüzeye tıklarsın · <b>3</b> Küçük olan büyüğe oturur</sub></p>
## Özellikler
 
| | |
|---|---|
| **İki tıkla oturtma** | Bir modelde yüzeye, öbüründe ona değecek yüzeye tıkla. Tıklama sırası fark etmez, küçük olan büyüğe gider. |
| **Parça parçaya** | Parçalar gövdeye de birbirine de oturur. Birbirine oturanlar tek grup olarak taşınır. |
| **Akıllı yüzey seçimi** | Seçim keskin kenara kadar yayılır; düz ve hafif eğri yüzeyleri tek tıkla bütün alır. |
| **Uyan yer önerisi** | Bir yüzey seçince, alanı ve dış hattı ona uyan yüzeyler başka modellerde yeşille işaretlenir; örneğin göz bebeğini seçince gözün beyazındaki yuva. |
| **Sürükleyerek döndürme** | Döndürme modunda ya da <kbd>Alt</kbd> basılıyken sürükle: parça kendi ekseninde döner ve eğilir. |
| **Parçalara bölme** | Tek nesne olarak gelen bir modeli, içindeki parçalara ve ayrı kabuklara böler; her parça olduğu yerde kalır. |
| **Çok noktalı oturtma** | Oturmuş iki parça arasında yeni çiftlere tıkla (pim ucu ve delik dibi gibi); parça bütün noktalara en iyi uyan konuma oturur. |
| **Otomatik açı** | Dönüş açısı iki yüzeyin kenar hatlarından bulunur. Simetrik yüzeylerde uyarır, elle ayarlarsın. |
| **İnce ayar** | Açı, gömme derinliği, yatay ve dikey kaydırma. Her oturtma için ayrı. |
| **Renge göre bölme** | Boyalı bir modeli her renk ayrı basılacak parçalara keser. Kesim yüzleri yumuşak kapakla kapanır, parçalar arasına pim ve pim deliği eklenir. Gövdeye değmeyen kabuklar (göz, düğme) ayrı parça olur, havada kalmaz. |
| **Küçük renk ayrıntıları** | Parça çıkarılamayacak kadar küçük renk bölgeleri (göz irisi gibi) bölmeden sonra parçanın üstüne boya olarak geri yazılır. |
| **Kilitlenen parçalar** | Birbirine gömülü, tek tek takılamayan küçük parçalar (göz beyazı ile siyah çerçevesi gibi) tek boyalı parçada birleşir, AMS ile tek seferde basılır. |
| **Parça adları** | Bölünen parçalar P01 · Gövde, P02 · Siyah diye adlandırılır; dilimleyicide de bu adlarla açılır. |
| **Tablalar** | Hepsi tek tablada, renk renk tablalar (aynı renkli parçalar yan yana) ya da her nesne kendi tablasında. Bambu Studio ve OrcaSlicer'da ayrı tablalar olarak açılır. |
| **Montaj kılavuzu (PDF)** | 3MF'in yanında iner. Kapakta bütün model ve parça listesi; her adımda takılan parça kendi renginde, önceki parçalar soluk, ok takılacağı yeri ve yönü gösterir. Sıra, hiçbir parçanın önü kapanmayacak şekilde hesaplanır. |
| **Mesh kontrol ve onar** | Açık kenar, delik, ters yüz, tekrar eden ve sıfır alanlı üçgen, içi dışına dönmüş kabuk ve kırıntı arar, onarır. |
| **Yatırma** | İstersen ayrı nesneler en geniş düz yüzü tablaya gelecek şekilde döndürülür. |
| **Büyük dosyalar** | Yüzlerce MB'lık, milyonlarca üçgenli 3MF'ler de açılır. |
| **Renk korunur** | 3MF'te her parçanın filament numarası ve fırça boyaması birebir taşınır. |
| **3MF ve STL** | İkisini de okur, ikisini de yazar. Bir şeyler birleştirilmiş olsa da tabladaki her şey tek 3MF'te iner: birleşik gruplar tek nesne, kalanlar ayrı nesne. |
| **Gizlilik** | Modeller tarayıcıdan çıkmaz, sunucuya hiçbir şey gönderilmez. |
| **İki dil** | Türkçe ve İngilizce arayüz. |
 
## Nasıl kullanılır
 
```mermaid
flowchart LR
    A["Model ekle<br>3MF veya STL"] --> B["İlk yüzeye tıkla"]
    B --> C["Öbür modelde<br>değecek yüzeye tıkla"]
    C --> D{"Yerine<br>oturdu mu?"}
    D -- "Evet" --> E{"Başka<br>parça var mı?"}
    D -- "Açı ya da derinlik yanlış" --> F["İnce ayar"]
    F --> E
    E -- "Evet" --> B
    E -- "Hayır" --> G["Renkli 3MF<br>ya da STL indir"]
```
 
1. **Model ekle** ile dosyalarını yükle. Bir 3MF'in içindeki her nesne ayrı model olarak gelir; en büyüğü ana model olur ve yerinde durur, diğerleri önüne dizilir.
2. Bir modelde oturma yüzeyine, sonra öbür modelde ona değecek yüzeye tıkla.
3. Parçada pim ve delik gibi birden fazla bağlantı noktası varsa, aynı iki parça arasında o noktalara da çift çift tıkla. Her çift bağlantıya nokta ekler ve parça bütün noktalara göre yeniden oturur.
4. Gerekirse **İnce ayar** panelinden açıyı ve gömmeyi düzelt; açıyı elle de yazabilirsin.
5. **Renkli 3MF indir** ya da **STL indir**.
### Renge göre bölme

1. Boyalı modeli yükle ve listeden seç.
2. **Renge göre böl**'e bas. Büyük modelde birkaç dakika sürebilir.
3. Parçalar P01, P02… diye adlanır; indirme ayarı kendiliğinden **Renk renk tablalar** ve **Montaj kılavuzu** olur.
4. **Renkli 3MF indir**: 3MF dilimleyici için, `montaj-kilavuzu.pdf` parçaları birleştirmek için.

Basmadan önce PDF'e bir göz at: takılma sırası ve birleşen parçalar otomatik hesaplanır, tuhaf tasarlanmış bir modelde mantıksız bir adım çıkabilir.

### Fare ve klavye
 
| Hareket | Ne yapar |
|---|---|
| Tık | Yüzey seçer |
| <kbd>Shift</kbd> + tık | Parçayı seçer |
| <kbd>Shift</kbd> + sürükle | Serbest parçayı tabla üzerinde taşır |
| Sürükle | Kamerayı çevirir |
| Tekerlek | Yakınlaştırır |
| Sağ tık sürükle | Kamerayı kaydırır |
| <kbd>Alt</kbd> + sürükle | Seçili parçayı döndürür (sağa sola) ve eğer (yukarı aşağı); <kbd>Shift</kbd> ile ince adım |
| <kbd>Esc</kbd> | Seçimi kaldırır |
 
Dokunmatik ekranda <kbd>Shift</kbd> yerine görünümdeki **Tıklama: yüzey / parça** düğmesini kullan.
 
## Renkler nasıl korunur
 
Bambu Studio ve OrcaSlicer proje dosyalarında renk iki katmanda saklanır. Araç ikisini de olduğu gibi taşır; yalnızca parçaların konumu değişir.
 
```mermaid
flowchart TB
    F["3MF dosyası"] --> O1["Nesne: kafa"]
    F --> O2["Nesne: göz"]
    O1 --> P1["Filament numarası<br><i>parçanın ana rengi</i>"]
    O1 --> P2["Üçgen başına boyama<br><i>fırçayla boyanmış bölgeler</i>"]
    O2 --> P3["Filament numarası"]
    P1 --> M["Birleşmiş 3MF<br>tek nesne, çok parça"]
    P2 --> M
    P3 --> M
```
 
Çıktıda her parça kendi filament numarasını ve boyamasını korur. Kaynak dosyanın yazıcı ayarları varsayılan olarak taşınmaz; böylece dilimleyicide kendi yazıcın ve kendi filamentlerin kalır.
 
## İçeride ne oluyor
 
```mermaid
flowchart LR
    subgraph Giris["Giriş"]
      Z["zip aç"] --> X["model XML'ini oku"]
    end
    subgraph Sahne["Sahne"]
      T["Model ağacı<br><i>oturan parça, oturduğunun çocuğu</i>"]
    end
    subgraph Oturtma["Oturtma"]
      R["Yüzeyi büyüt<br><i>keskin kenara kadar</i>"] --> H["Merkez ve normali çakıştır"] --> S["Kenar hatlarından<br>dönüş açısını ara"]
    end
    subgraph Cikis["Çıkış"]
      W["Köşeleri son konuma taşı"] --> Y["3MF ya da STL yaz"]
    end
    Giris --> Sahne --> Oturtma --> Sahne
    Sahne --> Cikis
```
 
- **Yüzey seçimi.** Tıklanan üçgenden başlar, komşu üçgenler arasındaki açı eşiğin altında kaldıkça yayılır. Eşik **Kenar eşiği** kaydırıcısıyla ayarlanır.
- **Hizalama.** İki yüzeyin alan ağırlıklı merkezi çakıştırılır, normalleri karşı karşıya getirilir. Kalan tek serbestlik olan dönüş açısı, iki yüzeyin sınır hatları arasındaki mesafeyi en aza indiren açı olarak aranır.
- **Çok noktalı oturtma.** İlk çift iki yüzeyi yüz yüze getirir ve düzlemi belirler. Sonraki çiftlerin merkezleri o düzlemde en küçük kareler yöntemiyle hizalanır; dönüş ve kayma bütün noktalara birlikte uydurulur.
- **Model ağacı.** Her oturtma, çocuk modelin koordinatlarını ebeveyninkine taşıyan bir bağlantıdır. Ebeveyn taşınınca çocukları da gelir; bir parçayı ayırmak yalnızca o bağlantıyı siler.
- **Renge göre bölme.** Renk sınırları boyunca kesilir, kesik kapanır (harmonik zar), birbirine kilitlenen parçalar düz kesimle açılır. Sonra her parça kendi kabuklarına ayrılır, 0,5 mm³ altı kırıntılar atılır.
- **Takılma sırası.** Model küçük küplere bölünür, her parça 26 yönde sürülüp yolunu kesen parçalar bulunur. Model sondan başa sökülür (önü en açık parça önce, en az sürten yönde); takma sırası bunun tersidir.
- **Kılavuz görselleri.** three.js ile ekran dışında çizilir; her adımda parçanın en iyi göründüğü açı aranır. PDF, JPEG sayfalardan kütüphanesiz yazılır.
- **Dosya işleme.** 3MF bir zip'tir; tarayıcının `CompressionStream` ve `DecompressionStream` arayüzleriyle, ek kütüphane olmadan açılıp yazılır.
## Bilinen sınırlar
 
> [!IMPORTANT]
> Araç **gerçek kaynaştırma (boolean union) yapmaz.** Parçalar birbirine hafifçe gömülür (varsayılan 0,1 mm) ve tek nesne altında ayrı gövdeler olarak yazılır. Dilimleyiciler üst üste binen gövdeleri tek katı olarak dilimler, ama dosyanın içinde ağlar ayrıdır.
 
- **Küresel oturtma yok.** Top şeklinde bir parçayı çukur bir yuvaya (örneğin göz küresi) doğru yerleştirmez.
- **3MF desteği Bambu Studio ve OrcaSlicer proje biçimi içindir.** Standart 3MF renk grupları okunmaz.
- **Birleşen model daha çok destek isteyebilir.** Parçalar çoğu zaman desteksiz basılsın diye ayrılmıştır; hepsini birleştirmek her zaman en iyi seçim değildir.
- **Farklı dosyalardan gelen modeller** birleşince filament numaraları yeniden eşleştirilmez.
- **Negatif parçalar dosyada oyulmaz.** Ekranda oyuk olarak gösterilir ve içine parça oturtulabilir, ama 3MF'e negatif parça olarak yazılır; gerçek oymayı dilimleyici yapar. STL çıktısında negatif parçalar atlanır.
- **Kaynak ağdaki delikler** aynen taşınır; **Mesh kontrol ve onar** ya da dilimleyicinin onarım aracıyla düzeltilebilir.
- **Renge göre bölme boyaya bağlıdır.** Tek renkli bir modelde bölecek bir şey yoktur. Birleşen küçük parçalarda üçten fazla yüzün paylaştığı kenarlar kalabilir; dilimleyici bunları dilimlerken düzeltir.
- **Kılavuz hazırlamak zaman alır.** Çok parçalı büyük modelde indirmeye birkaç dakika ekler; acelen varsa kutuyu kapat.
- **STL indir** bütün parçaları tek STL'ye yazar; renkleri ve parça ayrımını korumak için 3MF kullan.
## Yol haritası
 
- [ ] Küresel oturtma (top ve çukur yuva)
- [ ] Gerçek boolean birleştirme
- [ ] Parça parça ayrı STL indirme
- [ ] Farklı dosyalar için filament eşleştirme
- [ ] İndirmeden önce destek ihtiyacı uyarısı
- [ ] Standart 3MF renk gruplarını okuma
## Kurulum
 
Derleme adımı ve bağımlılık kurulumu yok; dosyalar olduğu gibi sunulur.
 
```
index.html        sayfa iskeleti
css/style.css     stiller ve tema renkleri
js/core.js        geometri, hizalama, renge göre bölme, onarım, STL ve 3MF okuma/yazma
js/i18n.js        İngilizce çeviriler
js/app.js         arayüz, 3B görünüm, tablalar ve montaj kılavuzu
docs/             ikon ve görseller
README.md         bu dosya
README.en.md      İngilizce
```
 
`js/core.js` tarayıcıya ve three.js'e bağlı değildir; Node'da da yüklenip test edilebilir. Yeni bir arayüz metni eklerken İngilizcesini `js/i18n.js` dosyasına, Türkçe metni anahtar olarak ekle.
 
- **Yerelde:** Klasörü tarayıcıda açmak için `index.html` dosyasına çift tıkla; ya da klasörde `npx serve` çalıştır.
- **Vercel:** Depoyu içe aktar, framework olarak "Other" seç, ayar değiştirmeden yayınla.
Sayfa açılırken three.js r128'i ve yazı tiplerini CDN'den çeker; çalışması için internet gerekir.
 
## Katkı
 
Hata bildirimi ve öneriler için bir issue aç. Hata bildirirken hangi dosyayla, hangi sırayla tıkladığını ve ne olduğunu yazman çözümü hızlandırır.
