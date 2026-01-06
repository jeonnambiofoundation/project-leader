import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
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
  Users,
  Clock,
  CheckCircle,
  XCircle,
  Home,
  AlertCircle,
  EyeOff,
  Shield,
  BookOpen,
} from 'lucide-react';
import type { EvaluationSession, ProjectResult } from '../types';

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
  
  // ✅ 평가 관련 정보 추가
  my_score?: {
    score_total: number;
    status: 'draft' | 'submitted' | 'confirmed';
    updated_at: string;
  } | null;
  result?: {
    avg_score: number;
    reviewer_count: number;
    final_grade: 'S' | 'A' | 'B' | null;
    // ✅ 새로 추가: 평가 공개 여부 제어
    is_evaluation_complete?: boolean;
    is_results_public?: boolean;
  } | null;
  
  // ✅ 새로 추가: 소속 부서 일치 여부
  isSameDepartment?: boolean;
}

interface CategoryOption {
  id: string;
  name: string;
  color: string;
}

const ITEMS_PER_PAGE = 10;

// ✅ 안전한 URL 파라미터 읽기 함수들
const safeParseInt = (value: string | null, defaultValue: number): number => {
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) || parsed < 1 ? defaultValue : parsed;
};

const safeParseString = (value: string | null, defaultValue: string): string => {
  return value || defaultValue;
};

const safeParseFilter = <T extends string>(
  value: string | null,
  validValues: readonly T[],
  defaultValue: T
): T => {
  if (!value) return defaultValue;
  return validValues.includes(value as T) ? (value as T) : defaultValue;
};

