import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
// ✅ 새로 추가: 실적 평가 관리자 import
import PerformanceEvaluationManager from '../lib/PerformanceEvaluationManager';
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
  AlertCircle,
  TrendingUp,
  Building,
  Briefcase,
  Target,
  Trophy,
  Shield
} from 'lucide-react';

// ✅ 새로 추가: 실적 평가용 인터페이스
interface PerformanceProject {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string | null;
  progress: number;
  status: 'pending' | 'approved' | 'completed' | 'rejected';
  created_at: string;
  category_id: string | null;
  project_categories?: { name?: string; color?: string } | null;
  users?: { 
    name?: string; 
    department?: string; 
    center?: string;
    level?: number;
  } | null;
  
  // ✅ 실적 평가 관련 정보
  my_score?: {
    score_total: number;
    status: 'draft' | 'submitted';
    updated_at: string;
  } | null;
  
  // ✅ 평가 대상자와 평가자의 소속 정보
  canEvaluate?: boolean;
  evaluationPhase?: 1 | 2; // 1차 또는 2차 평가
  targetUserInfo?: {
    name: string;
    department: string;
    center: string;
    level: number;
  } | null;
}

interface CategoryOption {
  id: string;
  name: string;
  color: string;
}

// ✅ 새로 추가: 실적 평가 세션 인터페이스
interface PerformanceSession {
  id: string;
  name: string;
  year: number;
  is_open: boolean;
  is_finalized: boolean;
  session_type: string;
  created_at: string;
  updated_at: string;
}

const ITEMS_PER_PAGE = 10;

