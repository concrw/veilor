-- RevenueCat 인앱결제 인프라 (iOS/Android 구독)
-- veilor 스키마에만 작업 (public 스키마 건드리지 않음)

-- RevenueCat 구독 연동 테이블 (veilor 스키마)
CREATE TABLE IF NOT EXISTS veilor.revenuecat_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- RevenueCat 식별자
  rc_app_user_id TEXT NOT NULL,
  rc_original_app_user_id TEXT,
  
  -- 구독 정보
  product_id TEXT NOT NULL,
  entitlement_id TEXT NOT NULL,
  store TEXT NOT NULL CHECK (store IN ('app_store', 'play_store', 'stripe', 'promotional')),
  
  -- 상태 및 기간
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  billing_period_start_at TIMESTAMPTZ,
  billing_period_end_at TIMESTAMPTZ,
  
  -- 취소/갱신 정보
  unsubscribe_detected_at TIMESTAMPTZ,
  will_renew BOOLEAN DEFAULT true,
  grace_period_expires_at TIMESTAMPTZ,
  
  -- 환불/복원
  is_sandbox BOOLEAN DEFAULT false,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  
  UNIQUE(user_id, store, product_id)
);

CREATE INDEX IF NOT EXISTS idx_rc_subscriptions_user_id 
  ON veilor.revenuecat_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_rc_subscriptions_rc_app_user_id 
  ON veilor.revenuecat_subscriptions(rc_app_user_id);
CREATE INDEX IF NOT EXISTS idx_rc_subscriptions_active 
  ON veilor.revenuecat_subscriptions(user_id, is_active) WHERE is_active = true;

-- RevenueCat webhook 이벤트 중복 방지 (veilor 스키마)
CREATE TABLE IF NOT EXISTS veilor.revenuecat_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  app_user_id TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  
  INDEX idx_rc_webhook_event_id (event_id),
  INDEX idx_rc_webhook_app_user_id (app_user_id)
);

-- RevenueCat 거래 히스토리 (veilor 스키마)
CREATE TABLE IF NOT EXISTS veilor.revenuecat_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  
  rc_app_user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  store TEXT NOT NULL,
  
  revenue_usd DECIMAL(10, 2),
  proceeds_usd DECIMAL(10, 2),
  tax_usd DECIMAL(10, 2),
  commission_usd DECIMAL(10, 2),
  
  purchased_at TIMESTAMPTZ NOT NULL,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rc_transactions_user_id 
  ON veilor.revenuecat_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_rc_transactions_purchased_at 
  ON veilor.revenuecat_transactions(purchased_at);

-- user_profiles에 RevenueCat app_user_id 컬럼 추가 (veilor 스키마)
ALTER TABLE veilor.user_profiles
  ADD COLUMN IF NOT EXISTS rc_app_user_id TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_user_profiles_rc_app_user_id 
  ON veilor.user_profiles(rc_app_user_id);

-- RLS 정책: 본인만 조회 가능
ALTER TABLE veilor.revenuecat_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE veilor.revenuecat_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE veilor.revenuecat_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own RC subscriptions"
  ON veilor.revenuecat_subscriptions
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Service role full access to RC subscriptions"
  ON veilor.revenuecat_subscriptions
  FOR ALL
  USING (auth.role() = 'service_role');

CREATE POLICY "Service role only for RC webhook events"
  ON veilor.revenuecat_webhook_events
  FOR ALL
  USING (auth.role() = 'service_role');

CREATE POLICY "Users can view own RC transactions"
  ON veilor.revenuecat_transactions
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Service role full access to RC transactions"
  ON veilor.revenuecat_transactions
  FOR ALL
  USING (auth.role() = 'service_role');

-- 함수: RevenueCat → veilor.user_profiles 구독 상태 동기화
CREATE OR REPLACE FUNCTION veilor.sync_revenuecat_to_profile()
RETURNS TRIGGER AS $$
BEGIN
  -- 활성 구독이 생기면 Pro 등급 부여
  IF NEW.is_active = true AND NEW.entitlement_id = 'pro' THEN
    UPDATE veilor.user_profiles
    SET 
      subscription_tier = 'pro',
      subscription_expires_at = NEW.expires_at,
      updated_at = now()
    WHERE user_id = NEW.user_id;
  END IF;
  
  -- 구독이 비활성화되면 (만료/취소) Free로 전환
  IF NEW.is_active = false AND OLD.is_active = true THEN
    -- 다른 활성 구독이 있는지 확인
    IF NOT EXISTS (
      SELECT 1 FROM veilor.revenuecat_subscriptions
      WHERE user_id = NEW.user_id 
        AND is_active = true 
        AND id != NEW.id
    ) THEN
      UPDATE veilor.user_profiles
      SET 
        subscription_tier = 'free',
        subscription_expires_at = NULL,
        updated_at = now()
      WHERE user_id = NEW.user_id;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_sync_revenuecat_to_profile
  AFTER INSERT OR UPDATE ON veilor.revenuecat_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION veilor.sync_revenuecat_to_profile();

COMMENT ON TABLE veilor.revenuecat_subscriptions IS 'RevenueCat 인앱결제 구독 연동 (iOS/Android)';
COMMENT ON TABLE veilor.revenuecat_webhook_events IS 'RevenueCat webhook 이벤트 중복 방지';
COMMENT ON TABLE veilor.revenuecat_transactions IS 'RevenueCat 거래 히스토리 (매출 추적)';
