# VEILOR 모바일 앱 배포 가이드

VEILOR 웹앱을 iOS App Store와 Google Play에 배포하기 위한 종합 가이드입니다.

## 📋 목차

1. [개요](#개요)
2. [사전 준비](#사전-준비)
3. [RevenueCat 설정](#revenuecat-설정)
4. [Apple App Store 준비](#apple-app-store-준비)
5. [Google Play 준비](#google-play-준비)
6. [앱 빌드](#앱-빌드)
7. [스토어 등록](#스토어-등록)
8. [FAQ](#faq)

---

## 개요

### 기술 스택

- **네이티브 래퍼**: Capacitor (iOS/Android)
- **인앱결제**: RevenueCat
- **웹 결제**: Lemon Squeezy (기존 유지)
- **번들 ID**: `ai.veilor.app` (추천)

### 주요 변경사항

- ✅ Capacitor iOS/Android 프로젝트 생성
- ✅ RevenueCat 인앱결제 연동
- ✅ RevenueCat webhook 엣지 함수
- ✅ Supabase `veilor.revenuecat_subscriptions` 테이블
- ✅ 계정 삭제 기능 (이미 구현됨)
- ✅ Sign in with Apple 플러그인 추가
- ✅ 앱 빌드 스크립트

---

## 사전 준비

### 1. 개발자 계정 (이미 보유)

기존 계정 (`dev@welling.today`)으로 로그인:

- [ ] [Apple Developer](https://developer.apple.com/) 로그인
- [ ] [Google Play Console](https://play.google.com/console/) 로그인
- [ ] 팀 역할 및 권한 확인 (App Manager 이상)

### 2. 개발 환경

#### macOS (iOS 빌드 필수)

- [ ] Xcode 최신 버전 설치
- [ ] Command Line Tools 설치: `xcode-select --install`
- [ ] CocoaPods 설치: `sudo gem install cocoapods`

#### Android 빌드

- [ ] Android Studio 설치
- [ ] Android SDK (API 21+) 설치
- [ ] JDK 17 설치

---

## RevenueCat 설정

### 1. RevenueCat 계정 생성

1. [RevenueCat 대시보드](https://app.revenuecat.com/) 가입
2. 새 프로젝트 생성: **VEILOR**

### 2. 앱 등록

#### iOS 앱

1. RevenueCat 대시보드 > **Apps** > **Add App**
2. 플랫폼: **iOS**
3. App name: **VEILOR iOS**
4. Bundle ID: `ai.veilor.app` (또는 선택한 번들 ID)
5. **Save**

#### Android 앱

1. RevenueCat 대시보드 > **Apps** > **Add App**
2. 플랫폼: **Android**
3. App name: **VEILOR Android**
4. Package name: `ai.veilor.app` (또는 선택한 패키지명)
5. **Save**

### 3. 상품 (Products) 설정

#### Entitlements (엔타이틀먼트)

RevenueCat에서 엔타이틀먼트는 사용자가 액세스할 수 있는 기능을 정의합니다.

1. 대시보드 > **Entitlements** > **New Entitlement**
2. Identifier: `pro`
3. Display name: `VEILOR Pro`
4. **Save**

#### Products (상품 ID)

앱스토어/플레이스토어에서 먼저 상품을 생성한 후, RevenueCat에 등록합니다.

**추천 상품 구조:**

| 상품 ID | 플랫폼 | 타입 | 가격 (참고) | 설명 |
|---------|--------|------|-------------|------|
| `veilor_pro_monthly` | iOS, Android | Auto-renewable subscription | $9.99/월 | VEILOR Pro 월간 구독 |
| `veilor_pro_yearly` | iOS, Android | Auto-renewable subscription | $99.99/년 | VEILOR Pro 연간 구독 (17% 할인) |

RevenueCat에 상품 등록:

1. 대시보드 > **Products** > **New Product**
2. Product ID: 위 표 참조
3. Type: **Subscription**
4. Entitlements: `pro` 연결
5. 각 플랫폼(iOS/Android)에 동일 Product ID 등록
6. **Save**

#### Offerings (오퍼링)

오퍼링은 사용자에게 표시할 상품 그룹입니다.

1. 대시보드 > **Offerings** > **New Offering**
2. Identifier: `default`
3. Display name: `VEILOR Pro Subscription`
4. Packages:
   - `monthly`: `veilor_pro_monthly` 연결
   - `annual`: `veilor_pro_yearly` 연결
5. 이 오퍼링을 **Current Offering**으로 설정
6. **Save**

### 4. API 키 발급

1. 대시보드 > **Settings** > **API Keys**
2. **Public SDK Key** 복사
3. `.env` 파일에 추가:

```env
VITE_REVENUECAT_API_KEY=sk_xxxxxxxxxxxxxx
```

### 5. Webhook 설정

RevenueCat → Supabase 구독 동기화를 위한 webhook 설정:

1. Supabase에 `revenuecat-webhook` 엣지 함수 배포:

```bash
supabase functions deploy revenuecat-webhook
```

2. RevenueCat 대시보드 > **Integrations** > **Webhooks**
3. **Add Webhook**
   - URL: `https://qwiwotodwfgkpdasdhhl.supabase.co/functions/v1/revenuecat-webhook`
   - Authorization header: `Bearer <SUPABASE_ANON_KEY>`
4. Webhook Secret 생성 및 저장
5. Supabase에 환경변수 추가:

```bash
supabase secrets set REVENUECAT_WEBHOOK_SECRET=whsec_xxxxx
```

6. 이벤트 선택:
   - ✅ INITIAL_PURCHASE
   - ✅ RENEWAL
   - ✅ CANCELLATION
   - ✅ EXPIRATION
   - ✅ UNCANCELLATION
   - ✅ BILLING_ISSUE
   - ✅ SUBSCRIBER_ALIAS
   - ✅ TRANSFER

7. **Save**

---

## Apple App Store 준비

### 1. App Store Connect 설정

1. [App Store Connect](https://appstoreconnect.apple.com/) 로그인 (`dev@welling.today`)
2. **내 앱** > **+** > **새로운 앱**
3. 앱 정보:
   - 플랫폼: **iOS**
   - 이름: **VEILOR**
   - 주 언어: **한국어**
   - 번들 ID: `ai.veilor.app` (새로 생성 필요)
   - SKU: `veilor-ios` (내부 식별자)

### 2. 앱 정보 작성

#### 앱 개인 정보 보호

- [ ] 개인정보 처리방침 URL: `https://veilor.ai/privacy` (작성 필요)
- [ ] 이용약관 URL: `https://veilor.ai/terms` (작성 필요)
- [ ] 지원 연락처: `dev@welling.today` (기존 개발자 이메일)
- [ ] 마케팅 URL: `https://veilor.ai` (옵션)

#### 앱 카테고리

- 주 카테고리: **건강 및 피트니스**
- 부 카테고리: **라이프스타일**

#### 연령 등급

앱 콘텐츠에 따라 설정 (예: 17+ - 성인 주제 포함 가능)

### 3. 인앱 구독 상품 생성

App Store Connect > **내 앱** > **VEILOR** > **구독**

#### 구독 그룹 생성

1. **구독 그룹** > **+** 클릭
2. 참조 이름: `VEILOR Pro Subscriptions`
3. **생성**

#### 상품 추가

**월간 구독:**

1. **구독** > **+** 클릭
2. 제품 ID: `veilor_pro_monthly` (RevenueCat과 동일)
3. 참조 이름: `VEILOR Pro Monthly`
4. 구독 기간: **1개월**
5. 가격:
   - 🇺🇸 미국: $9.99
   - 🇰🇷 한국: ₩12,000
   - 🇯🇵 일본: ¥1,200
6. 현지화 정보 (한국어):
   - 표시 이름: `VEILOR Pro 월간`
   - 설명: `무제한 AI 대화, 심층 패턴 분석, 프리미엄 코드토크 덱 등 모든 Pro 기능`
7. **저장**

**연간 구독:**

1. 위와 동일하게 진행
2. 제품 ID: `veilor_pro_yearly`
3. 참조 이름: `VEILOR Pro Annual`
4. 구독 기간: **1년**
5. 가격:
   - 🇺🇸 미국: $99.99 (월간 대비 17% 할인)
   - 🇰🇷 한국: ₩120,000
   - 🇯🇵 일본: ¥12,000

#### 구독 약관 (필수)

앱 내 구독 화면에 다음 문구 표시 (이미 구현됨):

```
자동 갱신 구독입니다. 언제든지 계정 설정에서 취소할 수 있습니다.
```

### 4. Sign in with Apple 설정

App Store Connect > **인증서, 식별자 및 프로필** > **식별자**

1. 번들 ID (`ai.veilor.app`) 선택
2. **Capabilities** 섹션:
   - ✅ **Sign in with Apple** 체크
3. **저장**

Xcode 프로젝트:

1. `ios/App/App.xcodeproj` 열기
2. **Signing & Capabilities** 탭
3. **+ Capability** > **Sign in with Apple** 추가

### 5. 앱 스크린샷 준비

필수 디바이스별 스크린샷 (각 2-10장):

- **6.9" Display** (iPhone 16 Pro Max): 1320 x 2868 px
- **6.7" Display** (iPhone 15 Plus): 1290 x 2796 px
- **6.5" Display** (iPhone 11 Pro Max): 1242 x 2688 px
- **5.5" Display** (iPhone 8 Plus): 1242 x 2208 px

스크린샷 촬영:

```bash
# iOS 시뮬레이터에서 앱 실행
npx cap run ios

# 시뮬레이터에서 Cmd+S로 스크린샷 저장
```

### 6. 앱 아이콘 & 스플래시 스크린

`ios/App/App/Assets.xcassets/AppIcon.appiconset/`에 다음 크기 추가:

- 1024x1024 (App Store)
- 180x180 (iPhone)
- 167x167 (iPad Pro)
- 152x152 (iPad)
- 120x120 (iPhone)
- 87x87 (iPhone)
- 80x80 (iPad)
- 76x76 (iPad)
- 60x60 (iPhone)
- 58x58 (iPhone)
- 40x40 (iPhone/iPad)
- 29x29 (iPhone/iPad)
- 20x20 (iPhone/iPad)

스플래시 스크린은 Capacitor가 자동 생성하지만, 커스터마이징 필요 시 Capacitor Assets 플러그인 사용:

```bash
npx @capacitor/assets generate
```

### 7. 프로비저닝 프로파일 & 인증서

Xcode에서 자동 관리:

1. Xcode > **Signing & Capabilities**
2. **Team** 선택
3. **Automatically manage signing** 체크

수동 관리 시:

1. Apple Developer > **인증서, 식별자 및 프로필**
2. **인증서** > **+** > **iOS App Development**
3. CSR 생성 및 업로드
4. 인증서 다운로드 및 설치
5. **프로파일** > **+** > **iOS App Development**
6. 앱 ID 선택, 인증서 선택, 디바이스 선택
7. 프로파일 다운로드 및 Xcode에 설치

---

## Google Play 준비

### 1. Google Play Console 설정

1. [Google Play Console](https://play.google.com/console/) 로그인 (`dev@welling.today`)
2. **앱 만들기**
3. 앱 세부정보:
   - 앱 이름: **VEILOR**
   - 기본 언어: **한국어(대한민국)**
   - 앱 또는 게임: **앱**
   - 무료 또는 유료: **무료** (인앱 구매 포함)
4. **앱 만들기**

### 2. 앱 카테고리

- 카테고리: **건강/피트니스**
- 태그: `관계`, `감정`, `자기계발`, `심리`

### 3. 인앱 상품 생성

Google Play Console > **수익 창출** > **제품** > **구독**

#### 구독 그룹 생성

1. **구독 그룹 만들기**
2. 그룹 이름: `VEILOR Pro Subscriptions`
3. **만들기**

#### 월간 구독

1. **구독 만들기**
2. 제품 ID: `veilor_pro_monthly` (RevenueCat과 동일)
3. 이름: `VEILOR Pro 월간`
4. 설명: `무제한 AI 대화, 심층 패턴 분석, 프리미엄 코드토크 덱 등 모든 Pro 기능`
5. 청구 기간: **매월**
6. 기본 가격: **$9.99**
7. 무료 평가판: (선택) **7일**
8. **저장**

#### 연간 구독

1. 위와 동일
2. 제품 ID: `veilor_pro_yearly`
3. 이름: `VEILOR Pro 연간`
4. 청구 기간: **매년**
5. 기본 가격: **$99.99**

### 4. 서비스 계정 생성 (RevenueCat 연동)

RevenueCat이 Google Play 구독 상태를 확인하려면 서비스 계정이 필요합니다.

1. Google Play Console > **설정** > **API 액세스**
2. **서비스 계정 만들기** 또는 기존 계정 선택
3. Google Cloud Console로 이동
4. **서비스 계정** > **키 추가** > **JSON** 다운로드
5. RevenueCat 대시보드 > **Apps** > **VEILOR Android** > **Service Credentials**
6. JSON 파일 업로드
7. **저장**

### 5. 앱 콘텐츠

#### 개인정보처리방침

- URL: `https://veilor.ai/privacy` (작성 필요)
- 개발자 연락처: `dev@welling.today`

#### 광고

- 앱에 광고 포함 여부: **아니요**

#### 콘텐츠 등급

- 연령 등급 설정 (IARC 설문 작성)
- 예상 등급: **만 17세 이상** (성인 주제 포함 가능)

#### 타겟층

- 주요 타겟층: **만 18세 이상**

#### 데이터 보안

다음 항목 작성:

- 수집하는 데이터 유형:
  - ✅ 위치 정보: **아니요**
  - ✅ 개인 정보: **이메일, 이름**
  - ✅ 금융 정보: **아니요** (결제는 RevenueCat/Google 처리)
  - ✅ 건강 정보: **감정 데이터, 대화 내용**
  - ✅ 메시지: **채팅 기록**
- 데이터 공유: **아니요** (서드파티에 공유 안 함)
- 데이터 암호화: **예** (전송 중 및 저장 시)
- 데이터 삭제 요청: **예** (앱 내 계정 삭제 기능)

### 6. 앱 스크린샷 준비

필수 스크린샷 (각 2-8장):

- **휴대전화**: 최소 1280 x 720 px (권장: 1080 x 1920 px)
- **7인치 태블릿**: 최소 1024 x 600 px
- **10인치 태블릿**: 최소 1280 x 800 px

스크린샷 촬영:

```bash
# Android 에뮬레이터에서 앱 실행
npx cap run android

# 에뮬레이터에서 스크린샷 촬영 (안드로이드 스튜디오 툴바)
```

### 7. 앱 아이콘

`android/app/src/main/res/`에 다음 크기 추가:

- `mipmap-mdpi/ic_launcher.png`: 48x48
- `mipmap-hdpi/ic_launcher.png`: 72x72
- `mipmap-xhdpi/ic_launcher.png`: 96x96
- `mipmap-xxhdpi/ic_launcher.png`: 144x144
- `mipmap-xxxhdpi/ic_launcher.png`: 192x192

Capacitor Assets로 자동 생성:

```bash
npx @capacitor/assets generate
```

### 8. 키 스토어 (Keystore) 생성

앱 서명용 키스토어:

```bash
keytool -genkey -v -keystore veilor-release.keystore \
  -alias veilor -keyalg RSA -keysize 2048 -validity 10000
```

안전한 곳에 보관 (비밀번호 포함).

---

## 앱 빌드

### 환경 변수 설정

`.env` 파일에 RevenueCat API 키 추가:

```env
VITE_REVENUECAT_API_KEY=sk_xxxxxxxxxxxxxx
```

### 웹 앱 빌드

```bash
npm run build
```

### iOS 빌드

#### 1. Capacitor 동기화

```bash
npx cap sync ios
```

#### 2. Xcode에서 열기

```bash
npx cap open ios
```

#### 3. Xcode 빌드 설정

- **General** 탭:
  - Display Name: `VEILOR`
  - Bundle Identifier: `ai.veilor.app`
  - Version: `1.0.0`
  - Build: `1`
  
- **Signing & Capabilities**:
  - Team 선택
  - Automatically manage signing 체크
  - **+ Capability**:
    - ✅ Sign in with Apple
    - ✅ Push Notifications (선택)

#### 4. Archive & 업로드

1. Xcode 메뉴: **Product** > **Archive**
2. Archive 완료 후 **Window** > **Organizer**
3. **Distribute App** > **App Store Connect**
4. **Upload** 선택
5. 업로드 완료 후 App Store Connect에서 확인

### Android 빌드

#### 1. Capacitor 동기화

```bash
npx cap sync android
```

#### 2. Android Studio에서 열기

```bash
npx cap open android
```

#### 3. 빌드 설정

`android/app/build.gradle`:

```gradle
android {
    defaultConfig {
        applicationId "ai.veilor.app"
        minSdkVersion 22
        targetSdkVersion 34
        versionCode 1
        versionName "1.0.0"
    }
    
    signingConfigs {
        release {
            storeFile file("../../veilor-release.keystore")
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias "veilor"
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }
}
```

#### 4. AAB 생성

Android Studio:

1. **Build** > **Generate Signed Bundle / APK**
2. **Android App Bundle** 선택
3. 키스토어 경로 및 비밀번호 입력
4. Build Variant: **release**
5. **Finish**

또는 커맨드라인:

```bash
cd android
./gradlew bundleRelease
```

생성된 AAB: `android/app/build/outputs/bundle/release/app-release.aab`

---

## 스토어 등록

### iOS App Store

1. App Store Connect > **내 앱** > **VEILOR**
2. **+ 버전 또는 플랫폼** > **iOS**
3. 버전: `1.0.0`
4. 빌드 선택 (Xcode에서 업로드한 빌드)
5. 스크린샷 업로드
6. 앱 설명, 키워드, 프로모션 텍스트 작성
7. 앱 정보 검토:
   - ✅ 개인정보 처리방침 URL
   - ✅ 이용약관 URL
   - ✅ 계정 삭제 기능 (앱 내)
   - ✅ Sign in with Apple (다른 소셜 로그인 있으면 필수)
   - ✅ 구독 약관
8. **심사 제출**

심사 기간: 보통 1-3일

### Google Play

1. Google Play Console > **앱** > **VEILOR**
2. **프로덕션** > **새 버전 만들기**
3. AAB 업로드
4. 버전 이름: `1.0.0`
5. 버전 코드: `1` (자동)
6. 출시 노트 작성 (한국어, 영어, 일본어)
7. **검토** > **프로덕션으로 출시**

심사 기간: 보통 수시간 ~ 7일

---

## FAQ

### Q1. 웹 결제와 인앱 결제가 충돌하지 않나요?

**A:** 충돌하지 않습니다. 현재 구현은 플랫폼을 감지하여:

- **웹 브라우저**: Lemon Squeezy 결제 표시
- **iOS/Android 앱**: RevenueCat 인앱결제 표시

두 결제 시스템 모두 `veilor.user_profiles.subscription_tier`를 `pro`로 업데이트하므로, 어느 쪽으로 결제해도 동일한 Pro 권한을 얻습니다.

### Q2. 앱에서 웹 결제 링크를 보여주면 안 되나요?

**A:** **절대 안 됩니다.** Apple의 App Store 정책 3.1.1과 Google의 결제 정책에 따르면, 디지털 콘텐츠/구독을 판매하는 앱은 반드시 스토어 인앱결제를 사용해야 하며, 외부 결제 링크를 표시하면 심사 거부 또는 앱 삭제 사유가 됩니다.

현재 구현은 `isNativeApp()` 함수로 플랫폼을 감지하여 앱에서는 웹 결제 UI를 완전히 숨깁니다.

### Q3. RevenueCat 수수료는 얼마인가요?

**A:** RevenueCat은 월 $10,000 이하 수익에 대해 무료입니다. 그 이상은 수익의 1% + 플랫폼 수수료(Apple 30%, Google 15-30%)가 적용됩니다.

### Q4. Sign in with Apple이 필수인가요?

**A:** 앱에 다른 소셜 로그인(Google, Facebook 등)이 있다면 **필수**입니다. VEILOR는 Google 로그인을 제공하므로 Sign in with Apple도 추가해야 심사 통과가 가능합니다.

### Q5. 계정 삭제 기능이 꼭 필요한가요?

**A:** **필수입니다.** Apple과 Google 모두 사용자가 앱 내에서 직접 계정을 삭제할 수 있어야 한다고 요구합니다. VEILOR는 이미 `delete-user-data` 엣지 함수로 구현되어 있으며, `SettingsSheet`에서 접근 가능합니다.

### Q6. 무료 평가판을 제공해야 하나요?

**A:** 필수는 아니지만, 전환율을 높이려면 7일 무료 평가판을 권장합니다. RevenueCat과 스토어 모두 평가판을 지원합니다.

### Q7. 앱 심사가 거부되면 어떻게 하나요?

**A:** 거부 사유를 확인하고 수정 후 재제출하세요. 흔한 거부 사유:

- 개인정보 처리방침 누락
- Sign in with Apple 누락
- 계정 삭제 기능 미구현
- 외부 결제 링크 표시
- 스크린샷 품질 저하

### Q8. 앱 업데이트는 어떻게 하나요?

1. 버전 번호 증가 (예: `1.0.0` → `1.1.0`)
2. 웹 앱 재빌드: `npm run build`
3. Capacitor 동기화: `npx cap sync`
4. iOS/Android 재빌드 및 업로드
5. 스토어에 새 버전 제출

### Q9. 마이그레이션은 언제 적용하나요?

**A:** 마이그레이션 파일(`supabase/migrations/20260507000000_revenuecat_subscriptions.sql`)은 **로컬 개발 및 프로덕션에 모두 적용**해야 합니다.

```bash
# 로컬
supabase db push

# 프로덕션
supabase db push --project-ref qwiwotodwfgkpdasdhhl
```

---

## 체크리스트 요약

### 사전 준비 ✅

- [x] Apple Developer 계정 (기존: `dev@welling.today`)
- [x] Google Play Console 계정 (기존: `dev@welling.today`)
- [ ] macOS + Xcode (iOS 빌드)
- [ ] Android Studio (Android 빌드)

### RevenueCat 설정

- [ ] 계정 생성 및 프로젝트 설정
- [ ] iOS 앱 등록 (Bundle ID: `ai.veilor.app`)
- [ ] Android 앱 등록 (Package: `ai.veilor.app`)
- [ ] Entitlement `pro` 생성
- [ ] 상품 생성: `veilor_pro_monthly`, `veilor_pro_yearly`
- [ ] Offering `default` 생성 및 Current 설정
- [ ] API 키 발급 → `.env`에 `VITE_REVENUECAT_API_KEY` 추가
- [ ] Webhook URL 설정 → Supabase 함수 URL
- [ ] Webhook Secret → Supabase Secrets에 `REVENUECAT_WEBHOOK_SECRET` 추가

### Apple App Store 등록

- [ ] App Store Connect에서 **VEILOR** 앱 생성
- [ ] 번들 ID `ai.veilor.app` 등록 (Apple Developer > Identifiers)
- [ ] Sign in with Apple Capability 활성화
- [ ] 인앱 구독 그룹 생성: `VEILOR Pro Subscriptions`
- [ ] 월간 구독 상품: `veilor_pro_monthly` ($9.99/월)
- [ ] 연간 구독 상품: `veilor_pro_yearly` ($99.99/년)
- [ ] 개인정보처리방침 URL: `https://veilor.ai/privacy`
- [ ] 이용약관 URL: `https://veilor.ai/terms`
- [ ] 지원 연락처: `dev@welling.today`
- [ ] 스크린샷 준비 (6.9", 6.7", 6.5", 5.5" 각 2-10장)
- [ ] 앱 아이콘 (1024x1024 포함)
- [ ] Xcode 프로비저닝 프로파일 설정
- [ ] Archive → App Store Connect 업로드

### Google Play 등록

- [ ] Play Console에서 **VEILOR** 앱 생성
- [ ] 패키지명 `ai.veilor.app` 설정
- [ ] 구독 그룹 생성: `VEILOR Pro Subscriptions`
- [ ] 월간 구독 상품: `veilor_pro_monthly` ($9.99/월)
- [ ] 연간 구독 상품: `veilor_pro_yearly` ($99.99/년)
- [ ] Google Cloud 서비스 계정 생성
- [ ] 서비스 계정 JSON 키 → RevenueCat에 업로드
- [ ] 개인정보처리방침 URL: `https://veilor.ai/privacy`
- [ ] 개발자 연락처: `dev@welling.today`
- [ ] 데이터 보안 설문 작성
- [ ] 스크린샷 준비 (1080x1920 권장, 각 2-8장)
- [ ] 앱 아이콘 (192x192 포함)
- [ ] Release Keystore 생성
- [ ] AAB 빌드 → Play Console 업로드

### 코드

- [x] Capacitor 설정
- [x] RevenueCat 클라이언트 로직
- [x] 인앱결제 UI (UpgradeModal)
- [x] RevenueCat webhook 엣지 함수
- [x] Supabase 마이그레이션
- [x] 계정 삭제 기능
- [x] Sign in with Apple 플러그인 설치
- [x] 빌드 스크립트

### 배포

- [ ] 마이그레이션 적용 (Supabase)
- [ ] RevenueCat webhook 배포
- [ ] 웹 앱 빌드
- [ ] iOS 앱 빌드 & 업로드
- [ ] Android 앱 빌드 & 업로드
- [ ] iOS 심사 제출
- [ ] Android 심사 제출

---

## 참고 링크

- [Capacitor 공식 문서](https://capacitorjs.com/docs)
- [RevenueCat 공식 문서](https://www.revenuecat.com/docs)
- [Apple App Store 심사 가이드라인](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play 정책 센터](https://play.google.com/console/about/guides/)
- [Supabase Edge Functions](https://supabase.com/docs/guides/functions)

---

**작성자**: VEILOR Development Team  
**작성일**: 2026년 12월 6일  
**버전**: 1.0
