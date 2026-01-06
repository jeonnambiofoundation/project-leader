import { supabase } from './supabase'

/**
 * 프로젝트 실적 평가 시스템 관리자
 * 
 * 평가 구조:
 * - 직원(level=1) ← 실장센터장(level=3, 1차) + 본부장(level=4, 2차 가감점)
 * - 실장센터장(level=3) ← 본부장(level=4, 1차) + 원장(level=5, 2차 가감점)
 * 
 * 소속 제한:
 * - 실장센터장 → 직원: 같은 department만 
 * - 본부장 → 직원: 같은 center만
 * - 본부장 → 실장센터장: 제한 없음 (15명이 4명을 평가)
 * - 원장 → 실장센터장: 제한 없음
 */
class PerformanceEvaluationManager {

  // ✅ 그린본부장 식별
  static readonly GREEN_MANAGER_EMAIL = 'helicobacter@jbf.kr'

  /**
   * ⭐⭐⭐ [추가 2025-10-27] DB에서 예산 설정 로드
   * 우선순위: 1) 이메일별 특수 설정 2) 레벨별 기본 설정 3) 하드코딩 기본값 (3점)
   */
  private static async loadBudgetSettings(level: number, email: string): Promise<number> {
    try {
      // 1. 이메일별 특수 설정 확인
      const { data: specialSetting } = await supabase
        .from('evaluation_budget_settings')
        .select('special_points')
        .eq('special_email', email)
        .not('special_points', 'is', null)
        .maybeSingle()

      if (specialSetting && specialSetting.special_points) {
        return specialSetting.special_points
      }

      // 2. 레벨별 기본 설정
      const { data: defaultSetting } = await supabase
        .from('evaluation_budget_settings')
        .select('points_per_person')
        .eq('role_level', level)
        .is('special_email', null)
        .maybeSingle()

      if (defaultSetting && defaultSetting.points_per_person) {
        return defaultSetting.points_per_person
      }

      // 3. 하드코딩 기본값 (DB 설정이 없을 경우)
      return 3
    } catch (error) {
      console.error('Error loading budget settings:', error)
      // 에러 시 기본값 반환
      return 3
    }
  }

