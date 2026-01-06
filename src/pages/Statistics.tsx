// src/pages/Statistics.tsx
import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Link, useNavigate } from 'react-router-dom'; // ✅ 새로 추가: useNavigate
import { 
  ArrowLeft, 
  Building, 
  TrendingUp, 
  Award, 
  Users,
  BarChart3,
  Calendar,
  X,
  Eye,
  Search,
  Filter,
  Building2,
  User,
  Download,
  Tag,
  Home // ✅ 새로 추가: Home 아이콘
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  ResponsiveContainer,
  Legend,
  Area,
  AreaChart,
  ComposedChart,
  RadialBarChart,
  RadialBar,
  TooltipProps
} from 'recharts';

/** =========================
 *  개인세부평가결과와 동일한 산식 상수
 *  ========================= */
const gradeValues = {
  S: 1.0,
  A: 0.8,
  B: 0.65,
  C: 0.5,
  D: 0.3,
} as const;

// 프로젝트 가산점 계수 (S가 100점이면 +0.1)
const BONUS_FACTOR = 0.1;

// 0~1 스케일 → 등급컷
const getGradeFromValue = (v: number): 'S'|'A'|'B'|'C'|'D'|'-' => {
  if (!v || v <= 0) return '-';
  if (v >= 0.90) return 'S';
  if (v >= 0.80) return 'A';
  if (v >= 0.65) return 'B';
  if (v >= 0.50) return 'C';
  return 'D';
};
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

/** =========================
 *  타입 정의
 *  ========================= */
interface DepartmentStats {
  department: string;
  center: string;
  total_projects: number;
  completed_projects: number;
  avg_score: number;
  success_rate: number;
  total_members: number;
}

interface TopPerformer {
  name: string;
  department: string;
  center: string;
  project_count: number;
  avg_score: number;
}

interface Project {
  id: string;
  title: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  target_score: number;
  actual_score: number;
  admin_evaluation?: number;
  progress: number;
  start_date: string;
  end_date: string;
  created_at: string;
  pl_id: string;
  users: {
    id?: string;
    center: string;
    department: string;
    name: string;
  };
  project_categories?: {
    name: string;
  };
  /** 추가: 해당 프로젝트에 참여 중인 멤버 수 (role='member'만) */
  member_count?: number;
}

interface UserDetail {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  center: string;
  created_at: string;
}

/** 🔧 기존 폼 유지: type에 'result' 추가만 */
interface ProjectFilter {
  type: 'center' | 'department' | 'user' | 'category' | 'result';
  value: string;
  year: string;
}

/** 수행결과(직원 중심) 행 */
interface EmployeeResultRow {
  user_id: string;
  name: string;
  center: string;
  department: string;
  pl_count: number;
  member_count: number;
  final_score: number;                 // 0~1 스케일
  grade: 'S'|'A'|'B'|'C'|'D'|'-';
}

/** =========================
 *  커스텀 Tooltip 컴포넌트들
 *  ========================= */
// 부서별 성과용 커스텀 Tooltip
const DepartmentTooltip: React.FC<any> = ({ active, payload }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-4 rounded-lg shadow-lg border border-gray-200">
        <p className="font-semibold text-gray-900 mb-2">{payload[0].payload.department}</p>
        <p className="text-sm text-blue-600">프로젝트 수: {payload[0].value}개</p>
        {payload[1] && (
          <p className="text-sm text-green-600">평균 점수: {payload[1].value}점</p>
        )}
      </div>
    );
  }
  return null;
};

// 월별 추세용 커스텀 Tooltip
const MonthlyTooltip: React.FC<any> = ({ active, payload }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-4 rounded-lg shadow-lg border border-gray-200">
        <p className="font-semibold text-gray-900 mb-2">{payload[0].payload.month}</p>
        <p className="text-sm text-green-600">생성된 프로젝트: {payload[0].value}개</p>
      </div>
    );
  }
  return null;
};

// 카테고리별 성과용 커스텀 Tooltip
const CategoryTooltip: React.FC<any> = ({ active, payload }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-4 rounded-lg shadow-lg border border-gray-200">
        <p className="font-semibold text-gray-900 mb-2">{payload[0].payload.category}</p>
        <p className="text-sm text-purple-600">평균 점수: {payload[0].value}점</p>
        <p className="text-sm text-gray-600">프로젝트 수: {payload[0].payload.count}개</p>
      </div>
    );
  }
  return null;
};

/** =========================
 *  컴포넌트 시작
 *  ========================= */