const GradeEvaluation_v2: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [isReviewer, setIsReviewer] = useState(false);

  // 서버 데이터 + 카운트
  const [rows, setRows] = useState<GradeProject[]>([]);
  const [totalCount, setTotalCount] = useState(0);

  // 세션 관련 - URL에서 안전하게 초기화
  const [sessions, setSessions] = useState<EvaluationSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<string>(() =>
    safeParseString(searchParams.get('session'), '')
  );

  // ✅ URL에서 안전하게 초기값 읽기 (기존 기본값으로 폴백)
  const validStatusValues = ['all', 'pending', 'approved', 'completed', 'rejected'] as const;

  // 필터/검색/페이지 - URL 파라미터에서 안전하게 초기화
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>(() =>
    safeParseFilter(searchParams.get('status'), validStatusValues, 'all')
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | string>(() =>
    safeParseString(searchParams.get('category'), 'all')
  );
  const [search, setSearch] = useState(() =>
    safeParseString(searchParams.get('search'), '')
  );
  const [page, setPage] = useState(() =>
    safeParseInt(searchParams.get('page'), 1)
  );

  // 카테고리 목록
  const [allCategories, setAllCategories] = useState<CategoryOption[]>([]);

  // 검색 디바운스용
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // ✅ 안전한 URL 업데이트 함수
  const updateURL = (updates: Partial<{
    page: number;
    status: string;
    category: string;
    search: string;
    session: string;
  }>) => {
    try {
      setSearchParams(prev => {
        const newParams = new URLSearchParams(prev);

        // 각 파라미터 업데이트 (기본값이면 제거하여 URL 깔끔하게 유지)
        Object.entries(updates).forEach(([key, value]) => {
          if (value && value !== '' &&
              !(key === 'page' && value === 1) &&
              !(key === 'status' && value === 'all') &&
              !(key === 'category' && value === 'all')) {
            newParams.set(key, String(value));
          } else {
            newParams.delete(key);
          }
        });

        return newParams;
      });
    } catch (error) {
      // URL 업데이트 실패 시 무시 (기존 기능은 정상 동작)
      console.warn('URL update failed, continuing with existing functionality:', error);
    }
  };

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(h);
  }, [search]);

  useEffect(() => {
    initializePage();
  }, [navigate, user?.id]);

  useEffect(() => {
    if (selectedSession) {
      fetchProjects();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, categoryFilter, page, debouncedSearch, selectedSession, sessions]);

  // ✅ 페이지 초기화
  const initializePage = async () => {
    if (!user?.id) return;
    
    setLoading(true);
    try {
      // 1. 평가위원 자격 확인
      await checkReviewerStatus();
      
      // 2. 카테고리 목록 로드
      await fetchCategories();
      
      // 3. 평가 세션 목록 로드
      await loadEvaluationSessions();
      
    } catch (error) {
      console.error('Error initializing page:', error);
      alert('페이지를 불러오는 중 오류가 발생했습니다.');
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  // ✅ 평가위원 자격 확인
  const checkReviewerStatus = async () => {
    if (!user?.id) return;

    const { data, error } = await supabase
      .from('users')
      .select('role, level')
      .eq('id', user.id)
      .single();

    if (error) {
      console.error('Error checking reviewer status:', error);
      return;
    }

    const isEvaluator = data?.role === 'user' && data?.level === 2;
    setIsReviewer(isEvaluator);

    if (!isEvaluator) {
      alert('평가위원만 접근할 수 있습니다.');
      navigate('/dashboard');
    }
  };

  // 카테고리 조회
  const fetchCategories = async () => {
    const { data, error } = await supabase
      .from('project_categories')
      .select('id,name,color')
      // ✅ 새로 추가: Other, 실센터장성과평가 카테고리 제외 (필터 옵션에서도 제거)
      .neq('name', 'Other')
      .neq('name', '실센터장성과평가')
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

  // ✅ 평가 세션 목록 로드
  const loadEvaluationSessions = async () => {
    try {
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('id, name, year, is_open, is_finalized')
        .order('year', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Evaluation sessions table not found or accessible:', error);
        setSessions([]);
        return;
      }

      setSessions(data || []);
      
      // ✅ 세션이 없으면 기본 세션 자동 생성
      if (!data || data.length === 0) {
        await createDefaultSession();
        return;
      }
      
      // 열려있는 세션이 있으면 자동 선택
      // ✅ 수정: URL에 세션이 없는 경우에만 자동 선택
      if (!selectedSession) {
        const openSession = data?.find(s => s.is_open && !s.is_finalized);
        if (openSession) {
          changeSession(openSession.id);
        } else {
          // 열린 세션이 없으면 첫 번째 세션 선택
          if (data && data.length > 0) {
            changeSession(data[0].id);
          }
        }
      }
    } catch (error) {
      console.warn('Error loading evaluation sessions:', error);
      setSessions([]);
    }
  };

  // ✅ 기본 평가 세션 생성 함수
  const createDefaultSession = async () => {
    try {
      const currentYear = new Date().getFullYear();
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .insert({
          name: `${currentYear}년 프로젝트 평가`,
          year: currentYear,
          is_open: true,
          is_finalized: false
        })
        .select()
        .single();

      if (error) {
        console.warn('Failed to create default evaluation session:', error);
        return;
      }

      // 생성된 세션을 목록에 추가하고 선택
      setSessions([data]);
      changeSession(data.id);
    } catch (error) {
      console.warn('Error creating default session:', error);
    }
  };

  // ✅ 수정: 평가 완료 여부 확인 함수 - 세션 정보 제대로 가져오기
  const checkEvaluationStatus = async (projectId: string, sessionId: string) => {
    try {
      // 1. 세션 정보 조회
      const { data: sessionData } = await supabase
        .from('evaluation_sessions')
        .select('name')
        .eq('id', sessionId)
        .single();

      // 2. 최소 평가자 수 확인
      const { data: configData } = await supabase
        .from('evaluation_config')
        .select('min_reviewers')
        .single();

      // ✅ 세션명 기반으로 1차/2차 평가 구분
      const sessionName = sessionData?.name || '';
      const isSecondPhase = sessionName.includes('2차') || sessionName.includes('본부장');
      const defaultMinReviewers = isSecondPhase ? 4 : 12;
      const minReviewers = configData?.min_reviewers || defaultMinReviewers;

      // 3. 현재 제출된 평가 수 확인
      const { data: scoresData, count } = await supabase
        .from('project_scores')
        .select('id', { count: 'exact' })
        .eq('project_id', projectId)
        .eq('session_id', sessionId)
        .eq('status', 'submitted');

      const submittedCount = count || 0;

      // 4. 평가 완료 여부 판단
      const isEvaluationComplete = submittedCount >= minReviewers;

      return {
        is_evaluation_complete: isEvaluationComplete,
        is_results_public: isEvaluationComplete, // 완료되면 자동으로 공개
        submitted_count: submittedCount,
        min_reviewers: minReviewers
      };
    } catch (error) {
      console.error('Error checking evaluation status:', error);
      // ✅ 에러 발생시 기본값 반환 (세션 조회 실패시)
      return {
        is_evaluation_complete: false,
        is_results_public: false,
        submitted_count: 0,
        min_reviewers: 12 // 기본값으로 1차 평가 기준 사용
      };
    }
  };

  // 프로젝트 조회 (선택된 세션 기준으로 평가 정보와 함께)
  const fetchProjects = async () => {
    if (!selectedSession) {
      setRows([]);
      setTotalCount(0);
      return;
    }

    setLoading(true);
    try {
      const from = (page - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      // ✅ 2차 세션인지 확인하여 1차 평가 통과 프로젝트만 필터링
      const isSecondPhase = isSecondPhaseSession;
      let eligibleProjectIds: string[] = [];

      if (isSecondPhase) {
        // 2차 세션: 1차 평가에서 70점 이상 받은 프로젝트만 조회
        const { data: passedProjects, error: passedError } = await supabase
          .from('project_results')
          .select('project_id')
          .gte('avg_score', 70); // 70점 이상만

        if (passedError) {
          console.error('Error fetching passed projects:', passedError);
          throw passedError;
        }

        eligibleProjectIds = passedProjects?.map(p => p.project_id) || [];

        if (eligibleProjectIds.length === 0) {
          // 2차 진출 프로젝트가 없는 경우
          setRows([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
      }

      // ----- COUNT 쿼리 -----
      let countQuery = supabase
        .from('projects')
        .select('id, project_categories!inner(name)', { count: 'exact', head: true })
        // ✅ 새로 추가: Other, 실센터장성과평가 카테고리 제외 (등급평가 대상 아님)
        .neq('project_categories.name', 'Other')
        .neq('project_categories.name', '실센터장성과평가');

      // ✅ 2차 세션: 1차 통과 프로젝트만 필터링
      if (isSecondPhase && eligibleProjectIds.length > 0) {
        countQuery = countQuery.in('id', eligibleProjectIds);
      }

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
          project_categories!inner ( name, color ),
          users:pl_id ( name, department, center )
        `)
        // ✅ 새로 추가: Other, 실센터장성과평가 카테고리 제외 (등급평가 대상 아님)
        .neq('project_categories.name', 'Other')
        .neq('project_categories.name', '실센터장성과평가')
        .order('created_at', { ascending: false })
        .range(from, to);

      // ✅ 2차 세션: 1차 통과 프로젝트만 필터링
      if (isSecondPhase && eligibleProjectIds.length > 0) {
        query = query.in('id', eligibleProjectIds);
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

      const { data: projects, error } = await query;
      if (error) throw error;

      // 각 프로젝트에 대한 내 평가와 집계 결과를 별도로 조회
      const projectsWithEvaluation = await Promise.all(
        (projects || []).map(async (project: any) => {
          let myScore = null;
          let result = null;

          // 내 평가 조회
          try {
            const { data: scoreData, error: scoreError } = await supabase
              .from('project_scores')
              .select('score_total, status, updated_at')
              .eq('project_id', project.id)
              .eq('session_id', selectedSession)
              .eq('reviewer_id', user?.id || '')
              .maybeSingle();
            
            if (scoreError) {
              console.warn('Error fetching project score:', scoreError);
            } else {
              myScore = scoreData;
            }
          } catch (error) {
            console.warn('Project scores table not accessible for project:', project.id, error);
          }

          // ✅ 수정: 평가 완료 여부에 따른 결과 공개 제어
          try {
            const { data: resultData, error: resultError } = await supabase
              .from('project_results')
              .select('avg_score, reviewer_count, final_grade')
              .eq('project_id', project.id)
              .eq('session_id', selectedSession)
              .maybeSingle();
            
            if (resultError) {
              console.warn('Error fetching project result:', resultError);
            } else if (resultData) {
              // 평가 완료 상태 확인
              const evaluationStatus = await checkEvaluationStatus(project.id, selectedSession);
              
              result = {
                ...resultData,
                ...evaluationStatus
              };
            }
          } catch (error) {
            console.warn('Project results table not accessible for project:', project.id, error);
          }

          // ✅ 새로 추가: 평가자와 프로젝트 소속 부서 일치 여부 계산
          // 2차 평가(본부장)에서는 부서 제한 없음
          // 함수 내에서 직접 계산하여 초기화 오류 방지
          const sessionData = sessions?.find(s => s.id === selectedSession);
          const isSecondPhase = sessionData?.name?.includes('2차') || sessionData?.name?.includes('본부장') || false;

          const reviewerDepartment = user?.department;
          const projectDepartment = project.users?.department;
          const isSameDept = !isSecondPhase && (reviewerDepartment === projectDepartment);

          return {
            ...project,
            my_score: myScore,
            result: result,
            isSameDepartment: isSameDept
          };
        })
      );

      setRows(projectsWithEvaluation);

    } catch (e) {
      console.error('Error loading grade evaluation projects:', e);
      setRows([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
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

  // ✅ 등급 표시용 함수
  const getGradeColor = (grade: 'S' | 'A' | 'B' | null) => {
    switch (grade) {
      case 'S': return 'bg-green-100 text-green-800';
      case 'A': return 'bg-blue-100 text-blue-800';
      case 'B': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getGradeText = (grade: 'S' | 'A' | 'B' | null) => {
    return grade || '집계대기';
  };

  // ✅ 안전한 상태 변경 함수들 (URL 동기화 포함)
  const changeStatus = (newStatus: typeof statusFilter) => {
    setStatusFilter(newStatus);
    setPage(1);
    updateURL({ status: newStatus, page: 1 });
  };

  const changeCategory = (newCategory: string) => {
    setCategoryFilter(newCategory);
    setPage(1);
    updateURL({ category: newCategory, page: 1 });
  };

  const changeSearch = (newSearch: string) => {
    setSearch(newSearch);
    setPage(1);
    updateURL({ search: newSearch, page: 1 });
  };

  const changeSession = (newSession: string) => {
    setSelectedSession(newSession);
    setPage(1);
    updateURL({ session: newSession, page: 1 });
  };

  const changePage = (newPage: number) => {
    setPage(newPage);
    updateURL({ page: newPage });
  };

  // 페이지 이동 핸들러
  const goPrev = () => {
    const newPage = Math.max(1, page - 1);
    changePage(newPage);
  };

  const goNext = () => {
    const newPage = Math.min(totalPages, page + 1);
    changePage(newPage);
  };

  // ✅ 추가: 세션 정보를 메모이제이션하여 안정적으로 관리
  const currentSession = useMemo(() => {
    if (!sessions || !selectedSession) return null;
    return sessions.find(s => s.id === selectedSession) || null;
  }, [sessions, selectedSession]);

  // ✅ 추가: 2차 세션 여부를 메모이제이션하여 안정적으로 관리
  const isSecondPhaseSession = useMemo(() => {
    if (!currentSession || !currentSession.name) return false;
    return currentSession.name.includes('2차') || currentSession.name.includes('본부장');
  }, [currentSession]);

  if (loading && !selectedSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">데이터를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (!isReviewer) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <XCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">접근 권한이 없습니다</h2>
          <p className="text-gray-600">평가위원만 접근할 수 있습니다.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8">
          {/* ✅ 모바일: 세로 배치, 데스크톱: 가로 배치 */}
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-3 sm:py-4 space-y-3 sm:space-y-0">

            {/* 제목 영역 */}
            <div className="flex items-center space-x-2 sm:space-x-4 min-w-0 flex-1">
              {/* ✅ 뒤로가기 버튼 (아이콘만) */}
              <button
                onClick={() => navigate(-1)}
                className="flex items-center text-gray-600 hover:text-gray-900 p-1"
                title="뒤로가기"
              >
                <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>

              {/* ✅ 홈 버튼 (대시보드로 직접 이동) */}
              <button
                onClick={() => navigate('/dashboard')}
                className="flex items-center text-blue-600 hover:text-blue-800 px-2 py-1 rounded-md border border-blue-200 hover:bg-blue-50"
                title="대시보드로 이동"
              >
                <Home className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                <span className="text-xs sm:text-sm font-medium">홈</span>
              </button>
              <Star className="h-5 w-5 sm:h-6 sm:w-6 text-purple-600" />
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">등급평가</h1>
            </div>

            {/* 세션 선택 */}
            <div className="flex items-center justify-center sm:justify-end space-x-3">
              <span className="text-sm text-gray-600">평가 세션:</span>
              <select
                value={selectedSession}
                onChange={(e) => {
                  changeSession(e.target.value);
                }}
                className="border border-gray-300 rounded-md px-2 py-1 text-sm w-48 sm:w-48"
              >
                <option value="">세션 선택</option>
                {sessions.map(session => (
                  <option key={session.id} value={session.id}>
                    {session.name} ({session.year})
                    {session.is_finalized ? ' [확정]' : session.is_open ? ' [열림]' : ' [마감]'}
                  </option>
                ))}
              </select>

            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-8">
        
        {/* ✅ 수정: 평가 시스템 통합 안내 카드 */}
        <div className={`${isSecondPhaseSession ? 'bg-purple-50 border-purple-200' : 'bg-blue-50 border-blue-200'} border rounded-lg p-4 mb-6`}>
          <div className="flex items-start space-x-3">
            <EyeOff className={`h-5 w-5 ${isSecondPhaseSession ? 'text-purple-600' : 'text-blue-600'} mt-0.5`} />
            <div>
              <h3 className={`text-sm font-medium ${isSecondPhaseSession ? 'text-purple-900' : 'text-blue-900'}`}>
                {isSecondPhaseSession ? '2차 등급평가 시스템' : '1차 등급평가 시스템'}
              </h3>
              <div className={`text-sm ${isSecondPhaseSession ? 'text-purple-700' : 'text-blue-700'} mt-1 space-y-1`}>
                <p>공정한 평가를 위해 최소 인원 평가 완료 전까지는 다른 평가자의 점수가 표시되지 않습니다.</p>
                <p className="font-medium">
                  {isSecondPhaseSession ?
                    '• 1차 통과(70점 이상) 프로젝트만 평가 대상' :
                    '• 소속 부서 프로젝트는 평가 제외'
                  }
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 세션 정보 카드 */}
        {currentSession && (
          <div className="bg-white rounded-lg shadow p-4 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-medium text-gray-900">{currentSession.name}</h3>
                <p className="text-sm text-gray-600">{currentSession.year}년 평가</p>
              </div>
              <div className="flex items-center space-x-4">
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                  currentSession.is_finalized 
                    ? 'bg-gray-100 text-gray-800' 
                    : currentSession.is_open 
                      ? 'bg-green-100 text-green-800' 
                      : 'bg-red-100 text-red-800'
                }`}>
                  {currentSession.is_finalized ? '확정' : currentSession.is_open ? '평가 진행 중' : '평가 마감'}
                </span>
              </div>
            </div>
          </div>
        )}

        {selectedSession ? (
          <>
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
                        changeStatus(k as any);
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
                      changeCategory(e.target.value as any);
                    }}
                    className="border border-gray-300 rounded-md px-2 py-1 text-sm w-32 sm:w-36"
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
                      changeSearch(e.target.value);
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
                    평가 대상 프로젝트
                  </h3>
                  <p className="mt-1 max-w-2xl text-sm text-gray-500 hidden sm:block">
                    프로젝트를 클릭하여 평가를 진행하세요.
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
                  <ul className="divide-y divide-gray-200">
                    {rows.map((p) => {
                      const categoryName = p.project_categories?.name ?? '미분류';
                      const categoryColor = p.project_categories?.color ?? '#6B7280';

                      const projectContent = (
                        <div className="flex items-center justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center space-x-2 min-w-0 flex-1">
                                <h4 className={`text-sm sm:text-base font-medium truncate ${p.isSameDepartment ? 'text-gray-600' : 'text-blue-600'}`}>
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

                              <div className="flex items-center space-x-2">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(p.status)}`}>
                                  <span className="ml-1">{getStatusText(p.status)}</span>
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center text-xs text-gray-500 mb-2">
                              <Calendar className="h-3 w-3 mr-1" />
                              <span>{formatDate(p.start_date)}</span>
                              {p.end_date && <span> ~ {formatDate(p.end_date)}</span>}
                              <span className="mx-2">•</span>
                              <User className="h-3 w-3 mr-1" />
                              <span>{p.users?.name || '-'} ({p.users?.center} {p.users?.department})</span>
                            </div>

                            <div className="space-y-2">
                              {/* 내 평가 상태 */}
                              {p.my_score ? (
                                <div className="flex items-center space-x-2">
                                  <CheckCircle className="h-3 w-3 text-green-600" />
                                  <span className="text-xs text-green-600">
                                    내 평가: {p.my_score.score_total}점
                                    {p.my_score.status === 'submitted' 
                                      ? ' (제출완료)' 
                                      : ' (임시저장)'
                                    }
                                  </span>
                                </div>
                              ) : !p.isSameDepartment && (
                                <div className="flex items-center space-x-2">
                                  <XCircle className="h-3 w-3 text-gray-400" />
                                  <span className="text-xs text-gray-400">미평가</span>
                                </div>
                              )}

                              {/* 같은 부서 제한 안내 */}
                              {p.isSameDepartment && (
                                <div className="flex items-center space-x-2">
                                  <AlertCircle className="h-3 w-3 text-red-600" />
                                  <span className="text-xs text-red-600">1차 평가 - 소속 실장은 평가할 수 없습니다</span>
                                </div>
                              )}
                              
                              {/* ✅ 수정: 블라인드 평가 - 결과 공개 조건부 표시 */}
                              {p.result ? (
                                p.result.is_results_public ? (
                                  // 결과 공개됨 - 평균 점수와 등급 표시
                                  <div className="flex items-center space-x-2">
                                    <Users className="h-3 w-3 text-gray-400" />
                                    <span className="text-xs text-gray-500">
                                      평균 {(p.result.avg_score ?? 0).toFixed(1)}점 ({p.result.reviewer_count}명)
                                    </span>
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getGradeColor(p.result.final_grade)}`}>
                                      {getGradeText(p.result.final_grade)}
                                    </span>
                                  </div>
                                ) : (
                                  // ✅ 수정: 진행 상황을 명확하게 표시
                                  <div className="flex items-center space-x-2">
                                    <EyeOff className="h-3 w-3 text-blue-600" />
                                    <span className="text-xs text-blue-600">
                                      평가 진행중 ({p.result.submitted_count || p.result.reviewer_count || 0}/{p.result.min_reviewers}명)
                                    </span>
                                    <span className="text-xs text-gray-500">
                                      최소 {p.result.min_reviewers}명 완료시 공개
                                    </span>
                                  </div>
                                )
                              ) : (
                                <div className="flex items-center space-x-2">
                                  <Clock className="h-3 w-3 text-gray-400" />
                                  <span className="text-xs text-gray-400">평가 대기중</span>
                                </div>
                              )}
                            </div>

                            <div className="mt-2 w-full bg-gray-200 rounded-full h-1.5">
                              <div
                                className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                                style={{ width: `${p.progress}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );

                      return (
                        <li key={p.id} className={`transition-colors ${p.isSameDepartment ? 'bg-red-50' : 'hover:bg-gray-50'}`}>
                          {p.isSameDepartment ? (
                            <div className="block px-3 py-4 sm:px-6 cursor-not-allowed opacity-75">
                              {projectContent}
                            </div>
                          ) : (
                            <Link 
                              to={`/grade-evaluation/${p.id}`}
                              className="block px-3 py-4 sm:px-6"
                            >
                              {projectContent}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>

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
          </>
        ) : (
          <div className="text-center py-16">
            <Star className="h-16 w-16 text-purple-400 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">평가 세션을 선택해주세요</h2>
            <p className="text-gray-600">상단에서 평가하려는 세션을 선택하면 프로젝트 목록이 표시됩니다.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default GradeEvaluation_v2;
