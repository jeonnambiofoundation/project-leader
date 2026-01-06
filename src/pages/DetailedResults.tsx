import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
// ⭐⭐⭐ [추가 2025-12-22] 평가 결과 공개 관리
import { getEvaluationResultsAccess } from '../lib/EvaluationResultsAccess';
import { Link, useSearchParams, useNavigate } from 'react-router-dom'; // ✅ 새로 추가: useNavigate
import {
  ArrowLeft,
  BarChart3,
  FileText,
  Trophy,
  Target,
  Calculator,
  Printer,
  Home, // ✅ 새로 추가: 홈 아이콘
  Lock // ⭐⭐⭐ [추가 2025-12-22] 잠금 아이콘
} from 'lucide-react';

/** 프로젝트 레코드 (DB + 계산용) */
interface ProjectResult {
  id: string;
  title: string;
  personal_weight: number;      // 개인 비중(%) - (계산에 미사용, 화면표시만)
  contribution_weight: number;  // 기여도(0~1) - 가산점에 반영(옵션)
  target_grade: string;         // 목표 등급(S~D) - 신청 등급
  final_grade?: string | null;  // ✅ 새로 추가: 확정 등급 (평가 완료 후)
  actual_score: number;         // ✅ 수정: 등급심사 점수 (project_results.avg_score 우선)
  performance_score: number;    // ✅ 새로 추가: 실적평가 점수 (project_evaluations.score)
  status: string;
  category: string;             // 'other'면 고유업무
  pl_id: string;                // ✅ 새로 추가: PL 사용자 ID
  pl_name: string;              // ✅ 새로 추가: PL 이름
}

/** 화면표시/계산용 */
interface GradeResult {
  projectName: string;
  isOther: boolean;       // 고유업무 여부
  weight: number;         // 개인 비중(%) - (계산에 미사용)
  contribution: number;   // 기여도(0~1) - 가산점에 반영(옵션)
  targetGrade: string;    // 목표등급(S~D) - 신청 등급
  finalGrade?: string | null; // ✅ 새로 추가: 확정 등급
  actualGrade: string;    // ✅ 새로 추가: 실제 사용 등급 (확정등급 || 신청등급)
  gradeStatus: 'pending' | 'confirmed'; // ✅ 새로 추가: 등급 상태
  evaluatorScore: number; // ✅ 수정: 실적평가 점수(0~100)
  plLabel: string;        // ✅ 새로 추가: PL 표시 라벨 ("PL" 또는 "(이름)")

  /** 표시 편의를 위한 중간값들 */
  baseScore?: number;     // 고유업무에서 발생하는 기반점수(최대 0.65)
  rawGradeWeight?: number;// 등급가중치(예: S=1, A=0.8 ...)
  rawScoreRatio?: number; // evaluatorScore/100 (0~1)
  bonus?: number;         // 프로젝트 가산점(= 등급가중치×점수비율×0.1×기여도)
}

