import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import {
  ArrowLeft,
  Calendar,
  CheckCircle,
  AlertCircle,
  TrendingUp,
  Target,
  Star,
  X,
  Home,
  Eye,
  FileText,
  Download
} from 'lucide-react';

// ✅ 성과평가 세션 인터페이스
interface PerformanceSession {
  id: string;
  name: string;
  year: number;
  is_open: boolean;
  is_finalized: boolean;
  session_type: 'performance';
}

// ⭐⭐⭐ [수정 2025-10-21] 실센터장 인터페이스 (사용자 기반)
interface ManagerUser {
  id: string;
  name: string;
  department: string;
  center: string;
  level: number;
  projectCount: number; // 프로젝트 개수
  evaluatedCount: number; // 현재 본부장이 평가한 개수
  evaluatorCount: number; // 4명 중 몇 명이 평가했는지
  avgScore?: number; // 4명 본부장 평가 평균 (1차 평가 점수)
  projects: ManagerProject[]; // 해당 실센터장의 프로젝트 목록
}

interface ManagerProject {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string | null;
  progress: number;
  status: string;
  created_at: string;
  pl_id: string;
  target_score?: number;
  performance_file_url?: string | null;
  performance_file_name?: string | null;
  performance_file_size?: number | null;
  performance_file_uploaded_at?: string | null;
  project_categories: {
    name: string;
    color: string;
  } | null;
  project_scores?: {
    id: string;
    score_total: number;
    comment?: string;
    reviewer_id: string;
    session_id: string;
    created_at: string;
  }[];
}

