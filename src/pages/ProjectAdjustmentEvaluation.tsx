import React, { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { Project } from '../types'
import { ArrowLeft, Calendar, User, Building, Target, TrendingUp, MessageSquare, Star, History, Edit, CheckCircle } from 'lucide-react'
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
  level3_evaluation?: ProjectEvaluation // ✅ Level 3 평가 정보
}

export default function ProjectAdjustmentEvaluation() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [projects, setProjects] = useState<ProjectWithEvaluation[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedProject, setSelectedProject] = useState<ProjectWithEvaluation | null>(null)
  const [evaluationHistory, setEvaluationHistory] = useState<ProjectEvaluation[]>([])
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false)
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  
  const [adjustmentForm, setAdjustmentForm] = useState({
    score: 0,
    comment: ''
  })

  // ✅ Level 4 권한 체크
  useEffect(() => {
    if (!user) return
    
    if (user.level !== 4) {
      alert('Level 4 사용자만 접근할 수 있습니다.')
      navigate('/dashboard')
      return
    }
  }, [user, navigate])

  // ✅ Level 3가 평가한 프로젝트 조회
  const fetchProjects = async () => {
    if (!user) return

    try {
      setLoading(true)
      
      // Level 3 사용자 목록 조회
      const { data: level3Users } = await supabase.auth.admin.listUsers()
      const level3UserIds = level3Users.users
        .filter(u => (u as any).user_metadata?.level === 3)
        .map(u => u.id)

      if (level3UserIds.length === 0) {
        setProjects([])
        return
      }

      const { data, error } = await supabase
        .from('projects')
        .select(`
          *,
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
            created_at,
            updated_at,
            evaluator_id
          )
        `)
        .eq('status', 'completed')
        .order('created_at', { ascending: false })

      if (error) throw error

      // ✅ Level 3가 평가한 프로젝트만 필터링
      const projectsWithEvaluation = await Promise.all(
        (data || [])
          .filter(project => 
            project.project_evaluations && 
            project.project_evaluations.some((evaluation: any) => level3UserIds.includes(evaluation.evaluator_id))
          )
          .map(async (project: any) => {
            const p: ProjectWithEvaluation = {
              ...project,
              category: project.project_categories?.[0]?.name ?? project.project_categories?.name ?? '미분류',
              category_color: project.project_categories?.[0]?.color ?? project.project_categories?.color ?? '#6B7280',
              project_evaluation: null,
              level3_evaluation: null
            }

            if (project.project_evaluations && project.project_evaluations.length > 0) {
              // ✅ Level 3 평가와 Level 4 평가 구분
              const level3Evaluations = project.project_evaluations.filter((evaluation: any) => 
                level3UserIds.includes(evaluation.evaluator_id)
              )
              const level4Evaluations = project.project_evaluations.filter((evaluation: any) => 
                !level3UserIds.includes(evaluation.evaluator_id) && (evaluation.evaluator_id === (user as any).id)
              )

              // Level 3 최신 평가
              if (level3Evaluations.length > 0) {
                const latestLevel3Evaluation = level3Evaluations
                  .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
                
                const { data: userData } = await supabase.auth.admin.getUserById(latestLevel3Evaluation.evaluator_id)
                p.level3_evaluation = {
                  ...latestLevel3Evaluation,
                  evaluator_email: (userData as any)?.user?.email || 'Level 3 User'
                }
              }

              // Level 4 최신 평가 (현재 사용자의 평가)
              if (level4Evaluations.length > 0) {
                const latestLevel4Evaluation = level4Evaluations
                  .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
                
                p.project_evaluation = {
                  ...latestLevel4Evaluation,
                  evaluator_email: user?.email || 'Level 4 User'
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
          const { data: userData } = await supabase.auth.admin.getUserById(item.evaluator_id)
          return {
            ...item,
            evaluator_email: (userData as any)?.user?.email || 'Unknown'
          }
        })
      )
      
      setEvaluationHistory(historyWithEmails)
    } catch (error) {
      console.error('Error fetching evaluation history:', error)
    }
  }

  // ✅ Level 4 조정 평가 저장
  const handleAdjustmentSubmit = async () => {
    if (!selectedProject || !user) return

    if (adjustmentForm.score < 0 || adjustmentForm.score > 100) {
      alert('점수는 0~100점 사이로 입력해주세요.')
      return
    }

    if (adjustmentForm.comment.trim() === '') {
      alert('조정 의견을 입력해주세요.')
      return
    }

    try {
      setSubmitting(true)

      const adjustmentData = {
        project_id: selectedProject.id,
        evaluator_id: (user as any).id,
        score: adjustmentForm.score,
        comment: adjustmentForm.comment
      }

      await supabase.from('project_evaluations').insert([adjustmentData])

      await fetchProjects()
      closeModals()
      alert('Level 4 조정평가가 성공적으로 저장되었습니다!')
    } catch (error) {
      console.error('Error saving adjustment:', error)
      alert('조정평가 저장 중 오류가 발생했습니다.')
    } finally {
      setSubmitting(false)
    }
  }

  const closeModals = () => {
    setShowAdjustmentModal(false)
    setShowHistoryModal(false)
    setSelectedProject(null)
    setAdjustmentForm({ score: 0, comment: '' })
    setEvaluationHistory([])
  }

  const openAdjustmentModal = (project: ProjectWithEvaluation) => {
    setSelectedProject(project)
    setAdjustmentForm({
      score: project.project_evaluation?.score || project.level3_evaluation?.score || 0,
      comment: project.project_evaluation?.comment || ''
    })
    setShowAdjustmentModal(true)
  }

  const openHistoryModal = (project: ProjectWithEvaluation) => {
    setSelectedProject(project)
    fetchEvaluationHistory(project.id)
    setShowHistoryModal(true)
  }

  useEffect(() => {
    fetchProjects()
  }, [user])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* ✅ 헤더 */}
        <div className="mb-8">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center text-gray-600 hover:text-gray-900 mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            대시보드로 돌아가기
          </button>
          
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">프로젝트 실적평가 조정</h1>
              <p className="text-gray-600 mt-2">Level 4: Level 3의 실적평가를 검토하고 조정합니다</p>
            </div>
            <div className="bg-purple-50 px-4 py-2 rounded-lg">
              <div className="text-purple-800 font-semibold">2차 조정 단계</div>
              <div className="text-purple-600 text-sm">Level 4 실적조정</div>
            </div>
          </div>
        </div>

        {/* ✅ 프로젝트 목록 */}
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Level 3 평가된 프로젝트 목록</h2>
            <p className="text-sm text-gray-600 mt-1">총 {projects.length}개의 Level 3 평가 완료 프로젝트</p>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">프로젝트</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PL 정보</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Level 3 평가</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Level 4 조정</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {projects.map((project) => (
                  <tr key={project.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="flex items-start space-x-3">
                        <div className="flex-1">
                          <h3 className="text-sm font-medium text-gray-900">{project.title}</h3>
                          <div className="flex items-center mt-1 space-x-2">
                            <span
                              className="inline-flex px-2 py-1 text-xs font-medium rounded-md text-white"
                              style={{ backgroundColor: project.category_color }}
                            >
                              {project.category}
                            </span>
                            <div className="flex items-center text-blue-600">
                              <Target className="h-3 w-3 mr-1" />
                              <span className="text-xs">{project.target_score}점</span>
                            </div>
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
                      {project.level3_evaluation ? (
                        <div>
                          <div className="flex items-center text-emerald-600">
                            <Star className="h-4 w-4 mr-1" />
                            <span className="font-semibold">{project.level3_evaluation.score}점</span>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            Level 3 평가완료
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-500">평가 없음</span>
                      )}
                    </td>
                    
                    <td className="px-6 py-4">
                      {project.project_evaluation ? (
                        <div>
                          <div className="flex items-center text-purple-600">
                            <CheckCircle className="h-4 w-4 mr-1" />
                            <span className="font-semibold">{project.project_evaluation.score}점</span>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">
                            조정완료
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex px-2 py-1 text-xs font-medium bg-purple-100 text-purple-800 rounded-md">
                          조정대기
                        </span>
                      )}
                    </td>
                    
                    <td className="px-6 py-4">
                      <div className="flex space-x-2">
                        <button
                          onClick={() => openAdjustmentModal(project)}
                          className="bg-purple-600 text-white px-3 py-1 rounded-md text-sm hover:bg-purple-700 transition-colors flex items-center"
                          disabled={!project.level3_evaluation}
                        >
                          <Edit className="h-3 w-3 mr-1" />
                          {project.project_evaluation ? '조정수정' : '조정평가'}
                        </button>
                        
                        <button
                          onClick={() => openHistoryModal(project)}
                          className="bg-gray-500 text-white px-3 py-1 rounded-md text-sm hover:bg-gray-600 transition-colors flex items-center"
                        >
                          <History className="h-3 w-3 mr-1" />
                          히스토리
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          {projects.length === 0 && (
            <div className="px-6 py-8 text-center text-gray-500">
              Level 3가 평가한 완료된 프로젝트가 없습니다.
            </div>
          )}
        </div>

        {/* ✅ 조정평가 모달 */}
        {showAdjustmentModal && selectedProject && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4">Level 4 조정평가</h3>
                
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
                </div>

                {/* ✅ Level 3 평가 정보 */}
                {selectedProject.level3_evaluation && (
                  <div className="bg-emerald-50 rounded-lg p-4 mb-6">
                    <h4 className="font-semibold text-emerald-800 mb-2">Level 3 평가</h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-emerald-600">점수:</span>
                        <span className="font-semibold ml-2">{selectedProject.level3_evaluation.score}점</span>
                      </div>
                      <div>
                        <span className="text-emerald-600">평가일:</span>
                        <span className="ml-2">
                          {new Date(selectedProject.level3_evaluation.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <div className="mt-3">
                      <span className="text-emerald-600">평가의견:</span>
                      <p className="text-emerald-800 mt-1">{selectedProject.level3_evaluation.comment}</p>
                    </div>
                  </div>
                )}

                {/* ✅ 조정평가 입력 폼 */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      조정 후 점수 (0~100점)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={adjustmentForm.score}
                      onChange={(e) => setAdjustmentForm(prev => ({
                        ...prev,
                        score: parseInt(e.target.value) || 0
                      }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder="조정 점수를 입력하세요"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      조정 의견
                    </label>
                    <textarea
                      value={adjustmentForm.comment}
                      onChange={(e) => setAdjustmentForm(prev => ({
                        ...prev,
                        comment: e.target.value
                      }))}
                      rows={4}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder="Level 3 평가에 대한 조정 의견을 입력하세요..."
                    />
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
                    onClick={handleAdjustmentSubmit}
                    disabled={submitting}
                    className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:opacity-50 flex items-center"
                  >
                    {submitting && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>}
                    조정평가 저장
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
                          <span className="text-lg font-semibold text-purple-600">
                            {evaluation.score}점
                          </span>
                          <span className="text-sm text-gray-500">
                            {evaluation.evaluator_email}
                          </span>
                          {evaluation.evaluator_id === (user as any).id && (
                            <span className="bg-purple-100 text-purple-800 px-2 py-1 text-xs rounded-md">
                              내 평가
                            </span>
                          )}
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
      </div>
    </div>
  )
}
