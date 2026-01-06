import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { User, Session } from '@supabase/supabase-js';

interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  department: string;
  center: string;
  created_at: string;
}

interface AuthContextType {
  user: UserProfile | null;
  session: Session | null;
  loading: boolean;
  authReady: boolean;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<{ error: any }>;
  resetPassword: (email: string) => Promise<{ error: any }>;
  updatePassword: (password: string) => Promise<{ error: any }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);

  const profileCache = useRef<Map<string, UserProfile>>(new Map());
  const retryTimeouts = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const isLoadingProfile = useRef<boolean>(false); // 🔧 프로필 로딩 중복 방지
  const maxRetries = 3;
  const retryDelay = 1000;

  // 🔧 useCallback으로 함수 메모이제이션
  const loadUserProfileWithRetry = useCallback(async (userId: string, email: string, attempt: number = 1): Promise<void> => {
    // 🔧 이미 로딩 중이면 중복 실행 방지
    if (isLoadingProfile.current) {
      console.log('Profile loading already in progress, skipping...');
      return;
    }

    try {
      const cachedProfile = profileCache.current.get(userId);
      if (cachedProfile && attempt === 1) {
        setUser(cachedProfile);
        setLoading(false);
        setAuthReady(true);
        return;
      }

      isLoadingProfile.current = true; // 🔧 로딩 시작
      setLoading(true);
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      try {
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .eq('id', userId)
          .single()
          .abortSignal(controller.signal);

        clearTimeout(timeoutId);

        if (error) throw error;

        if (data) {
          profileCache.current.set(userId, data);
          setUser(data);
          setLoading(false);
          setAuthReady(true);
          return;
        } else {
          throw new Error('No user data returned');
        }
      } catch (fetchError) {
        clearTimeout(timeoutId);
        throw fetchError;
      }
    } catch (error) {
      console.error(`Profile load attempt ${attempt} failed:`, error);
      
      if (attempt < maxRetries) {
        const retryTimeout = setTimeout(() => {
          retryTimeouts.current.delete(userId);
          loadUserProfileWithRetry(userId, email, attempt + 1);
        }, retryDelay * attempt);
        retryTimeouts.current.set(userId, retryTimeout);
        return;
      }
      await handleProfileLoadFailure();
    } finally {
      isLoadingProfile.current = false; // 🔧 로딩 완료
    }
  }, []);

  const handleProfileLoadFailure = useCallback(async () => {
    try {
      console.log('Profile load failed, signing out...');
      await supabase.auth.signOut();
      setUser(null);
      setSession(null);
      setLoading(false);
      setAuthReady(true);
      profileCache.current.clear();
      setTimeout(() => {
        alert('사용자 정보를 불러올 수 없습니다. 다시 로그인해주세요.');
        window.location.href = '/login';
      }, 100);
    } catch (error) {
      console.error('Sign out failed:', error);
      setUser(null);
      setSession(null);
      setLoading(false);
      setAuthReady(true);
      window.location.href = '/login';
    }
  }, []);

  // 🔧 주요 수정: useEffect 의존성 배열 추가 및 로직 개선
  useEffect(() => {
    let isMounted = true;
    let authSubscription: any = null;

    const initializeAuth = async () => {
      try {
        console.log('Initializing auth...');
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (!isMounted) return;
        
        console.log('Initial session:', session?.user?.id || 'none');
        setSession(session);

        if (session?.user) {
          await loadUserProfileWithRetry(session.user.id, session.user.email || '');
        } else {
          setUser(null);
          setLoading(false);
          setAuthReady(true);
        }
      } catch (error) {
        console.error('Auth initialization failed:', error);
        if (isMounted) {
          setSession(null);
          setUser(null);
          setLoading(false);
          setAuthReady(true);
        }
      }
    };

    const setupAuthStateListener = () => {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(
        async (event, session) => {
          if (!isMounted) return;
          
          console.log('Auth state change:', event, session?.user?.id || 'none');
          setSession(session);

          if (event === 'SIGNED_OUT') {
            setUser(null);
            setLoading(false);
            setAuthReady(true);
            profileCache.current.clear();
            isLoadingProfile.current = false; // 🔧 플래그 리셋
            return;
          }

          if (event === 'SIGNED_IN' && session?.user) {
            await loadUserProfileWithRetry(session.user.id, session.user.email || '');
            return;
          }

          if (event === 'PASSWORD_RECOVERY') {
            setLoading(false);
            setAuthReady(true);
            return;
          }

          // 🔧 TOKEN_REFRESHED 시 중복 로드 방지
          if (event === 'TOKEN_REFRESHED' && session?.user) {
            // 이미 사용자 정보가 있으면 추가 로드하지 않음
            if (!user && !isLoadingProfile.current) {
              await loadUserProfileWithRetry(session.user.id, session.user.email || '');
            } else {
              console.log('Token refreshed, but user already loaded or loading in progress');
            }
            return;
          }

          // 🔧 세션과 사용자 모두 없을 때만 상태 업데이트
          if (!session?.user && !user) {
            setLoading(false);
            setAuthReady(true);
          }
        }
      );
      return subscription;
    };

    // 초기화 및 리스너 설정
    initializeAuth().then(() => {
      if (isMounted) {
        authSubscription = setupAuthStateListener();
      }
    });

    return () => {
      isMounted = false;
      isLoadingProfile.current = false; // 🔧 플래그 리셋
      if (authSubscription) {
        authSubscription.unsubscribe();
      }
      retryTimeouts.current.forEach(timeout => clearTimeout(timeout));
      retryTimeouts.current.clear();
    };
  }, [loadUserProfileWithRetry]); // 🔧 의존성 배열 추가

  const signIn = async (email: string, password: string) => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error };
    } catch (error) {
      setLoading(false); // 🔧 실패 시 로딩 상태 해제
      return { error };
    }
  };

  const signOut = async () => {
    try {
      console.log('Signing out...');
      profileCache.current.clear();
      retryTimeouts.current.forEach(timeout => clearTimeout(timeout));
      retryTimeouts.current.clear();
      isLoadingProfile.current = false; // 🔧 플래그 리셋
      
      setUser(null);
      setSession(null);
      setLoading(true);
      setAuthReady(false);
      
      const { error } = await supabase.auth.signOut();
      
      // 🔧 브라우저 저장소 정리
      localStorage.removeItem('supabase.auth.token');
      sessionStorage.clear();
      
      setTimeout(() => {
        window.location.href = '/login';
      }, 100);
    } catch (error) {
      console.error('Sign out error:', error);
      setUser(null);
      setSession(null);
      setLoading(false);
      setAuthReady(true);
      localStorage.clear();
      sessionStorage.clear();
      window.location.href = '/login';
    }
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user) return { error: 'No user logged in' };
    try {
      console.log('Updating profile with:', updates);
      const { error } = await supabase.from('users').update(updates).eq('id', user.id);

      if (error) {
        console.error('Profile update error:', error);
        return { error };
      }

      console.log('Profile updated successfully');
      const updatedUser = { ...user, ...updates };
      setUser(updatedUser);
      profileCache.current.set(user.id, updatedUser);

      return { error: null };
    } catch (error) {
      console.error('Profile update exception:', error);
      return { error };
    }
  };

  const resetPassword = async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      return { error };
    } catch (error) {
      return { error };
    }
  };

  const updatePassword = async (password: string) => {
    try {
      const { error } = await supabase.auth.updateUser({ password });
      return { error };
    } catch (error) {
      return { error };
    }
  };

  const value = {
    user,
    session,
    loading,
    authReady,
    signIn,
    signOut,
    updateProfile,
    resetPassword,
    updatePassword,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
