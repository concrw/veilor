# VEILOR 모바일 앱 빠른 시작 가이드

> 이미 개발자 계정 (`dev@welling.today`)이 있으므로, 새 앱 등록부터 시작합니다.

## 1단계: RevenueCat 설정 (10분)

```bash
# 1. RevenueCat 대시보드에서 프로젝트 생성
# 2. iOS/Android 앱 등록
# 3. Entitlement "pro" 생성
# 4. 상품 2개 생성: veilor_pro_monthly, veilor_pro_yearly
# 5. Offering "default" 생성 및 Current 설정
# 6. API 키 복사

# 7. .env에 추가
echo "VITE_REVENUECAT_API_KEY=sk_xxxxx" >> .env
```

## 2단계: Supabase 마이그레이션 & Webhook (5분)

```bash
# 1. 마이그레이션 적용
supabase db push --project-ref qwiwotodwfgkpdasdhhl

# 2. Webhook 함수 배포
supabase functions deploy revenuecat-webhook --project-ref qwiwotodwfgkpdasdhhl

# 3. Webhook Secret 설정
supabase secrets set REVENUECAT_WEBHOOK_SECRET=whsec_xxxxx --project-ref qwiwotodwfgkpdasdhhl

# 4. RevenueCat 대시보드에서 Webhook URL 등록
# URL: https://qwiwotodwfgkpdasdhhl.supabase.co/functions/v1/revenuecat-webhook
# Authorization: Bearer <SUPABASE_ANON_KEY>
```

## 3단계: 앱 스토어 상품 생성 (20분)

### iOS (App Store Connect)

1. [App Store Connect](https://appstoreconnect.apple.com/) 로그인 (`dev@welling.today`)
2. **내 앱** > **+** > **새로운 앱** (VEILOR, `ai.veilor.app`)
3. **구독** > 그룹 생성 > 상품 2개 추가
   - `veilor_pro_monthly`: $9.99/월
   - `veilor_pro_yearly`: $99.99/년

### Android (Play Console)

1. [Play Console](https://play.google.com/console/) 로그인 (`dev@welling.today`)
2. **앱 만들기** (VEILOR, `ai.veilor.app`)
3. **수익 창출** > **제품** > **구독** > 상품 2개 추가
   - `veilor_pro_monthly`: $9.99/월
   - `veilor_pro_yearly`: $99.99/년
4. **API 액세스** > 서비스 계정 JSON 키 다운로드 → RevenueCat에 업로드

## 4단계: 앱 빌드 (10분)

```bash
# 웹 앱 빌드
npm run build

# iOS (macOS 필요)
npx cap sync ios
npx cap open ios
# Xcode에서 Product > Archive > Upload

# Android
npx cap sync android
npx cap open android
# Android Studio에서 Build > Generate Signed Bundle (AAB)
```

## 5단계: 스토어 등록 (30분)

### iOS

- 스크린샷 (6.9", 6.7", 6.5", 5.5" 각 2-10장)
- 앱 설명, 키워드
- 개인정보 처리방침: `https://veilor.ai/privacy`
- 이용약관: `https://veilor.ai/terms`
- 지원 연락처: `dev@welling.today`
- **심사 제출**

### Android

- 스크린샷 (1080x1920, 각 2-8장)
- 앱 설명
- 개인정보 처리방침: `https://veilor.ai/privacy`
- 개발자 연락처: `dev@welling.today`
- 데이터 보안 설문
- **프로덕션 출시**

---

## 필수 체크리스트

- [ ] `.env`에 `VITE_REVENUECAT_API_KEY` 추가
- [ ] Supabase 마이그레이션 적용
- [ ] RevenueCat webhook 배포 및 URL 등록
- [ ] iOS 인앱 구독 상품 2개 생성
- [ ] Android 인앱 구독 상품 2개 생성
- [ ] Android 서비스 계정 JSON → RevenueCat 연동
- [ ] 개인정보처리방침 & 이용약관 페이지 작성
- [ ] 앱 스크린샷 준비
- [ ] iOS 빌드 & 업로드
- [ ] Android 빌드 & 업로드

---

**자세한 내용**: [`MOBILE_APP_DEPLOYMENT.md`](./MOBILE_APP_DEPLOYMENT.md)
