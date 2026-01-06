import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import ProjectWeightManager from '../lib/ProjectWeightManager';
import { useSystemSettings } from '../hooks/useSystemSettings';
// ⭐⭐⭐ [추가 2025-12-22] 평가 결과 공개 관리
import { canViewEmployeePhase1Results, isAdmin } from '../lib/EvaluationResultsAccess';
import { Link } from 'react-router-dom';
import { Plus, FolderOpen, Clock, CheckCircle, AlertCircle, LogOut, User, BarChart3, Calendar, Settings, ChevronRight, Target, TrendingUp, ChevronLeft, ChevronsLeft, ChevronsRight, RefreshCw, Tag, XCircle, Bell, Star, BookOpen, Award, X, Users, TrendingDown, Activity, Zap, PieChart, Lock } from 'lucide-react';
import UserProfileEdit from './UserProfileEdit';
import ProgressPrediction from './ProgressPrediction';
import { TeslaStatCard } from '../components/ui/TeslaStatCard';
import {
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend
} from 'recharts';

interface Project {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  progress: number;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  target_score: number;
  actual_score: number;
  final_score?: number;
  personal_weight?: number;
  category?: string;
  category_color?: string;
}

interface UserProfileWithLevel {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  department: string;
  center: string;
  level?: number;
  created_at: string;
}

