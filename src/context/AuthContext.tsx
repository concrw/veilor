import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { AuthError, Session, User } from "@supabase/supabase-js";
import { supabase, veilorDb } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useT } from "@/i18n/useT";
import { isNativeApp } from "@/lib/platform";
import { initializeRevenueCat, syncRevenueCatUserId } from "@/lib/revenuecat";

export type OnboardingStep = 'welcome' | 'cq' | 'priper' | 'completed';

export interface AxisScores {
  A: number; // 애착: 0=회피, 100=불안
  B: number; // 소통: 0=폐쇄, 100=개방
  C: number; // 욕구표현: 0=억압, 100=표현
  D: number; // 역할: 0=수용, 100=주도
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  authError: string | null;
  // 온보딩
  onboardingStep: OnboardingStep;
  priperCompleted: boolean;
  primaryMask: string | null;
  secondaryMask: string | null;
  axisScores: AxisScores | null;
  personaContextsCompleted: string[];
  setOnboardingStep: (step: OnboardingStep) => Promise<void>;
  completePriper: (primary: string, secondary: string, scores: AxisScores, mskCode?: string) => Promise<void>;
  // Auth
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signUp: (email: string, password: string, nickname?: string) => Promise<{ error: AuthError | null }>;
  signInWithGoogle: () => Promise<{ error: AuthError | null }>;
  signInWithApple: () => Promise<{ error: AuthError | Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const t = useT();

  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [onboardingStep, setOnboardingStepState] = useState<OnboardingStep>('welcome');
  const [priperCompleted, setPriperCompleted] = useState(false);
  const [primaryMask, setPrimaryMask] = useState<string | null>(null);
  const [secondaryMask, setSecondaryMask] = useState<string | null>(null);
  const [axisScores, setAxisScores] = useState<AxisScores | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [personaContextsCompleted, setPersonaContextsCompleted] = useState<string[]>([]);

  const syncOnboarding = async (userId: string) => {
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('syncOnboarding timeout')), 15000)
    );
    const query = veilorDb
      .from('user_profiles')
      .select('onboarding_step, priper_completed, primary_mask, secondary_mask, axis_scores, persona_contexts_completed')
      .eq('user_id', userId)
      .single();
    const { data, error } = await Promise.race([query, timeout]).catch(err => {
      console.warn('[AuthContext] syncOnboarding timed out:', err.message);
      return { data: null, error: err };
    });

    if (error) {
      // PGRST116 = "no rows returned" — 신규 유저, 정상 케이스
      if (error.code !== 'PGRST116') {
        console.error('[AuthContext] syncOnboarding failed:', error.message);
        setAuthError(`${t.auth.profileSyncFail}: ${error.message}`);
      }
      return;
    }

    if (data) {
      setOnboardingStepState((data.onboarding_step as OnboardingStep) ?? 'welcome');
      setPriperCompleted(data.priper_completed ?? false);
      setPrimaryMask(data.primary_mask ?? null);
      setSecondaryMask(data.secondary_mask ?? null);
      setAxisScores(data.axis_scores ?? null);
      setPersonaContextsCompleted(data.persona_contexts_completed ?? []);
    }
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, sess) => {
      // TOKEN_REFRESH_FAILED — 세션 만료 강제 로그아웃
      if (event === 'TOKEN_REFRESH_FAILED') {
        console.warn('Token refresh failed — signing out');
        await supabase.auth.signOut();
        toast({ title: t.auth.sessionExpiredTitle, description: t.auth.sessionExpiredDesc, variant: 'destructive' });
        setSession(null);
        setUser(null);
        setLoading(false);
        return;
      }

      // SIGNED_OUT — 로그아웃
      if (event === 'SIGNED_OUT') {
        setSession(null);
        setUser(null);
        setLoading(false);
        return;
      }

      // INITIAL_SESSION — 앱 최초 로드 (비로그인 포함)
      if (event === 'INITIAL_SESSION') {
        setSession(sess ?? null);
        setUser(sess?.user ?? null);
        if (sess?.user) {
          await syncOnboarding(sess.user.id);
          
          // RevenueCat 초기화 (네이티브 앱만)
          if (isNativeApp()) {
            const rcApiKey = import.meta.env.VITE_REVENUECAT_API_KEY;
            if (rcApiKey) {
              try {
                await initializeRevenueCat({
                  apiKey: rcApiKey,
                  appUserId: sess.user.id,
                });
                await syncRevenueCatUserId(sess.user.id);
              } catch (error) {
                console.error('[AuthContext] RevenueCat initialization failed', error);
              }
            }
          }
        }
        setLoading(false);
        return;
      }

      // SIGNED_IN / TOKEN_REFRESHED / USER_UPDATED 등 나머지 이벤트
      if (!sess) {
        setSession(null);
        setUser(null);
        setLoading(false);
        return;
      }

      // syncOnboarding을 먼저 완료한 뒤 user/session/loading을 한 번에 세팅.
      // setUser를 먼저 호출하면 Login.tsx useEffect가 loading=false 이전에
      // navigate('/')를 실행해 onboardingStep 초기값('welcome')으로 RootRedirect 렌더됨.
      await syncOnboarding(sess.user.id);
      
      // RevenueCat 초기화 (네이티브 앱만, SIGNED_IN 이벤트)
      if (event === 'SIGNED_IN' && isNativeApp()) {
        const rcApiKey = import.meta.env.VITE_REVENUECAT_API_KEY;
        if (rcApiKey) {
          try {
            await initializeRevenueCat({
              apiKey: rcApiKey,
              appUserId: sess.user.id,
            });
            await syncRevenueCatUserId(sess.user.id);
          } catch (error) {
            console.error('[AuthContext] RevenueCat initialization failed', error);
          }
        }
      }
      
      setSession(sess);
      setUser(sess.user);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const setOnboardingStep = async (step: OnboardingStep) => {
    setOnboardingStepState(step);
    if (!user) return;
    await veilorDb.from('user_profiles').upsert({
      user_id: user.id, onboarding_step: step, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
  };

  const completePriper = async (primary: string, secondary: string, scores: AxisScores, mskCode?: string) => {
    setPriperCompleted(true);
    setPrimaryMask(primary);
    setSecondaryMask(secondary);
    setAxisScores(scores);
    setOnboardingStepState('completed');
    if (!user) return;
    await veilorDb.from('user_profiles').upsert({
      user_id: user.id,
      onboarding_step: 'completed',
      priper_completed: true,
      primary_mask: primary,
      secondary_mask: secondary,
      axis_scores: scores,
      msk_code: mskCode ?? null,
      data_source: 'priper',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });

    // 커뮤니티 자동 배치 — V-File 기반
    // AVD(회피형) → 회피형 그룹 / APV·DEP(불안형) → 불안형 그룹 / 기본 → 소통 그룹
    const MASK_COMMUNITY_MAP: Record<string, string> = {
      AVD: '614dd0d9-ae3d-4622-bc81-08138ca7341c', // 회피형 애착 극복 모임
      APV: '4865c84c-9772-4f69-9acf-5f9a02ac4fed', // 불안형 애착 — 집착과 거리두기
      DEP: '4865c84c-9772-4f69-9acf-5f9a02ac4fed', // 불안형 동일
    };
    const DEFAULT_GROUP_ID = '651bca71-b44c-425d-ba05-db0e48e21fe2'; // 소통 & 갈등 해결
    const groupId = MASK_COMMUNITY_MAP[mskCode ?? ''] ?? DEFAULT_GROUP_ID;
    // 이미 가입된 경우 무시 (upsert 대신 insert + onConflict ignore)
    await veilorDb.from('community_memberships').upsert({
      user_id: user.id,
      group_id: groupId,
      role: 'member',
      joined_at: new Date().toISOString(),
    }, { onConflict: 'user_id,group_id', ignoreDuplicates: true });
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    // 에러 표시는 Login.tsx에서 담당 — 여기서는 토스트 없음
    return { error };
  };

  const signUp = async (email: string, password: string, nickname?: string) => {
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    // 에러/성공 표시는 Signup.tsx에서 담당
    if (!error && data.user) {
      await veilorDb.from('user_profiles').upsert({
        user_id: data.user.id,
        nickname: nickname ?? email.split('@')[0],
        onboarding_step: 'welcome',
        priper_completed: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
    }
    return { error };
  };

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) toast({ title: t.auth.googleLoginFailTitle, description: error.message, variant: 'destructive' });
    return { error };
  };

  const signInWithApple = async (): Promise<{ error: AuthError | Error | null }> => {
    if (isNativeApp()) {
      try {
        const { registerPlugin } = await import('@capacitor/core');
        const AppleSignIn = registerPlugin<{
          authorize(options: { nonce: string }): Promise<{ response: { identityToken: string } }>;
        }>('AppleSignIn');
        const rawNonce = crypto.randomUUID();
        const result = await AppleSignIn.authorize({ nonce: rawNonce });
        const { error } = await supabase.auth.signInWithIdToken({
          provider: 'apple',
          token: result.response.identityToken,
          nonce: rawNonce,
        });
        if (error) toast({ title: t.auth.appleLoginFailTitle, description: error.message, variant: 'destructive' });
        return { error };
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Apple Sign-In failed');
        if (error.message !== 'SIGN_IN_CANCELLED') {
          toast({ title: t.auth.appleLoginFailTitle, description: error.message, variant: 'destructive' });
        }
        return { error };
      }
    }
    // 웹에서는 Supabase OAuth 플로우 사용
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'apple',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) toast({ title: t.auth.appleLoginFailTitle, description: error.message, variant: 'destructive' });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setOnboardingStepState('welcome');
    setPriperCompleted(false);
    setPrimaryMask(null);
    setSecondaryMask(null);
    setAxisScores(null);
    setPersonaContextsCompleted([]);
    toast({ title: t.auth.signOutTitle, description: t.auth.signOutDesc });
  };

  const value = useMemo<AuthContextValue>(() => ({
    user, session, loading, authError,
    onboardingStep, priperCompleted, primaryMask, secondaryMask, axisScores, personaContextsCompleted,
    setOnboardingStep, completePriper,
    signIn, signUp, signInWithGoogle, signInWithApple, signOut,
  // eslint-disable-next-line react-hooks/exhaustive-deps -- stable function refs
  }), [user, session, loading, authError, onboardingStep, priperCompleted, primaryMask, secondaryMask, axisScores, personaContextsCompleted]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
