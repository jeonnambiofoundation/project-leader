/**
 * 평가 결과 접근 권한 관리
 *
 * 목적: 평가 완료 전 기여율/점수 비공개 제어
 * 작성일: 2025-12-22
 */

import { supabase } from './supabase';

interface EvaluationSession {
  id: string;
  session_type: string;
  phase: number | null;
  is_finalized: boolean;
  is_results_public: boolean;
}

/**
 * 등급평가 결과 공개 여부 확인
 * @returns true: 공개 (final_grade, avg_score 표시 가능)
 */
export async function canViewGradeResults(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('evaluation_sessions')
      .select('is_results_public')
      .eq('session_type', 'grade')
      .eq('is_finalized', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data?.is_results_public ?? false;
  } catch (error) {
    console.error('Error checking grade results access:', error);
    return false;
  }
}

/**
 * 직원 실적평가 1차 결과 공개 여부 확인
 * @returns true: 공개 (project_evaluations.score 표시 가능)
 */
export async function canViewEmployeePhase1Results(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('evaluation_sessions')
      .select('is_results_public')
      .eq('session_type', 'employee_performance')
      .eq('phase', 1)
      .eq('is_finalized', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data?.is_results_public ?? false;
  } catch (error) {
    console.error('Error checking employee phase1 access:', error);
    return false;
  }
}

/**
 * 직원 실적평가 2차 결과 공개 여부 확인
 * @returns true: 공개 (adjustment_scores 표시 가능, 최종 점수 공개)
 */
export async function canViewEmployeePhase2Results(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('evaluation_sessions')
      .select('is_results_public')
      .eq('session_type', 'employee_performance')
      .eq('phase', 2)
      .eq('is_finalized', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data?.is_results_public ?? false;
  } catch (error) {
    console.error('Error checking employee phase2 access:', error);
    return false;
  }
}

/**
 * 실센터장 성과평가 1차 결과 공개 여부 확인
 */
export async function canViewManagerPhase1Results(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('evaluation_sessions')
      .select('is_results_public')
      .eq('session_type', 'performance')
      .eq('phase', 1)
      .eq('is_finalized', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data?.is_results_public ?? false;
  } catch (error) {
    console.error('Error checking manager phase1 access:', error);
    return false;
  }
}

/**
 * 실센터장 성과평가 2차 결과 공개 여부 확인
 */
export async function canViewManagerPhase2Results(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('evaluation_sessions')
      .select('is_results_public')
      .eq('session_type', 'performance')
      .eq('phase', 2)
      .eq('is_finalized', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data?.is_results_public ?? false;
  } catch (error) {
    console.error('Error checking manager phase2 access:', error);
    return false;
  }
}

/**
 * 기여율 표시 가능 여부 확인
 * 조건: Phase 2 완료 AND 공개
 */
export async function canViewContributionWeights(): Promise<boolean> {
  // 2차 평가 완료 및 공개 여부 확인
  return await canViewEmployeePhase2Results();
}

/**
 * 관리자 여부 확인
 */
export async function isAdmin(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('role')
      .eq('id', userId)
      .single();

    if (error) throw error;
    return data?.role === 'admin';
  } catch (error) {
    console.error('Error checking admin status:', error);
    return false;
  }
}

/**
 * 통합 권한 체크
 * @param userId 사용자 ID
 * @returns 접근 권한 정보
 */
export async function getEvaluationResultsAccess(userId: string) {
  const [
    isAdminUser,
    gradeResults,
    phase1Results,
    phase2Results,
    managerPhase1Results,
    managerPhase2Results,
    contributions
  ] = await Promise.all([
    isAdmin(userId),
    canViewGradeResults(),
    canViewEmployeePhase1Results(),
    canViewEmployeePhase2Results(),
    canViewManagerPhase1Results(),
    canViewManagerPhase2Results(),
    canViewContributionWeights()
  ]);

  return {
    isAdmin: isAdminUser,
    canViewGrade: isAdminUser || gradeResults,
    canViewPhase1: isAdminUser || phase1Results,
    canViewPhase2: isAdminUser || phase2Results,
    canViewManagerPhase1: isAdminUser || managerPhase1Results,
    canViewManagerPhase2: isAdminUser || managerPhase2Results,
    canViewContributions: isAdminUser || contributions
  };
}

/**
 * 실시간 구독 - 평가 결과 공개 상태 변경 감지
 * @param callback 변경 시 호출될 콜백 함수
 * @returns 구독 해제 함수
 */
export function subscribeToResultsPublicChanges(
  callback: () => void
): () => void {
  const channel = supabase
    .channel('evaluation_sessions_changes')
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'evaluation_sessions'
      },
      (payload) => {
        // is_results_public 필드가 변경된 경우만 콜백 호출
        if (payload.new && 'is_results_public' in payload.new) {
          console.log('평가 결과 공개 상태 변경 감지:', payload.new);
          callback();
        }
      }
    )
    .subscribe();

  // 구독 해제 함수 반환
  return () => {
    channel.unsubscribe();
  };
}
