import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Link, useNavigate } from 'react-router-dom'; // ✅ 새로 추가: useNavigate
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  Users, 
  BarChart3, 
  LogOut,
  User,
  ArrowLeft,
  Star,
  Calendar,
  Building,
  ChevronLeft,
  ChevronRight,
  X,
  Eye,
  Edit,
  History,
  Save,
  Settings,
  Tag,
  Home // ✅ 새로 추가: Home 아이콘
} from 'lucide-react';

interface Project {
  id: string;
  title: string;
  description: string;
  pl_id: string;
  start_date: string;
  end_date: string;
  progress: number;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  target_grade?: string | null;          // ✅ 신청자가 원하는 등급 (S/A/B)
  actual_score: number | null;
  admin_evaluation: number | null;
  created_at: string;
  category?: string;
  category_color?: string;
  users: {
    name: string;
    department: string;
    center: string;
  };
  project_evaluation?: {
    id: string;
    score: number;
    comment: string;
    created_at: string;
    updated_at: string;
    evaluator_email: string;
  } | null;
}

interface ProjectEvaluationHistory {
  id: string;
  previous_score: number;
  new_score: number;
  previous_comment: string;
  new_comment: string;
  changed_at: string;
  evaluator_email: string;
}

const AdminDashboard: React.FC = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate(); // ✅ 새로 추가: navigate 함수
  
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'completed'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(5);

  // ✅ 새로 추가: 연도별 필터링 상태
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());

  const [showProjectModal, setShowProjectModal] = useState(false);
  const [modalFilter, setModalFilter] = useState<'all' | 'pending' | 'approved' | 'completed' | 'rejected'>('all');
  const [modalCurrentPage, setModalCurrentPage] = useState(1);
  const [modalItemsPerPage] = useState(10);

  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    completed: 0,
    rejected: 0,
    totalUsers: 0,
    avgScore: 0,
    gradeS: 0,   // ✅ target_grade 집계 (신청 등급)
    gradeA: 0,
    gradeB: 0,
    // ⭐⭐⭐ [추가 2025-10-27] final_grade 집계 (확정 등급)
    resultGradeS: 0,
    resultGradeA: 0,
    resultGradeB: 0,
    resultPerformanceContract: 0,  // 실센터장성과평가
    resultOther: 0,  // 기타
    resultPending: 0,  // 평가 안됨 (pending)
  });

  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [showEvaluationModal, setShowEvaluationModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [evaluationHistory, setEvaluationHistory] = useState<ProjectEvaluationHistory[]>([]);
  const [evaluationForm, setEvaluationForm] = useState({ score: 100, comment: '' });
  const [submitting, setSubmitting] = useState(false);

  // 상태 문자열 정규화 (공백/대소문자 방지)
  const normalizeStatus = (s?: string | null) =>
    (s ?? '').toString().trim().toLowerCase();

  // 등급 문자열 정규화(S/A/B 외 값은 OTHER)
  const normalizeGrade = (g?: string | null): 'S' | 'A' | 'B' | 'OTHER' => {
    const v = (g ?? '').toString().trim().toUpperCase();
    if (v === 'S' || v === 'A' || v === 'B') return v as 'S' | 'A' | 'B';
    return 'OTHER';
  };

  useEffect(() => {
    if (user && (user as any).role !== 'admin') {
      alert('관리자 권한이 필요합니다.');
      window.location.href = '/dashboard';
    }
  }, [user]);

  useEffect(() => {
    fetchProjects();
    fetchStats();
  }, [selectedYear]); // ✅ 새로 추가: selectedYear 의존성 추가

  useEffect(() => { setCurrentPage(1); }, [filter]);
  useEffect(() => { setModalCurrentPage(1); }, [modalFilter]);

  const fetchProjects = async () => {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select(`
          *,
          users:pl_id (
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
        .gte('created_at', `${selectedYear}-01-01`) // ✅ 새로 추가: 연도별 필터링
        .lt('created_at', `${selectedYear + 1}-01-01`) // ✅ 새로 추가: 연도별 필터링
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching projects:', error);
        setProjects([]);
      } else {
        const projectsWithEvaluatorEmail: Project[] = await Promise.all(
          (data || []).map(async (project: any) => {
            const p: Project = {
              ...project,
              category: project.project_categories?.[0]?.name ?? project.project_categories?.name ?? '미분류',
              category_color: project.project_categories?.[0]?.color ?? project.project_categories?.color ?? '#6B7280',
              project_evaluation: null,
            };

            if (project.project_evaluations && project.project_evaluations.length > 0) {
              const latestEvaluation = project.project_evaluations
                .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

              const { data: userData } = await supabase.auth.admin.getUserById(latestEvaluation.evaluator_id);
              p.project_evaluation = {
                ...latestEvaluation,
                evaluator_email: (userData as any)?.user?.email || 'Unknown',
              };
            }
            return p;
          })
        );

        setProjects(projectsWithEvaluatorEmail);

        // ✅ 등급 집계: 신청(승인 대기) + 진행 중 기준, target_grade 사용
        const applied = projectsWithEvaluatorEmail.filter(
          (p) => {
            const st = normalizeStatus(p.status);
            return st === 'pending' || st === 'approved';
          }
        );

        let s = 0, a = 0, b = 0;
        for (const p of applied) {
          const g = normalizeGrade(p.target_grade);
          if (g === 'S') s++;
          else if (g === 'A') a++;
          else if (g === 'B') b++;
        }

        setStats(prev => ({
          ...prev,
          gradeS: s,
          gradeA: a,
          gradeB: b,
        }));
      }
    } catch (error) {
      console.error('Error fetching projects:', error);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchEvaluationHistory = async (projectId: string) => {
    try {
      const { data, error } = await supabase
        .from('project_evaluations')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      const historyWithEmails = await Promise.all(
        (data || []).map(async (item: any) => {
          const { data: userData } = await supabase.auth.admin.getUserById(item.evaluator_id);
          return {
            id: item.id,
            previous_score: 0,
            new_score: item.score,
            previous_comment: '',
            new_comment: item.comment,
            changed_at: item.created_at,
            evaluator_email: (userData as any)?.user?.email || 'Unknown'
          };
        })
      );
      
      setEvaluationHistory(historyWithEmails);
    } catch (error) {
      console.error('Error fetching evaluation history:', error);
      setEvaluationHistory([]);
    }
  };

  const fetchStats = async () => {
    try {
      // ✅ 새로 추가: 연도별 통계 조회
      const { data: projectData } = await supabase
        .from('projects')
        .select('status, actual_score')
        .gte('created_at', `${selectedYear}-01-01`)
        .lt('created_at', `${selectedYear + 1}-01-01`);

      const { data: userData } = await supabase
        .from('users')
        .select('id');

      // ⭐⭐⭐ [추가 2025-10-27] project_results에서 확정 등급 집계
      // ✅ 프로젝트별 최신 결과만 가져오기 위해 created_at 포함 & 정렬
      // ✅ project_categories JOIN 추가하여 카테고리 정보 가져오기
      const { data: projectResults, error: resultsError } = await supabase
        .from('project_results')
        .select(`
          final_grade,
          project_id,
          created_at,
          projects!inner(
            created_at,
            status,
            category_id,
            project_categories(name)
          )
        `)
        .not('final_grade', 'is', null)
        .in('projects.status', ['approved', 'completed'])
        .gte('projects.created_at', `${selectedYear}-01-01`)
        .lt('projects.created_at', `${selectedYear + 1}-01-01`)
        .order('project_id')
        .order('created_at', { ascending: false });  // ✅ 최신순 정렬

      console.log('📊 Project Results Query:', {
        year: selectedYear,
        count: projectResults?.length || 0,
        data: projectResults,
        error: resultsError
      });

      if (projectData) {
        const total = projectData.length;
        const pending = projectData.filter(p => normalizeStatus((p as any).status) === 'pending').length;
        const approved = projectData.filter(p => normalizeStatus((p as any).status) === 'approved').length;
        const completed = projectData.filter(p => normalizeStatus((p as any).status) === 'completed').length;
        const rejected = projectData.filter(p => normalizeStatus((p as any).status) === 'rejected').length;
        const completedList = projectData.filter(p => normalizeStatus((p as any).status) === 'completed');
        const avgScore = completedList.length > 0
          ? completedList.reduce((sum, p) => sum + (Number((p as any).actual_score) || 0), 0) / completedList.length
          : 0;

        // ⭐⭐⭐ [추가 2025-10-27] 확정 등급 집계 + 추가 항목
        let resultS = 0, resultA = 0, resultB = 0, resultPerformanceContract = 0, resultOther = 0;
        if (projectResults && projectResults.length > 0) {
          // ✅ 프로젝트별 중복 제거 (한 프로젝트에 여러 세션의 결과가 있을 수 있음)
          const uniqueResults = new Map<string, any>();
          for (const result of projectResults) {
            // 같은 프로젝트면 최신 결과만 유지 (이미 정렬되어 있다고 가정)
            if (!uniqueResults.has(result.project_id)) {
              uniqueResults.set(result.project_id, result);
            }
          }

          // 중복 제거된 결과만 집계
          for (const result of uniqueResults.values()) {
            // ✅ project_categories 테이블에서 카테고리명 확인
            const categoryName = result.projects?.project_categories?.name || '';

            console.log('🔍 Result detail:', {
              project_id: result.project_id,
              final_grade: result.final_grade,
              categoryName,
              full_projects: result.projects
            });

            // 실센터장성과평가 카테고리 체크
            if (categoryName === '실센터장성과평가') {
              resultPerformanceContract++;
            } else {
              // S/A/B/Other 등급 집계
              const grade = normalizeGrade(result.final_grade);
              if (grade === 'S') resultS++;
              else if (grade === 'A') resultA++;
              else if (grade === 'B') resultB++;
              else if (grade === 'OTHER') resultOther++;
            }
          }

          console.log('📊 Grade Stats:', {
            totalResults: projectResults.length,
            uniqueProjects: uniqueResults.size,
            S: resultS,
            A: resultA,
            B: resultB,
            PerformanceContract: resultPerformanceContract,
            Other: resultOther
          });
        }

        // ⭐ pending 상태 프로젝트 개수
        const pendingCount = pending;

        // ✅ 병합 업데이트: gradeS/A/B + resultGradeS/A/B + 추가 항목
        setStats(prev => ({
          ...prev,
          total,
          pending,
          approved,
          completed,
          rejected,
          totalUsers: userData?.length || 0,
          avgScore,
          resultGradeS: resultS,
          resultGradeA: resultA,
          resultGradeB: resultB,
          resultPerformanceContract: resultPerformanceContract,
          resultOther: resultOther,
          resultPending: pendingCount,
        }));
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
      setStats(prev => ({
        ...prev,
        total: 0,
        pending: 0,
        approved: 0,
        completed: 0,
        rejected: 0,
        totalUsers: 0,
        avgScore: 0,
        resultGradeS: 0,
        resultGradeA: 0,
        resultGradeB: 0,
        resultPerformanceContract: 0,
        resultOther: 0,
        resultPending: 0,
      }));
    }
  };

  const updateProjectStatus = async (projectId: string, status: 'approved' | 'rejected', evaluation?: number) => {
    try {
      const updateData: any = { status };
      if (evaluation !== undefined) updateData.admin_evaluation = evaluation;

      const { error } = await supabase
        .from('projects')
        .update(updateData)
        .eq('id', projectId);

      if (error) throw error;

      await fetchProjects();
      await fetchStats();
    } catch (error) {
      console.error('Error updating project status:', error);
    }
  };

  const openEvaluationModal = (project: Project) => {
    setSelectedProject(project);
    setEvaluationForm({ score: 100, comment: '' });
    setShowEvaluationModal(true);
  };

  const openHistoryModal = async (project: Project) => {
    setSelectedProject(project);
    await fetchEvaluationHistory(project.id);
    setShowHistoryModal(true);
  };

  const closeModals = () => {
    setShowEvaluationModal(false);
    setShowHistoryModal(false);
    setSelectedProject(null);
    setEvaluationForm({ score: 100, comment: '' });
  };

  const handleEvaluationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !user) return;

    setSubmitting(true);
    try {
      const evaluationData = {
        project_id: selectedProject.id,
        evaluator_id: (user as any).id,
        score: evaluationForm.score,
        comment: evaluationForm.comment
      };

      await supabase.from('project_evaluations').insert([evaluationData]);

      await fetchProjects();
      closeModals();
      alert('평가가 성공적으로 저장되었습니다!');
    } catch (error) {
      console.error('Error saving evaluation:', error);
      alert('평가 저장 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProjects = projects.filter(project => (filter === 'all' ? true : project.status === filter));
  const modalFilteredProjects = projects.filter(project => (modalFilter === 'all' ? true : project.status === modalFilter));

  const totalPages = Math.ceil(filteredProjects.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentProjects = filteredProjects.slice(startIndex, endIndex);

  const modalTotalPages = Math.ceil(modalFilteredProjects.length / modalItemsPerPage);
  const modalStartIndex = (modalCurrentPage - 1) * modalItemsPerPage;
  const modalEndIndex = modalStartIndex + modalItemsPerPage;
  const modalCurrentProjects = modalFilteredProjects.slice(modalStartIndex, modalEndIndex);

  const getPageNumbers = (current: number, total: number) => {
    const pageNumbers: number[] = [];
    const maxVisible = 5;
    let startPage = Math.max(1, current - Math.floor(maxVisible / 2));
    let endPage = Math.min(total, startPage + maxVisible - 1);
    if (endPage - startPage + 1 < maxVisible) startPage = Math.max(1, endPage - maxVisible + 1);
    for (let i = startPage; i <= endPage; i++) pageNumbers.push(i);
    return pageNumbers;
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleModalPageChange = (page: number) => setModalCurrentPage(page);

  const scrollToProjectList = () => {
    const el = document.getElementById('project-list-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'approved': return 'bg-blue-100 text-blue-800';
      case 'completed': return 'bg-green-100 text-green-800';
      case 'rejected': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending': return '승인 대기';
      case 'approved': return '진행 중';
      case 'completed': return '완료';
      case 'rejected': return '반려';
      default: return status;
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-green-600';
    if (score >= 80) return 'text-blue-600';
    if (score >= 70) return 'text-yellow-600';
    return 'text-red-600';
  };

  const formatDate = (date: string) => new Date(date).toLocaleDateString('ko-KR');

  const getCategoryBadgeStyle = (color?: string) => {
    const hex = color || '#6B7280';
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    const rgb = m ? {
      r: parseInt(m[1], 16),
      g: parseInt(m[2], 16),
      b: parseInt(m[3], 16)
    } : { r: 107, g: 114, b: 128 };
    return {
      backgroundColor: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.1)`,
      color: hex.startsWith('#') ? hex : `#${hex}`,
      borderColor: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.3)`
    };
  };

  const ProjectDetailModal = () => (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3 sm:p-4">
      <div className="bg-white rounded-lg max-w-6xl w-full max-h-[90vh] overflow-hidden">
        <div className="p-3 sm:p-6 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center space-x-2 sm:space-x-4 min-w-0 flex-1">
            <h3 className="text-base sm:text-lg font-semibold text-gray-900 truncate">전체 프로젝트 상세 현황</h3>
            <div className="hidden sm:flex space-x-2">
              {[
                { key: 'all', label: '전체', count: stats.total },
                { key: 'pending', label: '대기', count: stats.pending },
                { key: 'approved', label: '진행중', count: stats.approved },
                { key: 'completed', label: '완료', count: stats.completed },
                { key: 'rejected', label: '반려', count: stats.rejected }
              ].map(({ key, label, count }) => (
                <button
                  key={key}
                  onClick={() => setModalFilter(key as any)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    modalFilter === key
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {label} ({count})
                </button>
              ))}
            </div>
          </div>
          <button 
            onClick={() => setShowProjectModal(false)}
            className="text-gray-400 hover:text-gray-600 flex-shrink-0"
          >
            <X className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
        </div>
        
        {/* 모바일용 필터 */}
        <div className="sm:hidden p-3 border-b border-gray-200">
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'all', label: '전체', count: stats.total },
              { key: 'pending', label: '대기', count: stats.pending },
              { key: 'approved', label: '진행중', count: stats.approved },
              { key: 'completed', label: '완료', count: stats.completed },
              { key: 'rejected', label: '반려', count: stats.rejected }
            ].map(({ key, label, count }) => (
              <button
                key={key}
                onClick={() => setModalFilter(key as any)}
                className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                  modalFilter === key
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {label} ({count})
              </button>
            ))}
          </div>
        </div>
        
        <div className="p-3 sm:p-6 overflow-y-auto max-h-[70vh]">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-xs sm:text-sm text-gray-600">
              총 {modalFilteredProjects.length}개 중 {modalStartIndex + 1}-{Math.min(modalEndIndex, modalFilteredProjects.length)}개 표시
            </div>
          </div>

          {modalCurrentProjects.length === 0 ? (
            <div className="text-center py-8 sm:py-12">
              <BarChart3 className="mx-auto h-8 w-8 sm:h-12 sm:w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">프로젝트가 없습니다</h3>
            </div>
          ) : (
            <div className="space-y-3 sm:space-y-4">
              {modalCurrentProjects.map((project) => (
                <div 
                  key={project.id} 
                  className="bg-gray-50 rounded-lg p-3 sm:p-4 hover:bg-blue-50 transition-colors cursor-pointer border hover:border-blue-200"
                  onClick={() => window.open(`/project/${project.id}`, '_blank')}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 cursor-pointer min-w-0">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center space-x-2 min-w-0 flex-1">
                          <h4 className="text-sm sm:text-lg font-medium text-gray-900 hover:text-blue-600 truncate">{project.title}</h4>
                          <div 
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap"
                            style={getCategoryBadgeStyle(project.category_color)}
                          >
                            <Tag className="h-3 w-3 mr-1" />
                            {project.category}
                          </div>
                          <Eye className="h-3 w-3 sm:h-4 sm:w-4 text-blue-500 flex-shrink-0" />
                        </div>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(project.status)} ml-2 flex-shrink-0`}>
                          {getStatusText(project.status)}
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 mb-3">
                        <div className="flex items-center text-xs sm:text-sm text-gray-600">
                          <User className="flex-shrink-0 mr-1 sm:mr-1.5 h-3 w-3 sm:h-4 sm:w-4" />
                          <span className="truncate">PL: {project.users?.name}</span>
                        </div>
                        <div className="flex items-center text-xs sm:text-sm text-gray-600">
                          <Building className="flex-shrink-0 mr-1 sm:mr-1.5 h-3 w-3 sm:h-4 sm:w-4" />
                          <span className="truncate">{project.users?.center} {project.users?.department}</span>
                        </div>
                        <div className="flex items-center text-xs sm:text-sm text-gray-600">
                          <Calendar className="flex-shrink-0 mr-1 sm:mr-1.5 h-3 w-3 sm:h-4 sm:w-4" />
                          <span className="truncate">{formatDate(project.start_date)} ~ {formatDate(project.end_date)}</span>
                        </div>
                      </div>
                      
                      <p className="text-xs sm:text-sm text-gray-700 mb-3 line-clamp-2">{project.description}</p>
                      
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs sm:text-sm text-gray-600">
                          <span>진행률: {project.progress}%</span>
                          <span>신청 등급: {project.target_grade ?? '-'}</span> {/* ✅ */}
                          {Number(project.actual_score) > 0 && (
                            <span>자기평가: {project.actual_score}점</span>
                          )}
                          {project.project_evaluation && (
                            <span className={getScoreColor(project.project_evaluation.score)}>
                              관리자평가: {project.project_evaluation.score}점
                            </span>
                          )}
                        </div>
                        
                        <div className="flex space-x-1 sm:space-x-2" onClick={(e) => e.stopPropagation()}>
                          {project.status === 'pending' && (
                            <>
                              <button
                                onClick={() => updateProjectStatus(project.id, 'approved')}
                                className="inline-flex items-center px-2 py-1 border border-transparent text-xs font-medium rounded text-white bg-green-600 hover:bg-green-700"
                              >
                                <CheckCircle className="h-3 w-3 mr-1" />
                                승인
                              </button>
                              <button
                                onClick={() => updateProjectStatus(project.id, 'rejected')}
                                className="inline-flex items-center px-2 py-1 border border-transparent text-xs font-medium rounded text-white bg-red-600 hover:bg-red-700"
                              >
                                <XCircle className="h-3 w-3 mr-1" />
                                반려
                              </button>
                            </>
                          )}
                          
                          {project.status === 'completed' && (
                            <div className="flex space-x-1">
                              <button
                                onClick={() => openEvaluationModal(project)}
                                className="inline-flex items-center px-2 py-1 border border-transparent text-xs font-medium rounded text-white bg-blue-600 hover:bg-blue-700"
                              >
                                <Star className="h-3 w-3 mr-1" />
                                <span className="hidden sm:inline">{project.project_evaluation ? '평가추가' : '평가하기'}</span>
                                <span className="sm:hidden">평가</span>
                              </button>
                              {project.project_evaluation && (
                                <button
                                  onClick={() => openHistoryModal(project)}
                                  className="inline-flex items-center px-2 py-1 border border-transparent text-xs font-medium rounded text-gray-600 bg-gray-200 hover:bg-gray-300"
                                >
                                  <History className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {modalTotalPages > 1 && (
            <div className="mt-4 sm:mt-6 flex items-center justify-between">
              <div className="text-xs sm:text-sm text-gray-500">
                페이지 {modalCurrentPage} / {modalTotalPages}
              </div>
              <div className="flex items-center space-x-1 sm:space-x-2">
                <button
                  onClick={() => handleModalPageChange(modalCurrentPage - 1)}
                  disabled={modalCurrentPage === 1}
                  className={`inline-flex items-center px-2 py-2 border border-gray-300 text-sm font-medium rounded-md ${
                    modalCurrentPage === 1
                      ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                      : 'bg-white text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  <ChevronLeft className="h-3 w-3 sm:h-4 sm:w-4" />
                </button>

                {getPageNumbers(modalCurrentPage, modalTotalPages).map((pageNumber) => (
                  <button
                    key={pageNumber}
                    onClick={() => handleModalPageChange(pageNumber)}
                    className={`inline-flex items-center px-2 sm:px-3 py-2 border text-xs sm:text-sm font-medium rounded-md ${
                      modalCurrentPage === pageNumber
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    {pageNumber}
                  </button>
                ))}

                <button
                  onClick={() => handleModalPageChange(modalCurrentPage + 1)}
                  disabled={modalCurrentPage === modalTotalPages}
                  className={`inline-flex items-center px-2 py-2 border border-gray-300 text-sm font-medium rounded-md ${
                    modalCurrentPage === modalTotalPages
                      ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                      : 'bg-white text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 sm:h-32 sm:w-32 border-b-2 border-red-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* ✅ 새로 추가: 모바일 세로 배치, 데스크톱 가로 배치 */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-4 space-y-3 sm:space-y-0">

            {/* 네비게이션 및 제목 영역 */}
            <div className="flex flex-col space-y-2 sm:space-y-0 sm:flex-row sm:items-center sm:space-x-4">
              {/* 네비게이션 버튼들 */}
              <div className="flex items-center space-x-2 sm:space-x-4">
                {/* ✅ 뒤로가기 버튼 (아이콘만) */}
                <button
                  onClick={() => navigate(-1)}
                  className="flex items-center text-gray-600 hover:text-gray-900 p-1"
                  title="뒤로가기"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>

                {/* ✅ 홈 버튼 (일반 대시보드로 직접 이동) */}
                <button
                  onClick={() => navigate('/dashboard')}
                  className="flex items-center text-blue-600 hover:text-blue-800 px-2 py-1 rounded-md border border-blue-200 hover:bg-blue-50"
                  title="일반 모드로 이동"
                >
                  <Home className="h-4 w-4 mr-1" />
                  <span className="text-sm font-medium">일반 모드</span>
                </button>
                <BarChart3 className="h-5 w-5 sm:h-6 sm:w-6 text-red-600" />
              </div>

              {/* 제목 */}
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-red-600">
                  관리자 대시보드
                </h1>
              </div>
            </div>

            {/* 연도 선택기 및 기타 컨트롤 */}
            <div className="flex items-center space-x-4">
              {/* ✅ 연도 선택기 */}
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-700">연도:</span>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                  className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent bg-white"
                >
                  {[2024, 2025, 2026].map(year => (
                    <option key={year} value={year}>
                      {year}년
                    </option>
                  ))}
                </select>
              </div>

              {/* 기타 버튼들 */}
              <div className="flex items-center space-x-2">
                <Link
                  to="/statistics"
                  className="bg-purple-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-purple-700 transition-colors whitespace-nowrap"
                >
                  통계
                </Link>

                {/* 콘트롤 버튼: role이 admin이고, email이 'admin'인 경우에만 표시 */}
                {(user as any)?.role === 'admin' && (user as any)?.email === 'admin@jbf.kr' && (
                  <Link
                    to="/admin-control"
                    className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-indigo-700 transition-colors whitespace-nowrap flex items-center"
                  >
                    <Settings className="h-4 w-4 mr-1" />
                    콘트롤
                  </Link>
                )}

                <div className="flex items-center space-x-2">
                  <User className="h-4 w-4 text-gray-400" />
                  <span className="text-sm text-gray-700">
                    {(user as any)?.name}
                  </span>
                </div>
                <button
                  onClick={signOut}
                  className="flex items-center text-gray-600 hover:text-gray-900 p-1"
                  title="로그아웃"
                >
                  <LogOut className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-8">
        {/* 상단 통계 카드 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6 mb-6 sm:mb-8">
          {/* 신청 등급 현황 (왼쪽) */}
          <div
            className="bg-white rounded-lg shadow p-3 sm:p-6 cursor-pointer hover:shadow-md transition-shadow"
            onClick={scrollToProjectList}
          >
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center">
                <BarChart3 className="h-6 w-6 sm:h-8 sm:w-8 text-purple-600" />
                <div className="ml-2 sm:ml-4 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">신청 등급 현황</p>
                  <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.gradeS + stats.gradeA + stats.gradeB}개</p>
                </div>
              </div>
              <Eye className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400 hidden sm:block" />
            </div>

            {/* 등급 박스: 한 줄(3열) */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-green-200 bg-green-50 px-2 py-2">
                <div className="text-[10px] sm:text-xs text-green-700 font-medium">S급</div>
                <div className="text-sm sm:text-base font-semibold text-green-700">{stats.gradeS}</div>
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-2">
                <div className="text-[10px] sm:text-xs text-blue-700 font-medium">A급</div>
                <div className="text-sm sm:text-base font-semibold text-blue-700">{stats.gradeA}</div>
              </div>
              <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-2 py-2">
                <div className="text-[10px] sm:text-xs text-yellow-700 font-medium">B급</div>
                <div className="text-sm sm:text-base font-semibold text-yellow-700">{stats.gradeB}</div>
              </div>
            </div>

            <p className="mt-2 text-[11px] sm:text-xs text-gray-500">
              ※ <span className="font-medium">신청(승인 대기)·진행 중</span> 프로젝트의 <span className="font-medium">신청 등급(target_grade)</span> 기준
            </p>
          </div>

          {/* ⭐⭐⭐ [추가 2025-10-27] 확정 등급 결과 (오른쪽) */}
          <div className="bg-white rounded-lg shadow p-3 sm:p-6">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center">
                <Star className="h-6 w-6 sm:h-8 sm:w-8 text-orange-600" />
                <div className="ml-2 sm:ml-4 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">확정 등급 결과</p>
                  <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.gradeS + stats.gradeA + stats.gradeB}개</p>
                </div>
              </div>
              <CheckCircle className="h-4 w-4 sm:h-5 sm:w-5 text-orange-400 hidden sm:block" />
            </div>

            {/* 등급 박스: 2줄 x 3열 */}
            <div className="grid grid-cols-3 gap-2 mb-2">
              <div className="rounded-lg border border-green-200 bg-green-50 px-2 py-2">
                <div className="text-[10px] sm:text-xs text-green-700 font-medium">S급</div>
                <div className="text-sm sm:text-base font-semibold text-green-700">{stats.resultGradeS}</div>
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-2">
                <div className="text-[10px] sm:text-xs text-blue-700 font-medium">A급</div>
                <div className="text-sm sm:text-base font-semibold text-blue-700">{stats.resultGradeA}</div>
              </div>
              <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-2 py-2">
                <div className="text-[10px] sm:text-xs text-yellow-700 font-medium">B급</div>
                <div className="text-sm sm:text-base font-semibold text-yellow-700">{stats.resultGradeB}</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-purple-200 bg-purple-50 px-2 py-1">
                <div className="text-[9px] sm:text-[10px] text-purple-700 font-medium">실센터장성과</div>
                <div className="text-xs sm:text-sm font-semibold text-purple-700">{stats.resultPerformanceContract}</div>
              </div>
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-1">
                <div className="text-[9px] sm:text-[10px] text-gray-700 font-medium">Other</div>
                <div className="text-xs sm:text-sm font-semibold text-gray-700">{stats.resultOther}</div>
              </div>
              <div className="rounded-lg border border-orange-200 bg-orange-50 px-2 py-1">
                <div className="text-[9px] sm:text-[10px] text-orange-700 font-medium">Pending</div>
                <div className="text-xs sm:text-sm font-semibold text-orange-700">{stats.resultPending}</div>
              </div>
            </div>

            <p className="mt-2 text-[11px] sm:text-xs text-gray-500">
              ※ <span className="font-medium">평가 완료</span>된 사용자의 <span className="font-medium">최종 확정 등급(final_grade)</span> 기준
            </p>
          </div>
        </div>

        {/* 기존 통계 카드들 */}
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 mb-6 sm:mb-8">
          {/* 전체 프로젝트 */}
          <div className="bg-white rounded-lg shadow p-3 sm:p-6">
            <div className="flex items-center">
              <BarChart3 className="h-6 w-6 sm:h-8 sm:w-8 text-purple-600" />
              <div className="ml-2 sm:ml-4 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">전체 프로젝트</p>
                <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.total}</p>
              </div>
            </div>
          </div>

          {/* 나머지 카드 */}
          <div className="bg-white rounded-lg shadow p-3 sm:p-6">
            <div className="flex items-center">
              <Clock className="h-6 w-6 sm:h-8 sm:w-8 text-yellow-600" />
              <div className="ml-2 sm:ml-4 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">승인 대기</p>
                <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.pending}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-3 sm:p-6">
            <div className="flex items-center">
              <Users className="h-6 w-6 sm:h-8 sm:w-8 text-blue-600" />
              <div className="ml-2 sm:ml-4 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">전체 사용자</p>
                <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.totalUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-3 sm:p-6">
            <div className="flex items-center">
              <Star className="h-6 w-6 sm:h-8 sm:w-8 text-green-600" />
              <div className="ml-2 sm:ml-4 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">평균 성과</p>
                <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.avgScore.toFixed(1)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* 필터 버튼 */}
        <div className="flex flex-wrap gap-2 sm:space-x-2 mb-4 sm:mb-6">
          {[
            { key: 'all', label: '전체', count: stats.total },
            { key: 'pending', label: '승인 대기', count: stats.pending },
            { key: 'approved', label: '진행 중', count: stats.approved },
            { key: 'completed', label: '완료', count: stats.completed }
          ].map(({ key, label, count }) => (
            <button
              key={key}
              onClick={() => setFilter(key as any)}
              className={`px-3 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                filter === key
                  ? 'bg-red-600 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'
              }`}
            >
              {label} ({count})
            </button>
          ))}
        </div>

        {/* 프로젝트 리스트 */}
        <div id="project-list-section" className="bg-white shadow overflow-hidden rounded-lg sm:rounded-md">
          <div className="px-3 py-4 sm:px-6 sm:py-5 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base sm:text-lg leading-6 font-medium text-gray-900">프로젝트 관리</h3>
                <p className="mt-1 max-w-2xl text-sm text-gray-500 hidden sm:block">
                  모든 프로젝트의 승인, 평가 및 관리를 수행합니다.
                </p>
              </div>
              <div className="text-xs sm:text-sm text-gray-500">
                총 {filteredProjects.length}개 중 {startIndex + 1}-{Math.min(endIndex, filteredProjects.length)}개 표시
              </div>
            </div>
          </div>

          {currentProjects.length === 0 ? (
            <div className="text-center py-8 sm:py-12 px-4">
              <BarChart3 className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">프로젝트가 없습니다</h3>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-gray-200">
                {currentProjects.map((project) => (
                  <li key={project.id} className="px-3 py-4 sm:px-6 sm:py-6">
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex items-center space-x-2 min-w-0 flex-1">
                            <h4 className="text-sm sm:text-lg font-medium text-gray-900 hover:text-blue-600 cursor-pointer pr-2">
                              <Link to={`/project/${project.id}`} className="hover:text-blue-600 truncate">
                                {project.title}
                              </Link>
                            </h4>
                            <div 
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap"
                              style={getCategoryBadgeStyle(project.category_color)}
                            >
                              <Tag className="h-3 w-3 mr-1" />
                              {project.category}
                            </div>
                          </div>
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(project.status)} flex-shrink-0`}>
                            {getStatusText(project.status)}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-col sm:flex-row sm:items-center text-xs sm:text-sm text-gray-500 space-y-1 sm:space-y-0 sm:space-x-6">
                          <div className="flex items-center">
                            <User className="flex-shrink-0 mr-1 sm:mr-1.5 h-3 w-3 sm:h-4 sm:w-4" />
                            <span className="truncate">PL: {project.users?.name}</span>
                          </div>
                          <div className="flex items-center">
                            <Building className="flex-shrink-0 mr-1 sm:mr-1.5 h-3 w-3 sm:h-4 sm:w-4" />
                            <span className="truncate">{project.users?.center} {project.users?.department}</span>
                          </div>
                          <div className="flex items-center">
                            <Calendar className="flex-shrink-0 mr-1 sm:mr-1.5 h-3 w-3 sm:h-4 sm:w-4" />
                            <span className="truncate">{formatDate(project.start_date)} ~ {project.end_date ? formatDate(project.end_date) : '-'}</span>
                          </div>
                        </div>

                        <p className="mt-2 text-xs sm:text-sm text-gray-600 line-clamp-2">{project.description}</p>

                        <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div className="flex flex-wrap items-center text-xs sm:text-sm text-gray-500 gap-2 sm:gap-4">
                            <span>진행률: {project.progress}%</span>
                            <span>신청 등급: {project.target_grade ?? '-'}</span> {/* ✅ 표시 */}
                            {Number(project.actual_score) > 0 && <span>자기평가: {project.actual_score}점</span>}
                            {project.project_evaluation && (
                              <span className={`font-medium ${getScoreColor(project.project_evaluation.score)}`}>
                                관리자평가: {project.project_evaluation.score}점
                              </span>
                            )}
                          </div>

                          <div className="flex space-x-2 flex-shrink-0">
                            {project.status === 'pending' && (
                              <>
                                <button
                                  onClick={() => updateProjectStatus(project.id, 'approved')}
                                  className="inline-flex items-center px-2 sm:px-3 py-1 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700"
                                >
                                  <CheckCircle className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                                  승인
                                </button>
                                <button
                                  onClick={() => updateProjectStatus(project.id, 'rejected')}
                                  className="inline-flex items-center px-2 sm:px-3 py-1 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700"
                                >
                                  <XCircle className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                                  반려
                                </button>
                              </>
                            )}

                            {project.status === 'completed' && (
                              <div className="flex items-center space-x-2">
                                {project.project_evaluation ? (
                                  <div className="flex space-x-2">
                                    <button
                                      onClick={() => openEvaluationModal(project)}
                                      className="inline-flex items-center px-2 sm:px-3 py-1 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                                    >
                                      <Edit className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                                      <span className="hidden sm:inline">평가추가</span>
                                      <span className="sm:hidden">추가</span>
                                    </button>
                                    <button
                                      onClick={() => openHistoryModal(project)}
                                      className="inline-flex items-center px-2 sm:px-3 py-1 border border-gray-300 text-xs sm:text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
                                    >
                                      <History className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                                      <span className="hidden sm:inline">이력</span>
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => openEvaluationModal(project)}
                                    className="inline-flex items-center px-2 sm:px-3 py-1 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                                  >
                                    <Star className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                                    평가하기
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {/* 페이지네이션 */}
              {totalPages > 1 && (
                <div className="bg-white px-3 py-3 sm:px-6 border-t border-gray-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center text-xs sm:text-sm text-gray-500">
                      <span>
                        페이지 {currentPage} / {totalPages} 
                        <span className="hidden sm:inline ml-2">(총 {filteredProjects.length}개 항목)</span>
                      </span>
                    </div>
                    
                    <div className="flex items-center space-x-1 sm:space-x-2">
                      <button
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage === 1}
                        className={`inline-flex items-center px-2 py-2 border border-gray-300 text-sm font-medium rounded-md ${
                          currentPage === 1
                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                            : 'bg-white text-gray-500 hover:bg-gray-50'
                        }`}
                      >
                        <ChevronLeft className="h-3 w-3 sm:h-4 sm:w-4" />
                      </button>

                      {getPageNumbers(currentPage, totalPages).map((pageNumber) => (
                        <button
                          key={pageNumber}
                          onClick={() => handlePageChange(pageNumber)}
                          className={`inline-flex items-center px-2 sm:px-3 py-2 border text-xs sm:text-sm font-medium rounded-md ${
                            currentPage === pageNumber
                              ? 'bg-red-600 border-red-600 text-white'
                              : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                          }`}
                        >
                          {pageNumber}
                        </button>
                      ))}

                      <button
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={currentPage === totalPages}
                        className={`inline-flex items-center px-2 py-2 border border-gray-300 text-sm font-medium rounded-md ${
                          currentPage === totalPages
                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                            : 'bg-white text-gray-500 hover:bg-gray-50'
                        }`}
                      >
                        <ChevronRight className="h-3 w-3 sm:h-4 sm:w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* 상세보기 모달 */}
      {showProjectModal && <ProjectDetailModal />}

      {/* 평가 모달 */}
      {showEvaluationModal && selectedProject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-md mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base sm:text-lg font-semibold">
                프로젝트 평가 {selectedProject.project_evaluation ? '추가' : '작성'}
              </h3>
              <button onClick={closeModals} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
            </div>

            <div className="mb-4 space-y-2">
              <div className="text-xs sm:text-sm text-gray-600">
                <strong>프로젝트:</strong> <span className="break-words">{selectedProject.title}</span>
              </div>
              <div className="text-xs sm:text-sm text-gray-600">
                <strong>카테고리:</strong> 
                <span 
                  className="inline-flex items-center px-2 py-0.5 ml-2 rounded-full text-xs font-medium border"
                  style={getCategoryBadgeStyle(selectedProject.category_color)}
                >
                  <Tag className="h-3 w-3 mr-1" />
                  {selectedProject.category}
                </span>
              </div>
              <div className="text-xs sm:text-sm text-gray-600">
                <strong>PL:</strong> {selectedProject.users?.name}
              </div>
              <div className="text-xs sm:text-sm text-gray-600">
                <strong>신청 등급:</strong> {selectedProject.target_grade ?? '-'} {/* ✅ */}
              </div>
              {selectedProject.project_evaluation && (
                <div className="text-xs sm:text-sm text-blue-600 bg-blue-50 p-2 rounded">
                  <strong>기존 평가:</strong> {selectedProject.project_evaluation.score}점
                </div>
              )}
            </div>

            <form onSubmit={handleEvaluationSubmit}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  관리자 평가 점수 (1-100점)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={evaluationForm.score}
                  onChange={(e) => setEvaluationForm({ ...evaluationForm, score: parseInt(e.target.value) || 1 })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
                <div className="mt-1 text-xs text-gray-500">
                  90-100: 우수 | 80-89: 양호 | 70-79: 보통 | 60-69: 미흡 | 60미만: 부족
                </div>
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  평가 의견
                </label>
                <textarea
                  value={evaluationForm.comment}
                  onChange={(e) => setEvaluationForm({ ...evaluationForm, comment: e.target.value })}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="평가 의견을 작성해주세요..."
                />
              </div>

              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={closeModals}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center"
                >
                  {submitting ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      저장
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 평가 이력 모달 */}
      {showHistoryModal && selectedProject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-4 sm:p-6 w-full max-w-2xl mx-4 max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base sm:text-lg font-semibold">프로젝트 평가 이력</h3>
              <button onClick={closeModals} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
            </div>

            <div className="mb-4 space-y-2">
              <div className="text-xs sm:text-sm text-gray-600">
                <strong>프로젝트:</strong> <span className="break-words">{selectedProject.title}</span>
              </div>
              <div className="text-xs sm:text-sm text-gray-600">
                <strong>카테고리:</strong> 
                <span 
                  className="inline-flex items-center px-2 py-0.5 ml-2 rounded-full text-xs font-medium border"
                  style={getCategoryBadgeStyle(selectedProject.category_color)}
                >
                  <Tag className="h-3 w-3 mr-1" />
                  {selectedProject.category}
                </span>
              </div>
              <div className="text-xs sm:text-sm text-gray-600">
                <strong>PL:</strong> {selectedProject.users?.name}
              </div>
            </div>

            <div className="space-y-4">
              {evaluationHistory.length === 0 ? (
                <p className="text-gray-500 text-center py-4 text-sm">평가 이력이 없습니다.</p>
              ) : (
                evaluationHistory.map((history, index) => (
                  <div key={history.id} className="border rounded-lg p-3 sm:p-4 bg-gray-50">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-2 gap-2">
                      <div className="flex items-center space-x-2">
                        <Clock className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500" />
                        <span className="text-xs sm:text-sm text-gray-600">
                          {new Date(history.changed_at).toLocaleString('ko-KR')}
                        </span>
                        {index === 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            최신
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-2">
                        <User className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500" />
                        <span className="text-xs sm:text-sm text-gray-600 truncate">
                          {history.evaluator_email}
                        </span>
                      </div>
                    </div>
                    
                    <div className="text-xs sm:text-sm mb-2">
                      <span className="font-medium">평가 점수:</span>
                      <span className={`ml-2 font-bold ${getScoreColor(history.new_score)}`}>
                        {history.new_score}점
                      </span>
                    </div>
                    
                    {history.new_comment && (
                      <div className="text-xs sm:text-sm">
                        <span className="font-medium">평가 의견:</span>
                        <p className="text-gray-600 mt-1 break-words bg-white p-2 rounded border">
                          {history.new_comment}
                        </p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end mt-6">
              <button
                onClick={closeModals}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