const PerformanceEvaluationSession: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { sessionId } = useParams<{ sessionId: string }>();

  // ⭐⭐⭐ [수정 2025-10-21] 세션 목록 관리 추가
  const [sessions, setSessions] = useState<PerformanceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [loadingSessions, setLoadingSessions] = useState(false);

  const [session, setSession] = useState<PerformanceSession | null>(null);
  // ⭐⭐⭐ [수정 2025-10-21] 실센터장 사용자 목록으로 변경
  const [managers, setManagers] = useState<ManagerUser[]>([]);
  const [loading, setLoading] = useState(true);

  // ⭐⭐⭐ [추가 2025-10-22] 세부보기 모달 관련 상태
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailManagerId, setDetailManagerId] = useState<string | null>(null);

  // ✅ Level 4 권한 체크
  useEffect(() => {
    if (!user || user.level !== 4) {
      alert('본부장 권한이 필요합니다.');
      navigate('/dashboard');
      return;
    }
  }, [user, navigate]);

  // ⭐⭐⭐ [수정 2025-10-21] 초기 세션 목록 로드
  useEffect(() => {
    if (user && user.level === 4) {
      loadSessions();
    }
  }, [user]);

  // ⭐⭐⭐ [수정 2025-10-21] 세션 선택 시 프로젝트 로드
  useEffect(() => {
    if (selectedSessionId && user) {
      loadSessionAndProjects();
    }
  }, [selectedSessionId, user]);

  // ⭐⭐⭐ [추가 2025-10-21] 세션 목록 조회
  const loadSessions = async () => {
    try {
      setLoadingSessions(true);
      console.log('🔍 [PerformanceEvaluationSession] 세션 로딩 시작...');

      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .eq('session_type', 'performance')
        .eq('is_open', true)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('❌ [PerformanceEvaluationSession] 세션 로드 실패:', error);
        throw error;
      }

      console.log('📋 [PerformanceEvaluationSession] 조회된 세션 수:', data?.length);

      setSessions(data || []);

      // ⭐⭐⭐ [수정 2025-10-22] URL에서 sessionId가 'direct'이면 첫 번째 세션 자동 선택
      if (data && data.length > 0) {
        if (sessionId && sessionId !== 'direct') {
          // URL에 특정 세션 ID가 있으면 해당 세션 선택
          const targetSession = data.find(s => s.id === sessionId);
          if (targetSession) {
            setSelectedSessionId(targetSession.id);
            console.log('🎯 [PerformanceEvaluationSession] URL에서 세션 선택:', targetSession.id);
          } else {
            setSelectedSessionId(data[0].id);
            console.log('🎯 [PerformanceEvaluationSession] URL 세션 없음, 첫 세션 선택:', data[0].id);
          }
        } else {
          // 'direct' 또는 sessionId 없으면 첫 번째 세션 선택
          setSelectedSessionId(data[0].id);
          console.log('🎯 [PerformanceEvaluationSession] 자동 선택된 세션 ID:', data[0].id);
        }
      } else {
        console.warn('⚠️ [PerformanceEvaluationSession] 활성화된 실적평가 세션이 없습니다.');
        setLoading(false);
      }
    } catch (error) {
      console.error('❌ [PerformanceEvaluationSession] Error loading sessions:', error);
      alert('평가 세션을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoadingSessions(false);
    }
  };

  // ⭐⭐⭐ [완전 재작성 2025-10-21] 실센터장 사용자 목록 조회
  const loadSessionAndProjects = async () => {
    if (!selectedSessionId) return;

    setLoading(true);
    try {
      // 세션 정보 로드
      const { data: sessionData, error: sessionError } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .eq('id', selectedSessionId)
        .eq('session_type', 'performance')
        .single();

      if (sessionError || !sessionData) {
        alert('세션을 찾을 수 없습니다.');
        return;
      }

      if (!sessionData.is_open || sessionData.is_finalized) {
        alert('이 세션은 현재 평가할 수 없습니다.');
        return;
      }

      setSession(sessionData);

      // 1. 모든 Level 3 실센터장 사용자 조회
      console.log('🔍 [PerformanceEvaluationSession] Level 3 사용자 조회 시작...');
      console.log('  - 세션 ID:', selectedSessionId);
      console.log('  - 평가자 ID:', user?.id);
      console.log('  - 평가자 이름:', user?.name);

      const { data: level3Users, error: usersError } = await supabase
        .from('users')
        .select('id, name, department, center, level')
        .eq('level', 3)
        .order('department', { ascending: true })
        .order('name', { ascending: true });

      if (usersError) {
        console.error('❌ [PerformanceEvaluationSession] Level 3 사용자 조회 실패:', usersError);
        setManagers([]);
        return;
      }

      console.log('👥 [PerformanceEvaluationSession] 조회된 Level 3 사용자 수:', level3Users?.length);

      if (!level3Users || level3Users.length === 0) {
        console.warn('⚠️ [PerformanceEvaluationSession] Level 3 사용자가 없습니다.');
        setManagers([]);
        setLoading(false);
        return;
      }

      // ⭐⭐⭐ [추가 2025-11-21] 평가 제외 설정 조회 및 필터링
      let filteredLevel3Users = level3Users;
      try {
        const { data: exclusionSetting } = await supabase
          .from('system_settings')
          .select('setting_value')
          .eq('setting_key', 'evaluation_exclusions')
          .maybeSingle();

        if (exclusionSetting?.setting_value) {
          const exclusions = JSON.parse(exclusionSetting.setting_value);
          // 현재 평가자(user?.id)가 평가할 수 없는 대상 ID 목록
          const excludedTargetIds = exclusions
            .filter((ex: any) => ex.evaluator_id === user?.id)
            .map((ex: any) => ex.target_id);

          if (excludedTargetIds.length > 0) {
            console.log('🚫 [PerformanceEvaluationSession] 평가 제외 대상:', excludedTargetIds);
            filteredLevel3Users = level3Users.filter(u => !excludedTargetIds.includes(u.id));
            console.log('👥 [PerformanceEvaluationSession] 필터링 후 Level 3 사용자 수:', filteredLevel3Users.length);
          }
        }
      } catch (exclusionError) {
        console.warn('⚠️ [PerformanceEvaluationSession] 평가 제외 설정 조회 실패:', exclusionError);
        // 오류 발생 시 필터링 없이 계속 진행
      }

      // 2. 각 Level 3 사용자의 '실센터장성과평가' 프로젝트 조회
      console.log('🔍 [PerformanceEvaluationSession] 실센터장성과평가 프로젝트 조회 시작...');

      // 2-1. 먼저 실센터장성과평가 카테고리 ID 조회
      const { data: categoryData, error: categoryError } = await supabase
        .from('project_categories')
        .select('id')
        .eq('name', '실센터장성과평가')
        .maybeSingle();

      if (categoryError) {
        console.error('❌ [PerformanceEvaluationSession] 카테고리 조회 실패:', categoryError);
      }

      if (!categoryData) {
        console.warn('⚠️ [PerformanceEvaluationSession] "실센터장성과평가" 카테고리가 존재하지 않습니다.');
        console.warn('  - 프로젝트 카테고리 테이블에 "실센터장성과평가" 이름으로 카테고리를 생성해야 합니다.');
      }

      console.log('📁 [PerformanceEvaluationSession] 카테고리 ID:', categoryData?.id);

      let projectsData: any[] = [];
      if (categoryData) {
        // 2-2. 해당 카테고리의 프로젝트 조회 (조인 완전 제거 - 400 오류 해결)
        // ⭐⭐⭐ [수정 2025-11-21] filteredLevel3Users 사용 (평가 제외 대상 필터링)
        const { data, error: projectsError } = await supabase
          .from('projects')
          .select('id, title, description, start_date, end_date, progress, status, created_at, pl_id, category_id, performance_file_url, performance_file_name, performance_file_size, performance_file_uploaded_at')
          .eq('category_id', categoryData.id)
          .in('pl_id', filteredLevel3Users.map(u => u.id));

        if (projectsError) {
          console.error('❌ [PerformanceEvaluationSession] 프로젝트 조회 실패:', projectsError);
        } else if (data && data.length > 0) {
          // 2-3. project_scores를 별도로 조회
          const projectIds = data.map(p => p.id);
          const { data: scores, error: scoresError } = await supabase
            .from('project_scores')
            .select('id, score_total, comment, reviewer_id, session_id, created_at, project_id')
            .in('project_id', projectIds)
            .eq('session_id', selectedSessionId);

          if (scoresError) {
            console.error('❌ [PerformanceEvaluationSession] project_scores 조회 실패:', scoresError);
          }

          // 2-4. 프로젝트와 점수 매핑
          projectsData = data.map(project => ({
            ...project,
            project_scores: (scores || []).filter(s => s.project_id === project.id)
          }));

          console.log('📊 [PerformanceEvaluationSession] 조회된 점수 수:', scores?.length);
        }
      }

      console.log('📊 [PerformanceEvaluationSession] 조회된 프로젝트 수:', projectsData?.length);

      // 3. 프로젝트를 실센터장별로 그룹화
      console.log('🔄 [PerformanceEvaluationSession] 프로젝트 그룹화 시작...');
      const projectsByManager: Record<string, ManagerProject[]> = {};

      (projectsData || []).forEach((project: any) => {
        const userId = project.pl_id;
        if (!projectsByManager[userId]) {
          projectsByManager[userId] = [];
        }
        projectsByManager[userId].push(project);
      });

      // 4. ManagerUser 배열 생성 (프로젝트가 없어도 표시)
      // ⭐⭐⭐ [수정 2025-11-21] filteredLevel3Users 사용 (평가 제외 대상 필터링)
      const managerList: ManagerUser[] = filteredLevel3Users.map(userInfo => {
        const projects = projectsByManager[userInfo.id] || [];

        // 현재 본부장이 평가한 개수 계산
        const evaluatedCount = projects.filter(p =>
          p.project_scores?.some(score =>
            score.reviewer_id === user?.id &&
            score.session_id === selectedSessionId
          )
        ).length;

        // ⭐⭐⭐ 4명의 본부장 평가 평균 계산 (1차 평가 점수)
        // 모든 프로젝트의 모든 본부장 평가를 수집
        const allEvaluatorScores = projects.flatMap(p =>
          (p.project_scores || [])
            .filter(score =>
              score.session_id === selectedSessionId
            )
            .map(score => score.score_total)
        );

        // 4명의 본부장 평가 평균 (1차 평가 점수)
        const avgScore = allEvaluatorScores.length > 0
          ? allEvaluatorScores.reduce((a, b) => a + b, 0) / allEvaluatorScores.length
          : undefined;

        // 4명 중 몇 명이 평가했는지 계산
        const uniqueEvaluators = new Set(
          projects.flatMap(p =>
            (p.project_scores || [])
              .filter(score =>
                score.session_id === selectedSessionId
              )
              .map(score => score.reviewer_id)
          )
        );
        const evaluatorCount = uniqueEvaluators.size;

        console.log(`  📊 ${userInfo.name}: ${projects.length}개 프로젝트, 본부장 ${evaluatorCount}/4명 평가완료, 평균: ${avgScore?.toFixed(1) || 'N/A'}점`);

        return {
          id: userInfo.id,
          name: userInfo.name,
          department: userInfo.department,
          center: userInfo.center,
          level: userInfo.level,
          projectCount: projects.length,
          evaluatedCount,
          evaluatorCount, // 4명 중 몇 명이 평가했는지
          avgScore, // 4명 본부장 평가 평균 (1차 평가 점수)
          projects
        };
      });

      console.log('✅ [PerformanceEvaluationSession] 최종 실센터장 리스트 생성 완료:', managerList.length);
      setManagers(managerList);

    } catch (error) {
      console.error('Error loading session and managers:', error);
      alert('데이터를 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // ⭐⭐⭐ [추가 2025-10-22] 세부보기 모달 열기
  const handleOpenDetailModal = (managerId: string) => {
    setDetailManagerId(managerId);
    setShowDetailModal(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
          <div className="text-gray-600">데이터를 불러오는 중...</div>
        </div>
      </div>
    );
  }

  // ⭐⭐⭐ [수정 2025-10-21] 통계 계산
  const totalManagers = managers.length;
  const fullyEvaluatedManagers = managers.filter(m => m.evaluatedCount === m.projectCount).length;
  const progressPercentage = totalManagers > 0 ? (fullyEvaluatedManagers / totalManagers) * 100 : 0;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ✅ 헤더 */}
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
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">
                {session ? session.name : '실센터장 1차 평가'}
              </h1>
              <span className="hidden sm:inline text-sm text-gray-500">
                Level 3(실센터장)의 성과계약 프로젝트를 평가합니다
              </span>
            </div>
            <div className="bg-emerald-50 px-3 py-2 rounded-lg hidden md:block">
              <div className="text-emerald-800 font-semibold text-sm">1차 평가 단계</div>
              <div className="text-emerald-600 text-xs">Level 4 본부장 평가</div>
            </div>
          </div>
        </div>
      </header>

      {/* ✅ 메인 콘텐츠 */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* ⭐⭐⭐ [추가 2025-10-21] 세션 선택 */}
        {sessions.length > 0 && (
          <div className="bg-white rounded-lg shadow p-4 mb-6">
            <div className="flex items-center space-x-4">
              <label className="text-sm font-medium text-gray-700">평가 세션 선택:</label>
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.year}년)
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* 세션이 없을 때 메시지 */}
        {sessions.length === 0 && !loadingSessions && (
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6">
            <div className="flex">
              <AlertCircle className="h-5 w-5 text-yellow-400" />
              <div className="ml-3">
                <p className="text-sm text-yellow-700">
                  현재 활성화된 실적평가 세션이 없습니다. 관리자에게 문의하세요.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 세션 정보 */}
        {session && (
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">{session.name}</h2>
                <p className="text-gray-600">{session.year}년 성과평가 세션</p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-emerald-600">{fullyEvaluatedManagers}/{totalManagers}</div>
                <div className="text-sm text-gray-500">실센터장 평가 완료</div>
              </div>
            </div>

            {/* 진행률 */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-sm text-gray-500 mb-2">
                <span>전체 진행률</span>
                <span>{progressPercentage.toFixed(1)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progressPercentage}%` }}
                ></div>
              </div>
            </div>
          </div>
        )}

        {/* ⭐⭐⭐ [완전 재작성 2025-10-21] 실센터장 목록 테이블 */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-medium text-gray-900">완료된 프로젝트 목록</h3>
            <p className="text-sm text-gray-500">총 {managers.length}명의 완료된 프로젝트</p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">번호</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">실센터장명</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">평가진행</th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">목표점수</th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">평가상태</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">작업</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {managers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                      <Target className="mx-auto h-12 w-12 text-gray-400 mb-2" />
                      <p>평가할 실센터장이 없습니다.</p>
                    </td>
                  </tr>
                ) : (
                  managers.map((manager, index) => {
                    // ⭐⭐⭐ 평가 진행 현황: 4명의 본부장 중 몇 명이 평가했는지
                    const totalEvaluators = 4; // 본부장 4명
                    const evaluationProgress = `${manager.evaluatorCount}/${totalEvaluators}`;

                    // 4명 모두 평가 완료 여부
                    const isFullyEvaluated = manager.evaluatorCount === totalEvaluators;
                    const hasNoProjects = manager.projectCount === 0;

                    return (
                      <tr key={manager.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{index + 1}</td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{manager.name}</div>
                          <div className="text-xs text-gray-500">{manager.department}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 font-medium">{evaluationProgress}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center">
                            <Target className="h-4 w-4 mr-1 text-emerald-600" />
                            <span className="text-sm font-semibold text-emerald-600">100점</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          {hasNoProjects ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                              <AlertCircle className="h-3 w-3 mr-1" />
                              프로젝트 없음
                            </span>
                          ) : isFullyEvaluated ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              1차 평가완료 ({manager.avgScore?.toFixed(1)}점)
                            </span>
                          ) : manager.evaluatorCount > 0 ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                              1차 평가중 (평균: {manager.avgScore?.toFixed(1) || 'N/A'}점)
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                              평가대기
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <button
                            onClick={() => handleOpenDetailModal(manager.id)}
                            className="inline-flex items-center px-3 py-1.5 border border-gray-300 text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50"
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            세부보기
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ⭐⭐⭐ [수정 2025-10-22] 세부보기 모달 - 실센터장 프로젝트 상세 정보 */}
      {showDetailModal && detailManagerId && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-6xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              {/* 헤더 */}
              <div className="flex items-center justify-between mb-4 border-b pb-4">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">
                    {managers.find(m => m.id === detailManagerId)?.name} - 실센터장성과평가
                  </h3>
                  <p className="text-sm text-gray-600 mt-1">
                    프로젝트 상세 내용을 확인하고 평가하세요
                  </p>
                </div>
                <button
                  onClick={() => {
                    setShowDetailModal(false);
                    setDetailManagerId(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              {/* 프로젝트 상세 정보 및 평가 */}
              <ManagerProjectDetail
                managerId={detailManagerId}
                sessionId={selectedSessionId}
                onEvaluationComplete={() => {
                  setShowDetailModal(false);
                  setDetailManagerId(null);
                  loadSessionAndProjects(); // 데이터 새로고침
                }}
              />

              {/* 푸터 */}
              <div className="mt-6 flex justify-end border-t pt-4">
                <button
                  onClick={() => {
                    setShowDetailModal(false);
                    setDetailManagerId(null);
                  }}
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
  );
};

// ⭐⭐⭐ [수정 2025-10-22] 실센터장 프로젝트 상세 정보 및 평가 컴포넌트
interface ManagerProjectDetailProps {
  managerId: string;
  sessionId: string;
  onEvaluationComplete?: () => void;
}

const ManagerProjectDetail: React.FC<ManagerProjectDetailProps> = ({ managerId, sessionId, onEvaluationComplete }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ManagerProject[]>([]);
  const [selectedProject, setSelectedProject] = useState<ManagerProject | null>(null);
  const [showEvalModal, setShowEvalModal] = useState(false);
  const [evaluationForm, setEvaluationForm] = useState({ score: 0, comment: '' });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadManagerProjects();
  }, [managerId, sessionId]);

  const loadManagerProjects = async () => {
    setLoading(true);
    try {
      // 실센터장성과평가 카테고리의 프로젝트 조회
      console.log('🔍 [ManagerProjectDetail] 프로젝트 조회 시작...');
      console.log('  - Manager ID:', managerId);
      console.log('  - Session ID:', sessionId);

      // 1. 먼저 실센터장성과평가 카테고리 ID 조회
      const { data: categoryData, error: categoryError } = await supabase
        .from('project_categories')
        .select('id')
        .eq('name', '실센터장성과평가')
        .maybeSingle();

      if (categoryError) {
        console.error('❌ [ManagerProjectDetail] 카테고리 조회 실패:', categoryError);
        setProjects([]);
        setLoading(false);
        return;
      }

      if (!categoryData) {
        console.warn('⚠️ [ManagerProjectDetail] "실센터장성과평가" 카테고리가 존재하지 않습니다.');
        console.warn('  - 프로젝트 카테고리 테이블에 "실센터장성과평가" 이름으로 카테고리를 생성해야 합니다.');
        setProjects([]);
        setLoading(false);
        return;
      }

      console.log('📁 [ManagerProjectDetail] 카테고리 ID:', categoryData.id);

      // 2. 해당 카테고리의 프로젝트 조회 (조인 완전 제거 - 400 오류 해결)
      const { data, error } = await supabase
        .from('projects')
        .select('id, title, description, start_date, end_date, progress, status, created_at, pl_id, target_score, category_id, performance_file_url, performance_file_name, performance_file_size, performance_file_uploaded_at')
        .eq('category_id', categoryData.id)
        .eq('pl_id', managerId);

      if (error) throw error;

      console.log('📊 [ManagerProjectDetail] 조회된 프로젝트 수:', data?.length);
      console.log('📋 [ManagerProjectDetail] 프로젝트 데이터:', data);

      // 3. project_scores를 별도로 조회
      const projectIds = (data || []).map(p => p.id);
      let scoresData: any[] = [];

      if (projectIds.length > 0) {
        const { data: scores, error: scoresError } = await supabase
          .from('project_scores')
          .select('id, score_total, comment, reviewer_id, session_id, created_at, project_id')
          .in('project_id', projectIds)
          .eq('session_id', sessionId);

        if (scoresError) {
          console.error('❌ [ManagerProjectDetail] project_scores 조회 실패:', scoresError);
        } else {
          scoresData = scores || [];
          console.log('📊 [ManagerProjectDetail] 조회된 점수 수:', scoresData.length);
        }
      }

      // 4. 프로젝트와 점수 매핑
      const formattedData = (data || []).map((project: any) => ({
        ...project,
        project_categories: { name: '실센터장성과평가', color: '#8B5CF6' },
        project_scores: scoresData.filter(s => s.project_id === project.id)
      }));

      setProjects(formattedData);
    } catch (error) {
      console.error('❌ [ManagerProjectDetail] Error loading manager projects:', error);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  const openEvaluationModal = async (project: ManagerProject) => {
    // 프로젝트 미등록자 여부 확인
    const isNoProject = project.id.startsWith('no-project-');

    if (isNoProject) {
      // ⭐⭐⭐ 프로젝트 미등록자: user_evaluations 테이블에서 기존 평가 조회
      console.log('🔍 [미등록자 평가 모달] 기존 평가 조회 시작:', {
        userId: managerId,
        reviewerId: user?.id,
        sessionId,
        phase: 1
      });

      const { data: existingEval, error } = await supabase
        .from('user_evaluations')
        .select('score, comment')
        .eq('user_id', managerId)
        .eq('reviewer_id', user?.id)
        .eq('session_id', sessionId)
        .eq('phase', 1)
        .maybeSingle();

      if (error) {
        console.error('❌ [미등록자 평가 모달] 기존 평가 조회 실패:', error);
      }

      if (existingEval) {
        console.log('✅ [미등록자 평가 모달] 기존 평가 발견:', existingEval);
        setEvaluationForm({
          score: existingEval.score || 0,
          comment: existingEval.comment || ''
        });
      } else {
        console.log('ℹ️ [미등록자 평가 모달] 기존 평가 없음');
        setEvaluationForm({ score: 0, comment: '' });
      }
    } else {
      // 일반 프로젝트: project_scores에서 기존 평가 조회
      const existingScore = project.project_scores?.find(
        score => score.reviewer_id === user?.id &&
                score.session_id === sessionId
      );

      setEvaluationForm({
        score: existingScore?.score_total || 0,
        comment: existingScore?.comment || ''
      });
    }

    setSelectedProject(project);
    setShowEvalModal(true);
  };

  const handleEvaluationSubmit = async () => {
    if (!selectedProject || !user) return;

    if (evaluationForm.score < 0 || evaluationForm.score > 100) {
      alert('점수는 0~100점 사이로 입력해주세요.');
      return;
    }

    // 점수 검증
    const score = evaluationForm.score;
    const comment = evaluationForm.comment.trim();

    if (score >= 85 || score < 50) {
      if (comment === '') {
        alert(`${score >= 85 ? '85점 이상의 우수 평가' : '50점 미만의 저조 평가'}는 반드시 평가 근거를 작성해야 합니다.`);
        return;
      }
      if (comment.length < 10) {
        alert('평가 근거를 최소 10자 이상 상세히 작성해주세요.');
        return;
      }
    }

    try {
      setSubmitting(true);

      // 프로젝트 미등록자인 경우 (ID가 no-project-로 시작)
      const isNoProject = selectedProject.id.startsWith('no-project-');

      if (isNoProject) {
        // ⭐⭐⭐ 프로젝트 미등록자: user_evaluations 테이블에 저장
        console.log('📝 [프로젝트 미등록자 평가] 시작:', {
          userId: managerId,
          evaluatorId: user.id,
          sessionId,
          score,
          comment,
          phase: 1
        });

        // 기존 평가 확인
        const { data: existingEval, error: checkError } = await supabase
          .from('user_evaluations')
          .select('id')
          .eq('user_id', managerId)
          .eq('reviewer_id', user.id)
          .eq('session_id', sessionId)
          .eq('phase', 1)
          .maybeSingle();

        if (checkError) {
          console.error('❌ [미등록자 평가] 기존 평가 확인 실패:', checkError);
          throw checkError;
        }

        if (existingEval) {
          // 기존 평가 업데이트
          console.log('🔄 [미등록자 평가] 기존 평가 업데이트:', existingEval.id);
          const { error } = await supabase
            .from('user_evaluations')
            .update({
              score,
              comment: comment || null,
              reason: '프로젝트 미등록'
            })
            .eq('id', existingEval.id);

          if (error) {
            console.error('❌ [미등록자 평가] 업데이트 실패:', error);
            throw error;
          }
          console.log('✅ [미등록자 평가] 업데이트 완료');
        } else {
          // 새 평가 생성
          console.log('➕ [미등록자 평가] 새 평가 생성');
          const { error } = await supabase
            .from('user_evaluations')
            .insert({
              user_id: managerId,
              reviewer_id: user.id,
              session_id: sessionId,
              phase: 1,
              score,
              comment: comment || null,
              reason: '프로젝트 미등록'
            });

          if (error) {
            console.error('❌ [미등록자 평가] 생성 실패:', error);
            throw error;
          }
          console.log('✅ [미등록자 평가] 생성 완료');
        }

        alert('프로젝트 미등록자 평가가 성공적으로 저장되었습니다!');
      } else {
        // 일반 프로젝트 평가
        // 기존 점수 확인
        const existingScore = selectedProject.project_scores?.find(
          s => s.reviewer_id === user?.id &&
              s.session_id === sessionId
        );

        if (existingScore) {
          // 기존 점수 업데이트
          const { error } = await supabase
            .from('project_scores')
            .update({ score_total: score, comment: comment || null })
            .eq('id', existingScore.id);

          if (error) throw error;
        } else {
          // 새 점수 생성
          const { error } = await supabase
            .from('project_scores')
            .insert({
              project_id: selectedProject.id,
              reviewer_id: user?.id,
              session_id: sessionId,
              score_total: score,
              comment: comment || null,
              status: 'submitted'
            });

          if (error) throw error;
        }

        alert('프로젝트 평가가 성공적으로 저장되었습니다!');
      }

      setShowEvalModal(false);
      setSelectedProject(null);
      setEvaluationForm({ score: 0, comment: '' });
      await loadManagerProjects(); // 데이터 새로고침
    } catch (error) {
      console.error('Error saving evaluation:', error);
      alert('평가 저장 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const closeModal = () => {
    setShowEvalModal(false);
    setSelectedProject(null);
    setEvaluationForm({ score: 0, comment: '' });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  // 프로젝트가 없는 경우에도 최저 점수로 평가 가능
  if (projects.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="max-w-md mx-auto bg-yellow-50 border-2 border-yellow-200 rounded-lg p-6">
          <AlertCircle className="mx-auto h-16 w-16 text-yellow-500 mb-4" />
          <h3 className="text-xl font-bold text-gray-900 mb-2">프로젝트 미등록</h3>
          <p className="text-gray-700 mb-4">
            이 실센터장은 성과평가 프로젝트를 등록하지 않았습니다.
          </p>
          <p className="text-sm text-gray-600 mb-6">
            프로젝트 미등록자는 자동으로 0점 처리됩니다.
          </p>
          <button
            onClick={async () => {
              if (!user || !managerId || !sessionId) return;

              const confirmed = window.confirm(
                '프로젝트 미등록 실센터장을 0점으로 평가하시겠습니까?\n\n평가 의견: "프로젝트 미등록으로 0점 처리"'
              );

              if (!confirmed) return;

              try {
                console.log('📝 [미등록자 자동 0점 처리] 시작:', {
                  userId: managerId,
                  reviewerId: user.id,
                  sessionId,
                  score: 0
                });

                // 기존 평가 확인
                const { data: existingEval, error: checkError } = await supabase
                  .from('user_evaluations')
                  .select('id')
                  .eq('user_id', managerId)
                  .eq('reviewer_id', user.id)
                  .eq('session_id', sessionId)
                  .eq('phase', 1)
                  .maybeSingle();

                if (checkError) {
                  console.error('❌ [미등록자 평가] 확인 실패:', checkError);
                  throw checkError;
                }

                if (existingEval) {
                  // 업데이트
                  const { error } = await supabase
                    .from('user_evaluations')
                    .update({
                      score: 0,
                      comment: '프로젝트 미등록으로 0점 처리',
                      reason: '프로젝트 미등록'
                    })
                    .eq('id', existingEval.id);

                  if (error) throw error;
                  console.log('✅ [미등록자 평가] 0점 업데이트 완료');
                } else {
                  // 새로 생성
                  const { error } = await supabase
                    .from('user_evaluations')
                    .insert({
                      user_id: managerId,
                      reviewer_id: user.id,
                      session_id: sessionId,
                      phase: 1,
                      score: 0,
                      comment: '프로젝트 미등록으로 0점 처리',
                      reason: '프로젝트 미등록'
                    });

                  if (error) throw error;
                  console.log('✅ [미등록자 평가] 0점 생성 완료');
                }

                alert('프로젝트 미등록자를 0점으로 평가하였습니다.');
                await loadManagerProjects(); // 데이터 새로고침
              } catch (error) {
                console.error('❌ [미등록자 평가] 저장 실패:', error);
                alert('평가 저장 중 오류가 발생했습니다.');
              }
            }}
            className="bg-red-600 text-white px-6 py-3 rounded-md text-sm font-medium hover:bg-red-700 transition-colors flex items-center mx-auto"
          >
            <Star className="h-4 w-4 mr-2" />
            미등록자 0점 처리
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* 프로젝트 목록 */}
      <div className="space-y-4">
        {projects.map((project) => {
          const myScore = project.project_scores?.find(
            score => score.reviewer_id === user?.id &&
                    score.session_id === sessionId
          );

          return (
            <div key={project.id} className="border rounded-lg overflow-hidden">
              {/* 프로젝트 헤더 */}
              <div className="bg-gradient-to-r from-emerald-50 to-blue-50 px-6 py-4 border-b">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">{project.title}</h3>
                    <div className="flex items-center space-x-4 text-sm text-gray-600">
                      <div className="flex items-center">
                        <Calendar className="h-4 w-4 mr-1 text-gray-500" />
                        <span>기간: {new Date(project.start_date).toLocaleDateString()} ~ {project.end_date ? new Date(project.end_date).toLocaleDateString() : '진행중'}</span>
                      </div>
                      <div className="flex items-center">
                        <Target className="h-4 w-4 mr-1 text-blue-500" />
                        <span>목표점수: <span className="font-semibold text-blue-600">{project.target_score || 100}점</span></span>
                      </div>
                    </div>
                  </div>
                  <div className="ml-4">
                    {myScore ? (
                      <div className="bg-green-100 px-4 py-2 rounded-lg text-center">
                        <div className="flex items-center">
                          <Star className="h-5 w-5 mr-1 text-green-600" />
                          <span className="text-xl font-bold text-green-600">{myScore.score_total}점</span>
                        </div>
                        <div className="text-xs text-green-700 mt-1">평가완료</div>
                      </div>
                    ) : (
                      <div className="bg-yellow-100 px-4 py-2 rounded-lg text-center">
                        <div className="text-sm font-semibold text-yellow-800">평가대기</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 프로젝트 상세 내용 */}
              <div className="px-6 py-4 bg-white">
                <div className="mb-4">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">설명:</h4>
                  <div className="text-sm text-gray-800 whitespace-pre-wrap bg-gray-50 p-4 rounded-lg border">
                    {project.description}
                  </div>
                </div>

                {/* ⭐⭐⭐ 실적 파일 섹션 추가 */}
                <div className="mb-4">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center">
                    <FileText className="h-4 w-4 mr-1 text-purple-600" />
                    프로젝트 실적 파일
                  </h4>
                  {project.performance_file_url ? (
                    <div className="bg-purple-50 border-2 border-purple-200 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <FileText className="h-8 w-8 text-red-500" />
                          <div>
                            <p className="text-sm font-medium text-gray-900">
                              {project.performance_file_name}
                            </p>
                            <p className="text-xs text-gray-500">
                              {project.performance_file_size ? `${(project.performance_file_size / 1024).toFixed(1)} KB` : ''} •
                              {project.performance_file_uploaded_at ? ` 업로드: ${new Date(project.performance_file_uploaded_at).toLocaleDateString()}` : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => window.open(project.performance_file_url!, '_blank')}
                          className="flex items-center px-3 py-1.5 bg-purple-600 text-white rounded-md hover:bg-purple-700 transition-colors text-sm"
                        >
                          <Download className="h-4 w-4 mr-1" />
                          다운로드
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-gray-50 border-2 border-gray-200 rounded-lg p-4 text-center">
                      <FileText className="h-12 w-12 text-gray-300 mx-auto mb-2" />
                      <p className="text-sm text-gray-500">업로드된 실적 파일이 없습니다</p>
                      <p className="text-xs text-gray-400 mt-1">PL이 실적 파일을 업로드하지 않았습니다</p>
                    </div>
                  )}
                </div>

                {/* 기존 평가 의견 표시 */}
                {myScore && myScore.comment && (
                  <div className="mb-4">
                    <h4 className="text-sm font-semibold text-gray-700 mb-2">내 평가 의견:</h4>
                    <div className="text-sm text-gray-800 bg-blue-50 p-4 rounded-lg border border-blue-200">
                      {myScore.comment}
                    </div>
                  </div>
                )}

                {/* 평가 버튼 */}
                <div className="flex justify-end mt-4">
                  <button
                    onClick={async () => await openEvaluationModal(project)}
                    className="bg-emerald-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-emerald-700 transition-colors flex items-center"
                  >
                    <Star className="h-4 w-4 mr-1" />
                    {myScore ? '평가수정' : '평가하기'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 평가 모달 */}
      {showEvalModal && selectedProject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-4">프로젝트 평가</h3>

              {/* 프로젝트 정보 */}
              <div className="bg-gray-50 rounded-lg p-4 mb-6">
                <h4 className="font-semibold text-gray-900 mb-2">{selectedProject.title}</h4>
                <div className="text-sm text-gray-600 space-y-1">
                  <p><span className="font-medium">설명:</span> {selectedProject.description}</p>
                  <p><span className="font-medium">목표점수:</span> {selectedProject.target_score || 100}점</p>
                  <p><span className="font-medium">기간:</span> {new Date(selectedProject.start_date).toLocaleDateString()} ~ {selectedProject.end_date ? new Date(selectedProject.end_date).toLocaleDateString() : '진행중'}</p>
                </div>
              </div>

              {/* 평가 입력 폼 */}
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    평가 점수 (0~100점)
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
                  {(evaluationForm.score >= 85 || evaluationForm.score < 50) && (
                    <p className={`text-xs mt-1 ${evaluationForm.comment.trim().length >= 10 ? 'text-green-600' : 'text-red-600'}`}>
                      {evaluationForm.comment.trim().length}/10자
                    </p>
                  )}
                </div>
              </div>

              {/* 버튼 */}
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={closeModal}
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
    </>
  );
};

export default PerformanceEvaluationSession;
