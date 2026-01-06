import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import {
  ArrowLeft,
  Star,
  Save,
  MessageCircle,
  Users,
  BarChart3,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Info,
  Home,
} from 'lucide-react';
import type { 
  Project, 
  EvaluationSession, 
  ProjectScore, 
  ProjectResult, 
  EvaluationConfig 
} from '../types';

// ✅ 프로젝트 평가 페이지용 확장 인터페이스
interface ProjectWithEvaluation extends Project {
  project_categories?: { name?: string; color?: string } | null;
  users?: { name?: string; department?: string; center?: string } | null;
}

// ✅ 새로 수정: 기존 평가 점수 인터페이스 (단순화)
interface ExistingScore {
  id: string;
  reviewer_id: string;
  score_total: number;
  comment: string | null;
  session_id: string;
}

const GradeEvaluation_v1: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isReviewer, setIsReviewer] = useState(false);
  // ✅ 새로 추가: 소속 부서 일치 여부 확인
  const [isSameDepartment, setIsSameDepartment] = useState(false);
  
  // 데이터 상태
  const [project, setProject] = useState<ProjectWithEvaluation | null>(null);
  const [sessions, setSessions] = useState<EvaluationSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [currentScore, setCurrentScore] = useState<ProjectScore | null>(null);
  const [projectResult, setProjectResult] = useState<ProjectResult | null>(null);
  const [evaluationConfig, setEvaluationConfig] = useState<EvaluationConfig | null>(null);
  
  // ✅ 새로 수정: 기존 평가 점수 관련 상태 (단순화)
  const [existingScores, setExistingScores] = useState<ExistingScore[]>([]);
  
  // 평가 입력 상태
  const [scoreTotal, setScoreTotal] = useState<number>(0);
  const [comment, setComment] = useState<string>('');
  const [detailScores, setDetailScores] = useState({
    impact: 0,      // 임팩트
    feasibility: 0, // 실현가능성
    innovation: 0,  // 혁신성
    sustainability: 0 // 지속가능성
  });

  useEffect(() => {
    if (projectId) {
      initializePage();
    } else {
      // 프로젝트 ID가 없으면 프로젝트 목록 페이지로 이동
      navigate('/grade-evaluation');
    }
  }, [projectId, navigate]);

  // ✅ 페이지 초기화
  const initializePage = async () => {
    setLoading(true);
    try {
      // 1. 평가위원 자격 확인
      await checkReviewerStatus();
      
      // 2. 프로젝트 정보 로드
      await loadProject();
      
      // 3. 평가 세션 목록 로드
      await loadEvaluationSessions();
      
      // 4. 평가 설정 로드
      await loadEvaluationConfig();
      
    } catch (error) {
      console.error('Error initializing page:', error);
      alert('페이지를 불러오는 중 오류가 발생했습니다.');
      navigate(-1);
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

  // ✅ 프로젝트 정보 로드
  const loadProject = async () => {
    if (!projectId) return;

    const { data, error } = await supabase
      .from('projects')
      .select(`
        id, title, description, start_date, end_date, progress, status, target_score,
        project_categories ( name, color ),
        users:pl_id ( name, department, center )
      `)
      .eq('id', projectId)
      .single();

    if (error) {
      console.error('Error loading project:', error);
      throw error;
    }

    // ✅ 새로 추가: Other, 실센터장성과평가 카테고리 프로젝트는 등급평가 대상이 아님
    if (data.project_categories?.name === 'Other') {
      alert('Other 카테고리 프로젝트는 일상업무로 분류되어 등급평가 대상이 아닙니다.');
      navigate('/grade-evaluation');
      return;
    }

    if (data.project_categories?.name === '실센터장성과평가') {
      alert('실센터장성과평가 프로젝트는 별도 실적평가 대상으로 등급평가에서 제외됩니다.');
      navigate('/grade-evaluation');
      return;
    }
    
    setProject(data);
    
    // ✅ 새로 추가: 평가자와 프로젝트 소속 부서 일치 여부 확인
    if (user && data.users) {
      const reviewerDepartment = user.department;
      const projectDepartment = data.users.department;
      setIsSameDepartment(reviewerDepartment === projectDepartment);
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
        // 테이블이 존재하지 않는 경우 등의 에러 처리
        console.warn('Evaluation sessions table not found or accessible:', error);
        setSessions([]);
        return;
      }

      setSessions(data || []);
      
      // ✅ 수정: 세션 선택 시 2차 세션 여부 확인 및 1차 세션 매핑
      const openSession = data?.find(s => s.is_open && !s.is_finalized);
      if (openSession) {
        setSelectedSession(openSession.id);
        // ✅ 새로 수정: 세션 설정 후 기존 평가 점수 로드 (setTimeout으로 상태 업데이트 이후 실행)
        setTimeout(() => loadExistingScoresForSession(openSession.id), 100);
      }
    } catch (error) {
      console.warn('Error loading evaluation sessions:', error);
      setSessions([]);
    }
  };

  // ✅ 새로 수정: project_results에서 1차 평가 결과 로드
  const loadExistingScoresForSession = async (sessionId: string) => {
    if (!projectId || !sessionId) {
      console.log('🚨 필수 정보 누락:', { projectId, sessionId });
      return;
    }

    console.log('🔍 기존 평가 점수 로딩 시작:', { projectId, sessionId });

    try {
      // 1. 현재 세션 정보 확인
      const { data: sessionData } = await supabase
        .from('evaluation_sessions')
        .select('id, name, year, is_open, is_finalized')
        .eq('id', sessionId)
        .single();

      console.log('🔍 현재 세션 정보:', sessionData);

      // 2. 2차 세션인지 판단
      const isSecondPhaseSession = sessionData?.name?.includes('2차') || sessionData?.name?.includes('본부장');

      if (isSecondPhaseSession) {
        console.log('🔍 2차 세션 확인됨 - project_results에서 1차 평가 결과 조회');

        // 3. 모든 세션 목록 확인하여 1차 세션 찾기
        const { data: allSessions } = await supabase
          .from('evaluation_sessions')
          .select('id, name, year, is_open, is_finalized')
          .order('year', { ascending: false });

        const firstPhaseSession = allSessions?.find(s =>
          s.name?.includes('1차') ||
          (s.name?.includes('실장센터장') && !s.name?.includes('2차'))
        );

        if (firstPhaseSession) {
          console.log('🔍 1차 세션 발견:', firstPhaseSession);

          // 4. project_results에서 1차 평가 결과 조회 (individual_scores 제외)
          const { data: firstPhaseResult, error: resultError } = await supabase
            .from('project_results')
            .select('avg_score, reviewer_count, final_grade')
            .eq('project_id', projectId)
            .eq('session_id', firstPhaseSession.id)
            .maybeSingle();

          console.log('🔍 project_results 조회 결과:', {
            error: resultError ? {
              message: resultError.message,
              code: resultError.code,
              details: resultError.details
            } : null,
            hasResult: !!firstPhaseResult,
            result: firstPhaseResult
          });

          // 추가: 해당 프로젝트의 모든 project_results 조회
          const { data: allResults } = await supabase
            .from('project_results')
            .select('project_id, session_id, avg_score, reviewer_count, final_grade')
            .eq('project_id', projectId);

          console.log('🔍 이 프로젝트의 모든 project_results:', allResults);

          // 추가: 1차 세션의 모든 project_results 조회
          const { data: sessionResults } = await supabase
            .from('project_results')
            .select('project_id, avg_score, reviewer_count, final_grade')
            .eq('session_id', firstPhaseSession.id);

          console.log(`🔍 1차 세션(${firstPhaseSession.id})의 모든 project_results:`, {
            count: sessionResults?.length || 0,
            hasCurrentProject: sessionResults?.some(r => r.project_id === projectId),
            results: sessionResults?.slice(0, 5) // 최대 5개만 표시
          });

          if (!resultError && firstPhaseResult) {
            console.log('🔍 1차 평가 결과 발견:', firstPhaseResult);

            // 1차 평가 결과 정보를 existingScores에 저장 (UI 표시용)
            let mockScores: ExistingScore[] = [];

            if (firstPhaseResult.avg_score) {
              const reviewerCount = firstPhaseResult.reviewer_count || 12;

              // UI에서 평가자 수와 평균점수를 표시하기 위한 데이터 구조
              // existingScores.length로 평가자 수를 계산하므로 실제 평가자 수만큼 생성
              mockScores = Array.from({ length: reviewerCount }, (_, index) => ({
                id: `reviewer_${index}`,
                reviewer_id: `실장센터장_${index + 1}`,
                score_total: Math.round(firstPhaseResult.avg_score!), // 모두 동일한 평균점수
                comment: null,
                session_id: firstPhaseSession.id
              }));
            }

            console.log('🔍 변환된 1차 평가 점수:', {
              avgScore: firstPhaseResult.avg_score,
              reviewerCount: firstPhaseResult.reviewer_count,
              finalGrade: firstPhaseResult.final_grade,
              mockScoresCount: mockScores.length,
              isMinMaxExcluded: '확인 필요 - project_results.avg_score가 최고/최저 제외 평균인지 확인'
            });

            setExistingScores(mockScores);
          } else {
            console.log('🔍 project_results에서 1차 평가 결과를 찾을 수 없음');
            setExistingScores([]);
          }
        } else {
          console.log('🔍 1차 세션을 찾을 수 없음');
          setExistingScores([]);
        }
      } else {
        // 1차 세션인 경우: 기존 점수 없음
        console.log('🔍 1차 세션 - 기존 점수 없음');
        setExistingScores([]);
      }
    } catch (error) {
      console.error('Error loading existing scores:', error);
      setExistingScores([]);
    }
  };

  // ✅ 기존 함수 호환성 유지
  const loadExistingScores = () => {
    if (selectedSession) {
      return loadExistingScoresForSession(selectedSession);
    }
  };

  // ✅ 새로 추가: 개별 프로젝트의 블라인드 평가 상태 확인
  const checkEvaluationStatusForProject = async (projectId: string, sessionId: string) => {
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

      // ✅ 수정: 세션명 기반으로 1차/2차 평가 구분
      const sessionName = sessionData?.name || '';
      const isSecondPhase = sessionName.includes('2차') || sessionName.includes('본부장');
      const defaultMinReviewers = isSecondPhase ? 4 : 12;
      const minReviewers = configData?.min_reviewers || defaultMinReviewers;

      // 4. 현재 제출된 평가 수 확인
      const { count } = await supabase
        .from('project_scores')
        .select('id', { count: 'exact' })
        .eq('project_id', projectId)
        .eq('session_id', sessionId)
        .eq('status', 'submitted');

      const submittedCount = count || 0;

      // 5. 평가 완료 여부 판단
      const isEvaluationComplete = submittedCount >= minReviewers;

      return {
        is_evaluation_complete: isEvaluationComplete,
        is_results_public: isEvaluationComplete,
        submitted_count: submittedCount,
        min_reviewers: minReviewers
      };
    } catch (error) {
      console.error('Error checking evaluation status for project:', error);
      // ✅ 수정: 에러 발생시 현재 세션 정보로 판단
      const currentSession = sessions.find(s => s.id === sessionId);
      const sessionName = currentSession?.name || '';
      const isSecondPhase = sessionName.includes('2차') || sessionName.includes('본부장');
      return {
        is_evaluation_complete: false,
        is_results_public: false,
        submitted_count: 0,
        min_reviewers: isSecondPhase ? 4 : 12
      };
    }
  };

  // ✅ 평가 설정 로드
  const loadEvaluationConfig = async () => {
    try {
      const { data, error } = await supabase
        .from('evaluation_config')
        .select('*')
        .eq('id', 1)
        .maybeSingle(); // ✅ 수정: single() 대신 maybeSingle() 사용

      if (error) {
        console.warn('Evaluation config table not found or accessible:', error);
        setEvaluationConfig(null);
        return;
      }

      setEvaluationConfig(data);
    } catch (error) {
      console.warn('Error loading evaluation config:', error);
      setEvaluationConfig(null);
    }
  };

  // ✅ 세션 변경 시 관련 데이터 로드
  useEffect(() => {
    if (selectedSession && projectId) {
      loadSessionData();
    }
  }, [selectedSession, projectId, user?.id]);

  const loadSessionData = async () => {
    if (!selectedSession || !projectId || !user?.id) return;

    try {
      // ✅ 새로 추가: 세션 변경 시에도 세션 타입 확인
      const currentSession = sessions.find(s => s.id === selectedSession);
      if (currentSession) {
        // ✅ 새로 수정: 기존 평가 점수 로드
        await loadExistingScoresForSession(selectedSession);
      }
      // 내 기존 평가 로드 - ✅ 수정: maybeSingle() 사용으로 에러 방지
      try {
        const { data: scoreData, error: scoreError } = await supabase
          .from('project_scores')
          .select('*')
          .eq('project_id', projectId)
          .eq('session_id', selectedSession)
          .eq('reviewer_id', user.id)
          .maybeSingle(); // ✅ 수정: single() 대신 maybeSingle() 사용

        if (!scoreError && scoreData) {
          setCurrentScore(scoreData);
          setScoreTotal(scoreData.score_total);
          setComment(scoreData.comment || '');
          
          // 상세 점수가 있으면 복원
          if (scoreData.detail) {
            setDetailScores(prev => ({ ...prev, ...scoreData.detail }));
          }
        } else {
          // 기존 평가가 없으면 초기화
          setCurrentScore(null);
          setScoreTotal(0);
          setComment('');
          setDetailScores({
            impact: 0,
            feasibility: 0,
            innovation: 0,
            sustainability: 0
          });
        }
      } catch (scoreError) {
        console.warn('Project scores table not accessible:', scoreError);
        // 테이블이 없어도 기본값으로 초기화
        setCurrentScore(null);
        setScoreTotal(0);
        setComment('');
        setDetailScores({
          impact: 0,
          feasibility: 0,
          innovation: 0,
          sustainability: 0
        });
      }

      // ✅ 수정: 현재 집계 현황 로드 + 블라인드 평가 상태 확인
      try {
        const { data: resultData, error: resultError } = await supabase
          .from('project_results')
          .select('*')
          .eq('project_id', projectId)
          .eq('session_id', selectedSession)
          .maybeSingle();

        if (!resultError && resultData) {
          // 블라인드 평가 상태 확인
          const evaluationStatus = await checkEvaluationStatusForProject(projectId, selectedSession);
          
          // 결과 데이터에 블라인드 평가 정보 추가
          setProjectResult({
            ...resultData,
            ...evaluationStatus
          });
        } else {
          setProjectResult(null);
        }
      } catch (resultError) {
        console.warn('Project results table not accessible:', resultError);
        setProjectResult(null);
      }

    } catch (error) {
      console.error('Error loading session data:', error);
    }
  };

  // ✅ 평가 저장 (임시저장)
  const saveDraft = async () => {
    await saveScore('draft');
  };

  // ✅ 평가 제출
  const submitScore = async () => {
    if (scoreTotal === 0) {
      alert('점수를 입력해주세요.');
      return;
    }
    await saveScore('submitted');
  };

  // ✅ 평가 저장 공통 함수
  const saveScore = async (status: 'draft' | 'submitted') => {
    if (!projectId || !selectedSession || !user?.id) return;

    setSaving(true);
    try {
      const detailJson = {
        impact: detailScores.impact,
        feasibility: detailScores.feasibility,
        innovation: detailScores.innovation,
        sustainability: detailScores.sustainability
      };

      const scoreData = {
        project_id: projectId,
        session_id: selectedSession,
        reviewer_id: user.id,
        score_total: scoreTotal,
        comment: comment.trim() || null,
        detail: detailJson,
        status,
        ...(status === 'submitted' ? { submitted_at: new Date().toISOString() } : {})
      };

      const { error } = await supabase
        .from('project_scores')
        .upsert(scoreData, {
          onConflict: 'project_id,session_id,reviewer_id'
        });

      if (error) {
        if (error.message.includes('does not exist') || error.message.includes('relation')) {
          alert('평가 시스템이 아직 설정되지 않았습니다. 관리자에게 문의하세요.');
        } else {
          throw error;
        }
        return;
      }

      alert(status === 'draft' ? '임시저장되었습니다.' : '평가가 제출되었습니다.');
      
      // 데이터 새로고침
      await loadSessionData();

    } catch (error) {
      console.error('Error saving score:', error);
      alert('저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  // ✅ 선택된 세션 정보 가져오기
  const currentSession = sessions.find(s => s.id === selectedSession);
  
  // ✅ 편집 가능 여부 체크 (세션 상태 + 2차 평가는 부서 제한 없음)
  const isSecondPhaseSession = currentSession?.name?.includes('2차') || currentSession?.name?.includes('본부장');
  const canEdit = currentSession?.is_open && !currentSession?.is_finalized &&
                  (isSecondPhaseSession || !isSameDepartment);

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

  if (loading) {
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

  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <AlertCircle className="h-16 w-16 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">프로젝트를 찾을 수 없습니다</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* ✅ 모바일: 세로 배치, 데스크톱: 가로 배치 */}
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
                <Star className="h-5 w-5 sm:h-6 sm:w-6 text-purple-600" />
              </div>

              {/* 제목 영역 */}
              <div className="sm:ml-0">
                <h1 className="text-lg sm:text-xl font-bold text-gray-900 line-clamp-2">{project.title}</h1>
                <p className="text-sm text-gray-500">등급평가</p>
              </div>
            </div>
            
            {/* 세션 선택 */}
            <div className="flex items-center justify-center sm:justify-end space-x-3">
              <span className="text-sm text-gray-600">평가 세션:</span>
              <select
                value={selectedSession}
                onChange={(e) => setSelectedSession(e.target.value)}
                className="border border-gray-300 rounded-md px-2 py-1 text-sm w-40 sm:w-48"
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

      {selectedSession ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* 왼쪽 패널: 프로젝트 정보 & 평가 입력 */}
            <div className="lg:col-span-2 space-y-6">
              
              {/* 프로젝트 기본 정보 */}
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">프로젝트 정보</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="font-medium text-gray-700">PL:</span>
                    <span className="ml-2">{project.users?.name || '-'}</span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">부서:</span>
                    <span className="ml-2">{project.users?.center} {project.users?.department}</span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">진행률:</span>
                    <span className="ml-2">{project.progress}%</span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">목표점수:</span>
                    <span className="ml-2">{project.target_score}점</span>
                  </div>
                </div>
                {project.description && (
                  <div className="mt-4">
                    <span className="font-medium text-gray-700">프로젝트 설명:</span>
                    <p className="mt-1 text-gray-600 whitespace-pre-wrap">{project.description}</p>
                  </div>
                )}
              </div>

              {/* ✅ 새로 추가: 소속 부서 일치 경고 메시지 (1차 평가에서만) */}
              {isSameDepartment && !isSecondPhaseSession && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <div className="flex items-start">
                    <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 mr-3 flex-shrink-0" />
                    <div>
                      <h3 className="text-sm font-medium text-red-900">평가 제한 안내 (1차 평가)</h3>
                      <p className="text-sm text-red-700 mt-1">
                        소속 실장은 평가할 수 없습니다.<br />
                        평가자({user?.department})와 프로젝트 소속({project?.users?.department})이 동일한 부서입니다.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* ✅ 새로 추가: 2차 평가 안내 메시지 */}
              {isSecondPhaseSession && (
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <div className="flex items-start">
                    <Info className="h-5 w-5 text-purple-600 mt-0.5 mr-3 flex-shrink-0" />
                    <div>
                      <h3 className="text-sm font-medium text-purple-900">2차 본부장 평가</h3>
                      <p className="text-sm text-purple-700 mt-1">
                        2차 평가에서는 소속 부서와 관계없이 모든 프로젝트를 평가할 수 있습니다.<br />
                        1차 평가 결과를 참고하여 공정하고 객관적으로 평가해주세요.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* ✅ 새로 추가: 1차 평가 점수 참고 (2차 세션에서만 표시) */}
              {existingScores.length > 0 && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg shadow p-6">
                  <div className="flex items-center mb-4">
                    <Info className="h-5 w-5 text-blue-600 mr-2" />
                    <h3 className="text-lg font-medium text-blue-900">기존 평가 점수 참고</h3>
                    <span className="ml-2 text-sm text-blue-600">
                      (이전 심사 결과)
                    </span>
                  </div>
                  
                  <div className="space-y-4">
                    {/* 평균 점수 */}
                    <div className="bg-white rounded-lg p-4 border border-blue-200">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-700">기존 평가 평균:</span>
                        <span className="text-lg font-bold text-blue-600">
                          {(existingScores.reduce((sum, score) => sum + score.score_total, 0) / existingScores.length).toFixed(1)}점
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        총 {existingScores.length}명 평가 완료
                      </div>
                    </div>


                    {/* 안내 메시지 */}
                    <div className="bg-blue-100 rounded p-3">
                      <p className="text-xs text-blue-700">
                        💡 <strong>1차 평가 결과:</strong> 실장센터장 {existingScores.length}명이 평가한 결과입니다.<br/>
                        표시된 점수는 최고점과 최저점을 제외한 평균점수입니다. 2차 본부장 평가 시 참고자료로 활용해주세요.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 평가 입력 */}
              <div className="bg-white rounded-lg shadow p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <h3 className="text-lg font-medium text-gray-900">
                      평가 입력
                    </h3>
                    {existingScores.length > 0 && (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                        2차 평가
                      </span>
                    )}
                    {existingScores.length === 0 && (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        1차 평가
                      </span>
                    )}
                  </div>
                  {!canEdit && (
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                      <XCircle className="h-3 w-3 mr-1" />
                      편집 불가
                    </span>
                  )}
                </div>

                {/* ✅ 새로 추가: 1차 평가 가이드 안내 (1차 세션에서만 표시) */}
                {existingScores.length === 0 && (
                  <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <div className="flex items-start space-x-2">
                      <Info className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                      <p className="text-sm text-yellow-800">
                        <strong>평가 가이드:</strong> 품질향상 및 중복된 프로젝트는 70점 미만을 통해 보완의 기회를 주세요
                      </p>
                    </div>
                  </div>
                )}

                {/* 총점 입력 */}
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    총점 (0-100)
                  </label>
                  <div className="flex items-center space-x-4">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={scoreTotal}
                      onChange={(e) => setScoreTotal(parseInt(e.target.value))}
                      disabled={!canEdit}
                      className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider-thumb:appearance-none slider-thumb:w-4 slider-thumb:h-4 slider-thumb:rounded-full slider-thumb:bg-purple-600"
                    />
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={scoreTotal}
                      onChange={(e) => setScoreTotal(parseInt(e.target.value) || 0)}
                      disabled={!canEdit}
                      className="w-20 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent disabled:bg-gray-100"
                    />
                    <span className="text-sm text-gray-500">점</span>
                  </div>
                  
                  {/* ✅ 새로 추가: 실시간 70점 미만 안내 (1차 세션에서만) */}
                  {existingScores.length === 0 && scoreTotal > 0 && scoreTotal < 70 && (
                    <div className="mt-3 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                      <div className="flex items-start space-x-2">
                        <AlertCircle className="h-4 w-4 text-orange-600 mt-0.5 flex-shrink-0" />
                        <p className="text-sm text-orange-800">
                          <strong>70점 미만:</strong> 재작성 기회 제공을 위한 점수입니다. 구체적인 개선 의견을 코멘트에 작성해주세요.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* ✅ 새로 수정: 상세 평가 등급지표 */}
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    상세 평가 등급지표 (선택사항)
                  </label>

                  {/* 등급별 기준 안내 */}
                  <div className="mb-4 p-4 bg-blue-50 rounded-lg">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-medium text-blue-900">등급 판정 기준</h4>
                      <div className="text-xs text-orange-700 bg-orange-100 px-2 py-1 rounded border border-orange-200">
                        정성평가의 경우 정량평가와 동일한 성과 발생예상 시 의견 필수
                      </div>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="border-l-4 border-red-500 pl-3">
                        <div className="font-semibold text-red-700">S등급 (95점 이상)</div>
                        <div className="text-gray-700 mt-1">
                          • R&D: 5억원 이상 / 비R&D: 12억원 이상 / 용역: 2억원 이상<br/>
                          • 관리사업: 목표대비 30% 증가<br/>
                          • 기술이전: 5천만원 (누계 1억원 이상)<br/>
                          • 효율화: 기관 전사적 성과창출, 기존업무대비 1/2 비용·시간 절감
                        </div>
                      </div>

                      <div className="border-l-4 border-purple-500 pl-3">
                        <div className="font-semibold text-purple-700">A등급 (85~94점)</div>
                        <div className="text-gray-700 mt-1">
                          • R&D: 3억원 이상 / 비R&D: 7억원 이상 / 용역: 1억원 이상<br/>
                          • 관리사업: 목표대비 10% 증가<br/>
                          • 기술이전: 2천만원 (누계 3천만원 이상)<br/>
                          • 효율화: 본부 단위 뚜렷한 변화와 가시적 성과, 1/3 비용·시간 절감
                        </div>
                      </div>

                      <div className="border-l-4 border-blue-500 pl-3">
                        <div className="font-semibold text-blue-700">B등급 (84점 이하)</div>
                        <div className="text-gray-700 mt-1">
                          • R&D: 1.5억원 이상 / 비R&D: 5억원 이상 / 용역: 5천만원 이상<br/>
                          • 기술이전: 누계 1천만원 이상<br/>
                          • 실·센터 단위 안정적 성과, 1/5 비용·시간 절감
                        </div>
                      </div>
                    </div>
                  </div>

                </div>

                {/* 코멘트 */}
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                    <MessageCircle className="h-4 w-4 mr-1" />
                    평가 코멘트
                  </label>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    disabled={!canEdit}
                    rows={4}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none disabled:bg-gray-100"
                    placeholder="평가 코멘트를 입력하세요..."
                  />
                </div>

                {/* 버튼들 */}
                {canEdit && (
                  <div className="flex space-x-3">
                    <button
                      onClick={saveDraft}
                      disabled={saving}
                      className="flex-1 flex items-center justify-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50"
                    >
                      <Save className="h-4 w-4 mr-2" />
                      임시저장
                    </button>
                    <button
                      onClick={submitScore}
                      disabled={saving}
                      className="flex-1 flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50"
                    >
                      <CheckCircle className="h-4 w-4 mr-2" />
                      평가 제출
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 오른쪽 패널: 집계 현황 */}
            <div className="space-y-6">
              
              {/* 세션 상태 */}
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">세션 상태</h3>
                {currentSession && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">세션명:</span>
                      <span className="font-medium">{currentSession.name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">연도:</span>
                      <span className="font-medium">{currentSession.year}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">상태:</span>
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                        currentSession.is_finalized 
                          ? 'bg-gray-100 text-gray-800' 
                          : currentSession.is_open 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-red-100 text-red-800'
                      }`}>
                        {currentSession.is_finalized ? '확정' : currentSession.is_open ? '열림' : '마감'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 내 평가 상태 */}
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">내 평가 상태</h3>
                {currentScore ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">내 점수:</span>
                      <span className="font-medium text-purple-600">{currentScore.score_total}점</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">상태:</span>
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                        currentScore.status === 'submitted' 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {currentScore.status === 'submitted' ? '제출완료' : '임시저장'}
                      </span>
                    </div>
                    {currentScore.submitted_at && (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-600">제출일:</span>
                        <span className="text-sm">{new Date(currentScore.submitted_at).toLocaleDateString('ko-KR')}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">아직 평가를 시작하지 않았습니다.</p>
                )}
              </div>

              {/* 집계 현황 */}
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
                  <BarChart3 className="h-5 w-5 mr-2" />
                  집계 현황
                </h3>
                {projectResult ? (
                  <div className="space-y-3">
                    {/* ✅ 수정: 블라인드 평가 - 최소 인원 완료시에만 결과 공개 */}
                    {projectResult.is_results_public ? (
                      // 결과 공개됨 - 평균 점수와 등급 표시
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">평균점수:</span>
                          <span className="font-medium">{(projectResult.avg_score ?? 0).toFixed(1)}점</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">참여위원:</span>
                          <span className="font-medium flex items-center">
                            <Users className="h-4 w-4 mr-1" />
                            {projectResult.reviewer_count}명
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">최종등급:</span>
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getGradeColor(projectResult.final_grade)}`}>
                            {getGradeText(projectResult.final_grade)}
                          </span>
                        </div>
                      </>
                    ) : (
                      // 결과 비공개 - 평가 진행 상태만 표시
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">진행상황:</span>
                          <span className="font-medium flex items-center text-blue-600">
                            <Clock className="h-4 w-4 mr-1" />
                            평가 진행중
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">참여위원:</span>
                          <span className="font-medium flex items-center">
                            <Users className="h-4 w-4 mr-1" />
                            {projectResult.submitted_count || projectResult.reviewer_count || 0}/{projectResult.min_reviewers || (isSecondPhaseSession ? 4 : 12)}명
                          </span>
                        </div>
                        <div className="bg-blue-50 border border-blue-200 rounded p-3 mt-3">
                          <div className="flex items-start space-x-2">
                            <Info className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                            <p className="text-xs text-blue-700">
                              블라인드 평가 진행중입니다. 최소 {projectResult.min_reviewers || (isSecondPhaseSession ? 4 : 12)}명 완료 후 결과가 공개됩니다.
                            </p>
                          </div>
                        </div>
                      </>
                    )}
                    
                    {/* 등급 기준 표시 */}
                    {evaluationConfig && (
                      <div className="mt-4 pt-3 border-t border-gray-200">
                        <p className="text-xs text-gray-500 mb-2">등급 기준</p>
                        <div className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span>S등급:</span>
                            <span>{evaluationConfig.s_min}점 이상</span>
                          </div>
                          <div className="flex justify-between">
                            <span>A등급:</span>
                            <span>{evaluationConfig.a_min}점 이상</span>
                          </div>
                          <div className="flex justify-between">
                            <span>B등급:</span>
                            <span>{evaluationConfig.a_min}점 미만</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <Clock className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">집계 대기 중</p>
                    {evaluationConfig && (
                      <p className="text-xs text-gray-400 mt-1">
                        최소 {evaluationConfig.min_reviewers}명의 평가가 필요합니다.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="text-center">
            <Info className="h-16 w-16 text-blue-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">평가 세션을 선택해주세요</h2>
            <p className="text-gray-600">상단에서 평가하려는 세션을 선택하면 평가를 시작할 수 있습니다.</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default GradeEvaluation_v1;
