import React, { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { Project } from '../types'
import { ArrowLeft, Calendar, User, Building, Target, TrendingUp, MessageSquare, Star, History, FileText, Download, Home } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

interface ProjectEvaluation {
  id: string
  project_id: string
  evaluator_id: string
  score: number
  comment: string
  created_at: string
  updated_at: string
  evaluator_email?: string
}

interface ProjectWithEvaluation extends Project {
  project_evaluation: ProjectEvaluation | null
  category: string
  category_color: string
}

export default function ProjectPerformanceEvaluation() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [projects, setProjects] = useState<ProjectWithEvaluation[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedProject, setSelectedProject] = useState<ProjectWithEvaluation | null>(null)
  const [evaluationHistory, setEvaluationHistory] = useState<ProjectEvaluation[]>([])
  const [showEvaluationModal, setShowEvaluationModal] = useState(false)
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // ⭐ 추가: 세션 관련 상태
  const [sessions, setSessions] = useState<any[]>([])
  const [selectedSessionId, setSelectedSessionId] = useState<string>('')
  const [loadingSessions, setLoadingSessions] = useState(true)

  const [evaluationForm, setEvaluationForm] = useState({
    score: 0,
    comment: ''
  })

  // ⭐⭐⭐ [추가 2025-10-21] 평가보고서 관련 상태
  const [showReportModal, setShowReportModal] = useState(false)
  const [reportStatus, setReportStatus] = useState<string | null>(null)
  const [rejectionReason, setRejectionReason] = useState<string>('')
  const [loadingReport, setLoadingReport] = useState(false)

  // ✅ Level 3 권한 체크
  useEffect(() => {
    if (!user) return

    if (user.level !== 3) {
      alert('Level 3 사용자만 접근할 수 있습니다.')
      navigate('/dashboard')
      return
    }
  }, [user, navigate])

  // ⭐ 추가: 세션 로드
  useEffect(() => {
    loadSessions()
  }, [])

  // ⭐ 추가: 세션이 선택되면 프로젝트 로드
  useEffect(() => {
    if (selectedSessionId && user) {
      fetchProjects()
    }
  }, [selectedSessionId, user])

  // ⭐⭐⭐ [추가 2025-10-21] 세션이 선택되면 평가보고서 상태 로드
  useEffect(() => {
    if (selectedSessionId && user) {
      loadReportStatus()
    }
  }, [selectedSessionId, user])

  // ⭐⭐⭐ [추가 2025-10-21] 평가보고서 상태 조회
  const loadReportStatus = async () => {
    if (!selectedSessionId || !user) return

    try {
      setLoadingReport(true)
      const { data, error } = await supabase
        .from('evaluation_reports')
        .select('*')
        .eq('session_id', selectedSessionId)
        .eq('evaluator_id', (user as any).id)
        .eq('report_type', 'employee')
        .maybeSingle()

      if (error && error.code !== 'PGRST116') {
        console.error('Error loading report status:', error)
        return
      }

      if (data) {
        setReportStatus(data.status)
        setRejectionReason(data.rejection_reason || '')
      } else {
        setReportStatus(null)
        setRejectionReason('')
      }
    } catch (error) {
      console.error('Error loading report status:', error)
    } finally {
      setLoadingReport(false)
    }
  }

  // ⭐⭐⭐ [추가 2025-10-21] 평가보고서 제출
  const submitReport = async () => {
    if (!selectedSessionId || !user) return

    // 모든 프로젝트가 평가되었는지 확인
    const unevaluatedProjects = projects.filter(p => !p.project_evaluation)
    if (unevaluatedProjects.length > 0) {
      alert(`평가되지 않은 프로젝트가 ${unevaluatedProjects.length}개 있습니다. 모든 프로젝트를 평가한 후 보고서를 제출해주세요.`)
      return
    }

    if (projects.length === 0) {
      alert('제출할 평가 항목이 없습니다.')
      return
    }

    try {
      setLoadingReport(true)

      // 1. evaluation_reports 테이블에 보고서 생성/업데이트
      const currentSession = sessions.find(s => s.id === selectedSessionId)
      const reportData = {
        session_id: selectedSessionId,
        evaluator_id: (user as any).id,
        evaluator_level: (user as any).level,
        evaluator_name: (user as any).name,
        evaluator_department: (user as any).department,
        evaluator_center: (user as any).center,
        year: currentSession?.year || new Date().getFullYear(),
        report_type: 'employee',
        status: 'submitted',
        submitted_at: new Date().toISOString()
      }

      const { data: reportRecord, error: reportError } = await supabase
        .from('evaluation_reports')
        .upsert(reportData, {
          onConflict: 'session_id,evaluator_id,report_type'
        })
        .select()
        .single()

      if (reportError) {
        console.error('Error creating report:', reportError)
        throw reportError
      }

      // 2. 기존 report_items 삭제 (재제출 시)
      await supabase
        .from('evaluation_report_items')
        .delete()
        .eq('report_id', reportRecord.id)

      // 3. evaluation_report_items에 평가 항목 추가
      const reportItems = projects.map(project => ({
        report_id: reportRecord.id,
        target_user_name: project.users?.name,
        project_id: project.id,
        project_title: project.title,
        evaluation_table: 'project_evaluations',
        evaluation_id: project.project_evaluation!.id,
        score: project.project_evaluation!.score,
        comment: (project.project_evaluation!.score >= 85 || project.project_evaluation!.score < 50)
          ? project.project_evaluation!.comment
          : null // 51-84점은 comment를 null로 저장
      }))

      const { error: itemsError } = await supabase
        .from('evaluation_report_items')
        .insert(reportItems)

      if (itemsError) {
        console.error('Error creating report items:', itemsError)
        throw itemsError
      }

      alert('평가보고서가 성공적으로 제출되었습니다!')
      setReportStatus('submitted')
      setShowReportModal(false)
      await loadReportStatus()
    } catch (error) {
      console.error('Error submitting report:', error)
      alert('평가보고서 제출 중 오류가 발생했습니다.')
    } finally {
      setLoadingReport(false)
    }
  }

  // ⭐⭐⭐ [수정 2025-10-16] 세션 목록 조회
  const loadSessions = async () => {
    try {
      setLoadingSessions(true)
      console.log('🔍 [ProjectPerformance] 세션 로딩 시작...')

      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .in('session_type', ['performance', 'employee_performance']) // ⭐⭐⭐ [수정] 둘 다 허용
        .eq('is_open', true)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('❌ [ProjectPerformance] 세션 로드 실패:', error)
        throw error
      }

      console.log('📋 [ProjectPerformance] 조회된 전체 세션 수:', data?.length)

      // ⭐⭐⭐ [수정 2025-10-16] employee_performance이고 phase=1인 세션 또는 performance 타입 세션 필터링
      const filteredSessions = (data || []).filter((s: any) => {
        if (s.session_type === 'employee_performance') {
          return s.phase === 1
        }
        return s.session_type === 'performance'
      })

      console.log('✅ [ProjectPerformance] 필터링된 세션 수:', filteredSessions.length)
      if (filteredSessions.length > 0) {
        console.log('📌 [ProjectPerformance] 첫 번째 세션:', filteredSessions[0].name, '- 타입:', filteredSessions[0].session_type)
      }

      setSessions(filteredSessions)
      if (filteredSessions && filteredSessions.length > 0) {
        setSelectedSessionId(filteredSessions[0].id)
        console.log('🎯 [ProjectPerformance] 자동 선택된 세션 ID:', filteredSessions[0].id)
      } else {
        console.warn('⚠️ [ProjectPerformance] 활성화된 실적평가 세션이 없습니다.')
        // ⭐⭐⭐ [수정 2025-10-17] 세션이 없으면 loading도 false로 설정
        setLoading(false)
      }
    } catch (error) {
      console.error('❌ [ProjectPerformance] Error loading sessions:', error)
      alert('평가 세션을 불러오는 중 오류가 발생했습니다.')
    } finally {
      setLoadingSessions(false)
    }
  }

  // ✅ 수정: 완료된 프로젝트 조회 (소속 필터 추가)
  const fetchProjects = async () => {
    if (!user) return

    // ⭐⭐⭐ [수정 2025-10-17] 세션이 없으면 빈 배열로 설정하고 종료
    if (!selectedSessionId) {
      setProjects([])
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      
      // ⭐⭐⭐ [수정 2025-10-17] 1단계: 소속 부서의 모든 프로젝트 조회
      const { data: allProjects, error } = await supabase
        .from('projects')
        .select(`
          *,
          performance_file_url,
          performance_file_name,
          performance_file_size,
          performance_file_uploaded_at,
          users!inner (
            name,
            department,
            center
          ),
          project_categories (
            name,
            color
          ),
          project_evaluations (
            id,
            score,
            comment,
            session_id,
            created_at,
            updated_at,
            evaluator_id
          )
        `)
        .eq('users.department', (user as any).department) // 소속 부서 필터
        .order('created_at', { ascending: false })

      if (error) throw error

      // ⭐⭐⭐ [수정 2025-10-17] 2단계: status가 approved/completed이거나 progress가 100%인 프로젝트만 필터링
      const data = (allProjects || []).filter((project: any) => {
        return (
          project.status === 'approved' ||
          project.status === 'completed' ||
          project.progress === 100
        )
      })

      const projectsWithEvaluation = await Promise.all(
        (data || []).map(async (project: any) => {
          const p: ProjectWithEvaluation = {
            ...project,
            category: project.project_categories?.[0]?.name ?? project.project_categories?.name ?? '미분류',
            category_color: project.project_categories?.[0]?.color ?? project.project_categories?.color ?? '#6B7280',
            project_evaluation: null,
          }

          // ✅ 최신 평가 정보 조회 (현재 세션의 평가만)
          if (project.project_evaluations && project.project_evaluations.length > 0) {
            const sessionEvaluations = project.project_evaluations
              .filter((e: any) => e.session_id === selectedSessionId)
              .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

            if (sessionEvaluations.length > 0) {
              const latestEvaluation = sessionEvaluations[0]

              // users 테이블에서 평가자 정보 조회
              const { data: userData } = await supabase
                .from('users')
                .select('email')
                .eq('id', latestEvaluation.evaluator_id)
                .single()

              p.project_evaluation = {
                ...latestEvaluation,
                evaluator_email: userData?.email || 'Unknown',
              }
            }
          }
          return p
        })
      )

      setProjects(projectsWithEvaluation)
    } catch (error) {
      console.error('Error fetching projects:', error)
    } finally {
      setLoading(false)
    }
  }

  // ✅ 평가 히스토리 조회
  const fetchEvaluationHistory = async (projectId: string) => {
    try {
      const { data, error } = await supabase
        .from('project_evaluations')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })

      if (error) throw error

      const historyWithEmails = await Promise.all(
        (data || []).map(async (item: any) => {
          // users 테이블에서 평가자 정보 조회
          const { data: userData } = await supabase
            .from('users')
            .select('email')
            .eq('id', item.evaluator_id)
            .single()

          return {
            ...item,
            evaluator_email: userData?.email || 'Unknown'
          }
        })
      )

      setEvaluationHistory(historyWithEmails)
    } catch (error) {
      console.error('Error fetching evaluation history:', error)
    }
  }

  // ✅ 평가 저장
  const handleEvaluationSubmit = async () => {
    if (!selectedProject || !user) return

    if (evaluationForm.score < 0 || evaluationForm.score > 100) {
      alert('점수는 0~100점 사이로 입력해주세요.')
      return
    }

    // ⭐⭐⭐ [추가 2025-10-17] 점수 범위에 따른 메모 검증 강화
    const score = evaluationForm.score
    const comment = evaluationForm.comment.trim()

    if (score >= 85 || score < 50) {
      if (comment === '') {
        alert(`${score >= 85 ? '85점 이상의 우수 평가' : '50점 미만의 저조 평가'}는 반드시 평가 근거를 작성해야 합니다.`)
        return
      }
      if (comment.length < 10) {
        alert('평가 근거를 최소 10자 이상 상세히 작성해주세요.')
        return
      }
    }

    try {
      setSubmitting(true)

      const evaluationData = {
        project_id: selectedProject.id,
        evaluator_id: (user as any).id,
        score: evaluationForm.score,
        comment: evaluationForm.comment,
        session_id: selectedSessionId, // ⭐ 추가: 세션 ID 포함
        created_at: new Date().toISOString()
      }

      await supabase.from('project_evaluations').insert([evaluationData])

      await fetchProjects()
      closeModals()
      alert('프로젝트 실적평가가 성공적으로 저장되었습니다!')
    } catch (error) {
      console.error('Error saving evaluation:', error)
      alert('평가 저장 중 오류가 발생했습니다.')
    } finally {
      setSubmitting(false)
    }
  }

  const closeModals = () => {
    setShowEvaluationModal(false)
    setShowHistoryModal(false)
    setSelectedProject(null)
    setEvaluationForm({ score: 0, comment: '' })
    setEvaluationHistory([])
  }

  const openEvaluationModal = (project: ProjectWithEvaluation) => {
    setSelectedProject(project)
    setEvaluationForm({
      score: project.project_evaluation?.score || 0,
      comment: project.project_evaluation?.comment || ''
    })
    setShowEvaluationModal(true)
  }

  const openHistoryModal = (project: ProjectWithEvaluation) => {
    setSelectedProject(project)
    fetchEvaluationHistory(project.id)
    setShowHistoryModal(true)
  }

  if (loadingSessions || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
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
              <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-emerald-600" />
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">프로젝트 실적평가</h1>
              <span className="hidden sm:inline text-sm text-gray-500">
                Level 3: 소속 부서 직원의 프로젝트 실적을 평가합니다
              </span>
            </div>
            <div className="flex items-center space-x-3">
              {/* ⭐⭐⭐ [추가 2025-10-21] 평가보고서 확인 버튼 */}
              {selectedSessionId && projects.length > 0 && (
                <button
                  onClick={() => setShowReportModal(true)}
                  className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    reportStatus === 'submitted'
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : reportStatus === 'approved'
                      ? 'bg-green-600 text-white hover:bg-green-700'
                      : reportStatus === 'rejected'
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-purple-600 text-white hover:bg-purple-700'
                  }`}
                >
                  <FileText className="h-4 w-4 mr-1" />
                  {reportStatus === 'submitted'
                    ? '제출된 보고서'
                    : reportStatus === 'approved'
                    ? '승인된 보고서'
                    : reportStatus === 'rejected'
                    ? '반려된 보고서'
                    : '평가보고서 확인'}
                </button>
              )}
              <div className="bg-emerald-50 px-3 py-2 rounded-lg hidden md:block">
                <div className="text-emerald-800 font-semibold text-sm">1차 평가 단계</div>
                <div className="text-emerald-600 text-xs">Level 3 실적평가</div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-8">

        {/* ⭐ 추가: 세션 선택 */}
        {sessions.length === 0 ? (
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6">
            <div className="flex">
              <div className="flex-shrink-0">
                <TrendingUp className="h-5 w-5 text-yellow-400" />
              </div>
              <div className="ml-3">
                <p className="text-sm text-yellow-700">
                  현재 진행 중인 직원 실적평가 1차 세션이 없습니다. 관리자에게 문의하세요.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              평가 세션 선택
            </label>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {sessions.map(session => (
                <option key={session.id} value={session.id}>
                  {session.name} ({session.year}년) - {session.is_open ? '진행중' : '종료'}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              선택한 세션에서 소속 부서 ({(user as any)?.department}) 직원의 완료된 프로젝트를 평가합니다.
            </p>
          </div>
        )}

        {/* ✅ 프로젝트 목록 */}
        {selectedSessionId && (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">완료된 프로젝트 목록</h2>
            <p className="text-sm text-gray-600 mt-1">총 {projects.length}개의 완료된 프로젝트</p>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">프로젝트</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PL 정보</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">기간</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">목표점수</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">평가 상태</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {projects.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center">
                      <TrendingUp className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500 font-medium">평가 가능한 프로젝트가 없습니다</p>
                      <p className="text-sm text-gray-400 mt-1">
                        소속 부서({(user as any)?.department})에 승인/완료된 프로젝트가 없거나, 모두 평가 완료되었습니다.
                      </p>
                    </td>
                  </tr>
                ) : null}
                {projects.map((project) => (
                  <tr key={project.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="flex items-start space-x-3">
                        <div className="flex-1">
                          <h3 className="text-sm font-medium text-gray-900">{project.title}</h3>
                          <div className="flex items-center mt-1">
                            <span
                              className="inline-flex px-2 py-1 text-xs font-medium rounded-md text-white"
                              style={{ backgroundColor: project.category_color }}
                            >
                              {project.category}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    
                    <td className="px-6 py-4">
                      <div className="text-sm">
                        <div className="flex items-center text-gray-900">
                          <User className="h-4 w-4 mr-1 text-gray-400" />
                          {project.users?.name}
                        </div>
                        <div className="flex items-center text-gray-500 mt-1">
                          <Building className="h-4 w-4 mr-1 text-gray-400" />
                          {project.users?.department} • {project.users?.center}
                        </div>
                      </div>
                    </td>
                    
                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900">
                        <div className="flex items-center">
                          <Calendar className="h-4 w-4 mr-1 text-gray-400" />
                          {new Date(project.start_date).toLocaleDateString()} ~
                        </div>
                        <div className="text-gray-500 ml-5">
                          {new Date(project.end_date).toLocaleDateString()}
                        </div>
                      </div>
                    </td>
                    
                    <td className="px-6 py-4">
                      <div className="flex items-center text-sm">
                        <Target className="h-4 w-4 mr-1 text-blue-500" />
                        <span className="font-medium text-blue-600">{project.target_score}점</span>
                      </div>
                    </td>
                    
                    <td className="px-6 py-4">
                      {project.project_evaluation ? (
                        <div className="flex items-center">
                          <div className="flex items-center text-green-600">
                            <Star className="h-4 w-4 mr-1" />
                            <span className="font-semibold">{project.project_evaluation.score}점</span>
                          </div>
                          <div className="text-xs text-gray-500 ml-2">
                            평가완료
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-800 rounded-md">
                          평가대기
                        </span>
                      )}
                    </td>
                    
                    <td className="px-6 py-4">
                      <div className="flex space-x-2">
                        <button
                          onClick={() => openEvaluationModal(project)}
                          className="bg-emerald-600 text-white px-3 py-1 rounded-md text-sm hover:bg-emerald-700 transition-colors"
                        >
                          {project.project_evaluation ? '평가수정' : '평가하기'}
                        </button>
                        
                        {project.project_evaluation && (
                          <button
                            onClick={() => openHistoryModal(project)}
                            className="bg-gray-500 text-white px-3 py-1 rounded-md text-sm hover:bg-gray-600 transition-colors flex items-center"
                          >
                            <History className="h-3 w-3 mr-1" />
                            히스토리
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {/* ✅ 평가 모달 */}
        {showEvaluationModal && selectedProject && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4">프로젝트 실적평가</h3>
                
                {/* ✅ 프로젝트 정보 */}
                <div className="bg-gray-50 rounded-lg p-4 mb-6">
                  <h4 className="font-semibold text-gray-900 mb-2">{selectedProject.title}</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-gray-500">PL:</span> {selectedProject.users?.name}
                    </div>
                    <div>
                      <span className="text-gray-500">목표점수:</span> {selectedProject.target_score}점
                    </div>
                    <div>
                      <span className="text-gray-500">소속:</span> {selectedProject.users?.department} • {selectedProject.users?.center}
                    </div>
                    <div>
                      <span className="text-gray-500">카테고리:</span>
                      <span
                        className="inline-flex px-2 py-1 text-xs font-medium rounded-md text-white ml-2"
                        style={{ backgroundColor: selectedProject.category_color }}
                      >
                        {selectedProject.category}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-gray-500">설명:</span>
                    <p className="text-gray-700 mt-1">{selectedProject.description}</p>
                  </div>
                </div>

                {/* ✅ 실적 파일 정보 */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
                  <div className="flex items-center mb-2">
                    <FileText className="h-5 w-5 text-blue-600 mr-2" />
                    <h5 className="font-semibold text-gray-900">프로젝트 실적 파일</h5>
                  </div>

                  {selectedProject.performance_file_url ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between bg-white rounded-md p-3">
                        <div className="flex items-center space-x-3 flex-1">
                          <FileText className="h-5 w-5 text-red-500" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {selectedProject.performance_file_name}
                            </p>
                            <div className="flex items-center space-x-3 text-xs text-gray-500 mt-1">
                              <span>
                                크기: {selectedProject.performance_file_size
                                  ? (selectedProject.performance_file_size / 1024).toFixed(1) + ' KB'
                                  : 'N/A'}
                              </span>
                              <span>•</span>
                              <span>
                                업로드: {selectedProject.performance_file_uploaded_at
                                  ? new Date(selectedProject.performance_file_uploaded_at).toLocaleString('ko-KR')
                                  : 'N/A'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            if (selectedProject.performance_file_url) {
                              window.open(selectedProject.performance_file_url, '_blank');
                            }
                          }}
                          className="ml-3 flex items-center px-3 py-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-sm"
                        >
                          <Download className="h-4 w-4 mr-1" />
                          다운로드
                        </button>
                      </div>
                      <p className="text-xs text-gray-600">
                        평가 전에 실적 파일을 확인하세요.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-white rounded-md p-3 text-center">
                      <p className="text-sm text-gray-500">업로드된 실적 파일이 없습니다.</p>
                      <p className="text-xs text-gray-400 mt-1">PL이 실적 파일을 업로드하지 않았습니다.</p>
                    </div>
                  )}
                </div>

                {/* ✅ 평가 입력 폼 */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      실적평가 점수 (0~100점)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={evaluationForm.score}
                      onChange={(e) => setEvaluationForm(prev => ({
                        ...prev,
                        score: parseInt(e.target.value) || 0
                      }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      placeholder="점수를 입력하세요"
                    />
                    {/* ⭐⭐⭐ [추가 2025-10-17] 실시간 안내 메시지 */}
                    {evaluationForm.score >= 85 && (
                      <div className="mt-2 p-3 bg-blue-50 border-l-4 border-blue-500 rounded">
                        <p className="text-sm text-blue-700 font-medium">
                          ⚠️ 85점 이상 평가 시 평가 근거를 최소 10자 이상 작성해야 합니다.
                        </p>
                      </div>
                    )}
                    {evaluationForm.score < 50 && evaluationForm.score > 0 && (
                      <div className="mt-2 p-3 bg-orange-50 border-l-4 border-orange-500 rounded">
                        <p className="text-sm text-orange-700 font-medium">
                          ⚠️ 50점 미만 평가 시 평가 근거를 최소 10자 이상 작성해야 합니다.
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      평가 의견 {(evaluationForm.score >= 85 || evaluationForm.score < 50) && <span className="text-red-500">*</span>}
                    </label>
                    <textarea
                      value={evaluationForm.comment}
                      onChange={(e) => setEvaluationForm(prev => ({
                        ...prev,
                        comment: e.target.value
                      }))}
                      rows={4}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      placeholder={(evaluationForm.score >= 85 || evaluationForm.score < 50)
                        ? "평가 근거를 최소 10자 이상 상세히 작성해주세요..."
                        : "평가 의견을 입력하세요..."}
                    />
                    <div className="flex justify-between items-center mt-1">
                      <p className="text-xs text-gray-500">
                        {(evaluationForm.score >= 85 || evaluationForm.score < 50)
                          ? '높은 점수 또는 낮은 점수는 명확한 근거가 필요합니다.'
                          : '평가에 대한 의견을 자유롭게 작성하세요.'}
                      </p>
                      {(evaluationForm.score >= 85 || evaluationForm.score < 50) && (
                        <p className={`text-xs ${evaluationForm.comment.trim().length >= 10 ? 'text-green-600' : 'text-red-600'}`}>
                          {evaluationForm.comment.trim().length}/10자
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* ✅ 버튼 */}
                <div className="flex justify-end space-x-3 mt-6">
                  <button
                    onClick={closeModals}
                    className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                    disabled={submitting}
                  >
                    취소
                  </button>
                  <button
                    onClick={handleEvaluationSubmit}
                    disabled={submitting}
                    className="px-4 py-2 bg-emerald-600 text-white rounded-md hover:bg-emerald-700 disabled:opacity-50 flex items-center"
                  >
                    {submitting && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>}
                    평가 저장
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ✅ 히스토리 모달 */}
        {showHistoryModal && selectedProject && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4">평가 히스토리</h3>
                <p className="text-gray-600 mb-4">{selectedProject.title}</p>
                
                <div className="space-y-4">
                  {evaluationHistory.map((evaluation, index) => (
                    <div key={evaluation.id} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-3">
                          <span className="text-lg font-semibold text-emerald-600">
                            {evaluation.score}점
                          </span>
                          <span className="text-sm text-gray-500">
                            {evaluation.evaluator_email}
                          </span>
                        </div>
                        <span className="text-sm text-gray-500">
                          {new Date(evaluation.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-gray-700">{evaluation.comment}</p>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end mt-6">
                  <button
                    onClick={closeModals}
                    className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                  >
                    닫기
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ⭐⭐⭐ [추가 2025-10-21] 평가보고서 모달 */}
        {showReportModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">직원 프로젝트 평가 보고서</h3>
                    <p className="text-sm text-gray-600 mt-1">
                      {(user as any)?.name} - {(user as any)?.department} • {(user as any)?.center}
                    </p>
                  </div>
                  {reportStatus && (
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                      reportStatus === 'submitted'
                        ? 'bg-blue-100 text-blue-800'
                        : reportStatus === 'approved'
                        ? 'bg-green-100 text-green-800'
                        : reportStatus === 'rejected'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {reportStatus === 'submitted'
                        ? '제출됨'
                        : reportStatus === 'approved'
                        ? '승인됨'
                        : reportStatus === 'rejected'
                        ? '반려됨'
                        : '임시저장'}
                    </span>
                  )}
                </div>

                {/* 반려 사유 표시 */}
                {reportStatus === 'rejected' && rejectionReason && (
                  <div className="mb-4 p-4 bg-red-50 border-l-4 border-red-500 rounded">
                    <div className="flex items-start">
                      <div className="flex-shrink-0">
                        <MessageSquare className="h-5 w-5 text-red-600" />
                      </div>
                      <div className="ml-3">
                        <h4 className="text-sm font-semibold text-red-800">관리자 반려 사유</h4>
                        <p className="text-sm text-red-700 mt-1">{rejectionReason}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* 평가 항목 테이블 */}
                <div className="bg-gray-50 rounded-lg p-4 mb-6">
                  <h4 className="font-semibold text-gray-900 mb-3">평가 항목 목록</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-200">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">No.</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">프로젝트명</th>
                          <th className="px-3 py-2 text-center font-medium text-gray-700">점수</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">평가 의견</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {projects.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-8 text-center text-gray-500">
                              평가된 프로젝트가 없습니다.
                            </td>
                          </tr>
                        ) : (
                          projects.map((project, index) => {
                            const score = project.project_evaluation?.score ?? 0
                            const comment = project.project_evaluation?.comment ?? ''
                            const showComment = score >= 85 || score < 50

                            return (
                              <tr key={project.id} className={!project.project_evaluation ? 'bg-yellow-50' : ''}>
                                <td className="px-3 py-3">{index + 1}</td>
                                <td className="px-3 py-3">{project.title}</td>
                                <td className="px-3 py-3 text-center">
                                  {project.project_evaluation ? (
                                    <span className={`font-semibold ${
                                      score >= 85
                                        ? 'text-green-600'
                                        : score < 50
                                        ? 'text-red-600'
                                        : 'text-gray-700'
                                    }`}>
                                      {score}점
                                    </span>
                                  ) : (
                                    <span className="text-yellow-600 font-medium">미평가</span>
                                  )}
                                </td>
                                <td className="px-3 py-3">
                                  {project.project_evaluation ? (
                                    showComment ? (
                                      <div className="text-gray-700">{comment}</div>
                                    ) : (
                                      <div className="text-gray-400 italic">(공란)</div>
                                    )
                                  ) : (
                                    <div className="text-yellow-600">-</div>
                                  )}
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 text-xs text-gray-600">
                    <p>* 85점 이상, 50점 미만인 경우 평가 의견이 표시됩니다.</p>
                    <p>* 51~84점 범위는 평가 의견이 (공란)으로 표시됩니다.</p>
                  </div>
                </div>

                {/* 버튼 */}
                <div className="flex justify-between items-center">
                  <button
                    onClick={() => setShowReportModal(false)}
                    className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                  >
                    닫기
                  </button>

                  <div className="flex space-x-3">
                    {(!reportStatus || reportStatus === 'rejected') && (
                      <button
                        onClick={submitReport}
                        disabled={loadingReport || projects.some(p => !p.project_evaluation)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                      >
                        {loadingReport && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>}
                        {reportStatus === 'rejected' ? '재제출' : '보고서 제출'}
                      </button>
                    )}
                    {reportStatus === 'submitted' && (
                      <div className="text-sm text-blue-600 flex items-center">
                        <FileText className="h-4 w-4 mr-1" />
                        관리자 검토 대기 중
                      </div>
                    )}
                    {reportStatus === 'approved' && (
                      <div className="text-sm text-green-600 flex items-center font-medium">
                        <Star className="h-4 w-4 mr-1" />
                        승인 완료
                      </div>
                    )}
                  </div>
                </div>

                {/* 미평가 프로젝트 경고 */}
                {projects.some(p => !p.project_evaluation) && (
                  <div className="mt-4 p-3 bg-yellow-50 border-l-4 border-yellow-400 rounded">
                    <p className="text-sm text-yellow-700">
                      ⚠️ 미평가 프로젝트가 {projects.filter(p => !p.project_evaluation).length}개 있습니다.
                      모든 프로젝트를 평가한 후 보고서를 제출해주세요.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
