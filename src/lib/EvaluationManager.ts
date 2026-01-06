import { supabase } from './supabase'

class EvaluationManager {
  
  // ✅ 새로 추가: 설정 가능한 1차 통과 기준점 (언제든 변경 가능)
  static FIRST_PHASE_PASS_SCORE = 70

  /**
   * ✅ 새로 추가: 1차 통과 기준점 설정/조회 (system_settings 테이블 사용)
   */
  static async getFirstPhasePassScore(): Promise<number> {
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('setting_value')
        .eq('setting_key', 'first_phase_pass_score')
        .eq('is_active', true)
        .single()

      if (error || !data) {
        // 설정이 없으면 기본값 반환
        console.warn('first_phase_pass_score 설정이 없어서 기본값 사용:', this.FIRST_PHASE_PASS_SCORE)
        return this.FIRST_PHASE_PASS_SCORE
      }

      return parseInt(data.setting_value) || this.FIRST_PHASE_PASS_SCORE
    } catch (error) {
      console.warn('Error getting first phase pass score, using default:', error)
      return this.FIRST_PHASE_PASS_SCORE
    }
  }

  static async setFirstPhasePassScore(score: number): Promise<{
    success: boolean
    error?: string
  }> {
    try {
      if (score < 0 || score > 100) {
        return {
          success: false,
          error: '점수는 0-100 사이여야 합니다.'
        }
      }

      // ✅ 수정: system_settings 테이블 사용
      const { error } = await supabase
        .from('system_settings')
        .upsert({
          setting_key: 'first_phase_pass_score',
          setting_value: score.toString(),
          description: '1차 평가 통과 기준점 (미만은 삭제됨)',
          is_active: true,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'setting_key'
        })

      if (error) {
        throw error
      }

      return { success: true }
    } catch (error) {
      console.error('Error setting first phase pass score:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : '설정 저장 중 오류가 발생했습니다.'
      }
    }
  }
  
  /**
   * ✅ 새로 추가: 극단값 제거 후 평균 계산
   * 최고점과 최저점을 1개씩 제거하고 평균 계산
   */
  static calculateAverageWithOutlierRemoval(scores: number[]): number {
    if (scores.length === 0) return 0
    if (scores.length <= 2) return scores.reduce((sum, score) => sum + score, 0) / scores.length

    // 점수 정렬
    const sortedScores = [...scores].sort((a, b) => a - b)
    
    // 최저점과 최고점 1개씩 제거
    const trimmedScores = sortedScores.slice(1, -1)
    
    // 평균 계산
    const average = trimmedScores.reduce((sum, score) => sum + score, 0) / trimmedScores.length
    return Math.round(average * 10) / 10 // 소수점 1자리까지
  }

  /**
   * ✅ 새로 추가: 특정 세션의 모든 프로젝트 평가 결과 집계 (극단값 제거 적용)
   */
  static async aggregateSessionResults(sessionId: string): Promise<{
    success: boolean
    results: Array<{
      project_id: string
      avg_score: number
      reviewer_count: number
      scores: number[]
      should_drop: boolean
    }>
    passScore: number
    error?: string
  }> {
    try {
      // 현재 1차 통과 기준점 조회
      const passScore = await this.getFirstPhasePassScore()

      // 1. 세션의 모든 제출된 평가 조회
      const { data: scores, error: scoresError } = await supabase
        .from('project_scores')
        .select('project_id, score_total, reviewer_id')
        .eq('session_id', sessionId)
        .eq('status', 'submitted')
        .order('project_id')

      if (scoresError) {
        throw scoresError
      }

      if (!scores || scores.length === 0) {
        return {
          success: false,
          results: [],
          passScore,
          error: '제출된 평가가 없습니다.'
        }
      }

      // 2. 프로젝트별 점수 그룹화
      const projectScores: Record<string, number[]> = {}
      scores.forEach(score => {
        if (!projectScores[score.project_id]) {
          projectScores[score.project_id] = []
        }
        projectScores[score.project_id].push(score.score_total)
      })

      // 3. 각 프로젝트별 극단값 제거 후 평균 계산
      const results = Object.entries(projectScores).map(([projectId, scoreList]) => {
        const avgScore = this.calculateAverageWithOutlierRemoval(scoreList)
        
        return {
          project_id: projectId,
          avg_score: avgScore,
          reviewer_count: scoreList.length,
          scores: scoreList,
          should_drop: avgScore < passScore // ✅ 설정 가능한 기준점 사용
        }
      })

      return {
        success: true,
        results,
        passScore
      }

    } catch (error) {
      console.error('Error aggregating session results:', error)
      const passScore = await this.getFirstPhasePassScore()
      return {
        success: false,
        results: [],
        passScore,
        error: error instanceof Error ? error.message : '집계 중 오류가 발생했습니다.'
      }
    }
  }

  /**
   * ✅ 수정: 기준점 미달 프로젝트를 pending 상태로 변경 (삭제하지 않음)
   */
  static async removeDroppedProjects(projectIds: string[]): Promise<{
    success: boolean
    deletedCount: number
    error?: string
  }> {
    try {
      if (projectIds.length === 0) {
        return { success: true, deletedCount: 0 }
      }

      // ✅ 수정: 삭제 대신 evaluation_status를 failed_phase1으로 변경
      const { error: projectsError, count } = await supabase
        .from('projects')
        .update({ 
          evaluation_status: 'failed_phase1',
          updated_at: new Date().toISOString()
        })
        .in('id', projectIds)

      if (projectsError) {
        throw projectsError
      }

      // ✅ 기존 점수와 결과는 유지 (삭제하지 않음)
      console.log(`${count || 0}개 프로젝트를 1차 미달 상태로 변경했습니다.`)

      return {
        success: true,
        deletedCount: count || 0 // 실제로는 삭제가 아니라 상태 변경
      }

    } catch (error) {
      console.error('Error updating dropped projects status:', error)
      return {
        success: false,
        deletedCount: 0,
        error: error instanceof Error ? error.message : '프로젝트 상태 변경 중 오류 발생'
      }
    }
  }

  /**
   * ✅ 새로 추가: failed_phase1 프로젝트를 in_evaluation으로 변경 (재평가 기회 제공)
   */
  static async includeFailedPhase1Projects(): Promise<{
    success: boolean
    includedCount: number
    error?: string
  }> {
    try {
      // evaluation_status가 failed_phase1인 프로젝트들을 in_evaluation으로 변경
      const { error: updateError, count } = await supabase
        .from('projects')
        .update({
          evaluation_status: 'in_evaluation',
          updated_at: new Date().toISOString()
        })
        .eq('evaluation_status', 'failed_phase1')

      if (updateError) {
        throw updateError
      }

      console.log(`${count || 0}개의 1차 미달 프로젝트를 새 평가에 포함시켰습니다.`)

      return {
        success: true,
        includedCount: count || 0
      }

    } catch (error) {
      console.error('Error including failed phase1 projects:', error)
      return {
        success: false,
        includedCount: 0,
        error: error instanceof Error ? error.message : '1차 미달 프로젝트 포함 중 오류 발생'
      }
    }
  }

  /**
   * ✅ 새로 추가: 1차 평가 완료 처리
   * 극단값 제거 → 기준점 미달 삭제 → 결과 저장
   */
  static async completeFirstPhaseEvaluation(sessionId: string): Promise<{
    success: boolean
    summary: {
      totalProjects: number
      droppedProjects: number
      remainingProjects: number
      droppedProjectIds: string[]
      passScore: number
    }
    error?: string
  }> {
    try {
      // 1. 세션 결과 집계
      const aggregationResult = await this.aggregateSessionResults(sessionId)
      
      if (!aggregationResult.success) {
        return {
          success: false,
          summary: { 
            totalProjects: 0, 
            droppedProjects: 0, 
            remainingProjects: 0, 
            droppedProjectIds: [], 
            passScore: aggregationResult.passScore 
          },
          error: aggregationResult.error
        }
      }

      const { results, passScore } = aggregationResult
      const droppedProjectIds = results.filter(r => r.should_drop).map(r => r.project_id)
      const remainingResults = results.filter(r => !r.should_drop)

      // 2. 기준점 미달 프로젝트 삭제
      const deletionResult = await this.removeDroppedProjects(droppedProjectIds)
      
      if (!deletionResult.success) {
        return {
          success: false,
          summary: { 
            totalProjects: results.length, 
            droppedProjects: droppedProjectIds.length, 
            remainingProjects: remainingResults.length, 
            droppedProjectIds, 
            passScore 
          },
          error: deletionResult.error
        }
      }

      // 3. 통과한 프로젝트들의 1차 결과 저장
      if (remainingResults.length > 0) {
        const resultsToInsert = remainingResults.map(result => ({
          project_id: result.project_id,
          session_id: sessionId,
          avg_score: result.avg_score,
          reviewer_count: result.reviewer_count,
          phase: 1, // ✅ 1차 평가 결과임을 표시
          final_grade: result.avg_score >= 80 ? 'A' : 'B', // 임시 등급
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }))

        const { error: insertError } = await supabase
          .from('project_results')
          .upsert(resultsToInsert, {
            onConflict: 'project_id,session_id'
          })

        if (insertError) {
          console.warn('Error saving first phase results:', insertError)
        }
      }

      // 4. 세션 상태 업데이트 (1차 완료)
      const { error: sessionError } = await supabase
        .from('evaluation_sessions')
        .update({
          phase_1_completed: true,
          phase_1_completed_at: new Date().toISOString(),
          pass_score_used: passScore, // ✅ 사용된 기준점 기록
          updated_at: new Date().toISOString()
        })
        .eq('id', sessionId)

      if (sessionError) {
        console.warn('Error updating session status:', sessionError)
      }

      return {
        success: true,
        summary: {
          totalProjects: results.length,
          droppedProjects: droppedProjectIds.length,
          remainingProjects: remainingResults.length,
          droppedProjectIds,
          passScore
        }
      }

    } catch (error) {
      console.error('Error completing first phase evaluation:', error)
      const passScore = await this.getFirstPhasePassScore()
      return {
        success: false,
        summary: { 
          totalProjects: 0, 
          droppedProjects: 0, 
          remainingProjects: 0, 
          droppedProjectIds: [], 
          passScore 
        },
        error: error instanceof Error ? error.message : '1차 평가 완료 처리 중 오류가 발생했습니다.'
      }
    }
  }

  /**
   * ✅ 새로 추가: 2차 평가 세션 생성
   */
  static async createSecondPhaseSession(firstPhaseSessionId: string): Promise<{
    success: boolean
    sessionId?: string
    error?: string
  }> {
    try {
      // 1차 세션 정보 조회
      const { data: firstSession, error: sessionError } = await supabase
        .from('evaluation_sessions')
        .select('name, year')
        .eq('id', firstPhaseSessionId)
        .single()

      if (sessionError || !firstSession) {
        throw new Error('1차 세션 정보를 찾을 수 없습니다.')
      }

      // 2차 세션 생성
      const { data: secondSession, error: createError } = await supabase
        .from('evaluation_sessions')
        .insert({
          name: `${firstSession.name} - 2차 본부장 평가`,
          year: firstSession.year,
          is_open: true,
          is_finalized: false,
          phase: 2, // ✅ 2차 평가임을 표시
          parent_session_id: firstPhaseSessionId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select('id')
        .single()

      if (createError || !secondSession) {
        throw createError || new Error('2차 세션 생성에 실패했습니다.')
      }

      return {
        success: true,
        sessionId: secondSession.id
      }

    } catch (error) {
      console.error('Error creating second phase session:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : '2차 세션 생성 중 오류가 발생했습니다.'
      }
    }
  }

  /**
   * ✅ 새로 추가: 전체 1차→2차 전환 프로세스
   */
  static async transitionToSecondPhase(sessionId: string): Promise<{
    success: boolean
    summary: {
      totalProjects: number
      droppedProjects: number
      remainingProjects: number
      droppedProjectIds: string[]
      passScore: number
      newSessionId?: string
    }
    error?: string
  }> {
    try {
      // 1. 1차 평가 완료 처리
      const completionResult = await this.completeFirstPhaseEvaluation(sessionId)
      
      if (!completionResult.success) {
        return {
          success: false,
          summary: completionResult.summary,
          error: completionResult.error
        }
      }

      // 2. 2차 세션 생성
      const sessionResult = await this.createSecondPhaseSession(sessionId)
      
      if (!sessionResult.success) {
        return {
          success: false,
          summary: completionResult.summary,
          error: sessionResult.error
        }
      }

      // 3. 1차 세션 마감
      const { error: closeError } = await supabase
        .from('evaluation_sessions')
        .update({
          is_open: false,
          is_finalized: true,
          finalized_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', sessionId)

      if (closeError) {
        console.warn('Error closing first phase session:', closeError)
      }

      return {
        success: true,
        summary: {
          ...completionResult.summary,
          newSessionId: sessionResult.sessionId
        }
      }

    } catch (error) {
      console.error('Error transitioning to second phase:', error)
      const passScore = await this.getFirstPhasePassScore()
      return {
        success: false,
        summary: { 
          totalProjects: 0, 
          droppedProjects: 0, 
          remainingProjects: 0, 
          droppedProjectIds: [], 
          passScore 
        },
        error: error instanceof Error ? error.message : '2차 전환 프로세스 중 오류가 발생했습니다.'
      }
    }
  }
}

export default EvaluationManager
