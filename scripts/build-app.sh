#!/bin/bash
# VEILOR iOS/Android 앱 빌드 스크립트

set -e

echo "🔨 VEILOR 앱 빌드 시작..."

# 1. 웹 앱 빌드
echo "📦 웹 앱 빌드 중..."
npm run build

# 2. Capacitor sync (웹 빌드를 네이티브 프로젝트로 복사)
echo "🔄 Capacitor sync 중..."
npx cap sync

echo ""
echo "✅ 빌드 완료!"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📱 iOS 빌드:"
echo "   1. Mac에서 Xcode 열기"
echo "   2. ios/App 프로젝트 열기"
echo "   3. Product > Archive"
echo "   4. App Store Connect에 업로드"
echo ""
echo "🤖 Android 빌드:"
echo "   1. Android Studio에서 android/ 폴더 열기"
echo "   2. Build > Generate Signed Bundle / APK"
echo "   3. Google Play Console에 업로드"
echo ""
echo "또는 커맨드라인 빌드:"
echo "   • iOS:     npx cap run ios"
echo "   • Android: npx cap run android"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
