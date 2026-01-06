import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { useNavigate } from 'react-router-dom'
import PerformanceEvaluationManager from '../lib/PerformanceEvaluationManager'
import {
  ArrowLeft,
  Users,
  TrendingUp,
  Calculator,
  DollarSign,
  ChevronRight,
  AlertCircle,
  CheckCircle,
  XCircle,
  Crown,
  Home
} from 'lucide-react'

interface EmployeeData {
  id: string
  name: string
  email: string
  department: string
  center: string
  level: number
  firstPhaseScore: number // Other + 프로젝트 가산점
  adjustmentScore: number // 본부장 가감점
  finalScore: number
  grade: string
}

interface BudgetInfo {
  totalBudget: number
  usedPoints: number
  remainingPoints: number
  targetCount: number
  isGreenManager: boolean
}

const EmployeeAdjustmentList: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [sessions, setSessions] = useState<any[]>([])
  const [selectedSessionId, setSelectedSessionId] = useState<string>('')
  const [employees, setEmployees] = useState<EmployeeData[]>([])
  const [budgetInfo, setBudgetInfo] = useState<BudgetInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingSessions, setLoadingSessions] = useState(true)

  // ⭐⭐⭐ [수정 2025-10-17] Level 4, 5 권한 체크
  useEffect(() => {
    if (!user || (user.level !== 4 && user.level !== 5)) {
      alert('본부장(Level 4) 또는 원장(Level 5) 권한이 필요합니다.')
      navigate('/dashboard')
    }
  }, [user, navigate])

  // 세션 로드
  useEffect(() => {
    loadSessions()
  }, [])

  // 직원 로드
  useEffect(() => {
    if (selectedSessionId && user) {
      loadEmployees()
      loadBudgetInfo()
    }
  }, [selectedSessionId, user])

  // ✅ 새로 추가: 실시간 구독 - adjustment_scores 변경 감지
  useEffect(() => {
    if (!selectedSessionId) return

    console.log('🔔 [EmployeeAdjustmentList] 실시간 구독 시작:', selectedSessionId)

    // adjustment_scores 테이블 실시간 구독
    const channel = supabase
      .channel(`adjustment_scores_${selectedSessionId}`)
      .on(
        'postgres_changes',
        {
          event: '*', // INSERT, UPDATE, DELETE 모두 감지
          schema: 'public',
          table: 'adjustment_scores',
          filter: `session_id=eq.${selectedSessionId}`
        },
        (payload) => {
          console.log('🔔 [EmployeeAdjustmentList] 점수 변경 감지:', payload)
          // 점수 변경 시 직원 목록 및 예산 정보 새로고침
          loadEmployees()
          loadBudgetInfo()
        }
      )
      .subscribe()

    // 클린업: 컴포넌트 언마운트 시 구독 해제
    return () => {
      console.log('🔕 [EmployeeAdjustmentList] 실시간 구독 해제')
      supabase.removeChannel(channel)
    }
  }, [selectedSessionId])

  const loadSessions = async () => {
    try {
      setLoadingSessions(true)
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .eq('session_type', 'employee_performance')
        .eq('phase', 2)
        .order('created_at', { ascending: false })

      if (error) throw error

      setSessions(data || [])
      if (data && data.length > 0) {
        setSelectedSessionId(data[0].id)
      } else {
        // ⭐⭐⭐ [수정 2025-10-17] 세션이 없으면 loading도 false로 설정
        setLoading(false)
      }
    } catch (error) {
      console.error('Error loading sessions:', error)
      alert('평가 세션을 불러오는 중 오류가 발생했습니다.')
    } finally {
      setLoadingSessions(false)
    }
  }

  const loadEmployees = async () => {
    if (!user) return

    // ⭐⭐⭐ [수정 2025-10-17] 세션이 없으면 빈 배열로 설정하고 종료
    if (!selectedSessionId) {
      setEmployees([])
      setLoading(false)
      return
    }

    setLoading(true)

    try {
      // ⭐⭐⭐ [수정 2025-10-17] Level 4는 직원, Level 5는 실센터장 조회
      let query = supabase
        .from('users')
        .select('id, name, email, department, center, level')

      if (user.level === 4) {
        // 본부장 → 같은 센터 직원 조회
        query = query.eq('level', 1).eq('center', user.center)
      } else if (user.level === 5) {
        // ⭐ [수정 2025-11-21] 원장 → 안전감사실 직원만 조회
        // (안전감사실은 본부장이 없으므로 원장이 직접 2차 조정)
        query = query.eq('level', 1).eq('department', '안전감사실')
      }

      const { data: employeeList, error } = await query
        .order('department')
        .order('name')

      if (error) throw error

      if (!employeeList || employeeList.length === 0) {
        setEmployees([])
        setLoading(false)
        return
      }

      // 각 직원의 점수 계산
      const enrichedEmployees = await Promise.all(
        employeeList.map(async (emp) => {
          // 1차 평가 점수 조회
          const firstPhaseScore = await calculateEmployeeFirstPhaseScore(emp.id)

          // 2차 가감점 조회
          const { data: adjustment } = await supabase
            .from('adjustment_scores')
            .select('adjustment_points')
            .eq('session_id', selectedSessionId)
            .eq('user_id', emp.id)
            .eq('reviewer_id', user.id)
            .maybeSingle()

          const adjustmentScore = adjustment?.adjustment_points || 0

          // ⭐⭐⭐ [수정 2025-10-28] 1차 점수를 100점 만점으로 변환 후 가감점 합산
          const firstPhaseScore100 = firstPhaseScore * 100
          const finalScore100 = firstPhaseScore100 + adjustmentScore
          const grade = getGradeFromScore(finalScore100)

          return {
            ...emp,
            firstPhaseScore: firstPhaseScore100, // 100점 만점으로 저장
            adjustmentScore,
            finalScore: finalScore100, // 100점 만점으로 저장
            grade
          }
        })
      )

      setEmployees(enrichedEmployees)
    } catch (error) {
      console.error('Error loading employees:', error)
      alert('직원 목록을 불러오는 중 오류가 발생했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const calculateEmployeeFirstPhaseScore = async (employeeId: string): Promise<number> => {
    try {
      // Other 기본 점수
      let totalScore = 0.65

      // 1차 세션 조회
      const { data: phase1Sessions } = await supabase
        .from('evaluation_sessions')
        .select('id')
        .eq('session_type', 'employee_performance')
        .eq('phase', 1)

      if (!phase1Sessions || phase1Sessions.length === 0) {
        return totalScore
      }

      const phase1SessionIds = phase1Sessions.map(s => s.id)

      // 프로젝트 가산점 계산
      const { data: memberProjects } = await supabase
        .from('project_members')
        .select(`
          personal_weight,
          contribution_weight,
          projects!inner (
            id,
            target_grade,
            status,
            project_categories (name),
            project_evaluations!inner (score, session_id)
          )
        `)
        .eq('user_id', employeeId)

      if (memberProjects && memberProjects.length > 0) {
        memberProjects.forEach((mp: any) => {
          const project = mp.projects

          // 해당 프로젝트의 1차 평가 점수 조회
          const evaluation = project.project_evaluations?.find((e: any) =>
            e.session_id && phase1SessionIds.includes(e.session_id)
          )

          if (evaluation && evaluation.score) {
            const gradeWeight: Record<string, number> = {
              S: 1.0,
              A: 0.8,
              B: 0.65,
              C: 0.5,
              D: 0.3
            }

            const weight = gradeWeight[project.target_grade] || 0.65
            const bonus = weight * (evaluation.score / 100) * 0.1 * (mp.contribution_weight || 1)
            totalScore += bonus
          }
        })
      }

      return totalScore
    } catch (error) {
      console.error('Error calculating employee score:', error)
      return 0.65 // 기본 점수만 반환
    }
  }

  const loadBudgetInfo = async () => {
    if (!user) return

    try {
      const result = await PerformanceEvaluationManager.calculateAdjustmentBudget(
        user.id,
        selectedSessionId
      )

      if (result.success) {
        setBudgetInfo({
          totalBudget: result.totalBudget,
          usedPoints: result.usedPoints,
          remainingPoints: result.remainingPoints,
          targetCount: result.targetCount,
          isGreenManager: result.isGreenManager
        })
      }
    } catch (error) {
      console.error('Error loading budget info:', error)
    }
  }

  const getGradeFromScore = (score: number): string => {
    // ⭐⭐⭐ [수정 2025-10-28] 100점 만점 기준으로 등급 판정
    if (score >= 90) return 'S'
    if (score >= 80) return 'A'
    if (score >= 65) return 'B'
    if (score >= 50) return 'C'
    return 'D'
  }

  const getGradeColor = (grade: string): string => {
    switch (grade) {
      case 'S': return 'bg-red-100 text-red-800 border-red-300'
      case 'A': return 'bg-purple-100 text-purple-800 border-purple-300'
      case 'B': return 'bg-blue-100 text-blue-800 border-blue-300'
      case 'C': return 'bg-green-100 text-green-800 border-green-300'
      case 'D': return 'bg-gray-100 text-gray-800 border-gray-300'
      default: return 'bg-gray-100 text-gray-800 border-gray-300'
    }
  }

  const handleEmployeeClick = (employeeId: string) => {
    navigate(`/employee-adjustment/${employeeId}?sessionId=${selectedSessionId}`)
  }

  if (loadingSessions || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">데이터를 불러오는 중...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8">
          <div className="flex justify-between items-center py-3 sm:py-4">
            <div className="flex items-center space-x-2 sm:space-x-4 min-w-0 flex-1">
              <button
                onClick={() => navigate(-1)}
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5 mr-1" />
                <span className="text-xs sm:text-sm">돌아가기</span>
              </button>
              <button
                onClick={() => navigate('/dashboard')}
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <Home className="h-4 w-4 sm:h-5 sm:w-5 mr-1" />
                <span className="text-xs sm:text-sm">홈</span>
              </button>
              <TrendingUp className={`h-5 w-5 sm:h-6 sm:w-6 ${user?.level === 5 ? 'text-purple-600' : 'text-blue-600'}`} />
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">
                {user?.level === 5 ? '실센터장' : '직원'} 실적평가 (2차)
              </h1>
              <span className="hidden sm:inline text-sm text-gray-500">
                {user?.level === 5
                  ? '원장이 실센터장에게 가감점을 부여합니다'
                  : '본부장이 소속 센터 직원에게 가감점을 부여합니다'}
              </span>
            </div>
            <div className={`px-3 py-2 rounded-lg hidden md:block ${user?.level === 5 ? 'bg-purple-50' : 'bg-blue-50'}`}>
              <div className={`font-semibold text-sm ${user?.level === 5 ? 'text-purple-800' : 'text-blue-800'}`}>
                2차 평가 단계
              </div>
              <div className={`text-xs ${user?.level === 5 ? 'text-purple-600' : 'text-blue-600'}`}>
                {user?.level === 5 ? 'Level 5 원장 평가' : 'Level 4 본부장 평가'}
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* 세션 선택 */}
        {sessions.length === 0 ? (
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6">
            <div className="flex">
              <div className="flex-shrink-0">
                <AlertCircle className="h-5 w-5 text-yellow-400" />
              </div>
              <div className="ml-3">
                <p className="text-sm text-yellow-700">
                  현재 진행 중인 직원 실적평가 2차 세션이 없습니다. 관리자에게 문의하세요.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white p-4 rounded-lg shadow mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">평가 세션 선택</label>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {sessions.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.year}년) - {s.is_open ? '진행중' : '종료'}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              선택한 세션에서 소속 센터 ({user?.center}) 직원을 평가합니다.
            </p>
          </div>
        )}

        {/* 예산 정보 */}
        {budgetInfo && selectedSessionId && (
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-6 mb-6">
            <div className="flex items-center mb-4">
              <DollarSign className="h-6 w-6 text-blue-600 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900">가감점 예산</h3>
              {budgetInfo.isGreenManager && (
                <span className="ml-2 px-2 py-1 bg-green-100 text-green-800 text-xs font-medium rounded">
                  그린본부장
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-lg p-4 shadow-sm">
                <div className="text-sm text-gray-600 mb-1">대상 직원</div>
                <div className="text-2xl font-bold text-gray-900">{budgetInfo.targetCount}명</div>
              </div>
              <div className="bg-white rounded-lg p-4 shadow-sm">
                <div className="text-sm text-gray-600 mb-1">총 예산</div>
                <div className="text-2xl font-bold text-blue-600">{budgetInfo.totalBudget}점</div>
                <div className="text-xs text-gray-500 mt-1">
                  {budgetInfo.isGreenManager ? '1점/인' : '3점/인'}
                </div>
              </div>
              <div className="bg-white rounded-lg p-4 shadow-sm">
                <div className="text-sm text-gray-600 mb-1">사용한 점수</div>
                <div className="text-2xl font-bold text-orange-600">{budgetInfo.usedPoints}점</div>
              </div>
              <div className="bg-white rounded-lg p-4 shadow-sm">
                <div className="text-sm text-gray-600 mb-1">남은 점수</div>
                <div className={`text-2xl font-bold ${
                  budgetInfo.remainingPoints > 0 ? 'text-green-600' : 'text-red-600'
                }`}>
                  {budgetInfo.remainingPoints}점
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 직원 리스트 */}
        {selectedSessionId && (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                <Users className="h-5 w-5 mr-2 text-blue-600" />
                소속 직원 목록
              </h2>
              <p className="text-sm text-gray-600 mt-1">총 {employees.length}명의 직원</p>
            </div>

            {employees.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600">평가할 직원이 없습니다.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        이름
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        부서
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        1차 점수
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        가감점
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        최종 점수
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        등급
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        작업
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {employees.map(emp => (
                      <tr key={emp.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <div>
                              <div className="text-sm font-medium text-gray-900">{emp.name}</div>
                              <div className="text-xs text-gray-500">{emp.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">{emp.department}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">
                            {emp.firstPhaseScore.toFixed(1)}점
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className={`text-sm font-semibold ${
                            emp.adjustmentScore > 0
                              ? 'text-green-600'
                              : emp.adjustmentScore < 0
                              ? 'text-red-600'
                              : 'text-gray-600'
                          }`}>
                            {emp.adjustmentScore > 0 ? '+' : ''}{emp.adjustmentScore}점
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-bold text-blue-600">
                            {emp.finalScore.toFixed(1)}점
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getGradeColor(emp.grade)}`}>
                            {emp.grade}등급
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <button
                            onClick={() => handleEmployeeClick(emp.id)}
                            className="inline-flex items-center px-3 py-1.5 border border-transparent text-xs font-medium rounded text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
                          >
                            평가하기
                            <ChevronRight className="h-4 w-4 ml-1" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default EmployeeAdjustmentList
