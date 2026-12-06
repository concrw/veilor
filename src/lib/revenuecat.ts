import { Purchases, LOG_LEVEL, PURCHASES_ERROR_CODE } from '@revenuecat/purchases-capacitor';
import { veilorDb } from '@/integrations/supabase/client';
import { isNativeApp } from './platform';

export interface RevenueCatConfig {
  apiKey: string;
  appUserId?: string;
}

let isInitialized = false;

/**
 * RevenueCat 초기화
 * - iOS: Apple App Store
 * - Android: Google Play
 */
export async function initializeRevenueCat(config: RevenueCatConfig): Promise<void> {
  if (!isNativeApp()) {
    console.warn('[RevenueCat] Not a native app, skipping initialization');
    return;
  }

  if (isInitialized) {
    console.warn('[RevenueCat] Already initialized');
    return;
  }

  try {
    await Purchases.setLogLevel({ level: LOG_LEVEL.DEBUG });

    await Purchases.configure({
      apiKey: config.apiKey,
      appUserID: config.appUserId,
    });

    isInitialized = true;
    // Initialization successful
  } catch (error) {
    console.error('[RevenueCat] Initialization failed', error);
    throw error;
  }
}

/**
 * RevenueCat app_user_id를 Supabase에 저장
 */
export async function syncRevenueCatUserId(userId: string): Promise<void> {
  try {
    const { appUserID } = await Purchases.getAppUserID();
    
    await veilorDb
      .from('user_profiles')
      .update({ rc_app_user_id: appUserID })
      .eq('user_id', userId);

    // User ID synced successfully
  } catch (error) {
    console.error('[RevenueCat] Failed to sync user ID', error);
  }
}

/**
 * 사용 가능한 구독 상품 가져오기
 */
export async function getOfferings() {
  if (!isNativeApp()) {
    return null;
  }

  try {
    const offerings = await Purchases.getOfferings();
    return offerings.current;
  } catch (error) {
    console.error('[RevenueCat] Failed to get offerings', error);
    return null;
  }
}

/**
 * 구독 구매
 */
export async function purchasePackage(packageId: string): Promise<{
  success: boolean;
  error?: string;
  userCancelled?: boolean;
}> {
  if (!isNativeApp()) {
    return { success: false, error: 'Not a native app' };
  }

  try {
    const offerings = await Purchases.getOfferings();
    const currentOffering = offerings.current;

    if (!currentOffering) {
      return { success: false, error: 'No offerings available' };
    }

    const targetPackage = currentOffering.availablePackages.find(
      (pkg) => pkg.identifier === packageId
    );

    if (!targetPackage) {
      return { success: false, error: 'Package not found' };
    }

    const purchaseResult = await Purchases.purchasePackage({
      aPackage: targetPackage,
    });

    // Purchase successful

    return { success: true };
  } catch (error: unknown) {
    console.error('[RevenueCat] Purchase failed', error);

    // 사용자 취소
    if (error && typeof error === 'object' && 'code' in error && error.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) {
      return { success: false, userCancelled: true };
    }

    const errorMessage = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' 
      ? error.message 
      : 'Purchase failed';

    return { 
      success: false, 
      error: errorMessage 
    };
  }
}

/**
 * 구독 복원 (Restore Purchases)
 */
export async function restorePurchases(): Promise<{
  success: boolean;
  error?: string;
}> {
  if (!isNativeApp()) {
    return { success: false, error: 'Not a native app' };
  }

  try {
    const customerInfo = await Purchases.restorePurchases();
    
    // Restore successful

    return { success: true };
  } catch (error: unknown) {
    console.error('[RevenueCat] Restore failed', error);
    
    const errorMessage = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' 
      ? error.message 
      : 'Restore failed';
    
    return { 
      success: false, 
      error: errorMessage 
    };
  }
}

/**
 * 현재 사용자 구독 상태 확인
 */
export async function getCustomerInfo() {
  if (!isNativeApp()) {
    return null;
  }

  try {
    const customerInfo = await Purchases.getCustomerInfo();
    return customerInfo.customerInfo;
  } catch (error) {
    console.error('[RevenueCat] Failed to get customer info', error);
    return null;
  }
}

/**
 * 구독 관리 URL (iOS/Android 설정)
 */
export async function openSubscriptionManagement(): Promise<void> {
  if (!isNativeApp()) {
    return;
  }

  try {
    await Purchases.showManageSubscriptions();
  } catch (error) {
    console.error('[RevenueCat] Failed to open subscription management', error);
  }
}

/**
 * Pro 엔타이틀먼트 활성 여부 확인
 */
export async function hasProEntitlement(): Promise<boolean> {
  const customerInfo = await getCustomerInfo();
  
  if (!customerInfo) {
    return false;
  }

  const proEntitlement = customerInfo.entitlements.active['pro'];
  return !!proEntitlement;
}
