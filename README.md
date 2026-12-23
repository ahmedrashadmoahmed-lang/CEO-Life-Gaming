# عشر سنين CEO — Ten Years CEO

لعبة محاكاة إدارة الأعمال الحية (الموسم الأول: شركة المقاولات — بنية مواسم سنوية ممتدة حيث تمثل «عشر سنين CEO» الاسم والعلامة والقوس القصصي الأول) — مبنية بعالم ثلاثي الأبعاد عبر **Three.js WebGL** ومغلفة عبر **Capacitor 7** للنشر لاحقًا على **Google Play (API 36)** و**Apple App Store**، مع نسخة ويب أوفلاين مستقلة بملف واحد.

> راجع [`docs/ROADMAP.md`](docs/ROADMAP.md) (الإصدار 2.1) لخطة الشرائح السبع وبوابات القبول وقرارات التصميم الملزمة.

## هيكل المشروع

```text
src/            الكود المصدري (البيانات، المحرك، الواجهة، العالم ثلاثي الأبعاد، الجسر الأصلي)
public/         ملفات الويب الثابتة (PWA manifest، service worker، الأيقونات، سياسة الخصوصية)
scripts/        أدوات البناء العابرة للمنصات وتوليد أصول المتجر
tests/          بوابة القبول البصري واختبار التوازن الآلي (Chrome DevTools + WebGL)
android/        مشروع Capacitor لأندرويد (API 36)
ios/            مشروع Capacitor لآيفون (CocoaPods workspace)
store-assets/   أيقونات المتاجر، Feature Graphic، ولقطات الشاشة الحالية
docs/           وثائق تصميم اللعبة
```

## الأوامر الأساسية

```bash
npm ci               # تثبيت الاعتماديات
npm run build        # بناء dist/ (Web/Capacitor) + النسخة المستقلة dist/ten-years-ceo-standalone.html
npm test             # البوابة الكاملة (الواجهة 3D + 2,700 جولة توازن = 300 جولة × 9 استراتيجيات)
npm run test:ui      # فحص الواجهة والـ 3D WebGL والأبعاد فقط عبر Chrome headless
npm run test:balance # بوابة التوازن فقط (2,700 جولة محاكاة = 300 × 9 استراتيجيات)
npm run test:e2e     # اختبار Playwright E2E وبوابة Axe baseline على 390×844 و1366×768
npm run cap:sync     # مزامنة dist/ مع مشروعي Android و iOS
npm run assets:store # إعادة توليد أيقونات المتجر وصورة Google Play Feature Graphic
```

> **ملاحظة:** يمكنك تعيين متغير البيئة `CHROME_PATH` إذا كان متصفح Chrome أو Chromium مثبّتًا في مسار مخصّص. تُحفظ لقطات الاختبار في `test-results/screenshots/` (أو المسار المحدّد في `SHOT_DIR`).

## البناء السحابي (CI/CD)

- **GitHub Actions** (`.github/workflows/release-builds.yml`):
  1. `verify-web-and-ui` (`ubuntu-latest`): بناء المشروع + تشغيل `npm test` الكاملة (بوابة الواجهة 3D + الحتمية وفصل RNG البصري + 2,700 جولة موسم 1 + فحص حيوية موسم 2) + `npm run test:e2e` (Playwright + بوابة Axe baseline) ورفع النسخة المستقلة ولقطات الاختبار.
  2. `build-android` (`ubuntu-latest`): بناء `Debug APK` و`Release AAB` (API 36).
  3. `build-ios` (`macos-15`): التحقق من بناء `App.xcworkspace` عبر `xcodebuild` (مع إعادة محاولة `cap sync ios` حتى 3 مرات).
- **Codemagic** (`codemagic.yaml`): بناء IPA وتوقيعه ورفعه إلى TestFlight عبر `App.xcworkspace`.