const PerformanceEvaluation: React.FC = () => {
  const navigate = useNavigate();
  const { sessionId } = useParams<{ sessionId: string }>();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [canEvaluate, setCanEvaluate] = useState(false);

  // 서버 데이터 + 카운트
  const [rows, setRows] = useState<PerformanceProject[]>([]);
  const [totalCount, setTotalCount] = useState(0);

  // 세션 관련
  const [sessions, setSessions] = useState<PerformanceSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<string>('');

  // 필터/검색/페이지
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'completed' | 'rejected'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | string>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // 카테고리 목록
  const [allCategories, setAllCategories] = useState<CategoryOption[]>([]);

  // 검색 디바운스용
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // ✅ 새로 추가: 평가 단계 상태
  const [currentPhase, setCurrentPhase] = useState<1 | 2>(1);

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
  }, [statusFilter, categoryFilter, page, debouncedSearch, selectedSession, currentPhase]);

  // ✅ 페이지 초기화
  const initializePage = async () => {
    if (!user?.id) return;
    
    setLoading(true);
    try {
      // 1. 평가 권한 확인
      await checkEvaluationPermission();
      
      // 2. 카테고리 목록 로드
      await fetchCategories();
      
      // 3. 실적 평가 세션 목록 로드
      await loadPerformanceSessions();
      
    } catch (error) {
      console.error('Error initializing page:', error);
      alert('페이지를 불러오는 중 오류가 발생했습니다.');
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  // ✅ 평가 권한 확인
  const checkEvaluationPermission = async () => {
    if (!user?.id) return;

    const { data, error } = await supabase
      .from('users')
      .select('role, level, department, center')
      .eq('id', user.id)
      .single();

    if (error) {
      console.error('Error checking evaluation permission:', error);
      return;
    }

    // 실적 평가 권한: level 3(실장센터장), 4(본부장), 5(원장)
    const hasPermission = data?.level && data.level >= 3;
    setCanEvaluate(hasPermission);

    if (!hasPermission) {
      alert('실적 평가는 실장센터장 이상만 접근할 수 있습니다.');
      navigate('/dashboard');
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

  // ✅ 실적 평가 세션 목록 로드
  const loadPerformanceSessions = async () => {
    try {
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('id, name, year, is_open, is_finalized, session_type, created_at, updated_at')
        .eq('session_type', 'performance') // 실적평가 세션만
        .order('year', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Performance evaluation sessions not found:', error);
        setSessions([]);
        return;
      }

      setSessions(data || []);
      
      // 열려있는 세션이 있으면 자동 선택
      const openSession = data?.find(s => s.is_open && !s.is_finalized);
      if (openSession) {
        setSelectedSession(openSession.id);
      } else {
        // 열린 세션이 없으면 첫 번째 세션 선택
        if (data && data.length > 0) {
          setSelectedSession(data[0].id);
        }
      }
    } catch (error) {
      console.warn('Error loading performance sessions:', error);
      setSessions([]);
    }
  };

  // ✅ 평가 대상자 조회 (소속 제한 적용)
  const fetchProjects = async () => {
    if (!selectedSession) {
      setRows([]);
      setTotalCount(0);
      return;
    }

    setLoading(true);
    try {
      // PerformanceEvaluationManager 사용하여 평가 대상자 조회
      const result = await PerformanceEvaluationManager.getEvaluationTargets(
        user?.id || '', 
        currentPhase
      );

      if (result.success) {
        // 평가 대상자를 projects 형태로 변환
        const projectsData = await Promise.all(
          result.targets.map(async (target) => {
            // 해당 사용자의 프로젝트 정보 조회
            const { data: projects, error } = await supabase
              .from('projects')
              .select(`
                id, title, description, start_date, end_date, progress, status, created_at, category_id,
                project_categories ( name, color )
              `)
              .eq('pl_id', target.id)
              .eq('status', 'completed'); // 완료된 프로젝트만

            if (error || !projects || projects.length === 0) {
              // 프로젝트가 없어도 사용자 정보는 표시 (더미 프로젝트)
              return {
                id: `dummy-${target.id}`,
                title: `${target.name}의 실적 평가`,
                description: `${target.department} ${target.center} 소속`,
                start_date: new Date().toISOString(),
                end_date: null,
                progress: 100,
                status: 'completed' as const,
                created_at: new Date().toISOString(),
                category_id: null,
                project_categories: null,
                users: {
                  name: target.name,
                  department: target.department,
                  center: target.center,
                  level: target.level
                },
                canEvaluate: true,
                evaluationPhase: currentPhase,
                targetUserInfo: {
                  name: target.name,
                  department: target.department,
                  center: target.center,
                  level: target.level
                },
                my_score: target.currentScore ? {
                  score_total: target.currentScore,
                  status: 'submitted' as const,
                  updated_at: new Date().toISOString()
                } : null
              };
            }

            // 첫 번째 프로젝트를 대표로 사용
            const project = projects[0];
            return {
              ...project,
              users: {
                name: target.name,
                department: target.department,
                center: target.center,
                level: target.level
              },
              canEvaluate: true,
              evaluationPhase: currentPhase,
              targetUserInfo: {
                name: target.name,
                department: target.department,
                center: target.center,
                level: target.level
              },
              my_score: target.currentScore ? {
                score_total: target.currentScore,
                status: 'submitted' as const,
                updated_at: new Date().toISOString()
              } : null
            };
          })
        );

        // 필터링 적용
        let filteredProjects = projectsData;

        if (statusFilter !== 'all') {
          filteredProjects = filteredProjects.filter(p => p.status === statusFilter);
        }

        if (categoryFilter !== 'all') {
          filteredProjects = filteredProjects.filter(p => p.category_id === categoryFilter);
        }

        if (debouncedSearch) {
          const searchLower = debouncedSearch.toLowerCase();
          filteredProjects = filteredProjects.filter(p => 
            p.title.toLowerCase().includes(searchLower) ||
            p.description.toLowerCase().includes(searchLower) ||
            (p.users?.name && p.users.name.toLowerCase().includes(searchLower))
          );
        }

        // 페이지네이션 적용
        const from = (page - 1) * ITEMS_PER_PAGE;
        const to = from + ITEMS_PER_PAGE;
        const paginatedProjects = filteredProjects.slice(from, to);

        setRows(paginatedProjects);
        setTotalCount(filteredProjects.length);
      } else {
        setRows([]);
        setTotalCount(0);
      }

    } catch (e) {
      console.error('Error loading performance evaluation projects:', e);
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

  // ✅ 레벨별 역할 표시 함수
  const getRoleText = (level?: number) => {
    switch (level) {
      case 1: return '직원';
      case 2: return '등급심사위원';
      case 3: return '실장센터장';
      case 4: return '본부장';
      case 5: return '원장';
      default: return '알 수 없음';
    }
  };

  // ✅ 평가 단계별 아이콘 색상
  const getPhaseColor = (phase: 1 | 2) => {
    return phase === 1 ? 'text-blue-600' : 'text-purple-600';
  };

  // 페이지 이동 핸들러
  const goPrev = () => setPage((p) => Math.max(1, p - 1));
  const goNext = () => setPage((p) => Math.min(totalPages, p + 1));

  const currentSession = sessions.find(s => s.id === selectedSession);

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

  if (!canEvaluate) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <XCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">접근 권한이 없습니다</h2>
          <p className="text-gray-600">실적 평가는 실장센터장 이상만 접근할 수 있습니다.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8">
          <div className="flex justify-between items-center py-3 sm:py-4">
            <div className="flex items-center space-x-2 sm:space-x-4 min-w-0 flex-1">
              <Link
                to="/performance-evaluation-list"
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5 mr-1" />
                <span className="text-xs sm:text-sm">성과평가 목록</span>
              </Link>
              <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-green-600" />
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">실적평가</h1>
              <span className="hidden sm:inline text-sm text-gray-500">
                직원과 실장센터장의 실적을 평가해주세요.
              </span>
              {/* ✅ 평가 권한 표시 */}
              <div className="flex items-center space-x-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded">
                <Shield className="h-3 w-3" />
                <span>실적 평가 권한</span>
              </div>
            </div>
            
            {/* ✅ 현재 세션 정보 표시 */}
            <div className="flex items-center space-x-3">
              <span className="text-sm text-gray-600">평가 세션:</span>
              {sessions.length > 0 && (
                <div className="flex items-center space-x-2">
                  <span className="text-sm font-medium text-gray-900">
                    {sessions[0].name} ({sessions[0].year})
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                    평가 진행중
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-8">
        
        {/* ✅ 실적 평가 안내 카드 */}
        <div className="bg-gradient-to-r from-green-50 to-blue-50 border border-green-200 rounded-lg p-4 mb-6">
          <div className="flex items-start space-x-3">
            <Trophy className="h-5 w-5 text-green-600 mt-0.5" />
            <div>
              <h3 className="text-sm font-medium text-green-900">실적 평가 시스템 안내</h3>
              <p className="text-sm text-green-700 mt-1">
                • 1차 평가: 실장센터장이 소속 직원 평가 (100% 비중)<br/>
                • 2차 가감점: 본부장이 같은 센터 직원에게 가감점 부여<br/>
                • 실장센터장 평가: 본부장이 1차 평가, 원장이 2차 가감점 부여
              </p>
            </div>
          </div>
        </div>

        {/* ✅ 평가 단계 선택 */}
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-medium text-gray-900">평가 단계 선택</h3>
              <p className="text-sm text-gray-600">1차 실적 평가 또는 2차 가감점 평가를 선택하세요</p>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => {setCurrentPhase(1); setPage(1);}}
                className={`flex items-center px-4 py-2 rounded-md text-sm font-medium ${
                  currentPhase === 1 
                    ? 'bg-blue-100 text-blue-800 border-2 border-blue-300' 
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Target className={`h-4 w-4 mr-2 ${getPhaseColor(1)}`} />
                1차 실적 평가 (100%)
              </button>
              <button
                onClick={() => {setCurrentPhase(2); setPage(1);}}
                className={`flex items-center px-4 py-2 rounded-md text-sm font-medium ${
                  currentPhase === 2 
                    ? 'bg-purple-100 text-purple-800 border-2 border-purple-300' 
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <BarChart3 className={`h-4 w-4 mr-2 ${getPhaseColor(2)}`} />
                2차 가감점 평가 (±5점)
              </button>
            </div>
          </div>
        </div>

        {/* 세션 정보 카드 */}
        {currentSession && (
          <div className="bg-white rounded-lg shadow p-4 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-medium text-gray-900">{currentSession.name}</h3>
                <p className="text-sm text-gray-600">{currentSession.year}년 실적 평가</p>
              </div>
              <div className="flex items-center space-x-4">
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                  currentPhase === 1 ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                }`}>
                  {currentPhase === 1 ? '1차 실적 평가' : '2차 가감점 평가'}
                </span>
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
                        setStatusFilter(k as any);
                        setPage(1);
                      }}
                      className={`px-3 py-1 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                        statusFilter === k
                          ? 'bg-green-600 text-white'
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

                {/* 검색(제목/설명/이름) */}
                <div className="flex items-center w-full sm:w-80 border border-gray-300 rounded-md px-2 py-1">
                  <Search className="h-4 w-4 text-gray-400 mr-2" />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="제목 / 이름 검색"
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
                    평가 대상자 목록
                  </h3>
                  <p className="mt-1 max-w-2xl text-sm text-gray-500 hidden sm:block">
                    {currentPhase === 1 
                      ? '직원과 실장센터장의 실적을 평가하세요.' 
                      : '가감점을 부여하여 최종 점수를 조정하세요.'
                    }
                  </p>
                </div>
                <div className="text-xs sm:text-sm text-gray-500">
                  페이지 {page} / {Math.max(1, totalPages)}
                </div>
              </div>

              {loading ? (
                <div className="py-16 flex flex-col items-center justify-center">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600 mb-3"></div>
                  <p className="text-sm text-gray-600">평가 대상자를 불러오는 중...</p>
                </div>
              ) : rows.length === 0 ? (
                <div className="text-center py-12 px-6">
                  <FolderOpen className="mx-auto h-12 w-12 text-gray-400" />
                  <h3 className="mt-2 text-sm font-medium text-gray-900">평가할 대상자가 없습니다</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    {currentPhase === 1 
                      ? '소속 직원이나 실장센터장이 없습니다.'
                      : '가감점을 부여할 수 있는 대상자가 없습니다.'
                    }
                  </p>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-gray-200">
                    {rows.map((p) => {
                      const categoryName = p.project_categories?.name ?? '실적평가';
                      const categoryColor = p.project_categories?.color ?? '#10B981';

                      const projectContent = (
                        <div className="flex items-center justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center space-x-2 min-w-0 flex-1">
                                <h4 className="text-sm sm:text-base font-medium text-green-600 truncate">
                                  {p.title}
                                </h4>

                                <div
                                  className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap"
                                  style={getCategoryBadgeStyle(categoryColor)}
                                >
                                  <Tag className="h-3 w-3 mr-1" />
                                  {categoryName}
                                </div>

                                {/* ✅ 평가 단계 표시 */}
                                <div className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                                  currentPhase === 1 ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                                }`}>
                                  {currentPhase === 1 ? '1차' : '2차'}
                                </div>
                              </div>

                              <div className="flex items-center space-x-2">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(p.status)}`}>
                                  <span className="ml-1">{getStatusText(p.status)}</span>
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center text-xs text-gray-500 mb-2">
                              <User className="h-3 w-3 mr-1" />
                              <span>{p.users?.name || '-'}</span>
                              <span className="mx-2">•</span>
                              <Building className="h-3 w-3 mr-1" />
                              <span>{p.users?.center}</span>
                              <span className="mx-2">•</span>
                              <Briefcase className="h-3 w-3 mr-1" />
                              <span>{p.users?.department}</span>
                              <span className="mx-2">•</span>
                              <Shield className="h-3 w-3 mr-1" />
                              <span>{getRoleText(p.users?.level)}</span>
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
                              ) : (
                                <div className="flex items-center space-x-2">
                                  <XCircle className="h-3 w-3 text-gray-400" />
                                  <span className="text-xs text-gray-400">
                                    {currentPhase === 1 ? '미평가' : '가감점 미부여'}
                                  </span>
                                </div>
                              )}
                              
                              {/* ✅ 평가 권한 안내 */}
                              {p.canEvaluate && (
                                <div className="flex items-center space-x-2">
                                  <Target className="h-3 w-3 text-blue-600" />
                                  <span className="text-xs text-blue-600">
                                    {currentPhase === 1 ? '평가 가능' : '가감점 부여 가능'}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="mt-2 w-full bg-gray-200 rounded-full h-1.5">
                              <div
                                className="bg-green-600 h-1.5 rounded-full transition-all duration-300"
                                style={{ width: `${p.progress}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );

                      return (
                        <li key={p.id} className="hover:bg-green-50 transition-colors">
                          {p.canEvaluate ? (
                            <Link 
                              to={currentPhase === 1 
                                ? `/performance-evaluation/${p.targetUserInfo?.name || p.users?.name}/${p.id}` 
                                : `/adjustment-evaluation/${p.targetUserInfo?.name || p.users?.name}/${p.id}`
                              }
                              className="block px-3 py-4 sm:px-6"
                            >
                              {projectContent}
                            </Link>
                          ) : (
                            <div className="block px-3 py-4 sm:px-6 cursor-not-allowed opacity-75">
                              {projectContent}
                            </div>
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
            <TrendingUp className="h-16 w-16 text-green-400 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">실적 평가 세션을 선택해주세요</h2>
            <p className="text-gray-600">상단에서 평가하려는 세션을 선택하면 대상자 목록이 표시됩니다.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default PerformanceEvaluation;