const Dashboard: React.FC = () => {
  const { user, signOut } = useAuth();
  const { isProjectRegistrationAllowed, getSystemNotice, getAnnouncementInfo, loading: settingsLoading } = useSystemSettings();
  
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showProfileEdit, setShowProfileEdit] = useState(false);

  // ✅ 새로 추가: 연도별 필터링 상태
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());

  // ⭐⭐⭐ [추가 2025-12-01] Level 3+ 탭 상태
  const [activeProjectTab, setActiveProjectTab] = useState<'my' | 'employee'>('my');

  const [isEvaluator, setIsEvaluator] = useState(false);
  const [evaluatorLoading, setEvaluatorLoading] = useState(true);

  // ✅ 등급 기준안 모달 상태 - 제거됨

  // ⭐⭐⭐ [추가 2025-10-20] 실적평가 세션 상태
  const [employeeEvaluationSession, setEmployeeEvaluationSession] = useState<any>(null);
  const [performanceEvaluationSession, setPerformanceEvaluationSession] = useState<any>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [totalProjects, setTotalProjects] = useState(0);
  const [itemsPerPage] = useState(5);
  
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    completed: 0,
    personalScore: 0,
    totalWeight: 0,
    availableWeight: 100
  });

  // ⭐⭐⭐ [추가 2025-10-17] 관리자급(Level 3, 4, 5) 통계 State
  const [managerStats, setManagerStats] = useState({
    totalEmployees: 0,
    totalProjects: 0,
    pendingProjects: 0,
    approvedProjects: 0,
    completedProjects: 0,
    averageScore: 0,
    highScoreProjects: 0, // 80점 이상
    lowScoreProjects: 0,  // 50점 미만
  });

  const [employeeProjects, setEmployeeProjects] = useState<any[]>([]);

  // ⭐⭐⭐ [추가 2025-10-21] 2단계: 대시보드 추가 데이터
  const [employeeEvaluations, setEmployeeEvaluations] = useState<any[]>([]); // 직원 평가 결과
  const [projectGradeDistribution, setProjectGradeDistribution] = useState<any[]>([]); // 프로젝트 등급 분포
  const [projectCategoryDistribution, setProjectCategoryDistribution] = useState<any[]>([]); // 카테고리 분포
  const [topEmployee, setTopEmployee] = useState<any>(null); // 최고 성과 직원
  const [topProject, setTopProject] = useState<any>(null); // 최고 성과 프로젝트
  const [comparisonData, setComparisonData] = useState({ myAvg: 0, globalAvg: 0 }); // 평균 대비 달성률
  // ⭐⭐⭐ [추가 2025-12-22] 점수 공개 권한 State
  const [canShowFinalScores, setCanShowFinalScores] = useState(false);
  const [isUserAdmin, setIsUserAdmin] = useState(false);

  useEffect(() => {
    if (user?.level && user.level >= 3) {
      // ⭐⭐⭐ [수정 2025-12-01] 관리자급도 본인 프로젝트 조회 + 직원 프로젝트 조회
      fetchProjects(); // 본인 프로젝트
      fetchManagerDashboard(); // 직원 프로젝트
    } else {
      // 일반 사용자는 기존 로직
      fetchProjects();
    }
    checkEvaluatorStatus();
  }, [user, currentPage, selectedYear, activeProjectTab]);

  const checkEvaluatorStatus = async () => {
    if (!user?.id) {
      setIsEvaluator(false);
      setEvaluatorLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('users')
        .select('role, level')
        .eq('id', user.id)
        .single();

      if (error) {
        console.error('Error checking evaluator status:', error);
        setIsEvaluator(false);
      } else {
        const isEval = data?.role === 'user' && data?.level === 2;
        setIsEvaluator(isEval);
      }
    } catch (error) {
      console.error('Error in checkEvaluatorStatus:', error);
      setIsEvaluator(false);
    } finally {
      setEvaluatorLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;

    const projectsSubscription = supabase
      .channel('dashboard-projects')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, handleRealTimeUpdate)
      .subscribe();

    const membersSubscription = supabase
      .channel('dashboard-members')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_members', filter: `user_id=eq.${user.id}` }, handleRealTimeUpdate)
      .subscribe();

    return () => {
      projectsSubscription.unsubscribe();
      membersSubscription.unsubscribe();
    };
  }, [user?.id, currentPage]);

  // ⭐⭐⭐ [추가 2025-12-22] 점수 공개 권한 확인
  useEffect(() => {
    const checkScorePermissions = async () => {
      if (!user?.id) return;

      try {
        const [canView, adminStatus] = await Promise.all([
          canViewEmployeePhase1Results(),
          isAdmin(user.id)
        ]);

        setCanShowFinalScores(canView);
        setIsUserAdmin(adminStatus);

        console.log('점수 공개 권한:', { canView, adminStatus });
      } catch (error) {
        console.error('점수 공개 권한 확인 오류:', error);
        setCanShowFinalScores(false);
        setIsUserAdmin(false);
      }
    };

    checkScorePermissions();
  }, [user?.id]);

  const handleRealTimeUpdate = async () => {
    setRefreshing(true);
    setTimeout(async () => {
      await fetchProjects();
      setRefreshing(false);
    }, 500);
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await fetchProjects();
    setRefreshing(false);
  };

  // ⭐⭐⭐ [추가 2025-10-17] 관리자급 대시보드 데이터 조회
  const fetchManagerDashboard = async () => {
    if (!user) return;
    if (!refreshing) setLoading(true);

    try {
      // 1. 사용자 정보 조회 (레벨, department, center 확인)
      const { data: userData, error: userError} = await supabase
        .from('users')
        .select('level, department, center')
        .eq('id', user.id)
        .single();

      if (userError) throw userError;

      const userLevel = userData?.level || 0;
      const userDepartment = userData?.department || '';
      const userCenter = userData?.center || '';

      // ⭐⭐⭐ [수정 2025-10-20] 실적평가 세션 조회 - maybeSingle로 에러 방지
      // Level 3용: 직원 1차 실적평가 세션 (employee_performance, phase=1)
      if (userLevel === 3) {
        const { data: session1, error: sessionError1 } = await supabase
          .from('evaluation_sessions')
          .select('*')
          .eq('session_type', 'employee_performance')
          .eq('phase', 1)
          .eq('is_open', true)
          .maybeSingle();

        if (!sessionError1) {
          setEmployeeEvaluationSession(session1);
        } else {
          setEmployeeEvaluationSession(null);
        }
      }

      // Level 4, 5용: 직원 2차 조정평가 세션 (employee_performance, phase=2)
      // ⭐⭐⭐ [수정 2025-10-28] Level 5 원장도 동일한 phase=2 세션 사용
      if (userLevel === 4 || userLevel === 5) {
        const { data: session2, error: sessionError2 } = await supabase
          .from('evaluation_sessions')
          .select('*')
          .eq('session_type', 'employee_performance')
          .eq('phase', 2)
          .eq('is_open', true)
          .maybeSingle();

        if (!sessionError2) {
          setPerformanceEvaluationSession(session2);
        } else {
          setPerformanceEvaluationSession(null);
        }
      }

      // 2. 레벨에 따른 소속 직원 조회
      let employeesQuery = supabase
        .from('users')
        .select('id, name, department, center, level');

      if (userLevel === 3) {
        // ⭐⭐⭐ [수정 2025-10-20] 실센터장: 같은 department 소속 직원 (자기 자신 제외)
        employeesQuery = employeesQuery
          .eq('department', userDepartment)
          .neq('id', user.id);
      } else if (userLevel === 4) {
        // ⭐⭐⭐ [수정 2025-10-20] 본부장: 같은 center 소속 직원 (자기 자신 제외)
        employeesQuery = employeesQuery
          .eq('center', userCenter)
          .neq('id', user.id);
      } else if (userLevel === 5) {
        // ⭐⭐⭐ [수정 2025-10-21] 원장: 전체 직원 (자기 자신 제외, Level 5 원장 제외)
        employeesQuery = employeesQuery
          .neq('id', user.id)
          .neq('level', 5);
      }

      const { data: employees, error: employeesError } = await employeesQuery;
      if (employeesError) throw employeesError;

      const employeeIds = (employees || []).map(emp => emp.id);

      // 3. 소속 직원들의 프로젝트 조회 (연도별 필터링)
      // ⭐⭐⭐ [수정 2025-10-17] PL 프로젝트만 조회 (중복 제거)
      const { data: projectsData, error: projectsError } = await supabase
        .from('projects')
        .select(`
          id, title, status, progress, target_score, actual_score,
          created_at, start_date, end_date, pl_id,
          category_id,
          project_categories ( name, color ),
          users!projects_pl_id_fkey ( name, department, center ),
          project_evaluations ( score, created_at )
        `)
        .in('pl_id', employeeIds.length > 0 ? employeeIds : [''])
        .gte('created_at', `${selectedYear}-01-01`)
        .lt('created_at', `${selectedYear + 1}-01-01`)
        .order('created_at', { ascending: false });

      if (projectsError) throw projectsError;

      const allProjects = projectsData || [];

      // 4. 통계 계산
      const totalProjects = allProjects.length;
      const pendingProjects = allProjects.filter(p => p.status === 'pending').length;
      const approvedProjects = allProjects.filter(p => p.status === 'approved').length;
      const completedProjects = allProjects.filter(p => p.status === 'completed').length;

      // 완료된 프로젝트의 평균 점수
      const completedWithScores = allProjects.filter(p =>
        p.status === 'completed' &&
        p.project_evaluations &&
        p.project_evaluations.length > 0
      );

      const averageScore = completedWithScores.length > 0
        ? completedWithScores.reduce((sum, p) => sum + (p.project_evaluations[0]?.score || 0), 0) / completedWithScores.length
        : 0;

      const highScoreProjects = completedWithScores.filter(p =>
        (p.project_evaluations[0]?.score || 0) >= 80
      ).length;

      const lowScoreProjects = completedWithScores.filter(p =>
        (p.project_evaluations[0]?.score || 0) < 50
      ).length;

      setManagerStats({
        totalEmployees: employees?.length || 0,
        totalProjects,
        pendingProjects,
        approvedProjects,
        completedProjects,
        averageScore,
        highScoreProjects,
        lowScoreProjects,
      });

      // 5. 페이징 처리된 프로젝트 목록
      const from = (currentPage - 1) * itemsPerPage;
      const to = from + itemsPerPage - 1;
      const pagedProjects = allProjects.slice(from, to + 1);

      setEmployeeProjects(pagedProjects);
      setTotalProjects(totalProjects);

      // ⭐⭐⭐ [추가 2025-10-21] 추가 데이터 fetch
      await fetchEmployeeEvaluationsData(employees || [], employeeIds);
      await fetchProjectDistributionsData(allProjects);
      await fetchTopPerformersData(employees || [], allProjects);
      await fetchComparisonData(allProjects);

    } catch (error) {
      console.error('Error fetching manager dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  // ⭐⭐⭐ [추가 2025-10-21] 1. 직원 평가 결과 데이터 fetch
  const fetchEmployeeEvaluationsData = async (employees: any[], employeeIds: string[]) => {
    if (employeeIds.length === 0) {
      setEmployeeEvaluations([]);
      return;
    }

    try {
      // 직원별 프로젝트 평가 데이터 조회
      const { data: memberRows, error } = await supabase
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
        .in('user_id', employeeIds)
        .in('projects.status', ['pending', 'approved', 'completed'])
        .gt('personal_weight', 0)
        .order('created_at', { referencedTable: 'projects.project_evaluations', ascending: false })
        .limit(1, { referencedTable: 'projects.project_evaluations' });

      if (error) {
        console.error('Error fetching employee evaluations:', error);
        setEmployeeEvaluations([]);
        return;
      }

      // 등급 계산 함수 (Statistics.tsx와 동일)
      const gradeValues = { S: 1.0, A: 0.8, B: 0.65, C: 0.5, D: 0.3 };
      const BONUS_FACTOR = 0.1;
      const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
      const getGradeFromValue = (v: number): 'S'|'A'|'B'|'C'|'D'|'-' => {
        if (!v || v <= 0) return '-';
        if (v >= 0.90) return 'S';
        if (v >= 0.80) return 'A';
        if (v >= 0.65) return 'B';
        if (v >= 0.50) return 'C';
        return 'D';
      };

      // 사용자별 집계
      const bucket: Record<string, {
        info: { id: string; name: string; center: string; department: string };
        plCount: number;
        memberCount: number;
        baseFromOther: number;
        bonusSum: number;
      }> = {};

      employees.forEach(u => {
        bucket[u.id] = {
          info: { id: u.id, name: u.name, center: u.center, department: u.department },
          plCount: 0,
          memberCount: 0,
          baseFromOther: 0,
          bonusSum: 0
        };
      });

      // 행 단위로 산정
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

        // Other 판정
        const categoryName = (row.projects?.project_categories?.name || '').toString();
        const title = (row.projects?.title || '').toString();
        const isOther = categoryName?.toLowerCase?.() === 'other' || title?.toLowerCase?.().includes('other');

        if (isOther) {
          const baseCand = Math.min(0.65, 0.65 * scoreRatio);
          b.baseFromOther = Math.max(b.baseFromOther, baseCand);
        } else {
          const tg = (row.projects?.target_grade || 'D') as keyof typeof gradeValues;
          const gradeWeight = gradeValues[tg] ?? gradeValues.D;
          const cw = clamp01(row.contribution_weight ?? 1);
          const bonus = gradeWeight * scoreRatio * BONUS_FACTOR * cw;
          b.bonusSum += bonus;
        }
      });

      // ⭐⭐⭐ [수정 2025-10-21] 최종 행 생성 - 전체 직원 표시 (스크롤 가능)
      const rows = Object.values(bucket)
        .map(v => {
          const final = v.baseFromOther + v.bonusSum;
          const grade = getGradeFromValue(final);
          return {
            id: v.info.id,
            name: v.info.name,
            center: v.info.center,
            department: v.info.department,
            avgScore: final * 100, // 0~100 스케일로 변환
            grade
          };
        })
        .sort((a, b) => b.avgScore - a.avgScore);
        // 전체 직원 표시 (slice 제거)

      setEmployeeEvaluations(rows);
    } catch (error) {
      console.error('Error in fetchEmployeeEvaluationsData:', error);
      setEmployeeEvaluations([]);
    }
  };

  // ⭐⭐⭐ [추가 2025-10-21] 2. 프로젝트 등급/카테고리 분포 데이터 fetch
  const fetchProjectDistributionsData = async (projects: any[]) => {
    try {
      // 등급 분포 계산 (project_results.final_grade 사용)
      const projectIds = projects.map(p => p.id);
      if (projectIds.length === 0) {
        setProjectGradeDistribution([]);
        setProjectCategoryDistribution([]);
        return;
      }

      // 프로젝트 결과 조회
      const { data: results, error: resultsError } = await supabase
        .from('project_results')
        .select('project_id, final_grade')
        .in('project_id', projectIds);

      if (resultsError) {
        console.error('Error fetching project results:', resultsError);
      }

      // 등급 분포 집계
      const gradeMap = new Map<string, number>();
      (results || []).forEach((r: any) => {
        const grade = r.final_grade || '-';
        gradeMap.set(grade, (gradeMap.get(grade) || 0) + 1);
      });

      const gradeData = Array.from(gradeMap.entries())
        .map(([name, value]) => ({ name, value }))
        .filter(d => d.name !== '-')
        .sort((a, b) => {
          const order = { 'S': 0, 'A': 1, 'B': 2, 'C': 3, 'D': 4 };
          return (order[a.name as keyof typeof order] || 999) - (order[b.name as keyof typeof order] || 999);
        });

      setProjectGradeDistribution(gradeData);

      // 카테고리 분포 계산
      const categoryMap = new Map<string, number>();
      projects.forEach(p => {
        const category = p.project_categories?.name || '미분류';
        categoryMap.set(category, (categoryMap.get(category) || 0) + 1);
      });

      const categoryData = Array.from(categoryMap.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);

      setProjectCategoryDistribution(categoryData);
    } catch (error) {
      console.error('Error in fetchProjectDistributionsData:', error);
      setProjectGradeDistribution([]);
      setProjectCategoryDistribution([]);
    }
  };

  // ⭐⭐⭐ [추가 2025-10-21] 3. 최고 성과자 데이터 fetch
  const fetchTopPerformersData = async (employees: any[], projects: any[]) => {
    try {
      if (employees.length === 0 || projects.length === 0) {
        setTopEmployee(null);
        setTopProject(null);
        return;
      }

      // 직원별 평균 점수 계산 (이미 fetch한 데이터 재사용)
      if (employeeEvaluations.length > 0) {
        const topEmp = employeeEvaluations[0];
        setTopEmployee(topEmp);
      } else {
        setTopEmployee(null);
      }

      // 최고 점수 프로젝트 조회 (project_evaluations.score 기준 - 완료된 프로젝트만)
      const completedProjectIds = projects.filter(p => p.status === 'completed').map(p => p.id);

      if (completedProjectIds.length === 0) {
        setTopProject(null);
        return;
      }

      const { data: projectData, error: projError } = await supabase
        .from('projects')
        .select(`
          id,
          title,
          pl_id,
          users:pl_id ( name ),
          project_categories ( name ),
          project_evaluations!inner ( score, created_at )
        `)
        .in('id', completedProjectIds)
        .order('created_at', { referencedTable: 'project_evaluations', ascending: false });

      if (projError) {
        console.error('Error fetching top project:', projError);
        setTopProject(null);
        return;
      }

      if (projectData && projectData.length > 0) {
        // 각 프로젝트의 최신 평가 점수 추출
        const projectScores = new Map<string, any>();

        projectData.forEach((p: any) => {
          if (p.project_evaluations && p.project_evaluations.length > 0) {
            const latestScore = p.project_evaluations[0].score;
            if (!projectScores.has(p.id) || latestScore > projectScores.get(p.id).score) {
              projectScores.set(p.id, {
                id: p.id,
                title: p.title,
                plName: p.users?.name || '알 수 없음',
                score: latestScore,
                category: p.project_categories?.name || '미분류'
              });
            }
          }
        });

        // 점수 순으로 정렬하여 최고 점수 프로젝트 선택
        const sortedProjects = Array.from(projectScores.values())
          .sort((a, b) => b.score - a.score);

        if (sortedProjects.length > 0) {
          setTopProject(sortedProjects[0]);
        } else {
          setTopProject(null);
        }
      } else {
        setTopProject(null);
      }
    } catch (error) {
      console.error('Error in fetchTopPerformersData:', error);
      setTopEmployee(null);
      setTopProject(null);
    }
  };

  // ⭐⭐⭐ [추가 2025-10-21] 4. 평균 대비 달성률 데이터 fetch
  const fetchComparisonData = async (projects: any[]) => {
    try {
      // 우리 소속 평균 (현재 조회한 프로젝트들의 최신 평가 점수 평균)
      const completedProjectIds = projects.filter(p => p.status === 'completed').map(p => p.id);

      if (completedProjectIds.length === 0) {
        setComparisonData({ myAvg: 0, globalAvg: 0 });
        return;
      }

      // 우리 소속 프로젝트의 최신 평가 점수 조회
      const { data: myProjects, error: myError } = await supabase
        .from('projects')
        .select('id, project_evaluations ( score, created_at )')
        .in('id', completedProjectIds)
        .eq('status', 'completed')
        .order('created_at', { referencedTable: 'project_evaluations', ascending: false });

      if (myError) {
        console.error('Error fetching my projects average:', myError);
        setComparisonData({ myAvg: 0, globalAvg: 0 });
        return;
      }

      // 각 프로젝트별 최신 점수 추출
      const myScores: number[] = [];
      const myProjectMap = new Map<string, number>();

      (myProjects || []).forEach((p: any) => {
        if (p.project_evaluations && p.project_evaluations.length > 0 && !myProjectMap.has(p.id)) {
          const latestScore = p.project_evaluations[0].score;
          myProjectMap.set(p.id, latestScore);
          myScores.push(latestScore);
        }
      });

      const myAvg = myScores.length > 0
        ? myScores.reduce((sum, score) => sum + score, 0) / myScores.length
        : 0;

      // 전체 평균 (모든 완료된 프로젝트의 최신 평가 점수 평균)
      const { data: allProjects, error } = await supabase
        .from('projects')
        .select('id, project_evaluations ( score, created_at )')
        .eq('status', 'completed')
        .order('created_at', { referencedTable: 'project_evaluations', ascending: false });

      if (error) {
        console.error('Error fetching global average:', error);
        setComparisonData({ myAvg, globalAvg: 0 });
        return;
      }

      // 각 프로젝트별 최신 점수 추출
      const globalScores: number[] = [];
      const globalProjectMap = new Map<string, number>();

      (allProjects || []).forEach((p: any) => {
        if (p.project_evaluations && p.project_evaluations.length > 0 && !globalProjectMap.has(p.id)) {
          const latestScore = p.project_evaluations[0].score;
          globalProjectMap.set(p.id, latestScore);
          globalScores.push(latestScore);
        }
      });

      const globalAvg = globalScores.length > 0
        ? globalScores.reduce((sum, score) => sum + score, 0) / globalScores.length
        : 0;

      setComparisonData({ myAvg, globalAvg });
    } catch (error) {
      console.error('Error in fetchComparisonData:', error);
      setComparisonData({ myAvg: 0, globalAvg: 0 });
    }
  };

  const fetchProjects = async () => {
    if (!user) return;
    if (!refreshing) setLoading(true);

    try {
      // ✅ 새로 추가: 연도별 프로젝트 수 조회
      const { count: totalCount } = await supabase
        .from('project_members')
        .select('projects!inner(*)', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('projects.created_at', `${selectedYear}-01-01`)
        .lt('projects.created_at', `${selectedYear + 1}-01-01`);

      setTotalProjects(totalCount || 0);

      const from = (currentPage - 1) * itemsPerPage;
      const to = from + itemsPerPage - 1;

      // ✅ 새로 추가: 연도별 프로젝트 데이터 조회
      const { data: memberProjects, error: fetchError } = await supabase
        .from('project_members')
        .select(`
          personal_weight,
          projects!inner (
            id, title, description, start_date, end_date,
            progress, status, target_score, actual_score,
            created_at, category_id,
            project_categories ( name, color )
          )
        `)
        .eq('user_id', user.id)
        .gte('projects.created_at', `${selectedYear}-01-01`)
        .lt('projects.created_at', `${selectedYear + 1}-01-01`)
        .order('projects(created_at)', { ascending: false })
        .range(from, to);

      if (fetchError) {
        console.error('Error fetching projects:', fetchError);
        setProjects([]);
      } else {
        const projectsData = (memberProjects || []).map(mp => ({
          ...mp.projects,
          personal_weight: mp.personal_weight || 0,
          category: mp.projects.project_categories?.name || '미분류',
          category_color: mp.projects.project_categories?.color || '#6B7280'
        })) as Project[];

        const projectsWithFinalScores = await Promise.all(projectsData.map(async (project) => {
          let finalScore = 0;
          if (project.status === 'completed') {
            finalScore = await ProjectWeightManager.getProjectFinalScore(project.id);
          }
          return { ...project, final_score: finalScore };
        }));

        setProjects(projectsWithFinalScores);
      }

      await fetchStats();

    } catch (error) {
      console.error('Error in fetchProjects:', error);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    if (!user) return;

    try {
      const { data: allMemberProjects, error: statsError } = await supabase
        .from('project_members')
        .select(`
          personal_weight,
          contribution_weight,
          projects!inner (
            id,
            status,
            target_grade,
            project_categories ( name ),
            project_evaluations ( score, created_at )
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { referencedTable: 'projects.project_evaluations', ascending: false })
        .limit(1, { referencedTable: 'projects.project_evaluations' });

      if (statsError) {
        console.error('Error fetching stats:', statsError);
        return;
      }

      const rows = allMemberProjects || [];
      const total = rows.length;
      const pending = rows.filter(mp => mp.projects?.status === 'pending').length;
      const approved = rows.filter(mp => mp.projects?.status === 'approved').length;
      const completed = rows.filter(mp => mp.projects?.status === 'completed').length;

      const totalWeight = rows.reduce((sum, mp) => sum + (Number(mp.personal_weight) || 0), 0);
      const availableWeight = Math.max(0, 100 - totalWeight);

      const gradeValues: Record<string, number> = { S: 1.0, A: 0.8, B: 0.65, C: 0.5, D: 0.3 };
      const BONUS_FACTOR = 0.1;

      const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
      const isOther = (name?: string, title?: string) => {
        const n = (name || '').toLowerCase();
        const t = (title || '').toLowerCase();
        return n === 'other' || t.includes('other');
      };

      let baseFromOther = 0;
      let sumBonuses = 0;

      for (const mp of rows as any[]) {
        const project = mp.projects;
        if (!project) continue;

        // ✅ pending 상태 프로젝트는 점수 계산에서 제외
        if (project.status === 'pending') continue;

        const evalScore: number = Number(project.project_evaluations?.[0]?.score ?? 0);
        const scoreRatio = clamp01(evalScore / 100);
        const contribution = clamp01(Number(mp.contribution_weight ?? 1));

        if (isOther(project?.project_categories?.name, project?.title)) {
          const base = Math.min(0.65, 0.65 * scoreRatio);
          baseFromOther = Math.max(baseFromOther, base);
        } else {
          const g = (project?.target_grade || 'D').toUpperCase();
          const gw = gradeValues[g] ?? 0;
          sumBonuses += gw * scoreRatio * BONUS_FACTOR * contribution;
        }
      }

      const finalTotal = baseFromOther + sumBonuses;
      const personalScore100 = Math.max(0, Math.min(100, finalTotal * 100));

      setStats({
        total,
        pending,
        approved,
        completed,
        personalScore: personalScore100,
        totalWeight,
        availableWeight
      });
    } catch (error) {
      console.error('Error computing personal score (DetailedResults formula):', error);
    }
  };

  const totalPages = Math.ceil(totalProjects / itemsPerPage);
  const startItem = (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalProjects);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) setCurrentPage(page);
  };

  const getPageNumbers = () => {
    const pages: number[] = [];
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      const start = Math.max(1, currentPage - Math.floor(maxVisible / 2));
      const end = Math.min(totalPages, start + maxVisible - 1);
      for (let i = start; i <= end; i++) pages.push(i);
    }
    return pages;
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

  const formatDate = (date: string) => new Date(date).toLocaleDateString('ko-KR');

  const getCategoryBadgeStyle = (color: string) => {
    const hexToRgb = (hex: string) => {
      const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
      return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
      } : { r: 107, g: 114, b: 128 };
    };
    const rgb = hexToRgb(color);
    return {
      backgroundColor: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.1)`,
      color: color,
      borderColor: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.3)`
    };
  };

  const canRegisterProject = !settingsLoading && isProjectRegistrationAllowed();
  const systemNotice = getSystemNotice();
  const announcementInfo = getAnnouncementInfo();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 sm:h-32 sm:w-32 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">데이터를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#F6F7F9' }}>
      <header className="bg-white shadow-sm border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8">
          <div className="flex justify-between items-center py-3 sm:py-4">
            <div className="flex items-center space-x-2 sm:space-x-4 min-w-0 flex-1">
              {/* ⭐⭐⭐ [추가 2025-10-21] 로고 + 타이틀 */}
              <div className="flex items-center gap-2">
                <svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" className="flex-shrink-0">
                  <rect x="3.5" y="3.5" width="25" height="25" rx="7.5" fill="none" stroke="#2563eb" strokeWidth="3"/>
                  <rect x="9.5" y="18.5" width="3" height="6" rx="1.5" fill="#60a5fa"/>
                  <rect x="14" y="14.5" width="3" height="10" rx="1.5" fill="#ef4444"/>
                  <rect x="18.5" y="10.5" width="3" height="14" rx="1.5" fill="#22c55e"/>
                </svg>
                <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">PL 시스템</h1>
              </div>
              {user?.role === 'admin' && (
                <Link 
                  to="/admin"
                  className="bg-red-600 text-white px-2 py-1 sm:px-3 rounded text-xs sm:text-sm hover:bg-red-700 transition-colors whitespace-nowrap"
                >
                  관리자
                </Link>
              )}
              {!evaluatorLoading && isEvaluator && (
                <span className="bg-purple-600 text-white px-2 py-1 sm:px-3 rounded text-xs sm:text-sm whitespace-nowrap">
                  평가위원
                </span>
              )}
              {refreshing && (
                <div className="flex items-center text-blue-600">
                  <RefreshCw className="h-4 w-4 animate-spin mr-1" />
                  <span className="text-xs hidden sm:inline">동기화 중...</span>
                </div>
              )}
            </div>
            
            <div className="flex items-center space-x-2 sm:space-x-4">
              <button
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="p-1.5 sm:p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50"
                title="새로고침"
              >
                <RefreshCw className={`h-4 w-4 sm:h-5 sm:w-5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              
              <div className="flex items-center space-x-1 sm:space-x-2 min-w-0">
                <User className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400 flex-shrink-0" />
                <div className="hidden sm:block">
                  <span className="text-sm text-gray-700">
                    {user?.name} ({user?.department})
                  </span>
                </div>
                <div className="sm:hidden">
                  <span className="text-sm text-gray-700 truncate max-w-20">
                    {user?.name}
                  </span>
                </div>
              </div>
              
              <button
                onClick={() => setShowProfileEdit(true)}
                className="p-1.5 sm:p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
                title="프로필 설정"
              >
                <Settings className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
              
              <button
                onClick={signOut}
                className="flex items-center space-x-1 text-gray-500 hover:text-gray-700 p-1.5 sm:p-0"
                title="로그아웃"
              >
                <LogOut className="h-4 w-4" />
                <span className="text-sm hidden sm:inline">로그아웃</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-8">
        {announcementInfo.enabled && announcementInfo.content && (
          <div className={`mb-6 rounded-lg p-4 ${
            announcementInfo.type === 'error' 
              ? 'bg-red-50 border border-red-200' 
              : announcementInfo.type === 'warning'
                ? 'bg-yellow-50 border border-yellow-200'
                : 'bg-blue-50 border border-blue-200'
          }`}>
            <div className="flex items-start">
              <Bell className={`h-5 w-5 mt-0.5 mr-3 flex-shrink-0 ${
                announcementInfo.type === 'error'
                  ? 'text-red-600'
                  : announcementInfo.type === 'warning'
                    ? 'text-yellow-600'
                    : 'text-blue-600'
              }`} />
              <div>
                <h3 className={`text-sm font-medium ${
                  announcementInfo.type === 'error'
                    ? 'text-red-900'
                    : announcementInfo.type === 'warning'
                      ? 'text-yellow-900'
                      : 'text-blue-900'
                }`}>
                  {announcementInfo.title}
                </h3>
                <p className={`text-sm mt-1 whitespace-pre-wrap ${
                  announcementInfo.type === 'error'
                    ? 'text-red-700'
                    : announcementInfo.type === 'warning'
                      ? 'text-yellow-700'
                      : 'text-blue-700'
                }`}>
                  {announcementInfo.content}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ⭐⭐⭐ [수정 2025-10-17] 레벨에 따른 통계 카드 분기 */}
        {user?.level && user.level >= 3 ? (
          // 관리자급 (Level 3, 4, 5) 통계 카드
          <>
            <div className="mb-4">
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Users className="h-6 w-6 text-indigo-600" />
                {user.level === 3 && '소속 센터 직원'}
                {user.level === 4 && '소속 본부 직원'}
                {user.level === 5 && '전체 직원'}
                {' '}프로젝트 현황
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                {selectedYear}년도 소속 직원들의 프로젝트 통계입니다
              </p>
            </div>

            {/* Tabler 스타일 통계 카드 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-4 mb-8">
              {/* 소속 직원 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">소속 직원</span>
                  <Users className="h-5 w-5 text-blue-600" />
                </div>
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold text-gray-900">{managerStats.totalEmployees}</span>
                  <span className="ml-2 text-sm text-gray-500">명</span>
                </div>
              </div>

              {/* 총 프로젝트 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">총 프로젝트</span>
                  <FolderOpen className="h-5 w-5 text-blue-600" />
                </div>
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold text-gray-900">{managerStats.totalProjects}</span>
                  <span className="ml-2 text-sm text-gray-500">개</span>
                </div>
              </div>

              {/* 진행 중 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">진행 중</span>
                  <Activity className="h-5 w-5 text-cyan-600" />
                </div>
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold text-gray-900">{managerStats.approvedProjects}</span>
                  <span className="ml-2 text-sm text-gray-500">개</span>
                </div>
              </div>

              {/* 완료 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">완료</span>
                  <CheckCircle className="h-5 w-5 text-green-600" />
                </div>
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold text-gray-900">{managerStats.completedProjects}</span>
                  <span className="ml-2 text-sm text-gray-500">개</span>
                </div>
              </div>
            </div>

            {/* 두 번째 행: 성과 관련 카드 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
              {/* 평균 점수 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">평균 점수</span>
                  <BarChart3 className="h-5 w-5 text-purple-600" />
                </div>
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold text-gray-900">{managerStats.averageScore.toFixed(1)}</span>
                  <span className="ml-2 text-sm text-gray-500">점</span>
                </div>
              </div>

              {/* 승인 대기 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">승인 대기</span>
                  <Clock className="h-5 w-5 text-yellow-600" />
                </div>
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold text-gray-900">{managerStats.pendingProjects}</span>
                  <span className="ml-2 text-sm text-gray-500">개</span>
                </div>
              </div>

              {/* 우수 프로젝트 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">우수 (80점↑)</span>
                  <Zap className="h-5 w-5 text-amber-500" />
                </div>
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold text-gray-900">{managerStats.highScoreProjects}</span>
                  <span className="ml-2 text-sm text-gray-500">개</span>
                </div>
              </div>

              {/* 개선 필요 카드 */}
              <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">개선필요 (50점↓)</span>
                  <TrendingDown className="h-5 w-5 text-red-600" />
                </div>
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold text-gray-900">{managerStats.lowScoreProjects}</span>
                  <span className="ml-2 text-sm text-gray-500">개</span>
                </div>
              </div>
            </div>

            {/* ⭐⭐⭐ [추가 2025-10-21] 2단계: 중간 섹션 - 평가 테이블 + 차트 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              {/* 왼쪽: 직원 평가 결과 테이블 */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  직원 평가 결과
                </h3>

                {/* ⭐⭐⭐ [수정 2025-10-21] 테이블 - 10명 초과 시에만 스크롤 표시 */}
                <div className={`overflow-x-auto ${employeeEvaluations.length > 10 ? 'overflow-y-auto max-h-96' : ''}`}>
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          직원명
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          부서
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          평균 점수
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          등급
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {/* 더미 데이터 */}
                      {employeeEvaluations.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-500">
                            평가 데이터가 없습니다
                          </td>
                        </tr>
                      ) : (
                        employeeEvaluations.map((emp: any) => (
                          <tr key={emp.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                              {emp.name}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                              {emp.department}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                              {emp.avgScore.toFixed(1)}점
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                emp.grade === 'S' ? 'bg-purple-100 text-purple-800' :
                                emp.grade === 'A' ? 'bg-blue-100 text-blue-800' :
                                emp.grade === 'B' ? 'bg-green-100 text-green-800' :
                                emp.grade === 'C' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-red-100 text-red-800'
                              }`}>
                                {emp.grade}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 오른쪽: 차트 섹션 */}
              <div className="space-y-6">
                {/* 프로젝트 현황 도넛 차트 */}
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <PieChart className="h-5 w-5 text-indigo-600" />
                    프로젝트 현황
                  </h3>

                  <div className="grid grid-cols-2 gap-4">
                    {/* 프로젝트 등급 분포 */}
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2 text-center">등급 분포</h4>
                      <ResponsiveContainer width="100%" height={200}>
                        <RechartsPieChart>
                          <Pie
                            data={projectGradeDistribution.length > 0 ? projectGradeDistribution : [{ name: '데이터 없음', value: 1 }]}
                            cx="50%"
                            cy="50%"
                            innerRadius={40}
                            outerRadius={70}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {(projectGradeDistribution.length > 0 ? projectGradeDistribution : [{ name: '데이터 없음', value: 1 }]).map((entry: any, index: number) => (
                              <Cell key={`cell-${index}`} fill={
                                entry.name === 'S' ? '#8b5cf6' :
                                entry.name === 'A' ? '#3b82f6' :
                                entry.name === 'B' ? '#10b981' :
                                entry.name === 'C' ? '#f59e0b' :
                                entry.name === 'D' ? '#ef4444' :
                                '#d1d5db'
                              } />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend
                            verticalAlign="bottom"
                            height={36}
                            iconSize={10}
                            wrapperStyle={{ fontSize: '12px' }}
                          />
                        </RechartsPieChart>
                      </ResponsiveContainer>
                    </div>

                    {/* 카테고리 분포 */}
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2 text-center">카테고리 분포</h4>
                      <ResponsiveContainer width="100%" height={200}>
                        <RechartsPieChart>
                          <Pie
                            data={projectCategoryDistribution.length > 0 ? projectCategoryDistribution : [{ name: '데이터 없음', value: 1 }]}
                            cx="50%"
                            cy="50%"
                            innerRadius={40}
                            outerRadius={70}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {(projectCategoryDistribution.length > 0 ? projectCategoryDistribution : [{ name: '데이터 없음', value: 1 }]).map((entry: any, index: number) => {
                              const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899'];
                              return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />;
                            })}
                          </Pie>
                          <Tooltip />
                          <Legend
                            verticalAlign="bottom"
                            height={36}
                            iconSize={10}
                            wrapperStyle={{ fontSize: '12px' }}
                          />
                        </RechartsPieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* 평균 대비 달성률 카드 */}
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-green-600" />
                    평균 대비 달성률
                  </h3>

                  <div className="space-y-4">
                    {/* 우리 부서/본부 평균 */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-gray-700">우리 소속 평균</span>
                        <span className="text-lg font-bold text-blue-600">{comparisonData.myAvg.toFixed(1)}점</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div
                          className="bg-blue-500 h-3 rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, comparisonData.myAvg)}%` }}
                        />
                      </div>
                    </div>

                    {/* 전체 평균 */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-gray-700">전체 평균</span>
                        <span className="text-lg font-bold text-gray-600">{comparisonData.globalAvg.toFixed(1)}점</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div
                          className="bg-gray-400 h-3 rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, comparisonData.globalAvg)}%` }}
                        />
                      </div>
                    </div>

                    {/* 차이 표시 */}
                    <div className="pt-4 border-t border-gray-200">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-700">전체 대비</span>
                        <span className={`text-lg font-bold flex items-center gap-1 ${
                          comparisonData.myAvg >= comparisonData.globalAvg ? 'text-green-600' : 'text-red-600'
                        }`}>
                          {comparisonData.myAvg >= comparisonData.globalAvg ? (
                            <TrendingUp className="h-5 w-5" />
                          ) : (
                            <TrendingDown className="h-5 w-5" />
                          )}
                          {comparisonData.myAvg >= comparisonData.globalAvg ? '+' : ''}
                          {(comparisonData.myAvg - comparisonData.globalAvg).toFixed(1)}점
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ⭐⭐⭐ [추가 2025-10-21] 3단계: 하단 카드 - 최고 성과자 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              {/* 왼쪽: 최고 성과 직원 */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Award className="h-5 w-5 text-amber-600" />
                  최고 성과 직원
                </h3>

                {topEmployee ? (
                  <div className="flex items-center gap-4 p-4 bg-gradient-to-r from-amber-50 to-yellow-50 rounded-lg border border-amber-200">
                    {/* 아바타 */}
                    <div className="flex-shrink-0">
                      <div className="w-16 h-16 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white text-2xl font-bold shadow-md">
                        {topEmployee.name.charAt(0)}
                      </div>
                    </div>

                    {/* 정보 */}
                    <div className="flex-1 min-w-0">
                      <h4 className="text-lg font-bold text-gray-900 truncate">{topEmployee.name}</h4>
                      <p className="text-sm text-gray-600">{topEmployee.department}</p>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="flex items-center gap-1">
                          <BarChart3 className="h-4 w-4 text-purple-600" />
                          <span className="text-sm font-semibold text-gray-900">{topEmployee.avgScore.toFixed(1)}점</span>
                        </div>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          topEmployee.grade === 'S' ? 'bg-purple-100 text-purple-800' :
                          topEmployee.grade === 'A' ? 'bg-blue-100 text-blue-800' :
                          topEmployee.grade === 'B' ? 'bg-green-100 text-green-800' :
                          topEmployee.grade === 'C' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {topEmployee.grade} 등급
                        </span>
                      </div>
                    </div>

                    {/* 트로피 아이콘 */}
                    <div className="flex-shrink-0">
                      <div className="text-6xl">🏆</div>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center text-gray-500 bg-gray-50 rounded-lg">
                    데이터가 없습니다
                  </div>
                )}
              </div>

              {/* 오른쪽: 최고 성과 프로젝트 */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Star className="h-5 w-5 text-blue-600" />
                  최고 성과 프로젝트
                </h3>

                {topProject ? (
                  <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200">
                    {/* 프로젝트 제목 */}
                    <div className="flex items-start justify-between mb-3">
                      <h4 className="text-lg font-bold text-gray-900 flex-1">{topProject.title}</h4>
                      <div className="text-4xl ml-2">⭐</div>
                    </div>

                    {/* PL 정보 */}
                    <div className="flex items-center gap-2 mb-3">
                      <User className="h-4 w-4 text-gray-500" />
                      <span className="text-sm text-gray-700">
                        PL: <span className="font-semibold">{topProject.plName}</span>
                      </span>
                    </div>

                    {/* 점수 & 카테고리 */}
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1">
                        <BarChart3 className="h-4 w-4 text-blue-600" />
                        <span className="text-sm font-semibold text-gray-900">{topProject.score.toFixed(1)}점</span>
                      </div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 border border-blue-300">
                        {topProject.category}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center text-gray-500 bg-gray-50 rounded-lg">
                    데이터가 없습니다
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          // 일반 사용자 통계 카드 (기존 로직)
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-6 mb-6 sm:mb-8">
            <div className="bg-white rounded-lg shadow p-3 sm:p-6">
              <div className="flex items-center">
                <FolderOpen className="h-6 w-6 sm:h-8 sm:w-8 text-blue-600" />
                <div className="ml-2 sm:ml-4 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">총 프로젝트</p>
                  <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.total}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3 sm:p-6">
              <div className="flex items-center">
                <Clock className="h-6 w-6 sm:h-8 sm:w-8 text-yellow-600" />
                <div className="ml-2 sm:ml-4 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">승인 대기</p>
                  <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.pending}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3 sm:p-6 col-span-2 sm:col-span-1">
              <div className="flex items-center">
                <AlertCircle className="h-6 w-6 sm:h-8 sm:w-8 text-blue-600" />
                <div className="ml-2 sm:ml-4 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">진행 중</p>
                  <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.approved}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3 sm:p-6">
              <div className="flex items-center">
                <CheckCircle className="h-6 w-6 sm:h-8 sm:w-8 text-green-600" />
                <div className="ml-2 sm:ml-4 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">완료</p>
                  <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.completed}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3 sm:p-6">
              <div className="flex items-center">
                <BarChart3 className="h-6 w-6 sm:h-8 sm:w-8 text-purple-600" />
                <div className="ml-2 sm:ml-4 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">개인 점수</p>
                  {/* ⭐⭐⭐ [수정 2025-12-22] 점수 조건부 렌더링 */}
                  {canShowFinalScores || isUserAdmin ? (
                    <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.personalScore.toFixed(1)}</p>
                  ) : (
                    <div className="flex items-center gap-1 text-gray-400">
                      <Lock className="h-4 w-4" />
                      <span className="text-sm">평가 완료 후 공개</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3 sm:p-6">
              <div className="flex items-center">
                <Target className="h-6 w-6 sm:h-8 sm:w-8 text-orange-600" />
                <div className="ml-2 sm:ml-4 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-gray-600 truncate">설정 비중</p>
                  <p className="text-lg sm:text-2xl font-bold text-gray-900">{stats.totalWeight.toFixed(0)}%</p>
                  <p className="text-xs text-gray-500">/{stats.availableWeight.toFixed(0)}% 가능</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {stats.totalWeight < 100 && stats.total > 0 && (
          <div className="mb-4 sm:mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-start">
              <TrendingUp className="h-5 w-5 text-amber-600 mt-0.5 mr-3 flex-shrink-0" />
              <div>
                <h3 className="text-sm font-medium text-amber-800">프로젝트 비중 설정이 필요합니다</h3>
                <p className="text-sm text-amber-700 mt-1">
                  개인 점수 계산을 위해 각 프로젝트의 비중을 설정해주세요. 
                  현재 {stats.availableWeight.toFixed(1)}%의 비중을 추가로 설정할 수 있습니다.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row gap-3 sm:gap-4">
          {(!settingsLoading && isProjectRegistrationAllowed()) ? (
            <Link
              to="/project/new"
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
            >
              <Plus className="h-4 w-4 mr-2" />
              새 프로젝트 등록
            </Link>
          ) : (
            <div className="w-full sm:w-auto">
              <button
                disabled
                className="w-full inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-gray-300 text-sm font-medium rounded-md shadow-sm text-gray-400 bg-gray-200 cursor-not-allowed"
                title="현재 프로젝트 등록이 제한되었습니다"
              >
                <XCircle className="h-4 w-4 mr-2" />
                프로젝트 등록 제한됨
              </button>
              <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-md">
                <div className="flex items-start">
                  <XCircle className="h-4 w-4 text-red-600 mt-0.5 mr-2 flex-shrink-0" />
                  <div>
                    <p className="text-sm text-red-800 font-medium">프로젝트 등록이 제한되었습니다</p>
                    <p className="text-sm text-red-700 mt-1">
                      
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
          
          <Link
            to="/detailed-results"
            className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-gray-300 text-sm font-medium rounded-md shadow-sm text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            <BarChart3 className="h-4 w-4 mr-2" />
            개인평가 세부결과
          </Link>
          
          <Link
            to="/square"
            className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-gray-300 text-sm font-medium rounded-md shadow-sm text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            <BarChart3 className="h-4 w-4 mr-2" />
            광장
          </Link>

          {user?.level === 3 && (
            <>
              <Link
                to="/project/new?category=실센터장성과평가"
                className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors"
              >
                <User className="h-4 w-4 mr-2" />
                실센터장성과평가 등록
              </Link>

              <Link
                to="/manager-results"
                className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 transition-colors"
              >
                <BarChart3 className="h-4 w-4 mr-2" />
                실센터장성과결과
              </Link>

              {/* ⭐⭐⭐ [수정 2025-10-20] 세션이 열려있을 때만 프로젝트 실적평가 버튼 표시 */}
              {employeeEvaluationSession && (
                <Link
                  to="/project-performance-evaluation"
                  className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-colors"
                >
                  <TrendingUp className="h-4 w-4 mr-2" />
                  프로젝트 실적평가
                </Link>
              )}
            </>
          )}

          {/* ⭐⭐⭐ [수정 2025-10-20] Level 4 본부장 전용 버튼들 - 세션 상태에 따라 표시 */}
          {user?.level === 4 && (
            <>
              {/* 세션이 열려있을 때만 직원 2차 조정평가 버튼 표시 */}
              {performanceEvaluationSession && (
                <Link
                  to="/employee-adjustment-list"
                  className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-colors"
                >
                  <TrendingUp className="h-4 w-4 mr-2" />
                  직원 2차 조정평가
                </Link>
              )}

              <Link
                to="/performance-evaluation-session/direct"
                className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors"
              >
                <Award className="h-4 w-4 mr-2" />
                실센터장 1차 평가
              </Link>
            </>
          )}

          {/* ⭐⭐⭐ [수정 2025-10-21] Level 5 원장 전용 버튼 - 세션 열렸을 때만 표시 */}
          {user?.level === 5 && performanceEvaluationSession && (
            <Link
              to="/employee-adjustment-list"
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 transition-colors"
            >
              <Award className="h-4 w-4 mr-2" />
              실센터장 2차 조정평가
            </Link>
          )}

          {!evaluatorLoading && isEvaluator && (
            <>
              <Link
                to="/grade-evaluation"
                className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 transition-colors"
              >
                <Star className="h-4 w-4 mr-2" />
                등급평가
              </Link>
              {/* ✅ 새로 추가: 등급 기준안 모달 버튼 (평가위원용) - 임시 주석처리 */}
              {/* <button
                onClick={() => setShowGradeCriteriaModal(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 sm:py-2 border border-gray-300 text-sm font-medium rounded-md shadow-sm text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 transition-colors"
              >
                <BookOpen className="h-4 w-4 mr-2" />
                등급 기준안
              </button> */}
            </>
          )}
        </div>

        <div className="bg-white shadow overflow-hidden rounded-lg sm:rounded-md">
          <div className="px-3 py-4 sm:px-6 sm:py-5 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <h3 className="text-base sm:text-lg leading-6 font-medium text-gray-900">
                  프로젝트 목록
                </h3>
                <p className="mt-1 max-w-2xl text-sm text-gray-500 hidden sm:block">
                  참여하고 있는 프로젝트들의 현황과 개인 비중입니다.
                </p>

                {/* ⭐⭐⭐ [추가 2025-12-01] Level 3+ 탭 UI */}
                {user?.level && user.level >= 3 && (
                  <div className="mt-4 flex space-x-1 bg-gray-100 p-1 rounded-lg w-fit">
                    <button
                      onClick={() => setActiveProjectTab('my')}
                      className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                        activeProjectTab === 'my'
                          ? 'bg-white text-indigo-600 shadow-sm'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      내 프로젝트
                      {stats.total > 0 && (
                        <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                          activeProjectTab === 'my'
                            ? 'bg-indigo-100 text-indigo-600'
                            : 'bg-gray-200 text-gray-600'
                        }`}>
                          {stats.total}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => setActiveProjectTab('employee')}
                      className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                        activeProjectTab === 'employee'
                          ? 'bg-white text-indigo-600 shadow-sm'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {user.level === 3 && '소속 센터 직원'}
                      {user.level === 4 && '소속 본부 직원'}
                      {user.level === 5 && '전체 직원'}
                      {' '}프로젝트
                      {managerStats.totalProjects > 0 && (
                        <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                          activeProjectTab === 'employee'
                            ? 'bg-indigo-100 text-indigo-600'
                            : 'bg-gray-200 text-gray-600'
                        }`}>
                          {managerStats.totalProjects}
                        </span>
                      )}
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-4">
                {/* ✅ 새로 추가: 연도 선택기 */}
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-700">연도:</span>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                  >
                    {[2024, 2025, 2026].map(year => (
                      <option key={year} value={year}>
                        {year}년
                      </option>
                    ))}
                  </select>
                </div>
                {totalProjects > 0 && (
                  <div className="text-sm text-gray-500">
                    {startItem}-{endItem} / {totalProjects}
                  </div>
                )}
              </div>
            </div>
          </div>
          
          {/* ⭐⭐⭐ [수정 2025-12-01] 탭별 프로젝트 목록 표시 분기 */}
          {(() => {
            // Level 3+ 사용자: 탭에 따라 데이터 선택
            const currentProjects = user?.level && user.level >= 3
              ? (activeProjectTab === 'my' ? projects : employeeProjects)
              : projects;

            return currentProjects.length === 0 ? (
              <div className="text-center py-8 sm:py-12 px-4">
                <FolderOpen className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-gray-400" />
                <h3 className="mt-2 text-sm font-medium text-gray-900">프로젝트가 없습니다</h3>
                <p className="mt-1 text-sm text-gray-500">
                  {user?.level && user.level >= 3 && activeProjectTab === 'employee'
                    ? '소속 직원의 프로젝트가 없습니다.'
                    : '새로운 프로젝트를 등록해보세요.'
                  }
                </p>
              <div className="mt-4 sm:mt-6">
                {(!settingsLoading && isProjectRegistrationAllowed()) ? (
                  <Link
                    to="/project/new"
                    className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    첫 프로젝트 등록
                  </Link>
                ) : (
                  <div className="text-center">
                    <button
                      disabled
                      className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-400 bg-gray-200 cursor-not-allowed"
                    >
                      <XCircle className="h-4 w-4 mr-2" />
                      프로젝트 등록 제한됨
                    </button>
                    <p className="mt-2 text-sm text-red-600">
                      현재 프로젝트 등록이 제한되어 있습니다.
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="divide-y divide-gray-200">
                {/* ⭐⭐⭐ [수정 2025-12-01] 탭별 프로젝트 데이터 분기 */}
                {currentProjects.map((projectData) => {
                  const project = projectData;
                  const employeeName = (user?.level && user.level >= 3 && activeProjectTab === 'employee')
                    ? projectData.users?.name
                    : null;

                  return (
                    <Link
                      key={project.id}
                      to={`/project/${project.id}`}
                      className="block hover:bg-gray-50 px-3 py-4 sm:px-6 transition-colors"
                    >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between mb-2 sm:mb-3">
                          <div className="flex items-center space-x-2 min-w-0 flex-1">
                            <h4 className="text-sm sm:text-base font-medium text-blue-600 truncate">
                              {project.title}
                            </h4>
                            {/* ⭐⭐⭐ [추가 2025-10-17] 관리자급은 PL 이름 표시 */}
                            {employeeName && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 border border-indigo-300 text-indigo-800 whitespace-nowrap">
                                <User className="h-3 w-3 mr-1" />
                                {employeeName}
                              </span>
                            )}
                            <div
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${
                                project.category === '실센터장성과평가'
                                  ? 'bg-purple-100 border-purple-300 text-purple-800'
                                  : ''
                              }`}
                              style={project.category === '실센터장성과평가' ? {} : getCategoryBadgeStyle(project.project_categories?.color || project.category_color || '#6B7280')}
                            >
                              {project.category === '실센터장성과평가' ? (
                                <User className="h-3 w-3 mr-1" />
                              ) : (
                                <Tag className="h-3 w-3 mr-1" />
                              )}
                              {project.project_categories?.name || project.category}
                              {(project.project_categories?.name === '실센터장성과평가' || project.category === '실센터장성과평가') && (
                                <span className="ml-1 text-xs">👔</span>
                              )}
                            </div>
                            {project.personal_weight! > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800 whitespace-nowrap">
                                {project.personal_weight}%
                              </span>
                            )}
                          </div>
                          <div className="flex items-center space-x-2 flex-shrink-0">
                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(project.status)}`}>
                              {getStatusText(project.status)}
                            </span>
                            <ChevronRight className="h-4 w-4 text-gray-400 hidden sm:block" />
                          </div>
                        </div>
                        
                        <div className="flex items-center text-xs sm:text-sm text-gray-500 mb-2 sm:mb-3">
                          <Calendar className="flex-shrink-0 mr-1 h-3 w-3 sm:h-4 sm:w-4" />
                          <span className="truncate">
                            {formatDate(project.start_date)} ~ {formatDate(project.end_date)}
                          </span>
                        </div>
                        
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs sm:text-sm text-gray-500">
                              진행률: {project.progress}%
                            </span>
                            {project.status === 'approved' && (
                              <ProgressPrediction 
                                project={project} 
                                className="flex-shrink-0 text-xs"
                              />
                            )}
                          </div>
                          
                          <div className="w-full bg-gray-200 rounded-full h-1.5 sm:h-2">
                            <div 
                              className="bg-blue-600 h-1.5 sm:h-2 rounded-full transition-all duration-300" 
                              style={{ width: `${project.progress}%` }}
                            />
                          </div>
                        </div>
                        
                        {project.status === 'completed' && (
                          <div className="mt-2 space-y-1">
                            <div className="text-xs sm:text-sm text-gray-500">
                              <span className="font-medium">프로젝트 점수:</span> {(project.final_score || 0).toFixed(1)}/{project.target_score}
                            </div>
                            {project.personal_weight! > 0 && (
                              <div className="text-xs sm:text-sm text-purple-600">
                                <span className="font-medium">개인 기여 점수:</span> {((project.final_score || 0) * (project.personal_weight! / 100)).toFixed(1)}점
                              </div>
                            )}
                          </div>
                        )}

                        {project.personal_weight === 0 && (
                          <div className="mt-2 text-xs text-amber-600">
                            💡 개인 점수 계산을 위해 프로젝트 비중을 설정해주세요
                          </div>
                        )}
                      </div>
                    </div>
                    </Link>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="px-3 py-4 sm:px-6 sm:py-5 border-t border-gray-200">
                  <div className="flex items-center justify-between">
                    <div className="flex sm:hidden">
                      <button
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage === 1}
                        className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="relative inline-flex items-center px-4 py-2 border-t border-b border-gray-300 bg-white text-sm font-medium text-gray-700">
                        {currentPage} / {totalPages}
                      </span>
                      <button
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={currentPage === totalPages}
                        className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="hidden sm:flex items-center justify-between w-full">
                      <div className="text-sm text-gray-700">
                        <span className="font-medium">{startItem}</span>-<span className="font-medium">{endItem}</span> / <span className="font-medium">{totalProjects}</span>개 프로젝트
                      </div>
                      
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => handlePageChange(1)}
                          disabled={currentPage === 1}
                          className="relative inline-flex items-center px-2 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <ChevronsLeft className="h-4 w-4" />
                        </button>
                        
                        <button
                          onClick={() => handlePageChange(currentPage - 1)}
                          disabled={currentPage === 1}
                          className="relative inline-flex items-center px-2 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        
                        {getPageNumbers().map((page) => (
                          <button
                            key={page}
                            onClick={() => handlePageChange(page)}
                            className={`relative inline-flex items-center px-4 py-2 rounded-md border text-sm font-medium transition-colors ${
                              currentPage === page
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-gray-300 bg-white text-gray-500 hover:bg-gray-50'
                            }`}
                          >
                            {page}
                          </button>
                        ))}
                        
                        <button
                          onClick={() => handlePageChange(currentPage + 1)}
                          disabled={currentPage === totalPages}
                          className="relative inline-flex items-center px-2 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                        
                        <button
                          onClick={() => handlePageChange(totalPages)}
                          disabled={currentPage === totalPages}
                          className="relative inline-flex items-center px-2 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <ChevronsRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          );
          })()}
        </div>
      </div>

      <UserProfileEdit 
        isOpen={showProfileEdit} 
        onClose={() => setShowProfileEdit(false)} 
      />

      {/* ✅ 등급 기준안 모달 - 임시 제거됨 */}
    </div>
  );
};

export default Dashboard;