const DetailedResults: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate(); // ✅ 새로 추가: navigate 함수
  // ✅ 새로 추가: URL 파라미터에서 userId 가져오기
  const [searchParams] = useSearchParams();
  const targetUserId = searchParams.get('userId');

  const [projects, setProjects] = useState<ProjectResult[]>([]);
  const [gradeResults, setGradeResults] = useState<GradeResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalScore, setTotalScore] = useState(0);   // 최종 점수(고유업무 기반 + 가산점 합)
  const [totalWeight, setTotalWeight] = useState(0); // 개인 비중 합(표시용)
  const [finalGrade, setFinalGrade] = useState('');  // 최종 등급(S~D)

  // ✅ 새로 추가: 연도별 필터링 상태
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  
  // ✅ 새로 추가: 조회 대상 사용자 정보
  const [targetUser, setTargetUser] = useState<any>(null);
  const currentUserId = targetUserId || user?.id; // 파라미터가 있으면 해당 사용자, 없으면 본인
  // ⭐⭐⭐ [추가 2025-12-22] 평가 결과 공개 권한 State
  const [accessRights, setAccessRights] = useState({
    isAdmin: false,
    canViewGrade: false,
    canViewPhase1: false,
    canViewPhase2: false,
    canViewContributions: false
  });

  /** 목표등급 가중치 (기관 정책 고정값) */
  const gradeValues = {
    S: 1.0,
    A: 0.8,
    B: 0.65,
    C: 0.5,
    D: 0.3
  } as const;

  /** 프로젝트 가산점 계수: S 100점일 때 +0.1, A 100점일 때 +0.08 등 */
  const BONUS_FACTOR = 0.1;

  useEffect(() => {
    fetchDetailedResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, selectedYear]); // ✅ 새로 추가: selectedYear 의존성 추가

  // ⭐⭐⭐ [추가 2025-12-22] 평가 결과 공개 권한 확인
  useEffect(() => {
    const checkAccessRights = async () => {
      if (!user?.id) return;

      try {
        const rights = await getEvaluationResultsAccess(user.id);
        setAccessRights(rights);
        console.log('평가 결과 공개 권한:', rights);
      } catch (error) {
        console.error('평가 결과 공개 권한 확인 오류:', error);
        setAccessRights({
          isAdmin: false,
          canViewGrade: false,
          canViewPhase1: false,
          canViewPhase2: false,
          canViewContributions: false
        });
      }
    };

    checkAccessRights();
  }, [user?.id]);

  /** ✅ 등급 배지 컴포넌트: S=빨강, A=보라, B=파랑, C=초록, D=회색 */
  const GradeBadge: React.FC<{ grade: string }> = ({ grade }) => {
    const g = (grade || '-').toUpperCase() as 'S' | 'A' | 'B' | 'C' | 'D' | '-';
    const map: Record<typeof g, string> = {
      S: 'bg-red-600 text-white border-red-700',
      A: 'bg-purple-600 text-white border-purple-700',
      B: 'bg-blue-600 text-white border-blue-700',
      C: 'bg-green-600 text-white border-green-700',
      D: 'bg-gray-600 text-white border-gray-700',
      '-': 'bg-gray-300 text-gray-700 border-gray-400'
    };
    return (
      <span
        aria-label={`최종 등급 ${g}`}
        className={`grade-badge inline-flex items-center justify-center w-8 h-8 rounded-full border font-bold text-sm shadow-sm ${map[g]}`}
        title={`최종 등급: ${g}`}
      >
        {g}
      </span>
    );
  };

  /** DB에서 개인 프로젝트 + 관리자평가 점수(최신 1건) 가져오기 */
  const fetchDetailedResults = async () => {
    if (!currentUserId) return;

    setLoading(true);
    try {
      // ✅ 새로 추가: 대상 사용자 정보 가져오기
      if (targetUserId) {
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('id, name, email, department, center, level')
          .eq('id', targetUserId)
          .single();
        
        if (userError || !userData) {
          console.error('User not found:', userError);
          setLoading(false);
          return;
        }
        setTargetUser(userData);
      }

      // ✅ 수정: project_results 테이블과 조인하여 확정된 등급 가져오기 + PL 정보 추가
      const query = supabase
        .from('project_members')
        .select(`
          personal_weight,
          contribution_weight,
          projects!inner (
            id,
            title,
            target_grade,
            status,
            pl_id,
            project_categories ( name ),
            project_evaluations ( score, created_at ),
            project_results ( final_grade, avg_score ),
            users:pl_id ( name )
          )
        `)
        .eq('user_id', currentUserId)
        .in('projects.status', ['approved', 'completed'])
        .gte('projects.created_at', `${selectedYear}-01-01`) // ✅ 새로 추가: 연도별 필터링
        .lt('projects.created_at', `${selectedYear + 1}-01-01`) // ✅ 새로 추가: 연도별 필터링
        // ✅ 수정: 비중 0인 프로젝트도 표시하도록 필터 제거
        .gte('personal_weight', 0)
        // 하위(projects.project_evaluations) 최신 1건만
        .order('created_at', {
          referencedTable: 'projects.project_evaluations',
          ascending: false
        })
        .limit(1, {
          referencedTable: 'projects.project_evaluations'
        })
        // ✅ 새로 추가: project_results도 최신 1건만
        .order('created_at', {
          referencedTable: 'projects.project_results',
          ascending: false
        })
        .limit(1, {
          referencedTable: 'projects.project_results'
        });

      const { data: memberProjects, error } = await query;

      if (error) {
        console.error('❌ Query error:', error);
        resetViewState();
        return;
      }
      if (!memberProjects) {
        resetViewState();
        return;
      }

      // ✅ 수정: 확정된 등급 정보 포함하여 매핑
      const mapped: ProjectResult[] = (memberProjects as any[]).map((mp) => {
        // ✅ 수정: 등급심사 점수와 실적평가 점수 분리
        const gradeEvalScore = mp.projects?.project_results?.[0]?.avg_score ?? 0;  // 등급심사 점수
        const performanceScore = mp.projects?.project_evaluations?.[0]?.score ?? 0; // 실적평가 점수
        const finalGrade = mp.projects?.project_results?.[0]?.final_grade || null;

        // ✅ 등급심사 점수: 1차 심사 결과가 있으면 avg_score 사용, 없으면 실적평가 점수로 폴백
        const actualScore = gradeEvalScore > 0 ? gradeEvalScore : performanceScore;

        return {
          id: mp.projects?.id,
          title: mp.projects?.title,
          personal_weight: mp.personal_weight ?? 0,          // (표시만)
          contribution_weight: mp.contribution_weight ?? 0,  // 가산점에 반영(옵션)
          target_grade: mp.projects?.target_grade,
          final_grade: finalGrade,                           // ✅ 새로 추가: 확정 등급
          actual_score: actualScore,                         // ✅ 수정: 등급심사 점수 (등급 결정용)
          performance_score: performanceScore,               // ✅ 새로 추가: 실적평가 점수 (표시용)
          status: mp.projects?.status,
          category: mp.projects?.project_categories?.name || '미분류',
          pl_id: mp.projects?.pl_id || '',                   // ✅ 새로 추가: PL ID
          pl_name: mp.projects?.users?.name || '알 수 없음'   // ✅ 새로 추가: PL 이름
        } as ProjectResult;
      });

      setProjects(mapped);
      calculateNewScoring(mapped);
    } catch (err) {
      console.error('💥 Error in fetchDetailedResults:', err);
      resetViewState();
    } finally {
      setLoading(false);
    }
  };

  /** 에러/초기화 시 화면 상태 리셋 */
  const resetViewState = () => {
    setProjects([]);
    setGradeResults([]);
    setTotalWeight(0);
    setTotalScore(0);
    setFinalGrade('-');
  };

  /**
   * 새 점수체계
   * - personal_weight 미사용
   * - 고유업무(other): 기반점수 = 0.65 × (관리자점수/100) × 기여도
   *   (부서 이동 시 각 부서별 기여도만큼 점수 합산, 전체 합은 최대 0.65)
   * - 프로젝트(S~D): 가산점 = 등급가중치 × (관리자점수/100) × BONUS_FACTOR × 기여도(옵션)
   * - 최종점수 = 고유업무 기반점수 + 모든 프로젝트 가산점의 합
   */
  const calculateNewScoring = (projectData: ProjectResult[]) => {
    const results: GradeResult[] = [];

    let totalWeightSum = 0;     // 표시용
    let baseFromOther = 0;      // 고유업무(최대 0.65)
    let sumBonuses = 0;         // 프로젝트 가산점 합

    projectData.forEach((project) => {
      const isOther =
        project.category?.toLowerCase?.() === 'other' ||
        project.title?.toLowerCase?.().includes('other');

      // ✅ 수정: 확정된 등급 우선 사용, 없으면 신청 등급 사용
      const finalGrade = project.final_grade;
      const actualGrade = finalGrade || project.target_grade || 'D';
      const gradeStatus: 'pending' | 'confirmed' = finalGrade ? 'confirmed' : 'pending';
      
      const evaluatorScore = Number(project.performance_score ?? 0); // ✅ 수정: 실적평가 점수 사용
      const scoreRatio = clamp01(evaluatorScore / 100);
      const gradeWeight = gradeValues[actualGrade as keyof typeof gradeValues] ?? 0;
      const contribution = clamp01(project.contribution_weight ?? 1); // 기여도 없으면 1로 처리

      totalWeightSum += project.personal_weight ?? 0;

      // ✅ 새로 추가: PL 라벨 생성 로직
      const plLabel = project.pl_id === currentUserId ? 'PL' : `(${project.pl_name})`;

      const displayName = isOther
        ? `${project.title} (Other)`
        : project.title;

      if (isOther) {
        // ✅ 수정: 고유업무 기반점수 = 0.65 × 점수비율 × 기여도
        const baseScore = 0.65 * scoreRatio * contribution;
        // ✅ 수정: 여러 other가 있을 경우 합산 (부서 이동 대응)
        baseFromOther += baseScore;

        results.push({
          projectName: displayName,
          isOther: true,
          weight: project.personal_weight ?? 0,
          contribution, // ✅ 수정: 실제 기여도 반영
          targetGrade: project.target_grade,  // ✅ 신청 등급
          finalGrade: project.final_grade,    // ✅ 확정 등급
          actualGrade: 'B', // 고유업무는 B 상한 개념
          gradeStatus,      // ✅ 등급 상태
          evaluatorScore,
          plLabel,          // ✅ 새로 추가: PL 라벨
          baseScore,
          rawGradeWeight: 0.65,
          rawScoreRatio: scoreRatio,
          bonus: 0
        });
      } else {
        // 프로젝트 가산점: 등급가중치 × 점수비율 × 0.1 × 기여도
        const bonus = gradeWeight * scoreRatio * BONUS_FACTOR * contribution;
        sumBonuses += bonus;

        results.push({
          projectName: displayName,
          isOther: false,
          weight: project.personal_weight ?? 0,
          contribution,
          targetGrade: project.target_grade,  // ✅ 신청 등급
          finalGrade: project.final_grade,    // ✅ 확정 등급
          actualGrade,                        // ✅ 실제 사용 등급 (확정 || 신청)
          gradeStatus,                        // ✅ 등급 상태
          evaluatorScore,
          plLabel,                            // ✅ 새로 추가: PL 라벨
          rawGradeWeight: gradeWeight,
          rawScoreRatio: scoreRatio,
          bonus
        });
      }
    });

    const finalTotal = baseFromOther + sumBonuses;

    setGradeResults(results);
    setTotalWeight(totalWeightSum);
    setTotalScore(finalTotal);
    setFinalGrade(getGradeFromValue(finalTotal));
  };

  /** 총합 값(0~1 스케일) → 최종등급 */
  const getGradeFromValue = (value: number): string => {
    if (!value || value <= 0) return '-';
    if (value >= 0.9) return 'S';
    if (value >= 0.8) return 'A';
    if (value >= 0.65) return 'B';
    if (value >= 0.5) return 'C';
    return 'D';
  };

  /** 인쇄 */
  const handlePrint = () => window.print();

  /** 유틸 */
  const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto" />
          <p className="mt-4 text-gray-600">세부결과를 계산하는 중...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* 인쇄용 스타일 */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-only { display: block !important; }
          @page { margin: 1cm; size: A4; }
          body, .bg-gray-50, .bg-white, .bg-blue-50 {
            background: white !important; color: black !important;
          }
          .shadow, .shadow-sm { box-shadow: none !important; }
          table { border-collapse: collapse !important; }
          th, td { border: 1px solid #000 !important; padding: 8px !important; }
          /* 인쇄 시 등급 배지는 테두리/문자만 남기기 */
          .grade-badge { background: #fff !important; color: #000 !important; border: 1px solid #000 !important; }
        }
      `}</style>

      <div className="min-h-screen bg-gray-50">
        {/* 헤더 - 인쇄 시 숨김 */}
        <header className="bg-white shadow-sm border-b sticky top-0 z-40 no-print">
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

                  {/* ✅ 홈 버튼 (대시보드로 직접 이동) */}
                  <button
                    onClick={() => navigate('/dashboard')}
                    className="flex items-center text-blue-600 hover:text-blue-800 px-2 py-1 rounded-md border border-blue-200 hover:bg-blue-50"
                    title="대시보드로 이동"
                  >
                    <Home className="h-4 w-4 mr-1" />
                    <span className="text-sm font-medium">홈</span>
                  </button>
                  <BarChart3 className="h-5 w-5 sm:h-6 sm:w-6 text-blue-600" />
                </div>

                {/* 제목 */}
                <div>
                  <h1 className="text-lg sm:text-xl font-bold text-gray-900">
                    개인 세부결과
                  </h1>
                  {targetUser && (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-600">
                        {targetUser.name} ({targetUser.department})
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        관리자 조회
                      </span>
                    </div>
                  )}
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
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                  >
                    {[2024, 2025, 2026].map(year => (
                      <option key={year} value={year}>
                        {year}년
                      </option>
                    ))}
                  </select>
                </div>

                {/* 인쇄 버튼 */}
                <button
                  onClick={handlePrint}
                  className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Printer className="h-4 w-4 mr-2" />
                  인쇄
                </button>
              </div>
            </div>
          </div>
        </header>

        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8">
          {/* 인쇄용 제목 - 화면에서는 숨김 */}
          <div className="print-title print-only" style={{ display: 'none' }}>
            개인별 프로젝트 평가 결과
          </div>

          {/* 인쇄용 사용자 정보 - 화면에서는 숨김 */}
          <div className="print-user-info print-only" style={{ display: 'none' }}>
            <strong>성명: {targetUser?.name || user?.name}</strong><br />
            소속: {targetUser?.department || (user as any)?.department}<br />
            평가일: {new Date().toLocaleDateString('ko-KR')}
          </div>

          {/* 개발 중 디버그 - 인쇄 시 숨김 */}
          {process.env.NODE_ENV === 'development' && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4 no-print">
              <h4 className="text-sm font-medium text-yellow-800">DEBUG 정보</h4>
              <p className="text-sm text-yellow-700">User ID: {user?.id}</p>
              <p className="text-sm text-yellow-700">프로젝트 수: {projects.length}</p>
            </div>
          )}

          {/* 상단 요약 카드 */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8 no-print">
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center">
                <FileText className="h-8 w-8 text-blue-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">평가 프로젝트</p>
                  <p className="text-2xl font-bold text-gray-900">{projects.length}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center">
                <Target className="h-8 w-8 text-purple-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">개인 비중(표시용)</p>
                  <p className="text-2xl font-bold text-gray-900">{totalWeight}%</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center">
                <Calculator className="h-8 w-8 text-green-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">최종 점수</p>
                  {/* ⭐⭐⭐ [수정 2025-12-22] 점수 조건부 렌더링 */}
                  {accessRights.canViewPhase2 || accessRights.isAdmin ? (
                    <p className="text-2xl font-bold text-gray-900">{totalScore.toFixed(3)}</p>
                  ) : (
                    <div className="flex items-center gap-1 text-gray-400">
                      <Lock className="h-5 w-5" />
                      <span className="text-sm">평가 완료 후 공개</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center">
                <Trophy className="h-8 w-8 text-yellow-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">최종 등급</p>
                  {/* ⭐⭐⭐ [수정 2025-12-22] 등급 조건부 렌더링 */}
                  {accessRights.canViewGrade || accessRights.isAdmin ? (
                    <p className="text-2xl font-bold text-gray-900">{finalGrade}</p>
                  ) : (
                    <div className="flex items-center gap-1 text-gray-400">
                      <Lock className="h-5 w-5" />
                      <span className="text-sm">평가 완료 후 공개</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 평가 기준 정보 */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-8 no-print">
            <div className="flex items-start">
              <BarChart3 className="h-5 w-5 text-blue-600 mt-0.5 mr-3" />
              <div>
                <h3 className="text-sm font-medium text-blue-800">평가 기준 (개편)</h3>
                <p className="text-sm text-blue-700 mt-1">
                  <strong>고유업무(Other):</strong> 기반점수 = <code>0.65 × (관리자점수/100)</code> (최대 0.65)
                </p>
                <p className="text-sm text-blue-700">
                  <strong>프로젝트(S~D):</strong> 가산점 = <code>등급가중치(S=1, A=0.8, B=0.65, C=0.5, D=0.3) × (관리자점수/100) × 0.1 × 기여도</code>
                </p>
                <p className="text-sm text-blue-700">
                  <strong>최종점수:</strong> <code>고유업무 기반점수</code> + 모든 <code>가산점</code>의 합 → 등급컷(S≥0.90, A≥0.80, B≥0.65, C≥0.50)
                </p>
              </div>
            </div>
          </div>

          {/* 세부결과 표 */}
          <div className="bg-white shadow overflow-hidden rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">성명: {targetUser?.name || user?.name}</h3>
            </div>

            {/* ✅ 새로 추가: 비중 미설정 프로젝트 안내 메시지 */}
            {gradeResults.some(r => r.weight === 0) && (
              <div className="mx-6 mt-4 mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <span className="text-yellow-600">⚠️</span>
                  </div>
                  <div className="ml-3">
                    <h3 className="text-sm font-medium text-yellow-800">
                      비중 미설정 프로젝트가 있습니다
                    </h3>
                    <div className="mt-2 text-sm text-yellow-700">
                      <p>
                        일부 프로젝트의 비중이 설정되지 않았습니다. 대시보드에서 해당 프로젝트의 "프로젝트 비율 설정" 버튼을 클릭하여 비중을 설정해주세요.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      프로젝트명
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      비중(표시)
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      선정등급<br/>(상태)
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      평가자<br/>점수
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      기여도
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      산식
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      반영값
                    </th>
                  </tr>
                </thead>

                <tbody className="bg-white divide-y divide-gray-200">
                  {gradeResults.map((r, idx) => (
                    <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        <span className="text-blue-600 font-semibold mr-1">{r.plLabel}</span>
                        {idx + 1} {r.projectName}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-center">
                        {r.weight === 0 ? (
                          <div className="flex flex-col items-center">
                            <span className="text-red-600 font-semibold">{r.weight}%</span>
                            <span className="text-xs text-red-500 bg-red-100 px-2 py-0.5 rounded-full">
                              비중 미설정
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-900">{r.weight}%</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">
                        <div className="flex flex-col items-center space-y-1">
                          <span className={`font-bold ${
                            r.gradeStatus === 'confirmed' ? 'text-green-600' : 'text-gray-600'
                          }`}>
                            {r.isOther ? 'B' : r.actualGrade}
                          </span>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            r.gradeStatus === 'confirmed' 
                              ? 'bg-green-100 text-green-800' 
                              : 'bg-yellow-100 text-yellow-800'
                          }`}>
                            {r.gradeStatus === 'confirmed' ? '확정' : '신청'}
                          </span>
                          {/* ✅ 확정등급과 신청등급이 다른 경우 추가 정보 표시 */}
                          {r.gradeStatus === 'confirmed' && r.finalGrade !== r.targetGrade && (
                            <span className="text-xs text-gray-500">
                              (신청: {r.targetGrade})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">
                        {/* ⭐⭐⭐ [수정 2025-12-22] 평가 점수 조건부 렌더링 */}
                        {accessRights.canViewPhase1 || accessRights.isAdmin ? (
                          <>{r.evaluatorScore > 0 ? r.evaluatorScore.toFixed(1) : '-'}</>
                        ) : (
                          <div className="flex items-center justify-center gap-1 text-gray-400">
                            <Lock className="h-3 w-3" />
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">
                        {/* ⭐⭐⭐ [수정 2025-12-22] 기여도 조건부 렌더링 */}
                        {accessRights.canViewContributions || accessRights.isAdmin ? (
                          <>{r.isOther ? '-' : r.contribution.toFixed(2)}</>
                        ) : (
                          <div className="flex items-center justify-center gap-1 text-gray-400">
                            <Lock className="h-3 w-3" />
                          </div>
                        )}
                      </td>
                      {/* 산식 */}
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-900 text-center">
                        {/* ⭐⭐⭐ [수정 2025-12-22] 산식 조건부 렌더링 */}
                        {accessRights.canViewPhase1 || accessRights.isAdmin ? (
                          <>{r.isOther
                            ? `0.65 × ${(r.rawScoreRatio ?? 0).toFixed(2)}`
                            : `${(r.rawGradeWeight ?? 0).toFixed(2)} × ${(r.rawScoreRatio ?? 0).toFixed(2)} × 0.10 × ${r.contribution.toFixed(2)}`}</>
                        ) : (
                          <div className="flex items-center justify-center gap-1 text-gray-400">
                            <Lock className="h-3 w-3" />
                          </div>
                        )}
                      </td>
                      {/* 반영값 */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">
                        {/* ⭐⭐⭐ [수정 2025-12-22] 반영값 조건부 렌더링 */}
                        {accessRights.canViewPhase2 || accessRights.isAdmin ? (
                          <>{r.isOther
                            ? (r.baseScore ?? 0).toFixed(3)
                            : (r.bonus ?? 0).toFixed(3)}</>
                        ) : (
                          <div className="flex items-center justify-center gap-1 text-gray-400">
                            <Lock className="h-3 w-3" />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}

                  {/* ✅ 총계 행 (요구사항 반영) */}
                  <tr className="bg-blue-50 font-semibold">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">총계</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">
                      {totalWeight}%
                    </td>
                    {/* 선정등급: 등급 아이콘만(점수 X) */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">
                      {/* ⭐⭐⭐ [수정 2025-12-22] 최종 등급 조건부 렌더링 */}
                      {accessRights.canViewGrade || accessRights.isAdmin ? (
                        <GradeBadge grade={finalGrade} />
                      ) : (
                        <div className="flex items-center justify-center gap-1 text-gray-400">
                          <Lock className="h-4 w-4" />
                        </div>
                      )}
                    </td>
                    {/* 평가자 점수 총계는 개별 개념이므로 '-' 유지 */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">-</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">-</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">최종점수</td>
                    {/* 반영값: 총계 점수만(등급 X) */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-center">
                      {/* ⭐⭐⭐ [수정 2025-12-22] 최종 점수 조건부 렌더링 */}
                      {accessRights.canViewPhase2 || accessRights.isAdmin ? (
                        <>{totalScore > 0 ? totalScore.toFixed(3) : '-'}</>
                      ) : (
                        <div className="flex items-center justify-center gap-1 text-gray-400">
                          <Lock className="h-4 w-4" />
                        </div>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 안내 메시지 - 인쇄 시 숨김 */}
          {projects.length === 0 && (
            <div className="text-center py-12 no-print">
              <FileText className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">평가 가능한 프로젝트가 없습니다</h3>
              <p className="mt-1 text-sm text-gray-500">
                진행 중/완료된 프로젝트에 관리자 평가가 등록되어야 결과가 표시됩니다. 고유업무는 최대 B(0.65)까지 반영됩니다.
              </p>
              <p className="mt-2 text-xs text-gray-400">개발자 콘솔을 확인하여 디버깅 정보를 확인하세요.</p>
            </div>
          )}
        </div>

      </div>
    </>
  );
};

export default DetailedResults;