  /**
   * ✅ 프로젝트 실적 평가 세션 생성
   */
  static async createPerformanceSession(name: string, year: number): Promise<{
    success: boolean
    sessionId?: string
    error?: string
  }> {
    try {
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .insert({
          name,
          year,
          is_open: true,
          is_finalized: false,
          session_type: 'performance', // ✅ 실적평가 세션 구분
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select('id')
        .single()

      if (error) throw error

      return {
        success: true,
        sessionId: data.id
      }
    } catch (error) {
      console.error('Error creating performance session:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : '실적 평가 세션 생성 중 오류가 발생했습니다.'
      }
    }
  }

  /**
   * ✅ 평가 권한 확인 (소속 제한 포함)
   */
  static async canEvaluate(
    evaluatorId: string, 
    targetUserId: string, 
    phase: 1 | 2
  ): Promise<{
    canEvaluate: boolean
    reason?: string
  }> {
    try {
      // 평가자와 대상자 정보 조회
      const { data: users, error } = await supabase
        .from('users')
        .select('id, level, department, center, email')
        .in('id', [evaluatorId, targetUserId])

      if (error || !users || users.length !== 2) {
        return { canEvaluate: false, reason: '사용자 정보를 찾을 수 없습니다.' }
      }

      const evaluator = users.find(u => u.id === evaluatorId)
      const target = users.find(u => u.id === targetUserId)

      if (!evaluator || !target) {
        return { canEvaluate: false, reason: '사용자 정보가 불완전합니다.' }
      }

      // 1차 평가 권한 확인
      if (phase === 1) {
        // 실장센터장(3) → 직원(1)
        if (evaluator.level === 3 && target.level === 1) {
          if (evaluator.department !== target.department) {
            return { canEvaluate: false, reason: '같은 부서 직원만 평가할 수 있습니다.' }
          }
          return { canEvaluate: true }
        }
        
        // 본부장(4) → 실장센터장(3) 
        if (evaluator.level === 4 && target.level === 3) {
          return { canEvaluate: true } // 제한 없음
        }
      }
      
      // 2차 평가 (가감점) 권한 확인
      if (phase === 2) {
        // 본부장(4) → 직원(1)
        if (evaluator.level === 4 && target.level === 1) {
          if (evaluator.center !== target.center) {
            return { canEvaluate: false, reason: '같은 센터 직원만 가감점을 줄 수 있습니다.' }
          }
          return { canEvaluate: true }
        }

        // ⭐ [추가 2025-11-21] 원장(5) → 안전감사실 직원(1)
        // 안전감사실 직원은 본부장이 없으므로 원장이 2차 조정
        if (evaluator.level === 5 && target.level === 1) {
          if (target.department !== '안전감사실') {
            return { canEvaluate: false, reason: '안전감사실 직원만 가감점을 줄 수 있습니다.' }
          }
          return { canEvaluate: true }
        }

        // 원장(5) → 실장센터장(3)
        if (evaluator.level === 5 && target.level === 3) {
          return { canEvaluate: true } // 제한 없음
        }
      }

      return { canEvaluate: false, reason: '평가 권한이 없습니다.' }
    } catch (error) {
      console.error('Error checking evaluation permission:', error)
      return { canEvaluate: false, reason: '권한 확인 중 오류가 발생했습니다.' }
    }
  }

  /**
   * ✅ 평가 대상자 목록 조회 (소속 제한 적용)
   */
  static async getEvaluationTargets(
    evaluatorId: string, 
    phase: 1 | 2
  ): Promise<{
    success: boolean
    targets: Array<{
      id: string
      name: string
      department: string
      center: string
      level: number
      projectCount: number
      currentScore?: number
      adjustmentScore?: number
    }>
    error?: string
  }> {
    try {
      // 평가자 정보 조회
      const { data: evaluator, error: evaluatorError } = await supabase
        .from('users')
        .select('level, department, center, email')
        .eq('id', evaluatorId)
        .single()

      if (evaluatorError || !evaluator) {
        return {
          success: false,
          targets: [],
          error: '평가자 정보를 찾을 수 없습니다.'
        }
      }

      let targetQuery = supabase
        .from('users')
        .select('id, name, department, center, level')

      // 1차 평가 대상자 필터링
      if (phase === 1) {
        if (evaluator.level === 3) {
          // 실장센터장 → 같은 부서 직원만
          targetQuery = targetQuery
            .eq('level', 1)
            .eq('department', evaluator.department)
        } else if (evaluator.level === 4) {
          // 본부장 → 모든 실장센터장
          targetQuery = targetQuery.eq('level', 3)
        } else {
          return { success: false, targets: [], error: '1차 평가 권한이 없습니다.' }
        }
      }
      
      // 2차 평가 (가감점) 대상자 필터링
      if (phase === 2) {
        if (evaluator.level === 4) {
          // 본부장 → 같은 센터 직원만
          targetQuery = targetQuery
            .eq('level', 1)
            .eq('center', evaluator.center)
        } else if (evaluator.level === 5) {
          // ⭐ [수정 2025-11-21] 원장 → 실장센터장 + 안전감사실 직원
          // 별도 쿼리로 두 그룹을 조회하여 합침
          const { data: level3Users } = await supabase
            .from('users')
            .select('id, name, department, center, level')
            .eq('level', 3)

          const { data: safetyUsers } = await supabase
            .from('users')
            .select('id, name, department, center, level')
            .eq('level', 1)
            .eq('department', '안전감사실')

          // 두 결과를 합쳐서 반환
          const combinedTargets = [...(level3Users || []), ...(safetyUsers || [])]

          // 각 대상자의 프로젝트 수 조회
          const enrichedTargets = await Promise.all(
            combinedTargets.map(async (target) => {
              const { count: projectCount } = await supabase
                .from('project_members')
                .select('project_id', { count: 'exact', head: true })
                .eq('user_id', target.id)

              return {
                ...target,
                projectCount: projectCount || 0,
                currentScore: 0,
                adjustmentScore: 0
              }
            })
          )

          return {
            success: true,
            targets: enrichedTargets
          }
        } else {
          return { success: false, targets: [], error: '2차 평가 권한이 없습니다.' }
        }
      }

      const { data: targets, error: targetsError } = await targetQuery

      if (targetsError) {
        throw targetsError
      }

      // 각 대상자의 프로젝트 수 및 현재 점수 조회
      const enrichedTargets = await Promise.all(
        (targets || []).map(async (target) => {
          // 프로젝트 수 조회 (확정된 등급이 있는 프로젝트만)
          const { count: projectCount } = await supabase
            .from('project_members')
            .select('project_id', { count: 'exact', head: true })
            .eq('user_id', target.id)
            .neq('projects.project_results.final_grade', null)

          return {
            ...target,
            projectCount: projectCount || 0,
            currentScore: 0, // TODO: 1차 점수 조회
            adjustmentScore: 0 // TODO: 가감점 조회
          }
        })
      )

      return {
        success: true,
        targets: enrichedTargets
      }
    } catch (error) {
      console.error('Error getting evaluation targets:', error)
      return {
        success: false,
        targets: [],
        error: error instanceof Error ? error.message : '평가 대상자 조회 중 오류가 발생했습니다.'
      }
    }
  }

  /**
   * ✅ 가감점 총액 계산 및 검증
   */
  static async calculateAdjustmentBudget(
    evaluatorId: string, 
    sessionId: string
  ): Promise<{
    success: boolean
    totalBudget: number
    usedPoints: number
    remainingPoints: number
    targetCount: number
    isGreenManager: boolean
    error?: string
  }> {
    try {
      // 평가자 정보 조회
      const { data: evaluator, error: evaluatorError } = await supabase
        .from('users')
        .select('level, center, email')
        .eq('id', evaluatorId)
        .single()

      if (evaluatorError || !evaluator) {
        return {
          success: false,
          totalBudget: 0,
          usedPoints: 0,
          remainingPoints: 0,
          targetCount: 0,
          isGreenManager: false,
          error: '평가자 정보를 찾을 수 없습니다.'
        }
      }

      const isGreenManager = evaluator.email === this.GREEN_MANAGER_EMAIL
      let targetCount = 0

      // 대상자 수 조회
      if (evaluator.level === 4) {
        // 본부장 → 같은 센터 직원 수
        const { count } = await supabase
          .from('users')
          .select('id', { count: 'exact', head: true })
          .eq('level', 1)
          .eq('center', evaluator.center)

        targetCount = count || 0
      } else if (evaluator.level === 5) {
        // ⭐ [수정 2025-11-21] 원장 → 세션 타입에 따라 대상자 분리
        // 1) 세션 타입 조회
        const { data: sessionData } = await supabase
          .from('evaluation_sessions')
          .select('session_type, phase')
          .eq('id', sessionId)
          .single()

        if (sessionData?.session_type === 'employee_performance' && sessionData?.phase === 2) {
          // 직원 2차 평가 세션 → 안전감사실 직원만
          const { count: safetyCount } = await supabase
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('level', 1)
            .eq('department', '안전감사실')

          targetCount = safetyCount || 0
        } else {
          // 실센터장 성과평가 세션 → 실센터장만
          const { count: level3Count } = await supabase
            .from('users')
            .select('id', { count: 'exact', head: true })
            .eq('level', 3)

          targetCount = level3Count || 0
        }
      }

      // ⭐⭐⭐ [수정 2025-10-27] DB에서 예산 설정 로드
      const pointsPerPerson = await this.loadBudgetSettings(evaluator.level, evaluator.email)
      const totalBudget = targetCount * pointsPerPerson

      // 현재 사용한 점수 조회
      const { data: usedScores, error: usedError } = await supabase
        .from('adjustment_scores')
        .select('adjustment_points')
        .eq('reviewer_id', evaluatorId)
        .eq('session_id', sessionId)

      if (usedError) {
        console.warn('Error fetching used points:', usedError)
      }

      // ⭐⭐⭐ [수정 2025-10-31] 가감점 절댓값으로 예산 계산 (공정성 개선)
      // -5점도 +5점과 동일하게 5점의 예산을 사용하는 것으로 계산
      const usedPoints = (usedScores || [])
        .reduce((sum, record) => sum + Math.abs(record.adjustment_points || 0), 0)

      return {
        success: true,
        totalBudget,
        usedPoints,
        remainingPoints: totalBudget - usedPoints,
        targetCount,
        isGreenManager
      }
    } catch (error) {
      console.error('Error calculating adjustment budget:', error)
      return {
        success: false,
        totalBudget: 0,
        usedPoints: 0,
        remainingPoints: 0,
        targetCount: 0,
        isGreenManager: false,
        error: error instanceof Error ? error.message : '가감점 총액 계산 중 오류가 발생했습니다.'
      }
    }
  }

  /**
   * ✅ 가감점 저장/수정
   */
  static async setAdjustmentScore(
    sessionId: string,
    targetUserId: string,
    reviewerId: string,
    adjustmentPoints: number
  ): Promise<{
    success: boolean
    budgetInfo?: any
    error?: string
  }> {
    try {
      // 점수 범위 검증
      if (adjustmentPoints < -5 || adjustmentPoints > 5) {
        return {
          success: false,
          error: '가감점은 -5점에서 +5점 사이여야 합니다.'
        }
      }

      // 총액 검증
      const budgetInfo = await this.calculateAdjustmentBudget(reviewerId, sessionId)
      if (!budgetInfo.success) {
        return {
          success: false,
          error: budgetInfo.error
        }
      }

      // 기존 점수 조회
      const { data: existingScore } = await supabase
        .from('adjustment_scores')
        .select('adjustment_points')
        .eq('session_id', sessionId)
        .eq('user_id', targetUserId)
        .eq('reviewer_id', reviewerId)
        .single()

      // ⭐⭐⭐ [수정 2025-10-31] 예산 검증 시 절댓값 사용 (공정성 개선)
      // 기존 점수와 새 점수 모두 절댓값으로 계산하여 감점도 예산 소진으로 처리
      const existingPoints = existingScore?.adjustment_points || 0
      const newTotalUsed = budgetInfo.usedPoints - Math.abs(existingPoints) + Math.abs(adjustmentPoints)

      // 총액 초과 검증
      if (newTotalUsed > budgetInfo.totalBudget) {
        return {
          success: false,
          error: `가점 총액을 초과합니다. (사용 가능: ${budgetInfo.totalBudget - budgetInfo.usedPoints + Math.abs(existingPoints)}점)`
        }
      }

      // 가감점 저장/수정
      const { error } = await supabase
        .from('adjustment_scores')
        .upsert({
          session_id: sessionId,
          user_id: targetUserId,
          reviewer_id: reviewerId,
          adjustment_points: adjustmentPoints,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'session_id,user_id,reviewer_id'
        })

      if (error) throw error

      // 업데이트된 예산 정보 반환
      const updatedBudgetInfo = await this.calculateAdjustmentBudget(reviewerId, sessionId)

      return {
        success: true,
        budgetInfo: updatedBudgetInfo
      }
    } catch (error) {
      console.error('Error setting adjustment score:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : '가감점 저장 중 오류가 발생했습니다.'
      }
    }
  }

  /**
   * ✅ 개인별 실적 점수 계산 (1차 + 2차 가감점)
   */
  static async calculateFinalScore(
    userId: string, 
    sessionId: string
  ): Promise<{
    success: boolean
    baseScore: number
    adjustmentScore: number
    finalScore: number
    details: any
    error?: string
  }> {
    try {
      // 1차 점수 조회 (project_scores에서 해당 세션의 점수)
      const { data: baseScores, error: baseError } = await supabase
        .from('project_scores')
        .select('score_total')
        .eq('session_id', sessionId)
        .eq('project_id', userId) // 실적평가에서는 project_id가 평가받는 사용자 ID
        .eq('status', 'submitted')

      if (baseError) throw baseError

      // 1차 점수 평균 (100% 비중)
      const baseScore = baseScores && baseScores.length > 0
        ? baseScores.reduce((sum, s) => sum + s.score_total, 0) / baseScores.length
        : 0

      // 2차 가감점 조회
      const { data: adjustments, error: adjustmentError } = await supabase
        .from('adjustment_scores')
        .select('adjustment_points')
        .eq('session_id', sessionId)
        .eq('user_id', userId)

      if (adjustmentError) throw adjustmentError

      // 가감점 합계
      const adjustmentScore = (adjustments || [])
        .reduce((sum, adj) => sum + (adj.adjustment_points || 0), 0)

      const finalScore = baseScore + adjustmentScore

      return {
        success: true,
        baseScore,
        adjustmentScore,
        finalScore,
        details: {
          baseScoreCount: baseScores?.length || 0,
          adjustmentCount: adjustments?.length || 0
        }
      }
    } catch (error) {
      console.error('Error calculating final score:', error)
      return {
        success: false,
        baseScore: 0,
        adjustmentScore: 0,
        finalScore: 0,
        details: {},
        error: error instanceof Error ? error.message : '최종 점수 계산 중 오류가 발생했습니다.'
      }
    }
  }

  /**
   * ✅ 실적 평가 세션의 전체 현황 조회
   */
  static async getSessionOverview(sessionId: string): Promise<{
    success: boolean
    overview: {
      totalEmployees: number
      totalManagers: number
      phase1Completed: number
      phase2Completed: number
      averageScore: number
    }
    error?: string
  }> {
    try {
      // 전체 직원 수
      const { count: totalEmployees } = await supabase
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('level', 1)

      // 전체 실장센터장 수  
      const { count: totalManagers } = await supabase
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('level', 3)

      // 1차 완료된 평가 수
      const { count: phase1Completed } = await supabase
        .from('project_scores')
        .select('id', { count: 'exact', head: true })
        .eq('session_id', sessionId)
        .eq('status', 'submitted')

      // 2차 가감점이 적용된 사용자 수
      const { count: phase2Completed } = await supabase
        .from('adjustment_scores')
        .select('user_id', { count: 'exact', head: true })
        .eq('session_id', sessionId)

      // 평균 점수 (추후 구현)
      const averageScore = 0

      return {
        success: true,
        overview: {
          totalEmployees: totalEmployees || 0,
          totalManagers: totalManagers || 0,
          phase1Completed: phase1Completed || 0,
          phase2Completed: phase2Completed || 0,
          averageScore
        }
      }
    } catch (error) {
      console.error('Error getting session overview:', error)
      return {
        success: false,
        overview: {
          totalEmployees: 0,
          totalManagers: 0,
          phase1Completed: 0,
          phase2Completed: 0,
          averageScore: 0
        },
        error: error instanceof Error ? error.message : '세션 현황 조회 중 오류가 발생했습니다.'
      }
    }
  }
}

export default PerformanceEvaluationManager
