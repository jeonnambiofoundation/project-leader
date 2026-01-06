import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
  Home,
} from 'lucide-react';

type ProjectStatus = 'pending' | 'approved' | 'completed' | 'rejected';

interface SquareProject {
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
  project_evaluations?: { score: number; created_at: string }[] | null; // 최신 1건만
}

interface CategoryOption {
  id: string;
  name: string;
  color: string;
}

const ITEMS_PER_PAGE = 10; // ✅ 무조건 10개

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

const Square: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);

  // 서버 데이터 + 카운트
  const [rows, setRows] = useState<SquareProject[]>([]);
  const [totalCount, setTotalCount] = useState(0);

  // ✅ URL에서 안전하게 초기값 읽기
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

  // 카테고리 목록(id 사용)
  const [allCategories, setAllCategories] = useState<CategoryOption[]>([]);

  // 검색 디바운스용
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // ✅ 안전한 URL 업데이트 함수
  const updateURL = (updates: Partial<{
    page: number;
    status: string;
    category: string;
    search: string;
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
      console.error('URL 업데이트 오류:', error);
    }
  };

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(h);
  }, [search]);

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    // 필터/검색/페이지 변경 시 서버에서 바로 조회
    fetchProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, categoryFilter, page, debouncedSearch]);

  // 카테고리(id, name, color)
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

  // 서버에서 상태/카테고리/검색을 모두 적용한 카운트 + 목록
  const fetchProjects = async () => {
    setLoading(true);
    try {
      const from = (page - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      // ----- COUNT 쿼리 -----
      // head:true + count:'exact' 로 실제 데이터는 받지 않고 개수만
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
        // 제목/설명만 서버 검색 (안정적)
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
          project_evaluations ( score, created_at )
        `)
        .order('created_at', { ascending: false })
        // 최신 평가 1건만
        .order('created_at', { referencedTable: 'project_evaluations', ascending: false })
        .limit(1, { referencedTable: 'project_evaluations' })
        .range(from, to);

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

      setRows((data as any[]) ?? []);
    } catch (e) {
      console.error('Error loading square projects:', e);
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

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8">
          <div className="flex justify-between items-center py-3 sm:py-4">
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
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">광장</h1>
              <span className="hidden sm:inline text-sm text-gray-500">
                전 직원이 등록한 프로젝트를 열람할 수 있습니다 (읽기 전용).
              </span>
            </div>
          </div>
        </div>
      </header>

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
                  onClick={() => changeStatus(k as any)}
                  className={`px-3 py-1 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                    statusFilter === k
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 카테고리 선택 (id 기준) */}
            <div className="flex items-center gap-2 sm:ml-auto">
              <Filter className="h-4 w-4 text-gray-400" />
              <select
                value={categoryFilter}
                onChange={(e) => changeCategory(e.target.value)}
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
                onChange={(e) => changeSearch(e.target.value)}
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
                전체 프로젝트
              </h3>
              <p className="mt-1 max-w-2xl text-sm text-gray-500 hidden sm:block">
                검색/필터를 사용해 원하는 프로젝트를 찾아보세요.
              </p>
            </div>
            <div className="text-xs sm:text-sm text-gray-500">
              페이지 {page} / {Math.max(1, totalPages)}
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-3"></div>
              <p className="text-sm text-gray-600">프로젝트를 불러오는 중...</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-12 px-6">
              <FolderOpen className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">표시할 프로젝트가 없습니다</h3>
              <p className="mt-1 text-sm text-gray-500">필터나 검색어를 조정해보세요.</p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-gray-200">
                {rows.map((p) => {
                  const categoryName = p.project_categories?.name ?? '미분류';
                  const categoryColor = p.project_categories?.color ?? '#6B7280';
                  const latestScore = p.project_evaluations?.[0]?.score ?? null;

                  return (
                    <li key={p.id} className="px-3 py-4 sm:px-6 hover:bg-gray-50 transition-colors">
                      <Link to={`/project/${p.id}`} className="block">
                        <div className="flex items-center justify-between">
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
                                <span className="truncate">
                                  진행률 {p.progress}%{latestScore != null ? ` · 관리자평가 ${latestScore}점` : ''}
                                </span>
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
                        </div>
                      </Link>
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
      </div>
    </div>
  );
};

export default Square;
