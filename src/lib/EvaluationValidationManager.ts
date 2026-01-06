/**
 * 평가 완료 전 검증 매니저
 *
 * 목적: 평가 확정 전 데이터 무결성 및 완료율 검증
 * 작성일: 2025-12-22
 */

import { supabase } from './supabase';

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  stats: ValidationStats;
}

export interface ValidationError {
  type: 'error';
  category: string;
  message: string;
  details?: any;
}

export interface ValidationWarning {
  type: 'warning';
  category: string;
  message: string;
  details?: any;
}

export interface ValidationStats {
  totalTargets: number;         // 총 평가 대상 수
  completedTargets: number;      // 완료된 평가 수
  completionRate: number;        // 완료율 (%)
  avgScore?: number;             // 평균 점수
  minScore?: number;             // 최저 점수
  maxScore?: number;             // 최고 점수
}

export class EvaluationValidationManager {

  /**
   * 등급평가 세션 검증
   */
  static async validateGradeEvaluationSession(
    sessionId: string
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let stats: ValidationStats = {
      totalTargets: 0,
      completedTargets: 0,
      completionRate: 0
    };

    try {
      // 1. 세션 정보 조회
      const { data: session, error: sessionError } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (sessionError || !session) {
        errors.push({
          type: 'error',
          category: '세션',
          message: '세션 정보를 찾을 수 없습니다.',
          details: sessionError
        });
        return { isValid: false, errors, warnings, stats };
      }

      // 2. 평가 대상 프로젝트 조회
      const { data: projects, error: projectsError } = await supabase
        .from('projects')
        .select('id, title, status, category_id')
        .eq('status', 'approved')
        .gte('created_at', `${session.year}-01-01`)
        .lte('created_at', `${session.year}-12-31`);

      if (projectsError) {
        errors.push({
          type: 'error',
          category: '프로젝트',
          message: '프로젝트 조회 중 오류가 발생했습니다.',
          details: projectsError
        });
        return { isValid: false, errors, warnings, stats };
      }

      stats.totalTargets = projects?.length || 0;

      // 3. 각 프로젝트별 평가 완료 여부 확인
      const projectIds = projects?.map(p => p.id) || [];

      const { data: scores, error: scoresError } = await supabase
        .from('project_scores')
        .select('project_id, reviewer_id, score_total')
        .in('project_id', projectIds)
        .eq('session_id', sessionId);

      if (scoresError) {
        errors.push({
          type: 'error',
          category: '평가 점수',
          message: '평가 점수 조회 중 오류가 발생했습니다.',
          details: scoresError
        });
        return { isValid: false, errors, warnings, stats };
      }

      // 4. 평가위원 수 확인 (Level 2)
      const { data: reviewers, error: reviewersError } = await supabase
        .from('users')
        .select('id, name, email')
        .eq('level', 2);

      if (reviewersError || !reviewers || reviewers.length === 0) {
        errors.push({
          type: 'error',
          category: '평가위원',
          message: '평가위원 정보를 찾을 수 없습니다.',
          details: reviewersError
        });
        return { isValid: false, errors, warnings, stats };
      }

      const reviewerCount = reviewers.length;
      const minRequiredReviews = Math.max(3, reviewerCount); // 최소 3명 이상 평가 필요

      // 5. 프로젝트별 평가 완료 여부 체크
      const projectScoreMap = new Map<string, number[]>();
      scores?.forEach(score => {
        if (!projectScoreMap.has(score.project_id)) {
          projectScoreMap.set(score.project_id, []);
        }
        projectScoreMap.get(score.project_id)!.push(score.score_total);
      });

      let completedProjects = 0;
      const incompleteProjects: any[] = [];
      const allScores: number[] = [];

      projects?.forEach(project => {
        const projectScores = projectScoreMap.get(project.id) || [];
        allScores.push(...projectScores);

        if (projectScores.length >= minRequiredReviews) {
          completedProjects++;
        } else {
          incompleteProjects.push({
            id: project.id,
            title: project.title,
            currentReviews: projectScores.length,
            requiredReviews: minRequiredReviews
          });
        }
      });

      stats.completedTargets = completedProjects;
      stats.completionRate = stats.totalTargets > 0
        ? (completedProjects / stats.totalTargets) * 100
        : 0;

      // 6. 미완료 프로젝트 에러 처리
      if (incompleteProjects.length > 0) {
        errors.push({
          type: 'error',
          category: '완료율',
          message: `${incompleteProjects.length}개 프로젝트가 평가되지 않았습니다.`,
          details: incompleteProjects
        });
      }

      // 7. 점수 통계 계산
      if (allScores.length > 0) {
        stats.avgScore = allScores.reduce((a, b) => a + b, 0) / allScores.length;
        stats.minScore = Math.min(...allScores);
        stats.maxScore = Math.max(...allScores);

        // 이상치 검증
        if (stats.minScore < 30) {
          warnings.push({
            type: 'warning',
            category: '이상치',
            message: `비정상적으로 낮은 점수가 있습니다 (최저: ${stats.minScore}점)`,
            details: { minScore: stats.minScore }
          });
        }

        if (stats.maxScore > 95) {
          warnings.push({
            type: 'warning',
            category: '이상치',
            message: `비정상적으로 높은 점수가 있습니다 (최고: ${stats.maxScore}점)`,
            details: { maxScore: stats.maxScore }
          });
        }
      }

      // 8. 평가위원별 평가 수 확인
      const reviewerScoreCount = new Map<string, number>();
      scores?.forEach(score => {
        reviewerScoreCount.set(
          score.reviewer_id,
          (reviewerScoreCount.get(score.reviewer_id) || 0) + 1
        );
      });

      const unevenReviewers: any[] = [];
      const avgReviewsPerReviewer = projectIds.length;

      reviewers.forEach(reviewer => {
        const count = reviewerScoreCount.get(reviewer.id) || 0;
        const deviation = Math.abs(count - avgReviewsPerReviewer);

        if (deviation > avgReviewsPerReviewer * 0.2) { // 20% 이상 편차
          unevenReviewers.push({
            name: reviewer.name,
            email: reviewer.email,
            count,
            expected: avgReviewsPerReviewer,
            deviation
          });
        }
      });

      if (unevenReviewers.length > 0) {
        warnings.push({
          type: 'warning',
          category: '평가 균형',
          message: '평가위원별 평가 수가 불균형합니다.',
          details: unevenReviewers
        });
      }

    } catch (error) {
      errors.push({
        type: 'error',
        category: '시스템',
        message: '검증 중 예기치 않은 오류가 발생했습니다.',
        details: error
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      stats
    };
  }

  /**
   * 통합 검증 함수
   */
  static async validateSession(
    sessionId: string,
    sessionType: string,
    phase?: number
  ): Promise<ValidationResult> {
    switch (sessionType) {
      case 'grade':
        return this.validateGradeEvaluationSession(sessionId);

      case 'employee_performance':
        if (phase === 1) {
          return this.validateEmployeePhase1Session(sessionId);
        } else if (phase === 2) {
          return this.validateEmployeePhase2Session(sessionId);
        }
        break;

      case 'performance':
        // 실센터장 성과평가 검증 (간단한 완료율 체크)
        return this.validateManagerPerformanceSession(sessionId, phase || 1);
    }

    return {
      isValid: false,
      errors: [{
        type: 'error',
        category: '세션 타입',
        message: '지원하지 않는 세션 타입입니다.'
      }],
      warnings: [],
      stats: { totalTargets: 0, completedTargets: 0, completionRate: 0 }
    };
  }

  /**
   * 직원 실적평가 Phase 1 검증
   */
  static async validateEmployeePhase1Session(
    sessionId: string
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let stats: ValidationStats = {
      totalTargets: 0,
      completedTargets: 0,
      completionRate: 0
    };

    try {
      // 세션 정보 조회
      const { data: session } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (!session) {
        errors.push({
          type: 'error',
          category: '세션',
          message: '세션 정보를 찾을 수 없습니다.'
        });
        return { isValid: false, errors, warnings, stats };
      }

      // 평가 대상 프로젝트 조회 (승인된 프로젝트)
      const { data: projects } = await supabase
        .from('projects')
        .select('id, title, status')
        .eq('status', 'approved')
        .gte('created_at', `${session.year}-01-01`)
        .lte('created_at', `${session.year}-12-31`);

      stats.totalTargets = projects?.length || 0;

      // 평가 완료 여부 확인
      const projectIds = projects?.map(p => p.id) || [];

      const { data: evaluations } = await supabase
        .from('project_evaluations')
        .select('project_id, score')
        .in('project_id', projectIds);

      const evaluatedProjectIds = new Set(
        evaluations?.map(e => e.project_id) || []
      );

      stats.completedTargets = evaluatedProjectIds.size;
      stats.completionRate = stats.totalTargets > 0
        ? (stats.completedTargets / stats.totalTargets) * 100
        : 0;

      const unevaluatedProjects = projects?.filter(p =>
        !evaluatedProjectIds.has(p.id)
      ) || [];

      if (unevaluatedProjects.length > 0) {
        errors.push({
          type: 'error',
          category: '완료율',
          message: `${unevaluatedProjects.length}개 프로젝트가 평가되지 않았습니다.`,
          details: unevaluatedProjects.map(p => ({ id: p.id, title: p.title }))
        });
      }

      // 점수 통계
      const scores = evaluations?.map(e => e.score) || [];
      if (scores.length > 0) {
        stats.avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
        stats.minScore = Math.min(...scores);
        stats.maxScore = Math.max(...scores);

        if (stats.minScore < 40) {
          warnings.push({
            type: 'warning',
            category: '이상치',
            message: `비정상적으로 낮은 실적 점수가 있습니다 (최저: ${stats.minScore}점)`
          });
        }
      }

    } catch (error) {
      errors.push({
        type: 'error',
        category: '시스템',
        message: '검증 중 예기치 않은 오류가 발생했습니다.',
        details: error
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      stats
    };
  }

  /**
   * 직원 실적평가 Phase 2 검증 (가감점)
   */
  static async validateEmployeePhase2Session(
    sessionId: string
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let stats: ValidationStats = {
      totalTargets: 0,
      completedTargets: 0,
      completionRate: 0
    };

    try {
      // 세션 정보 조회
      const { data: session } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (!session) {
        errors.push({
          type: 'error',
          category: '세션',
          message: '세션 정보를 찾을 수 없습니다.'
        });
        return { isValid: false, errors, warnings, stats };
      }

      // Phase 1 세션이 확정되었는지 확인
      const { data: phase1Session } = await supabase
        .from('evaluation_sessions')
        .select('is_finalized, is_results_public')
        .eq('session_type', 'employee_performance')
        .eq('phase', 1)
        .eq('year', session.year)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!phase1Session || !phase1Session.is_finalized) {
        errors.push({
          type: 'error',
          category: '선행 조건',
          message: 'Phase 1 평가가 확정되지 않았습니다. Phase 1을 먼저 완료해주세요.'
        });
        return { isValid: false, errors, warnings, stats };
      }

      // 평가 대상 직원 수 확인 (Level 1)
      const { data: employees } = await supabase
        .from('users')
        .select('id, name, department, center')
        .eq('level', 1);

      stats.totalTargets = employees?.length || 0;

      // 가감점 입력 완료 확인
      const { data: adjustments } = await supabase
        .from('adjustment_scores')
        .select('user_id, reviewer_id, adjustment_points')
        .eq('session_id', sessionId)
        .eq('phase', 2);

      const adjustedUserIds = new Set(
        adjustments?.map(a => a.user_id) || []
      );

      stats.completedTargets = adjustedUserIds.size;
      stats.completionRate = stats.totalTargets > 0
        ? (stats.completedTargets / stats.totalTargets) * 100
        : 0;

      // 미조정 직원 확인 (경고로 처리 - 0점으로 간주)
      const unadjustedEmployees = employees?.filter(e =>
        !adjustedUserIds.has(e.id)
      ) || [];

      if (unadjustedEmployees.length > 0) {
        warnings.push({
          type: 'warning',
          category: '완료율',
          message: `${unadjustedEmployees.length}명의 직원이 가감점 조정되지 않았습니다. (0점으로 처리됨)`,
          details: unadjustedEmployees.map(e => ({
            name: e.name,
            department: e.department,
            center: e.center
          }))
        });
      }

      // 예산 검증은 생략 (PerformanceEvaluationManager에서 이미 검증됨)

    } catch (error) {
      errors.push({
        type: 'error',
        category: '시스템',
        message: '검증 중 예기치 않은 오류가 발생했습니다.',
        details: error
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      stats
    };
  }

  /**
   * 실센터장 성과평가 검증 (간단 버전)
   */
  static async validateManagerPerformanceSession(
    sessionId: string,
    phase: number
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let stats: ValidationStats = {
      totalTargets: 0,
      completedTargets: 0,
      completionRate: 0
    };

    try {
      // 실센터장 수 확인 (Level 3)
      const { data: managers } = await supabase
        .from('users')
        .select('id')
        .eq('level', 3);

      stats.totalTargets = managers?.length || 0;

      if (phase === 1) {
        // 1차 평가: project_scores 확인
        const { data: scores } = await supabase
          .from('project_scores')
          .select('project_id')
          .eq('session_id', sessionId);

        stats.completedTargets = new Set(scores?.map(s => s.project_id) || []).size;
      } else {
        // 2차 가감점: adjustment_scores 확인
        const { data: adjustments } = await supabase
          .from('adjustment_scores')
          .select('user_id')
          .eq('session_id', sessionId)
          .eq('phase', 2);

        stats.completedTargets = new Set(adjustments?.map(a => a.user_id) || []).size;
      }

      stats.completionRate = stats.totalTargets > 0
        ? (stats.completedTargets / stats.totalTargets) * 100
        : 0;

      if (stats.completionRate < 100) {
        warnings.push({
          type: 'warning',
          category: '완료율',
          message: `평가 완료율이 ${stats.completionRate.toFixed(0)}%입니다.`
        });
      }

    } catch (error) {
      errors.push({
        type: 'error',
        category: '시스템',
        message: '검증 중 예기치 않은 오류가 발생했습니다.',
        details: error
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      stats
    };
  }
}