const Statistics: React.FC = () => {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate(); // ✅ 새로 추가: navigate 함수
  const [loading, setLoading] = useState(true);
  const [departmentStats, setDepartmentStats] = useState<DepartmentStats[]>([]);
  const [topPerformers, setTopPerformers] = useState<TopPerformer[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<UserDetail[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'projects' | 'performance' | 'search'>('overview');
  const [showUserModal, setShowUserModal] = useState(false);
  const [overallStats, setOverallStats] = useState({
    total_projects: 0,
    total_users: 0,
    avg_completion_rate: 0,
    avg_score: 0
  });

  // 프로젝트 조회 관련 상태 (폼은 그대로)
  const [searchFilter, setSearchFilter] = useState<ProjectFilter>({ type: 'center', value: '', year: '' });
  const [filteredProjects, setFilteredProjects] = useState<Project[]>([]);
  const [employeeResults, setEmployeeResults] = useState<EmployeeResultRow[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [availableOptions, setAvailableOptions] = useState({
    centers: [] as string[],
    departments: [] as string[],
    users: [] as { id?: string; name: string; center: string; department: string }[],
    years: [] as string[],
    categories: [] as string[] // 카테고리 옵션
  });

  // 그래프 색상 팔레트 (클로드 스타일 유지)
  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

  useEffect(() => {
    fetchAllStats();
    fetchFilterOptions();
  }, []);

  /** 대시보드 전체 데이터 로딩 */
  const fetchAllStats = async () => {
    try {
      await Promise.all([
        fetchProjects(),          // 프로젝트 + 멤버수 병합
        fetchUsers(),
        fetchDepartmentStats(),
        fetchTopPerformers(),
        fetchOverallStats()
      ]);
    } catch (error) {
      console.error('Error fetching statistics:', error);
    } finally {
      setLoading(false);
    }
  };

  /** 필터 셀렉트 옵션 로딩 */
  const fetchFilterOptions = async () => {
    try {
      const [usersResult, projectsResult, categoriesResult] = await Promise.all([
        supabase
          .from('users')
          .select('id, name, center, department')
          .order('center, department, name'),
        supabase
          .from('projects')
          .select('created_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('project_categories')
          .select('name')
          .order('name')
      ]);

      if (usersResult.data && projectsResult.data) {
        const centers = [...new Set(usersResult.data.map(u => u.center))].filter(Boolean);
        const departments = [...new Set(usersResult.data.map(u => u.department))].filter(Boolean);
        
        // 프로젝트 생성 연도 추출
        const years = [...new Set(
          projectsResult.data.map(p => new Date(p.created_at).getFullYear().toString())
        )].sort((a, b) => parseInt(b) - parseInt(a));
        
        // 카테고리 추출
        const categories = categoriesResult.data ? 
          categoriesResult.data.map(c => c.name).filter(Boolean) : [];
        
        setAvailableOptions({
          centers,
          departments,
          users: usersResult.data,
          years,
          categories
        });
      }
    } catch (error) {
      console.error('Error fetching filter options:', error);
    }
  };

  /** 사용자 목록 로딩 */
  const fetchUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching users:', error);
        setUsers([]);
      } else {
        setUsers(data || []);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
      setUsers([]);
    }
  };

  /** 
   * 프로젝트 목록 로딩 + 멤버수 병합
   */
  const fetchProjects = async () => {
    try {
      // 1) 프로젝트 기본정보
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select(`
          *,
          users:pl_id (
            id,
            name,
            center,
            department
          ),
          project_categories (
            name
          )
        `);

      if (projectError) {
        console.error('Error fetching projects:', projectError);
        setProjects([]);
        return;
      }

      // 2) 멤버 수 집계 (role = 'member')
      const { data: memberRows, error: memberError } = await supabase
        .from('project_members')
        .select('project_id, role')
        .eq('role', 'member');

      if (memberError) {
        console.error('Error fetching project_members:', memberError);
      }

      // 프로젝트별 member 카운트 맵
      const memberCountMap = new Map<string, number>();
      (memberRows || []).forEach((row: any) => {
        const key = row.project_id as string;
        memberCountMap.set(key, (memberCountMap.get(key) || 0) + 1);
      });

      // 3) 프로젝트 객체에 member_count 병합
      const merged: Project[] = (projectData || []).map((p: any) => ({
        ...p,
        member_count: memberCountMap.get(p.id) || 0
      }));

      setProjects(merged);
    } catch (error) {
      console.error('Error fetching projects:', error);
      setProjects([]);
    }
  };

  /** 부서별 통계 */
  const fetchDepartmentStats = async () => {
    try {
      const { data: projects } = await supabase
        .from('projects')
        .select(`
          status,
          actual_score,
          admin_evaluation,
          users:pl_id (
            department,
            center
          )
        `);

      const { data: users } = await supabase
        .from('users')
        .select('department, center');

      if (projects && users) {
        const deptMap = new Map<string, DepartmentStats>();

        users.forEach((userItem: any) => {
          const key = `${userItem.center}-${userItem.department}`;
          if (!deptMap.has(key)) {
            deptMap.set(key, {
              department: userItem.department,
              center: userItem.center,
              total_projects: 0,
              completed_projects: 0,
              avg_score: 0,
              success_rate: 0,
              total_members: 0
            });
          }
          deptMap.get(key)!.total_members++;
        });

        projects.forEach((project: any) => {
          if (project.users) {
            const key = `${project.users.center}-${project.users.department}`;
            const stats = deptMap.get(key);
            if (stats) {
              stats.total_projects++;
              if (project.status === 'completed') {
                stats.completed_projects++;
                const finalScore = project.admin_evaluation > 0 ? project.admin_evaluation : project.actual_score;
                stats.avg_score += finalScore || 0;
              }
            }
          }
        });

        const result = Array.from(deptMap.values()).map(stats => ({
          ...stats,
          avg_score: stats.completed_projects > 0 
            ? stats.avg_score / stats.completed_projects 
            : 0,
          success_rate: stats.total_projects > 0 
            ? (stats.completed_projects / stats.total_projects) * 100 
            : 0
        }));

        setDepartmentStats(result);
      }
    } catch (error) {
      console.error('Error fetching department stats:', error);
      setDepartmentStats([]);
    }
  };

  /** 우수 성과자 */
  const fetchTopPerformers = async () => {
    try {
      const { data } = await supabase
        .from('projects')
        .select(`
          actual_score,
          admin_evaluation,
          status,
          users:pl_id (
            name,
            department,
            center
          )
        `)
        .eq('status', 'completed')
        .gt('actual_score', 0);

      if (data) {
        const performerMap = new Map<string, { total_score: number; count: number; user: any }>();

        data.forEach((project: any) => {
          if (project.users) {
            const userId = project.users.name;
            const finalScore = project.admin_evaluation > 0 ? project.admin_evaluation : project.actual_score;
            if (!performerMap.has(userId)) {
              performerMap.set(userId, { 
                total_score: 0, 
                count: 0, 
                user: project.users 
              });
            }
            const stats = performerMap.get(userId)!;
            stats.total_score += finalScore;
            stats.count++;
          }
        });

        const result = Array.from(performerMap.entries())
          .map(([, stats]) => ({
            name: stats.user.name,
            department: stats.user.department,
            center: stats.user.center,
            project_count: stats.count,
            avg_score: stats.total_score / stats.count
          }))
          .sort((a, b) => b.avg_score - a.avg_score)
          .slice(0, 10);

        setTopPerformers(result);
      }
    } catch (error) {
      console.error('Error fetching top performers:', error);
      setTopPerformers([]);
    }
  };

  /** 대시보드 요약 */
  const fetchOverallStats = async () => {
    try {
      const [projectsResult, usersResult] = await Promise.all([
        supabase.from('projects').select('status, actual_score, admin_evaluation'),
        supabase.from('users').select('id')
      ]);

      const projects = projectsResult.data || [];
      const users = usersResult.data || [];

      const completed = projects.filter((p: any) => p.status === 'completed' && p.actual_score > 0);
      
      const avgScore = completed.length > 0 
        ? completed.reduce((sum: number, p: any) => {
            const finalScore = p.admin_evaluation > 0 ? p.admin_evaluation : p.actual_score;
            return sum + finalScore;
          }, 0) / completed.length 
        : 0;

      setOverallStats({
        total_projects: projects.length,
        total_users: users.length,
        avg_completion_rate: projects.length > 0 ? (completed.length / projects.length) * 100 : 0,
        avg_score: avgScore
      });
    } catch (error) {
      console.error('Error fetching overall stats:', error);
      setOverallStats({
        total_projects: 0,
        total_users: 0,
        avg_completion_rate: 0,
        avg_score: 0
      });
    }
  };

  /** ========== 공통 유틸 ========== */
  const getStatusStyle = (status: string) => {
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
  const getFinalScore = (project: Project) => {
    if (project.admin_evaluation && project.admin_evaluation > 0) return project.admin_evaluation;
    return project.actual_score;
  };

  /** ---------- 분석용 데이터들 ---------- */
  const getProjectAnalysis = () => {
    const departmentData = projects.reduce((acc, project) => {
      const dept = project.users?.center || '미분류';
      acc[dept] = (acc[dept] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const departmentChart = Object.entries(departmentData).map(([name, count]) => ({
      name: name.replace('본부', ''),
      count
    }));

    const categoryData = projects.reduce((acc, project) => {
      const category = project.project_categories?.name || '미분류';
      acc[category] = (acc[category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const categoryChart = Object.entries(categoryData).map(([name, count]) => ({
      name,
      count
    }));

    const monthlyData = projects.reduce((acc, project) => {
      const month = new Date(project.created_at).toLocaleDateString('ko-KR', { 
        year: 'numeric', 
        month: 'short' 
      });
      acc[month] = (acc[month] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const monthlyChart = Object.entries(monthlyData)
      .sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
      .map(([month, count]) => ({ month, count }));

    return { departmentChart, categoryChart, monthlyChart };
  };

  const getPerformanceAnalysis = () => {
    const completedProjects = projects.filter(p => p.status === 'completed' && p.actual_score > 0);
    const deptPerformance = completedProjects.reduce((acc, project) => {
      const dept = project.users?.center || '미분류';
      const finalScore = getFinalScore(project);
      if (!acc[dept]) acc[dept] = { total: 0, count: 0, projects: [] as Project[] };
      acc[dept].total += finalScore;
      acc[dept].count += 1;
      acc[dept].projects.push(project);
      return acc;
    }, {} as Record<string, { total: number; count: number; projects: Project[] }>);

    const deptAvgChart = Object.entries(deptPerformance).map(([dept, data]) => ({
      department: dept.replace('본부', ''),
      average: Math.round(data.total / data.count),
      count: data.count
    }));

    const categoryPerformance = completedProjects.reduce((acc, project) => {
      const category = project.project_categories?.name || '미분류';
      const finalScore = getFinalScore(project);
      if (!acc[category]) acc[category] = { total: 0, count: 0 };
      acc[category].total += finalScore;
      acc[category].count += 1;
      return acc;
    }, {} as Record<string, { total: number; count: number }>);

    const categoryAvgChart = Object.entries(categoryPerformance).map(([category, data]) => ({
      category,
      average: Math.round(data.total / data.count),
      count: data.count
    }));

    const gradeData = [
      { grade: '우수 (90-100)', count: completedProjects.filter(p => getFinalScore(p) >= 90).length, color: COLORS[1] },
      { grade: '양호 (80-89)', count: completedProjects.filter(p => getFinalScore(p) >= 80 && getFinalScore(p) < 90).length, color: COLORS[0] },
      { grade: '보통 (70-79)', count: completedProjects.filter(p => getFinalScore(p) >= 70 && getFinalScore(p) < 80).length, color: COLORS[2] },
      { grade: '미흡 (<70)', count: completedProjects.filter(p => getFinalScore(p) < 70).length, color: COLORS[3] }
    ];

    return { deptAvgChart, categoryAvgChart, gradeData };
  };

  const { departmentChart, categoryChart, monthlyChart } = getProjectAnalysis();
  const { deptAvgChart, categoryAvgChart, gradeData } = getPerformanceAnalysis();

  /** ========== 엑셀 다운로드(프로젝트) ========== */
  const handleExcelDownload = () => {
    if (searchFilter.type === 'result') {
      handleExcelDownloadEmployees();
      return;
    }

    if (filteredProjects.length === 0) {
      alert('다운로드할 데이터가 없습니다.');
      return;
    }

    const excelData = filteredProjects.map(project => ({
      '프로젝트명': project.title,
      '담당자': project.users?.name || '-',
      '참여인원': project.member_count ?? 0,
      '본부': project.users?.center || '-',
      '실/센터': project.users?.department || '-',
      '카테고리': project.project_categories?.name || '미분류',
      '상태': getStatusText(project.status),
      '목표점수': project.target_score || '-',
      '실제점수': project.actual_score || '-',
      '최종점수': getFinalScore(project) || '-',
      '진행률': `${project.progress || 0}%`,
      '시작일': new Date(project.start_date).toLocaleDateString('ko-KR'),
      '종료일': new Date(project.end_date).toLocaleDateString('ko-KR'),
      '생성일': new Date(project.created_at).toLocaleDateString('ko-KR'),
      '생성연도': new Date(project.created_at).getFullYear()
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelData);
    XLSX.utils.book_append_sheet(wb, ws, '프로젝트 조회 결과');
    
    const today = new Date().toISOString().split('T')[0];
    const filterType = searchFilter.type === 'center' ? '본부' : 
                      searchFilter.type === 'department' ? '실센터' : 
                      searchFilter.type === 'category' ? '카테고리' : '담당자';
    const yearSuffix = searchFilter.year ? `_${searchFilter.year}년` : '';
    const fileName = `프로젝트_조회_${filterType}_${searchFilter.value}${yearSuffix}_${today}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  /** ========== 엑셀 다운로드(수행결과-직원) ========== */
  const handleExcelDownloadEmployees = () => {
    if (employeeResults.length === 0) {
      alert('다운로드할 데이터가 없습니다.');
      return;
    }
    const excelData = employeeResults.map(r => ({
      '직원명': r.name,
      '본부': r.center,
      '실/센터': r.department,
      'PL수': r.pl_count,
      '멤버수': r.member_count,
      '최종점수(0~1)': r.final_score,
      '등급': r.grade
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelData);
    XLSX.utils.book_append_sheet(wb, ws, '수행결과(직원)');
    const today = new Date().toISOString().split('T')[0];
    const fileName = `수행결과_직원_${searchFilter.value || '전체'}_${today}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  /** ========== 검색 실행 (수행결과 추가) ========== */
  const handleProjectSearch = async () => {
    setSearchLoading(true);
    try {
      // 🔸 수행결과(본부) 모드
      if (searchFilter.type === 'result') {
        if (!searchFilter.value.trim()) {
          setEmployeeResults([]);
          return;
        }
        await fetchEmployeeResults(searchFilter.value);
        setFilteredProjects([]);
        return;
      }

      // 🔸 기존 프로젝트 조회
      if (!searchFilter.value.trim() && !searchFilter.year.trim()) {
        setFilteredProjects([]);
        return;
      }

      let filtered: Project[] = projects;

      // 연도 필터
      if (searchFilter.year) {
        filtered = filtered.filter(p => {
          const projectYear = new Date(p.created_at).getFullYear().toString();
          return projectYear === searchFilter.year;
        });
      }

      // 기준 필터
      if (searchFilter.value.trim()) {
        switch (searchFilter.type) {
          case 'center':
            filtered = filtered.filter(p => 
              p.users?.center?.toLowerCase().includes(searchFilter.value.toLowerCase())
            );
            break;
          case 'department':
            filtered = filtered.filter(p => 
              p.users?.department?.toLowerCase().includes(searchFilter.value.toLowerCase())
            );
            break;
          case 'user':
            filtered = filtered.filter(p => 
              p.users?.name?.toLowerCase().includes(searchFilter.value.toLowerCase())
            );
            break;
          case 'category':
            filtered = filtered.filter(p => 
              p.project_categories?.name?.toLowerCase().includes(searchFilter.value.toLowerCase())
            );
            break;
        }
      }

      filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setFilteredProjects(filtered);
      setEmployeeResults([]);
    } catch (error) {
      console.error('Error filtering projects:', error);
    } finally {
      setSearchLoading(false);
    }
  };

  /** ========== 수행결과 산출 로직(본부 단위) ==========
   * 개인세부평가결과와 동일 산식
   * - 상태: pending/approved/completed 모두 포함 (전체 기준)
   * - personal_weight > 0 조건 적용
   * - 고유업무(Other): 0.65 × (score/100) 의 최댓값(최대 0.65)
   * - 프로젝트: 등급가중치 × (score/100) × 0.1 × contribution_weight
   * - 최종: base + Σ bonus
   */
  const fetchEmployeeResults = async (center: string) => {
    // 1) 본부 소속 사용자
    const { data: centerUsers, error: usersErr } = await supabase
      .from('users')
      .select('id, name, center, department')
      .eq('center', center);

    if (usersErr || !centerUsers) {
      console.error('users fetch error', usersErr);
      setEmployeeResults([]);
      return;
    }
    const userIds = centerUsers.map(u => u.id);

    // 2) 해당 사용자들이 project_members로 참여(PL/멤버 모두), personal_weight>0
    //    projects.project_evaluations 최신 1건(score)만 사용
    const { data: memberRows, error: memErr } = await supabase
      .from('project_members')
      .select(`
        user_id,
        role,
        personal_weight,
        contribution_weight,
        projects!inner (
          id,
          title,
          target_grade,
          status,
          project_categories ( name ),
          project_evaluations ( score, created_at )
        )
      `)
      .in('user_id', userIds)
      .in('projects.status', ['pending','approved','completed'])
      .gt('personal_weight', 0)
      .order('created_at', { referencedTable: 'projects.project_evaluations', ascending: false })
      .limit(1, { referencedTable: 'projects.project_evaluations' });

    if (memErr) {
      console.error('member rows error', memErr);
      setEmployeeResults([]);
      return;
    }

    // 3) 사용자별 집계 버킷
    const bucket: Record<string, {
      info: { id: string; name: string; center: string; department: string };
      plCount: number;
      memberCount: number;
      baseFromOther: number;
      bonusSum: number;
    }> = {};

    centerUsers.forEach(u => {
      bucket[u.id] = {
        info: { id: u.id, name: u.name, center: u.center, department: u.department },
        plCount: 0,
        memberCount: 0,
        baseFromOther: 0,
        bonusSum: 0
      };
    });

    // 4) 행 단위로 산정
    (memberRows || []).forEach((row: any) => {
      const uid = row.user_id as string;
      const b = bucket[uid];
      if (!b) return;

      // 카운트
      if (row.role === 'pl') b.plCount += 1;
      else b.memberCount += 1;

      // 평가 점수(최신 1건)
      const adminScore: number = row.projects?.project_evaluations?.[0]?.score ?? 0;
      const scoreRatio = clamp01(adminScore / 100);

      // Other 판정 (category 'other' 혹은 제목 포함)
      const categoryName = (row.projects?.project_categories?.name || '').toString();
      const title = (row.projects?.title || '').toString();
      const isOther =
        categoryName?.toLowerCase?.() === 'other' ||
        title?.toLowerCase?.().includes('other');

      if (isOther) {
        // 고유업무: 0.65 × scoreRatio, 최대 0.65
        const baseCand = Math.min(0.65, 0.65 * scoreRatio);
        b.baseFromOther = Math.max(b.baseFromOther, baseCand);
      } else {
        // 프로젝트 가산: 등급가중치 × scoreRatio × 0.1 × 기여도
        const tg = (row.projects?.target_grade || 'D') as keyof typeof gradeValues;
        const gradeWeight = gradeValues[tg] ?? gradeValues.D;
        const cw = clamp01(row.contribution_weight ?? 1);
        const bonus = gradeWeight * scoreRatio * BONUS_FACTOR * cw;
        b.bonusSum += bonus;
      }
    });

    // 5) 최종 행 생성
    const rows: EmployeeResultRow[] = Object.values(bucket)
      .map(v => {
        const final = v.baseFromOther + v.bonusSum;           // 0~1
        const grade = getGradeFromValue(final);
        return {
          user_id: v.info.id,
          name: v.info.name,
          center: v.info.center,
          department: v.info.department,
          pl_count: v.plCount,
          member_count: v.memberCount,
          final_score: Number(final.toFixed(3)),
          grade
        };
      })
      // 점수 내림차순
      .sort((a, b) => b.final_score - a.final_score);

    setEmployeeResults(rows);
  };

  /** 사용자 상세 모달 (기존 유지) */
  const UserDetailModal = () => (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[80vh] overflow-hidden">
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">전체 사용자 상세 현황</h3>
          <button 
            onClick={() => setShowUserModal(false)}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-6 w-6" />
          </button>
        </div>
        
        <div className="p-6 overflow-y-auto max-h-[60vh]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-blue-600 text-2xl font-bold">{users.length}</div>
              <div className="text-blue-600 text-sm">총 사용자</div>
            </div>
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-green-600 text-2xl font-bold">
                {users.filter(u => u.role === 'admin').length}
              </div>
              <div className="text-green-600 text-sm">관리자</div>
            </div>
            <div className="bg-purple-50 rounded-lg p-4">
              <div className="text-purple-600 text-2xl font-bold">
                {users.filter(u => u.role === 'user').length}
              </div>
              <div className="text-purple-600 text-sm">일반 사용자</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">이름</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">이메일</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">역할</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">부서</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">가입일</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {users.map((user) => (
                  <tr key={user.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {user.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {user.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        user.role === 'admin' 
                          ? 'bg-red-100 text-red-800' 
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {user.role === 'admin' ? '관리자' : '일반 사용자'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div>{user.center}</div>
                      <div className="text-xs text-gray-400">{user.department}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(user.created_at).toLocaleDateString('ko-KR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-purple-600"></div>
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

                {/* ✅ 홈 버튼 (관리자 대시보드로 직접 이동) */}
                <button
                  onClick={() => navigate('/admin')}
                  className="flex items-center text-blue-600 hover:text-blue-800 px-2 py-1 rounded-md border border-blue-200 hover:bg-blue-50"
                  title="관리자 대시보드로 이동"
                >
                  <Home className="h-4 w-4 mr-1" />
                  <span className="text-sm font-medium">관리자 대시보드</span>
                </button>
                <BarChart3 className="h-5 w-5 sm:h-6 sm:w-6 text-purple-600" />
              </div>

              {/* 제목 */}
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-purple-600">
                  📊 통계 분석
                </h1>
              </div>
            </div>

            {/* 우측 영역 (필요시 추가 기능) */}
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <User className="h-4 w-4 text-gray-400" />
                <span className="text-sm text-gray-700">
                  {(currentUser as any)?.name}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* 탭 메뉴 */}
        <div className="bg-white rounded-lg shadow">
          <div className="border-b border-gray-200">
            <nav className="flex space-x-8 px-6">
              {[
                { id: 'overview', name: '전체 현황', icon: TrendingUp },
                { id: 'projects', name: '프로젝트 현황', icon: Calendar },
                { id: 'performance', name: '성과 분석', icon: Award },
                { id: 'search', name: '프로젝트 조회', icon: Search }
              ].map(({ id, name, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id as any)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === id
                      ? 'border-purple-500 text-purple-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{name}</span>
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {/* ---------- 전체 현황 탭 (기존 유지) ---------- */}
            {activeTab === 'overview' && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg p-6 text-white">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-blue-100">총 프로젝트</p>
                        <p className="text-3xl font-bold">{overallStats.total_projects}</p>
                      </div>
                      <BarChart3 className="h-12 w-12 text-blue-200" />
                    </div>
                  </div>
                  
                  <div 
                    className="bg-gradient-to-r from-green-500 to-green-600 rounded-lg p-6 text-white cursor-pointer hover:from-green-600 hover:to-green-700 transition-all"
                    onClick={() => setShowUserModal(true)}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-green-100">총 사용자</p>
                        <p className="text-3xl font-bold">{overallStats.total_users}</p>
                      </div>
                      <div className="flex flex-col items-center">
                        <Users className="h-10 w-10 text-green-200" />
                        <Eye className="h-4 w-4 text-green-200 mt-1" />
                      </div>
                    </div>
                  </div>
                  
                  <div className="bg-gradient-to-r from-purple-500 to-purple-600 rounded-lg p-6 text-white">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-purple-100">완료율</p>
                        <p className="text-3xl font-bold">{overallStats.avg_completion_rate.toFixed(1)}%</p>
                      </div>
                      <TrendingUp className="h-12 w-12 text-purple-200" />
                    </div>
                  </div>
                  
                  <div className="bg-gradient-to-r from-yellow-500 to-yellow-600 rounded-lg p-6 text-white">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-yellow-100">평균 점수</p>
                        <p className="text-3xl font-bold">{overallStats.avg_score.toFixed(1)}</p>
                      </div>
                      <Award className="h-12 w-12 text-yellow-200" />
                    </div>
                  </div>
                </div>

                {/* 부서별 통계 테이블 */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                  <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">부서별 상세 현황</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">부서</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">총 프로젝트</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">완료 프로젝트</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">성공률</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">평균 점수</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">구성원 수</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {departmentStats.map((dept, index) => (
                          <tr key={index} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div>
                                <div className="text-sm font-medium text-gray-900">{dept.center}</div>
                                <div className="text-sm text-gray-500">{dept.department}</div>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{dept.total_projects}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{dept.completed_projects}</td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                dept.success_rate >= 80 ? 'bg-green-100 text-green-800' :
                                dept.success_rate >= 60 ? 'bg-yellow-100 text-yellow-800' :
                                'bg-red-100 text-red-800'
                              }`}>
                                {dept.success_rate.toFixed(1)}%
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{dept.avg_score.toFixed(1)}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{dept.total_members}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ---------- 프로젝트 현황 탭 ---------- */}
            {activeTab === 'projects' && (
              <div className="space-y-8">
                {/* 부서별 + 카테고리별 차트 (2열 배치) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* 부서별 프로젝트 수 - 고급 막대그래프 */}
                  <div className="bg-gray-50 rounded-lg p-6">
                    <h3 className="text-lg font-semibold mb-4">🏢 부서별 프로젝트 수</h3>
                    <ResponsiveContainer width="100%" height={350}>
                      <BarChart data={departmentChart} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis type="number" />
                        <YAxis dataKey="name" type="category" width={80} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'white',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px',
                            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                          }}
                          cursor={{ fill: 'rgba(59, 130, 246, 0.1)' }}
                        />
                        <Bar
                          dataKey="count"
                          fill="url(#colorGradientBlue)"
                          radius={[0, 8, 8, 0]}
                          label={{ position: 'right', fill: '#3b82f6', fontWeight: 'bold' }}
                        >
                          <defs>
                            <linearGradient id="colorGradientBlue" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.9}/>
                              <stop offset="95%" stopColor="#60a5fa" stopOpacity={0.7}/>
                            </linearGradient>
                          </defs>
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* 카테고리별 프로젝트 수 - 고급 막대그래프 */}
                  <div className="bg-gray-50 rounded-lg p-6">
                    <h3 className="text-lg font-semibold mb-4">🏷️ 카테고리별 프로젝트 수</h3>
                    <ResponsiveContainer width="100%" height={350}>
                      <BarChart data={categoryChart} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis type="number" />
                        <YAxis dataKey="name" type="category" width={80} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'white',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px',
                            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                          }}
                          cursor={{ fill: 'rgba(139, 92, 246, 0.1)' }}
                        />
                        <Bar
                          dataKey="count"
                          fill="url(#colorGradientPurple)"
                          radius={[0, 8, 8, 0]}
                          label={{ position: 'right', fill: '#8b5cf6', fontWeight: 'bold' }}
                        >
                          <defs>
                            <linearGradient id="colorGradientPurple" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.9}/>
                              <stop offset="95%" stopColor="#a78bfa" stopOpacity={0.7}/>
                            </linearGradient>
                          </defs>
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 월별 프로젝트 생성 추세 - 가로로 길게 */}
                <div className="bg-gray-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold mb-4">📅 월별 프로젝트 생성 추세</h3>
                  <ResponsiveContainer width="100%" height={350}>
                    <AreaChart data={monthlyChart}>
                      <defs>
                        <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS[1]} stopOpacity={0.8}/>
                          <stop offset="95%" stopColor={COLORS[1]} stopOpacity={0.1}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip content={<MonthlyTooltip />} />
                      <Area type="monotone" dataKey="count" stroke={COLORS[1]} fillOpacity={1} fill="url(#colorCount)" strokeWidth={3} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* ---------- 성과 분석 탭 (기존 유지) ---------- */}
            {activeTab === 'performance' && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* 부서별 평균 성과 - ComposedChart (Bar + Line) */}
                  <div className="bg-gray-50 rounded-lg p-6">
                    <h3 className="text-lg font-semibold mb-4">🏆 부서별 평균 성과 (프로젝트 수 + 평균 점수)</h3>
                    <ResponsiveContainer width="100%" height={300}>
                      <ComposedChart data={deptAvgChart}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="department" />
                        <YAxis yAxisId="left" label={{ value: '프로젝트 수', angle: -90, position: 'insideLeft' }} />
                        <YAxis yAxisId="right" orientation="right" label={{ value: '평균 점수', angle: 90, position: 'insideRight' }} />
                        <Tooltip content={<DepartmentTooltip />} />
                        <Legend />
                        <Bar yAxisId="left" dataKey="count" fill={COLORS[0]} name="프로젝트 수" />
                        <Line yAxisId="right" type="monotone" dataKey="average" stroke={COLORS[1]} strokeWidth={3} name="평균 점수" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  {/* 카테고리별 평균 성과 */}
                  <div className="bg-gray-50 rounded-lg p-6">
                    <h3 className="text-lg font-semibold mb-4">🎯 카테고리별 평균 성과</h3>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={categoryAvgChart}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="category" />
                        <YAxis />
                        <Tooltip content={<CategoryTooltip />} />
                        <Bar dataKey="average" fill={COLORS[4]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 성과 등급 분포 - RadialBarChart */}
                <div className="bg-gray-50 rounded-lg p-6 max-w-2xl mx-auto">
                  <h3 className="text-lg font-semibold mb-4 text-center">📈 성과 등급 분포</h3>
                  <ResponsiveContainer width="100%" height={400}>
                    <RadialBarChart
                      cx="50%"
                      cy="50%"
                      innerRadius="10%"
                      outerRadius="90%"
                      barSize={30}
                      data={gradeData.map((item, index) => ({
                        ...item,
                        fill: item.color,
                        value: item.count,
                        name: item.grade
                      }))}
                    >
                      <RadialBar
                        minAngle={15}
                        label={{ position: 'insideStart', fill: '#fff', fontWeight: 'bold' }}
                        background
                        clockWise
                        dataKey="value"
                      />
                      <Legend
                        iconSize={10}
                        layout="vertical"
                        verticalAlign="middle"
                        align="right"
                        formatter={(value, entry: any) => `${entry.payload.grade}: ${entry.payload.count}명`}
                      />
                      <Tooltip
                        formatter={(value: any, name: any, props: any) => [`${value}명`, props.payload.grade]}
                      />
                    </RadialBarChart>
                  </ResponsiveContainer>
                </div>

                {/* 우수 성과자 */}
                {topPerformers.length > 0 && (
                  <div className="bg-gray-50 rounded-lg p-6">
                    <h3 className="text-lg font-semibold mb-4">🌟 우수 성과자 TOP 10</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {topPerformers.map((performer, index) => (
                        <div key={index} className="bg-white rounded-lg p-4 border border-gray-200 hover:shadow-md transition-shadow">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold ${
                                index === 0 ? 'bg-yellow-500' : 
                                index === 1 ? 'bg-gray-400' : 
                                index === 2 ? 'bg-orange-600' : 'bg-blue-500'
                              }`}>
                                {index + 1}
                              </div>
                              <div>
                                <div className="font-semibold text-gray-900">{performer.name}</div>
                                <div className="text-sm text-gray-600">{performer.center} {performer.department}</div>
                                <div className="text-xs text-gray-500">프로젝트 {performer.project_count}개</div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-2xl font-bold text-green-600">{performer.avg_score.toFixed(1)}</div>
                              <div className="text-xs text-gray-500">평균 점수</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ---------- 프로젝트 조회 탭 (여기에 수행결과 옵션만 추가) ---------- */}
            {activeTab === 'search' && (
              <div className="space-y-6">
                {/* 검색 필터 */}
                <div className="bg-gray-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold mb-4 flex items-center">
                    <Filter className="h-5 w-5 mr-2" />
                    프로젝트 / 수행결과 조회
                  </h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {/* 연도 선택 (수행결과에는 미적용이지만 UI는 유지) */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        <Calendar className="h-4 w-4 inline mr-1" />
                        생성 연도
                      </label>
                      <select
                        value={searchFilter.year}
                        onChange={(e) => setSearchFilter({ ...searchFilter, year: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="">전체 연도</option>
                        {availableOptions.years.map(year => (
                          <option key={year} value={year}>{year}년</option>
                        ))}
                      </select>
                    </div>

                    {/* 조회 기준 선택 — 🔥 '수행결과(본부)' 추가 */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">조회 기준</label>
                      <select
                        value={searchFilter.type}
                        onChange={(e) => {
                          const nextType = e.target.value as ProjectFilter['type'];
                          // 기준 변경 시 값/결과 초기화
                          setSearchFilter({ ...searchFilter, type: nextType, value: '' });
                          setFilteredProjects([]);
                          setEmployeeResults([]);
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="center">본부 기준</option>
                        <option value="department">실/센터 기준</option>
                        <option value="user">PL 기준</option>
                        <option value="category">카테고리 기준</option>
                        <option value="result">수행결과(본부)</option>
                      </select>
                    </div>

                    {/* 검색값 입력/선택 */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        {searchFilter.type === 'center' && <><Building className="h-4 w-4 inline mr-1" />본부명</>}
                        {searchFilter.type === 'department' && <><Building2 className="h-4 w-4 inline mr-1" />실/센터명</>}
                        {searchFilter.type === 'user' && <><User className="h-4 w-4 inline mr-1" />담당자명</>}
                        {searchFilter.type === 'category' && <><Tag className="h-4 w-4 inline mr-1" />카테고리명</>}
                        {searchFilter.type === 'result' && <><Building className="h-4 w-4 inline mr-1" />본부명(수행결과)</>}
                      </label>

                      {/* type에 따라 드롭다운 소스 유지 */}
                      {searchFilter.type === 'center' || searchFilter.type === 'result' ? (
                        <select
                          value={searchFilter.value}
                          onChange={(e) => setSearchFilter({ ...searchFilter, value: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                        >
                          <option value="">전체 본부</option>
                          {availableOptions.centers.map(center => (
                            <option key={center} value={center}>{center}</option>
                          ))}
                        </select>
                      ) : searchFilter.type === 'department' ? (
                        <select
                          value={searchFilter.value}
                          onChange={(e) => setSearchFilter({ ...searchFilter, value: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                        >
                          <option value="">전체 실/센터</option>
                          {availableOptions.departments.map(dept => (
                            <option key={dept} value={dept}>{dept}</option>
                          ))}
                        </select>
                      ) : searchFilter.type === 'user' ? (
                        <select
                          value={searchFilter.value}
                          onChange={(e) => setSearchFilter({ ...searchFilter, value: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                        >
                          <option value="">전체 담당자</option>
                          {availableOptions.users.map(user => (
                            <option key={user.name} value={user.name}>
                              {user.name} ({user.center} {user.department})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={searchFilter.value}
                          onChange={(e) => setSearchFilter({ ...searchFilter, value: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500"
                        >
                          <option value="">전체 카테고리</option>
                          {availableOptions.categories.map(category => (
                            <option key={category} value={category}>{category}</option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* 검색 버튼 */}
                    <div className="flex items-end">
                      <button
                        onClick={handleProjectSearch}
                        disabled={searchLoading}
                        className="w-full bg-purple-600 text-white px-4 py-2 rounded-md hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50 flex items-center justify-center"
                      >
                        {searchLoading ? (
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        ) : (
                          <>
                            <Search className="h-4 w-4 mr-2" />
                            조회
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 조회 조건 요약 */}
                  {(searchFilter.year || searchFilter.value) && (
                    <div className="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-200">
                      <h4 className="text-sm font-medium text-blue-900 mb-2">현재 조회 조건:</h4>
                      <div className="flex flex-wrap gap-2">
                        {searchFilter.type !== 'result' && searchFilter.year && (
                          <span className="inline-flex items-center px-2 py-1 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">
                            📅 {searchFilter.year}년
                          </span>
                        )}
                        {searchFilter.value && (
                          <span className="inline-flex items-center px-2 py-1 bg-green-100 text-green-800 text-xs font-medium rounded-full">
                            {searchFilter.type === 'center' && '🏢 본부 '}
                            {searchFilter.type === 'department' && '🏬 실/센터 '}
                            {searchFilter.type === 'user' && '👤 담당자 '}
                            {searchFilter.type === 'category' && '🏷️ 카테고리 '}
                            {searchFilter.type === 'result' && '📈 수행결과 본부 '}
                            {searchFilter.value}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 결과: 프로젝트 표 (기존) */}
                {searchFilter.type !== 'result' && filteredProjects.length > 0 && (
                  <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">
                          검색 결과 ({filteredProjects.length}개)
                        </h3>
                        {searchFilter.year && (
                          <p className="text-sm text-gray-600 mt-1">
                            {searchFilter.year}년 생성된 프로젝트 결과
                          </p>
                        )}
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={handleExcelDownload}
                          className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 flex items-center space-x-2"
                        >
                          <Download className="h-4 w-4" />
                          <span>엑셀 다운로드</span>
                        </button>
                      </div>
                    </div>
                    
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">프로젝트명</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PL</th>
                            {/* 새 컬럼: Member (PL 오른쪽) */}
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Member</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">소속</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">카테고리</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">상태</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">목표점수</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">실제점수</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">최종점수</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">진행률</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">기간</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">생성일</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {filteredProjects.map((project) => (
                            <tr key={project.id} className="hover:bg-gray-50">
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm font-medium text-gray-900">{project.title}</div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm text-gray-900">{project.users?.name || '-'}</div>
                              </td>
                              {/* Member 수 표시 (뱃지) */}
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800">
                                  {project.member_count ?? 0}명
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm text-gray-900">{project.users?.center || '-'}</div>
                                <div className="text-xs text-gray-500">{project.users?.department || '-'}</div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-purple-100 text-purple-800">
                                  {project.project_categories?.name || '미분류'}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusStyle(project.status)}`}>
                                  {getStatusText(project.status)}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                {project.target_score || '-'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                {project.actual_score || '-'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className={`text-sm font-semibold ${
                                  getFinalScore(project) >= 90 ? 'text-green-600' :
                                  getFinalScore(project) >= 80 ? 'text-blue-600' :
                                  getFinalScore(project) >= 70 ? 'text-yellow-600' :
                                  'text-red-600'
                                }`}>
                                  {getFinalScore(project) || '-'}
                                  {project.admin_evaluation && project.admin_evaluation > 0 && (
                                    <span className="ml-1 text-xs text-purple-600">(관리자)</span>
                                  )}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="flex items-center">
                                  <div className="w-16 bg-gray-200 rounded-full h-2 mr-2">
                                    <div 
                                      className="bg-purple-600 h-2 rounded-full" 
                                      style={{ width: `${project.progress || 0}%` }}
                                    ></div>
                                  </div>
                                  <span className="text-xs text-gray-600">{project.progress || 0}%</span>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                <div>{new Date(project.start_date).toLocaleDateString('ko-KR')}</div>
                                <div className="text-xs">~ {new Date(project.end_date).toLocaleDateString('ko-KR')}</div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                <div className="font-medium">{new Date(project.created_at).toLocaleDateString('ko-KR')}</div>
                                <div className="text-xs text-purple-600">{new Date(project.created_at).getFullYear()}년</div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 결과: 수행결과(직원 중심) */}
                {searchFilter.type === 'result' && employeeResults.length > 0 && (
                  <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">
                          수행결과 (직원 중심) — {searchFilter.value} / {employeeResults.length}명
                        </h3>
                        <p className="text-sm text-gray-600 mt-1">
                          상태 전체 · 산식 = Other(최대 0.65×점수비율) + Σ(등급가중치×점수비율×0.1×기여도)
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={handleExcelDownload}
                          className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 flex items-center space-x-2"
                        >
                          <Download className="h-4 w-4" />
                          <span>엑셀 다운로드</span>
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">직원명</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">PL수</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">멤버수</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">최종점수(0~1)</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">등급</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">소속</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {employeeResults.map((r) => (
                            <tr key={r.user_id} className="hover:bg-gray-50">
                              <td className="px-6 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{r.name}</td>
                              <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-900">{r.pl_count}</td>
                              <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-900">{r.member_count}</td>
                              <td className="px-6 py-3 whitespace-nowrap text-sm font-semibold text-gray-900">{r.final_score.toFixed(3)}</td>
                              <td className="px-6 py-3 whitespace-nowrap">
                                <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                  r.grade === 'S' ? 'bg-green-100 text-green-800' :
                                  r.grade === 'A' ? 'bg-blue-100 text-blue-800' :
                                  r.grade === 'B' ? 'bg-yellow-100 text-yellow-800' :
                                  r.grade === 'C' ? 'bg-orange-100 text-orange-800' :
                                  'bg-red-100 text-red-800'
                                }`}>
                                  {r.grade}
                                </span>
                              </td>
                              <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-900">
                                <div>{r.center}</div>
                                <div className="text-xs text-gray-500">{r.department}</div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 검색 결과가 없을 때 */}
                {(
                  (searchFilter.type !== 'result' && (searchFilter.value || searchFilter.year) && !searchLoading && filteredProjects.length === 0) ||
                  (searchFilter.type === 'result' && searchFilter.value && !searchLoading && employeeResults.length === 0)
                ) && (
                  <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
                    <div className="text-gray-400 mb-4">
                      <Search className="h-12 w-12 mx-auto" />
                    </div>
                    <h3 className="text-lg font-medium text-gray-900 mb-2">검색 결과가 없습니다</h3>
                    <p className="text-gray-500">
                      조건을 변경해 다시 조회해 보세요.
                    </p>
                  </div>
                )}

                {/* 초기 상태 */}
                {!searchFilter.value && !searchFilter.year && (
                  <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
                    <div className="text-gray-400 mb-4">
                      <div className="flex justify-center space-x-4">
                        <Calendar className="h-8 w-8" />
                        <Building2 className="h-8 w-8" />
                        <Building className="h-8 w-8" />
                        <User className="h-8 w-8" />
                        <Tag className="h-8 w-8" />
                      </div>
                    </div>
                    <h3 className="text-lg font-medium text-gray-900 mb-2">프로젝트 조회</h3>
                    <p className="text-gray-500 mb-4">
                      연도별, 본부별, 실/센터별, 담당자별, 카테고리별로 프로젝트를 조회하고, 조회 기준에서 <b>수행결과(본부)</b>를 선택해 직원별 결과를 확인할 수 있습니다.
                    </p>
                    <div className="text-sm text-gray-400">
                      <p>• 📅 연도별: 특정 연도에 생성된 모든 프로젝트 조회</p>
                      <p>• 🏢 본부 기준: 해당 본부의 모든 프로젝트 조회</p>
                      <p>• 🏬 실/센터 기준: 특정 실/센터의 프로젝트 조회</p>
                      <p>• 👤 담당자 기준: 특정 담당자의 프로젝트 조회</p>
                      <p>• 🏷️ 카테고리 기준: 특정 카테고리의 프로젝트 조회</p>
                      <p>• 📈 수행결과(본부): 개인세부평가 산식과 동일하게 직원별 최종점수/등급을 산출</p>
                      <p className="mt-2 font-medium text-purple-600">💡 수행결과는 상태 전체(pending/approved/completed) 기준입니다.</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 사용자 상세 모달 */}
      {showUserModal && <UserDetailModal />}
    </div>
  );
};

export default Statistics;
