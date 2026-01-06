import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import {
  ArrowLeft,
  Search,
  Filter,
  Tag,
  Calendar,
  User,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Star,
  Save,
  MessageCircle,
} from 'lucide-react';

type ProjectStatus = 'pending' | 'approved' | 'completed' | 'rejected';

interface GradeProject {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string | null;
  progress: number;
  status: ProjectStatus;
  created_at: string;
  category_id: string | null;
  project_categories?: { name?: string; color?: string } | null;
  users?: { name?: string; department?: string; center?: string } | null;
  // ✅ 수정: project_evaluations → project_scores 테이블 사용
  project_scores?: { score: number; comment?: string; status: string; created_at: string }[] | null;
}

interface CategoryOption {
  id: string;
  name: string;
  color: string;
}

// ✅ 새로 추가: 평가 입력 상태 인터페이스
interface EvaluationInput {
  projectId: string;
  score: number;
  comment: string;
}

const ITEMS_PER_PAGE = 10;

const GradeEvaluation: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null); // ✅ 저장 중인 프로젝트 ID

  // 서버 데이터 + 카운트
  const [rows, setRows] = useState<GradeProject[]>([]);
  const [totalCount, setTotalCount] = useState(0);

  // 필터/검색/페이지
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | string>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // 카테고리 목록
  const [allCategories, setAllCategories] = useState<CategoryOption[]>([]);

  // ✅ 수정: 평가 입력 상태
  const [evaluations, setEvaluations] = useState<Record<string, EvaluationInput>>({});

  // ✅ 새로 추가: 평가 세션 관리
  const [currentSession, setCurrentSession] = useState<string | null>(null);
  const [sessionFinalized, setSessionFinalized] = useState(false);
  const [currentUser, setCurrentUser] = useState<string | null>(null);

  // 검색 디바운스용
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(h);
  }, [search]);

  useEffect(() => {
    initializePage();
  }, []);

  useEffect(() => {
    // 필터/검색/페이지 변경 시 서버에서 바로 조회
    if (currentSession) {
      fetchProjects();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, categoryFilter, page, debouncedSearch, currentSession]);

  // ✅ 새로 추가: 페이지 초기화 (세션 정보 로드)
  const initializePage = async () => {
    try {
      await Promise.all([
        fetchCategories(),
        loadCurrentSession(),
        getCurrentUser()
      ]);
    } catch (error) {
      console.error('Error initializing page:', error);
    }
  };

  // ✅ 새로 추가: 현재 활성 평가 세션 로드
  const loadCurrentSession = async () => {
    try {
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('id, name, is_open, is_finalized')
        .eq('is_open', true)
        .eq('is_finalized', false)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setCurrentSession(data.id);
        setSessionFinalized(data.is_finalized);
      } else {
        // 활성 세션이 없을 때
        setCurrentSession(null);
        setSessionFinalized(true);
      }
    } catch (error) {
      console.error('Error loading current session:', error);
    }
  };

  // ✅ 새로 추가: 현재 사용자 정보 로드
  const getCurrentUser = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setCurrentUser(user.id);
      }
    } catch (error) {
      console.error('Error getting current user:', error);
    }
  };

  // 카테고리 조회
  const fetchCategories = async () => {
    const { data, error } = await supabase
      .from('project_categories')
      .select('id,name,color')
      .order('name', { ascending: true });

    if (!error && data) {
      setAllCategories(
        (data as any[]).map((d) => ({
          id: d.id,
          name: d.name ?? '미분류',
          color: d.color ?? '#6B7280',
        }))
      );
    }
  };

  // 프로젝트 조회 (평가 완료되지 않은 프로젝트 우선)
  const fetchProjects = async () => {
    setLoading(true);
    try {
      const from = (page - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      // ----- COUNT 쿼리 -----
      let countQuery = supabase
        .from('projects')
        .select('id', { count: 'exact', head: true });

      if (statusFilter !== 'all') {
        countQuery = countQuery.eq('status', statusFilter);
      }
      if (categoryFilter !== 'all') {
        countQuery = countQuery.eq('category_id', categoryFilter);
      }
      if (debouncedSearch) {
        const q = `%${debouncedSearch}%`;
        countQuery = countQuery.or(`title.ilike.${q},description.ilike.${q}`);
      }

      const { count: total } = await countQuery;
      setTotalCount(total || 0);

      // ----- DATA 쿼리 -----
      let query = supabase
        .from('projects')
        .select(`
          id, title, description, start_date, end_date, progress, status, created_at, category_id,
          project_categories ( name, color ),
          users:pl_id ( name, department, center ),
          project_scores ( score, comment, status, created_at )
        `)
        .order('created_at', { ascending: false })
        .range(from, to);

      // ✅ 수정: project_scores 테이블에서 현재 세션과 현재 사용자의 평가만 조회
      if (currentSession && currentUser) {
        query = query
          .eq('project_scores.session_id', currentSession)
          .eq('project_scores.reviewer_id', currentUser)
          .order('created_at', { referencedTable: 'project_scores', ascending: false })
          .limit(1, { referencedTable: 'project_scores' });
      }

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }
      if (categoryFilter !== 'all') {
        query = query.eq('category_id', categoryFilter);
      }
      if (debouncedSearch) {
        const q = `%${debouncedSearch}%`;
        query = query.or(`title.ilike.${q},description.ilike.${q}`);
      }

      const { data, error } = await query;
      if (error) throw error;

      const projects = (data as any[]) ?? [];
      setRows(projects);

      // ✅ 수정: 기존 평가 데이터로 입력 상태 초기화 (project_scores 사용)
      const newEvaluations: Record<string, EvaluationInput> = {};
      projects.forEach(project => {
        const existingEval = project.project_scores?.[0];
        newEvaluations[project.id] = {
          projectId: project.id,
          score: existingEval?.score || 0,
          comment: existingEval?.comment || ''
        };
      });
      setEvaluations(newEvaluations);

    } catch (e) {
      console.error('Error loading grade evaluation projects:', e);
      setRows([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  };

  // ✅ 수정: 평가 저장 함수 (project_scores 테이블 사용)
  const saveEvaluation = async (projectId: string) => {
    // 세션이 확정된 경우 저장 불가
    if (sessionFinalized || !currentSession || !currentUser) {
      alert('현재 평가를 저장할 수 없습니다.\n- 활성 평가 세션이 없거나\n- 세션이 이미 확정되었습니다.');
      return;
    }

    const evaluation = evaluations[projectId];
    if (!evaluation) return;

    setSaving(projectId);
    try {
      // 기존 평가가 있는지 확인
      const { data: existingEval, error: checkError } = await supabase
        .from('project_scores')
        .select('id')
        .eq('project_id', projectId)
        .eq('session_id', currentSession)
        .eq('reviewer_id', currentUser)
        .single();

      let result;
      if (existingEval && !checkError) {
        // 업데이트
        result = await supabase
          .from('project_scores')
          .update({
            score: evaluation.score,
            comment: evaluation.comment.trim() || null,
            status: 'submitted',
            updated_at: new Date().toISOString()
          })
          .eq('id', existingEval.id);
      } else {
        // 새로 생성
        result = await supabase
          .from('project_scores')
          .insert([{
            project_id: projectId,
            session_id: currentSession,
            reviewer_id: currentUser,
            score: evaluation.score,
            comment: evaluation.comment.trim() || null,
            status: 'submitted',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }]);
      }

      if (result.error) throw result.error;
      
      // 성공 메시지 표시
      alert('평가가 저장되었습니다.');
      
      // 데이터 새로고침
      await fetchProjects();

    } catch (error) {
      console.error('Error saving evaluation:', error);
      alert('평가 저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(null);
    }
  };

  // ✅ 새로 추가: 평가 입력 핸들러
  const updateEvaluation = (projectId: string, field: 'score' | 'comment', value: number | string) => {
    setEvaluations(prev => ({
      ...prev,
      [projectId]: {
        ...prev[projectId],
        [field]: value
      }
    }));
  };

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(totalCount / ITEMS_PER_PAGE)),
    [totalCount]
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'approved':
        return 'bg-blue-100 text-blue-800';
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'rejected':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending':
        return '승인 대기';
      case 'approved':
        return '진행 중';
      case 'completed':
        return '완료';
      case 'rejected':
        return '반려';
      default:
        return status;
    }
  };

  const formatDate = (date: string | null) =>
    date ? new Date(date).toLocaleDateString('ko-KR') : '-';

  const getCategoryBadgeStyle = (color?: string) => {
    const hex = color || '#6B7280';
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    const rgb = m
      ? {
          r: parseInt(m[1], 16),
          g: parseInt(m[2], 16),
          b: parseInt(m[3], 16),
        }
      : { r: 107, g: 114, b: 128 };
    return {
      backgroundColor: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.1)`,
      color: hex.startsWith('#') ? hex : `#${hex}`,
      borderColor: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.3)`,
    };
  };

  // 페이지 이동 핸들러
  const goPrev = () => setPage((p) => Math.max(1, p - 1));
  const goNext = () => setPage((p) => Math.min(totalPages, p + 1));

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
              <Star className="h-5 w-5 sm:h-6 sm:w-6 text-purple-600" />
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">등급평가</h1>
              <span className="hidden sm:inline text-sm text-gray-500">
                프로젝트 평가를 진행할 수 있습니다.
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* ✅ 새로 추가: 평가 세션 상태 알림 */}
      {!currentSession && (
        <div className="bg-red-50 border-l-4 border-red-400 p-4 mx-4 mt-4 rounded-md">
          <div className="flex">
            <AlertCircle className="h-5 w-5 text-red-400" />
            <div className="ml-3">
              <p className="text-sm text-red-800">
                현재 활성화된 평가 세션이 없습니다. 관리자에게 문의하세요.
              </p>
            </div>
          </div>
        </div>
      )}

      {sessionFinalized && currentSession && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mx-4 mt-4 rounded-md">
          <div className="flex">
            <AlertCircle className="h-5 w-5 text-yellow-400" />
            <div className="ml-3">
              <p className="text-sm text-yellow-800">
                현재 평가 세션이 확정되었습니다. 더 이상 평가를 수정할 수 없습니다.
              </p>
            </div>
          </div>
        </div>
      )}

      {currentSession && !sessionFinalized && (
        <div className="bg-blue-50 border-l-4 border-blue-400 p-4 mx-4 mt-4 rounded-md">
          <div className="flex">
            <Star className="h-5 w-5 text-blue-400" />
            <div className="ml-3">
              <p className="text-sm text-blue-800">
                평가가 진행 중입니다. 평가를 완료한 후 저장 버튼을 클릭하세요.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-8">
        {/* 상단 도구막대 */}
        <div className="bg-white rounded-lg shadow p-3 sm:p-4 mb-4 sm:mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* 상태 필터 */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', '전체'],
                  ['pending', '대기'],
                  ['approved', '진행중'],
                  ['completed', '완료'],
                  ['rejected', '반려'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => {
                    setStatusFilter(k as any);
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                    statusFilter === k
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 카테고리 선택 */}
            <div className="flex items-center gap-2 sm:ml-auto">
              <Filter className="h-4 w-4 text-gray-400" />
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value as any);
                  setPage(1);
                }}
                className="border border-gray-300 rounded-md px-2 py-1 text-sm"
              >
                <option value="all">모든 카테고리</option>
                {allCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* 검색(제목/설명) */}
            <div className="flex items-center w-full sm:w-80 border border-gray-300 rounded-md px-2 py-1">
              <Search className="h-4 w-4 text-gray-400 mr-2" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="제목 / 설명 검색"
                className="w-full text-sm outline-none"
              />
            </div>
          </div>
        </div>

        {/* 리스트 */}
        <div className="bg-white shadow overflow-hidden rounded-lg sm:rounded-md">
          <div className="px-3 py-4 sm:px-6 sm:py-5 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h3 className="text-base sm:text-lg leading-6 font-medium text-gray-900">
                프로젝트 평가
              </h3>
              <p className="mt-1 max-w-2xl text-sm text-gray-500 hidden sm:block">
                각 프로젝트에 점수와 코멘트를 입력하여 평가해주세요.
              </p>
            </div>
            <div className="text-xs sm:text-sm text-gray-500">
              페이지 {page} / {Math.max(1, totalPages)}
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-purple-600 mb-3"></div>
              <p className="text-sm text-gray-600">프로젝트를 불러오는 중...</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-12 px-6">
              <FolderOpen className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">평가할 프로젝트가 없습니다</h3>
              <p className="mt-1 text-sm text-gray-500">필터나 검색어를 조정해보세요.</p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-gray-200">
                {rows.map((p) => {
                  const categoryName = p.project_categories?.name ?? '미분류';
                  const categoryColor = p.project_categories?.color ?? '#6B7280';
                  const currentEval = evaluations[p.id] || { projectId: p.id, score: 0, comment: '' };
                  const isSaving = saving === p.id;

                  return (
                    <div key={p.id} className="px-3 py-4 sm:px-6">
                      <div className="flex flex-col lg:flex-row gap-4">
                        {/* 왼쪽: 프로젝트 정보 */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center space-x-2 min-w-0 flex-1">
                              <h4 className="text-sm sm:text-base font-medium text-blue-600 truncate">
                                {p.title}
                              </h4>

                              <div
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap"
                                style={getCategoryBadgeStyle(categoryColor)}
                              >
                                <Tag className="h-3 w-3 mr-1" />
                                {categoryName}
                              </div>
                            </div>

                            <span
                              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                                p.status
                              )}`}
                            >
                              {getStatusText(p.status)}
                            </span>
                          </div>

                          <div className="mt-1 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 text-xs sm:text-sm text-gray-600">
                            <div className="flex items-center">
                              <User className="flex-shrink-0 mr-1 h-3 w-3 sm:h-4 sm:w-4" />
                              <span className="truncate">
                                PL: {p.users?.name || '-'} / {p.users?.center || ''}{' '}
                                {p.users?.department || ''}
                              </span>
                            </div>
                            <div className="flex items-center">
                              <Calendar className="flex-shrink-0 mr-1 h-3 w-3 sm:h-4 sm:w-4" />
                              <span className="truncate">
                                {formatDate(p.start_date)} ~ {formatDate(p.end_date)}
                              </span>
                            </div>
                            <div className="flex items-center">
                              <BarChart3 className="flex-shrink-0 mr-1 h-3 w-3 sm:h-4 sm:w-4" />
                              <span className="truncate">진행률 {p.progress}%</span>
                            </div>
                          </div>

                          {p.description && (
                            <p className="mt-2 text-xs sm:text-sm text-gray-600 line-clamp-2">
                              {p.description}
                            </p>
                          )}

                          <div className="mt-2 w-full bg-gray-200 rounded-full h-1.5 sm:h-2">
                            <div
                              className="bg-blue-600 h-1.5 sm:h-2 rounded-full transition-all duration-300"
                              style={{ width: `${p.progress}%` }}
                            />
                          </div>
                        </div>

                        {/* ✅ 오른쪽: 평가 입력 */}
                        <div className="lg:w-80 bg-gray-50 rounded-lg p-4">
                          <h5 className="text-sm font-medium text-gray-900 mb-3 flex items-center">
                            <Star className="h-4 w-4 mr-1 text-purple-600" />
                            평가 입력
                          </h5>
                          
                          {/* 점수 입력 */}
                          <div className="mb-3">
                            <label className="block text-xs font-medium text-gray-700 mb-1">
                              점수 (0-100)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={currentEval.score}
                              onChange={(e) => updateEvaluation(p.id, 'score', parseInt(e.target.value) || 0)}
                              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                              placeholder="점수를 입력하세요"
                            />
                          </div>

                          {/* 코멘트 입력 */}
                          <div className="mb-4">
                            <label className="block text-xs font-medium text-gray-700 mb-1 flex items-center">
                              <MessageCircle className="h-3 w-3 mr-1" />
                              코멘트
                            </label>
                            <textarea
                              value={currentEval.comment}
                              onChange={(e) => updateEvaluation(p.id, 'comment', e.target.value)}
                              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
                              rows={3}
                              placeholder="평가 코멘트를 입력하세요..."
                            />
                          </div>

                          {/* 저장 버튼 */}
                          <button
                            onClick={() => saveEvaluation(p.id)}
                            disabled={isSaving}
                            className={`w-full flex items-center justify-center px-3 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white transition-colors ${
                              isSaving
                                ? 'bg-gray-400 cursor-not-allowed'
                                : 'bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500'
                            }`}
                          >
                            {isSaving ? (
                              <>
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                                저장 중...
                              </>
                            ) : (
                              <>
                                <Save className="h-4 w-4 mr-2" />
                                평가 저장
                              </>
                            )}
                          </button>

                          {/* 기존 평가 표시 */}
                          {p.project_scores?.[0] && (
                            <div className="mt-3 pt-3 border-t border-gray-200">
                              <p className="text-xs text-gray-500 mb-1">현재 평가</p>
                              <div className="flex items-center space-x-2">
                                <p className="text-sm font-medium text-purple-600">
                                  {p.project_scores[0].score}점
                                </p>
                                <span className={`text-xs px-2 py-0.5 rounded-full ${
                                  p.project_scores[0].status === 'submitted' 
                                    ? 'bg-green-100 text-green-800' 
                                    : 'bg-yellow-100 text-yellow-800'
                                }`}>
                                  {p.project_scores[0].status === 'submitted' ? '제출됨' : '임시저장'}
                                </span>
                              </div>
                              {p.project_scores[0].comment && (
                                <p className="text-xs text-gray-600 mt-1">
                                  {p.project_scores[0].comment}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 페이지네이션 */}
              <div className="px-3 py-3 sm:px-6 border-t border-gray-200">
                <div className="flex items-center justify-between">
                  <button
                    onClick={goPrev}
                    disabled={page === 1}
                    className={`inline-flex items-center px-2 py-2 border border-gray-300 text-sm font-medium rounded-md ${
                      page === 1 ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-white text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <span className="text-xs sm:text-sm text-gray-600">
                    페이지 {page} / {Math.max(1, totalPages)}
                  </span>

                  <button
                    onClick={goNext}
                    disabled={page === totalPages}
                    className={`inline-flex items-center px-2 py-2 border border-gray-300 text-sm font-medium rounded-md ${
                      page === totalPages
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        : 'bg-white text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default GradeEvaluation;
