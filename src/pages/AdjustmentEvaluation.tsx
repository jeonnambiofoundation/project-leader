import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
// ✅ 새로 추가: 실적 평가 관리자 import
import PerformanceEvaluationManager from '../lib/PerformanceEvaluationManager';
import {
  ArrowLeft,
  Save,
  AlertCircle,
  CheckCircle,
  Users,
  User,
  Building,
  Briefcase,
  Shield,
  Target,
  TrendingUp,
  DollarSign,
  Plus,
  Minus,
  Calculator,
  Star,
  Clock,
  Award
} from 'lucide-react';

// ✅ 새로 추가: 가감점 평가 인터페이스
interface AdjustmentEvaluationData {
  targetUserId: string;
  targetUserInfo: {
    name: string;
    department: string;
    center: string;
    level: number;
  };
  baseScore: number;
  currentAdjustment: number;
  budgetInfo: {
    totalBudget: number;
    usedPoints: number;
    remainingPoints: number;
    targetCount: number;
    isGreenManager: boolean;
  };
  sessionInfo: {
    id: string;
    name: string;
    year: number;
  };
}

const AdjustmentEvaluation: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { userName, projectId, userId } = useParams<{userName?: string; projectId?: string; userId?: string}>();

  // ⭐ 추가: 직원 실적평가 모드 판별
  const isEmployeeMode = Boolean(userId);
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [evaluationData, setEvaluationData] = useState<AdjustmentEvaluationData | null>(null);
  
  // ✅ 가감점 입력 상태
  const [adjustmentPoints, setAdjustmentPoints] = useState<number>(0);
  const [comment, setComment] = useState<string>('');

  // ✅ 선택된 세션
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [sessions, setSessions] = useState<any[]>([]);

  useEffect(() => {
    initializePage();
  }, [userName, projectId, userId, user?.id]);

  useEffect(() => {
    if (selectedSession && evaluationData?.targetUserId) {
      loadBudgetInfo();
    }
  }, [selectedSession]);

  // ✅ 페이지 초기화
  const initializePage = async () => {
    // ⭐ 수정: 직원 실적평가 모드는 userId만, 실센터장 성과평가는 userName+projectId
    if (!user?.id || (!userId && (!userName || !projectId))) return;

    setLoading(true);
    try {
      // 1. 평가 권한 확인
      const hasPermission = await checkAdjustmentPermission();
      if (!hasPermission) return;

      // 2. 세션 목록 로드
      await loadSessions();

      // 3. 평가 대상자 정보 로드
      await loadTargetUserInfo();

    } catch (error) {
      console.error('Error initializing adjustment evaluation:', error);
      alert('가감점 평가 페이지를 불러오는 중 오류가 발생했습니다.');
      navigate(isEmployeeMode ? '/employee-adjustment-list' : '/performance-evaluation');
    } finally {
      setLoading(false);
    }
  };

  // ✅ 가감점 평가 권한 확인
  const checkAdjustmentPermission = async (): Promise<boolean> => {
    if (!user?.id) return false;

    const { data, error } = await supabase
      .from('users')
      .select('role, level, department, center, email')
      .eq('id', user.id)
      .single();

    if (error) {
      console.error('Error checking adjustment permission:', error);
      return false;
    }

    // 가감점 평가 권한: level 4(본부장), 5(원장)
    const hasPermission = data?.level && data.level >= 4;

    if (!hasPermission) {
      alert('가감점 평가는 본부장 이상만 접근할 수 있습니다.');
      navigate('/performance-evaluation');
      return false;
    }

    return true;
  };

  // ✅ 세션 목록 로드
  const loadSessions = async () => {
    try {
      // ⭐ 수정: 직원 실적평가 모드는 phase 2, 실센터장 성과평가는 performance
      const sessionType = isEmployeeMode ? 'employee_performance' : 'performance';
      const phase = isEmployeeMode ? 2 : null;

      let query = supabase
        .from('evaluation_sessions')
        .select('id, name, year, is_open, is_finalized, session_type, phase')
        .eq('session_type', sessionType);

      if (phase !== null) {
        query = query.eq('phase', phase);
      }

      const { data, error } = await query
        .order('year', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Sessions not found:', error);
        setSessions([]);
        return;
      }

      setSessions(data || []);

      // 첫 번째 열린 세션 자동 선택
      const openSession = data?.find(s => s.is_open && !s.is_finalized);
      if (openSession) {
        setSelectedSession(openSession.id);
      } else if (data && data.length > 0) {
        setSelectedSession(data[0].id);
      }
    } catch (error) {
      console.error('Error loading sessions:', error);
    }
  };

  // ✅ 평가 대상자 정보 로드
  const loadTargetUserInfo = async () => {
    try {
      let targetUser: any = null;

      // ⭐ 수정: 직원 실적평가 모드는 userId로, 실센터장 성과평가는 userName으로 조회
      if (isEmployeeMode && userId) {
        const { data, error } = await supabase
          .from('users')
          .select('id, name, department, center, level')
          .eq('id', userId)
          .single();

        if (error || !data) {
          console.error('Target user not found:', error);
          alert('평가 대상자를 찾을 수 없습니다.');
          navigate('/employee-adjustment-list');
          return;
        }
        targetUser = data;
      } else if (!isEmployeeMode && userName) {
        const { data, error } = await supabase
          .from('users')
          .select('id, name, department, center, level')
          .eq('name', decodeURIComponent(userName))
          .single();

        if (error || !data) {
          console.error('Target user not found:', error);
          alert('평가 대상자를 찾을 수 없습니다.');
          navigate('/performance-evaluation');
          return;
        }
        targetUser = data;
      } else {
        return;
      }

      // 평가 데이터 구성
      const evaluationData: AdjustmentEvaluationData = {
        targetUserId: targetUser.id,
        targetUserInfo: {
          name: targetUser.name,
          department: targetUser.department,
          center: targetUser.center,
          level: targetUser.level
        },
        baseScore: 0, // 추후 로드
        currentAdjustment: 0, // 추후 로드
        budgetInfo: {
          totalBudget: 0,
          usedPoints: 0,
          remainingPoints: 0,
          targetCount: 0,
          isGreenManager: false
        },
        sessionInfo: {
          id: '',
          name: '',
          year: new Date().getFullYear()
        }
      };

      setEvaluationData(evaluationData);

    } catch (error) {
      console.error('Error loading target user info:', error);
      alert('대상자 정보를 불러오는 중 오류가 발생했습니다.');
      navigate(isEmployeeMode ? '/employee-adjustment-list' : '/performance-evaluation');
    }
  };

  // ✅ 새로 추가: 1차 기본 점수 조회
  const loadBaseScore = async () => {
    if (!selectedSession || !evaluationData?.targetUserId) return;

    try {
      // 1차 평가 세션 찾기 (phase 1)
      const sessionType = isEmployeeMode ? 'employee_performance' : 'performance';

      const { data: phase1Session, error: sessionError } = await supabase
        .from('evaluation_sessions')
        .select('id')
        .eq('session_type', sessionType)
        .eq('phase', 1)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (sessionError || !phase1Session) {
        console.warn('1차 평가 세션을 찾을 수 없습니다:', sessionError);
        return;
      }

      // 직원 실적평가 모드: adjustment_evaluations에서 1차 점수 조회
      if (isEmployeeMode) {
        const { data: adjustmentData, error: adjError } = await supabase
          .from('adjustment_evaluations')
          .select('adjustment_score')
          .eq('user_id', evaluationData.targetUserId)
          .eq('session_id', phase1Session.id)
          .maybeSingle();

        if (adjustmentData && adjustmentData.adjustment_score !== null) {
          setEvaluationData(prev => prev ? {
            ...prev,
            baseScore: adjustmentData.adjustment_score
          } : prev);
          return;
        }
      }

      // 실센터장 성과평가 모드 또는 대체 방법: project_results에서 1차 점수 조회
      const { data: resultData, error: resultError } = await supabase
        .from('project_results')
        .select('first_evaluation_score')
        .eq('user_id', evaluationData.targetUserId)
        .eq('session_id', phase1Session.id)
        .maybeSingle();

      if (resultData && resultData.first_evaluation_score !== null) {
        // 0~1 스케일을 0~100 스케일로 변환
        const scoreIn100 = resultData.first_evaluation_score * 100;
        setEvaluationData(prev => prev ? {
          ...prev,
          baseScore: scoreIn100
        } : prev);
      }

    } catch (error) {
      console.error('Error loading base score:', error);
    }
  };

  // ✅ 예산 정보 로드
  const loadBudgetInfo = async () => {
    if (!selectedSession || !user?.id || !evaluationData?.targetUserId) return;

    try {
      // 1. 예산 정보 조회
      const budgetResult = await PerformanceEvaluationManager.calculateAdjustmentBudget(
        user.id,
        selectedSession
      );

      if (budgetResult.success) {
        setEvaluationData(prev => prev ? {
          ...prev,
          budgetInfo: {
            totalBudget: budgetResult.totalBudget,
            usedPoints: budgetResult.usedPoints,
            remainingPoints: budgetResult.remainingPoints,
            targetCount: budgetResult.targetCount,
            isGreenManager: budgetResult.isGreenManager
          },
          sessionInfo: {
            ...prev.sessionInfo,
            id: selectedSession,
            name: sessions.find(s => s.id === selectedSession)?.name || '',
            year: sessions.find(s => s.id === selectedSession)?.year || new Date().getFullYear()
          }
        } : prev);
      }

      // 2. 기존 가감점 조회
      const { data: existingAdjustment } = await supabase
        .from('adjustment_scores')
        .select('adjustment_points')
        .eq('session_id', selectedSession)
        .eq('user_id', evaluationData.targetUserId)
        .eq('reviewer_id', user.id)
        .single();

      if (existingAdjustment) {
        setAdjustmentPoints(existingAdjustment.adjustment_points || 0);
        setEvaluationData(prev => prev ? {
          ...prev,
          currentAdjustment: existingAdjustment.adjustment_points || 0
        } : prev);
      }

      // 3. ✅ 수정: 1차 기본 점수 조회
      await loadBaseScore();
      
    } catch (error) {
      console.error('Error loading budget info:', error);
    }
  };

  // ✅ 가감점 저장
  const handleSaveAdjustment = async () => {
    if (!selectedSession || !evaluationData?.targetUserId || !user?.id) {
      alert('필요한 정보가 부족합니다.');
      return;
    }

    if (adjustmentPoints < -5 || adjustmentPoints > 5) {
      alert('가감점은 -5점에서 +5점 사이여야 합니다.');
      return;
    }

    setSaving(true);
    try {
      const result = await PerformanceEvaluationManager.setAdjustmentScore(
        selectedSession,
        evaluationData.targetUserId,
        user.id,
        adjustmentPoints
      );

      if (result.success) {
        // 예산 정보 업데이트
        if (result.budgetInfo) {
          setEvaluationData(prev => prev ? {
            ...prev,
            budgetInfo: {
              totalBudget: result.budgetInfo.totalBudget,
              usedPoints: result.budgetInfo.usedPoints,
              remainingPoints: result.budgetInfo.remainingPoints,
              targetCount: result.budgetInfo.targetCount,
              isGreenManager: result.budgetInfo.isGreenManager
            },
            currentAdjustment: adjustmentPoints
          } : prev);
        }
        
        alert(`가감점이 저장되었습니다.\n${evaluationData.targetUserInfo.name}님: ${adjustmentPoints > 0 ? '+' : ''}${adjustmentPoints}점`);
      } else {
        alert(`가감점 저장 실패: ${result.error}`);
      }
      
    } catch (error) {
      console.error('Error saving adjustment:', error);
      alert('가감점 저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  // ✅ 빠른 점수 설정
  const setQuickPoints = (points: number) => {
    setAdjustmentPoints(points);
  };

  // ✅ 점수 증감
  const adjustPoints = (delta: number) => {
    const newPoints = Math.max(-5, Math.min(5, adjustmentPoints + delta));
    setAdjustmentPoints(newPoints);
  };

  // ✅ 레벨별 역할 텍스트
  const getRoleText = (level: number) => {
    switch (level) {
      case 1: return '직원';
      case 2: return '등급심사위원';
      case 3: return '실장센터장';
      case 4: return '본부장';
      case 5: return '원장';
      default: return '알 수 없음';
    }
  };

  // ✅ 가감점 색상
  const getAdjustmentColor = (points: number) => {
    if (points > 0) return 'text-green-600';
    if (points < 0) return 'text-red-600';
    return 'text-gray-600';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">가감점 평가를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (!evaluationData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <AlertCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">평가 대상자를 찾을 수 없습니다</h2>
          <p className="text-gray-600">올바른 경로로 접근해주세요.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate(isEmployeeMode ? '/employee-adjustment-list' : '/performance-evaluation')}
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft className="h-5 w-5 mr-2" />
                {isEmployeeMode ? '직원 리스트로' : '실적평가 목록으로'}
              </button>
              <DollarSign className="h-6 w-6 text-purple-600" />
              <h1 className="text-2xl font-bold text-gray-900">가감점 평가</h1>
            </div>
            
            {/* 세션 선택 */}
            <div className="flex items-center space-x-3">
              <span className="text-sm text-gray-600">평가 세션:</span>
              <select
                value={selectedSession}
                onChange={(e) => setSelectedSession(e.target.value)}
                className="border border-gray-300 rounded-md px-3 py-1 text-sm"
              >
                <option value="">세션 선택</option>
                {sessions.map(session => (
                  <option key={session.id} value={session.id}>
                    {session.name} ({session.year})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* ✅ 평가 대상자 정보 카드 */}
        <div className="bg-white rounded-lg shadow mb-6">
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900 flex items-center">
                  <User className="h-5 w-5 mr-2 text-purple-600" />
                  {evaluationData.targetUserInfo.name}님 가감점 평가
                </h2>
                <p className="text-sm text-gray-500">2차 평가 - 가감점 부여를 통한 최종 점수 조정</p>
              </div>
              <div className="text-right">
                <div className="text-sm text-gray-500">세션</div>
                <div className="text-lg font-medium text-gray-900">{evaluationData.sessionInfo.name}</div>
                <div className="text-sm text-gray-500">{evaluationData.sessionInfo.year}년</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="flex items-center space-x-2">
                <Building className="h-4 w-4 text-gray-400" />
                <div>
                  <div className="text-xs text-gray-500">센터</div>
                  <div className="text-sm font-medium">{evaluationData.targetUserInfo.center}</div>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Briefcase className="h-4 w-4 text-gray-400" />
                <div>
                  <div className="text-xs text-gray-500">부서</div>
                  <div className="text-sm font-medium">{evaluationData.targetUserInfo.department}</div>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Shield className="h-4 w-4 text-gray-400" />
                <div>
                  <div className="text-xs text-gray-500">직급</div>
                  <div className="text-sm font-medium">{getRoleText(evaluationData.targetUserInfo.level)}</div>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Star className="h-4 w-4 text-gray-400" />
                <div>
                  <div className="text-xs text-gray-500">1차 점수</div>
                  <div className="text-sm font-medium">{evaluationData.baseScore || '집계 중'}점</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ✅ 예산 정보 카드 */}
        <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-lg p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-medium text-purple-900 flex items-center">
              <Calculator className="h-5 w-5 mr-2" />
              가감점 예산 현황
            </h3>
            {evaluationData.budgetInfo.isGreenManager && (
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                그린본부장 (제한적 예산)
              </span>
            )}
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-600">{evaluationData.budgetInfo.totalBudget}</div>
              <div className="text-xs text-purple-700">총 예산</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-600">{evaluationData.budgetInfo.usedPoints}</div>
              <div className="text-xs text-orange-700">사용한 점수</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">{evaluationData.budgetInfo.remainingPoints}</div>
              <div className="text-xs text-green-700">남은 점수</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{evaluationData.budgetInfo.targetCount}</div>
              <div className="text-xs text-blue-700">평가 대상자</div>
            </div>
          </div>

          <div className="mt-4 bg-white bg-opacity-50 rounded-lg p-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-purple-700">예산 사용률:</span>
              <span className="font-medium text-purple-900">
                {evaluationData.budgetInfo.totalBudget > 0 
                  ? `${((evaluationData.budgetInfo.usedPoints / evaluationData.budgetInfo.totalBudget) * 100).toFixed(1)}%`
                  : '0%'
                }
              </span>
            </div>
            <div className="mt-2 w-full bg-purple-200 rounded-full h-2">
              <div
                className="bg-purple-600 h-2 rounded-full transition-all duration-300"
                style={{ 
                  width: evaluationData.budgetInfo.totalBudget > 0 
                    ? `${Math.min(100, (evaluationData.budgetInfo.usedPoints / evaluationData.budgetInfo.totalBudget) * 100)}%`
                    : '0%'
                }}
              />
            </div>
          </div>
        </div>

        {/* ✅ 가감점 입력 카드 */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-medium text-gray-900 flex items-center">
                <Target className="h-5 w-5 mr-2 text-purple-600" />
                가감점 부여
              </h3>
              {evaluationData.currentAdjustment !== 0 && (
                <div className="flex items-center space-x-2">
                  <span className="text-sm text-gray-500">현재 부여된 점수:</span>
                  <span className={`text-lg font-bold ${getAdjustmentColor(evaluationData.currentAdjustment)}`}>
                    {evaluationData.currentAdjustment > 0 ? '+' : ''}{evaluationData.currentAdjustment}점
                  </span>
                </div>
              )}
            </div>

            {/* 빠른 점수 선택 버튼들 */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-3">빠른 점수 선택</label>
              <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                {[-5, -3, -1, 1, 3, 5].map(points => (
                  <button
                    key={points}
                    onClick={() => setQuickPoints(points)}
                    className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      adjustmentPoints === points
                        ? points > 0 
                          ? 'bg-green-100 text-green-800 border-2 border-green-300'
                          : points < 0 
                            ? 'bg-red-100 text-red-800 border-2 border-red-300'
                            : 'bg-gray-100 text-gray-800 border-2 border-gray-300'
                        : points > 0 
                          ? 'bg-green-50 text-green-600 hover:bg-green-100'
                          : points < 0 
                            ? 'bg-red-50 text-red-600 hover:bg-red-100'
                            : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {points > 0 ? '+' : ''}{points}점
                  </button>
                ))}
              </div>
            </div>

            {/* 점수 조정 컨트롤 */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-3">세밀 조정</label>
              <div className="flex items-center justify-center space-x-4">
                <button
                  onClick={() => adjustPoints(-1)}
                  disabled={adjustmentPoints <= -5}
                  className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Minus className="h-4 w-4" />
                </button>
                
                <div className="flex items-center space-x-2">
                  <div className="text-center">
                    <div className={`text-3xl font-bold ${getAdjustmentColor(adjustmentPoints)}`}>
                      {adjustmentPoints > 0 ? '+' : ''}{adjustmentPoints}
                    </div>
                    <div className="text-sm text-gray-500">가감점</div>
                  </div>
                </div>
                
                <button
                  onClick={() => adjustPoints(1)}
                  disabled={adjustmentPoints >= 5}
                  className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 수동 입력 */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">직접 입력</label>
              <div className="max-w-xs mx-auto">
                <input
                  type="number"
                  min="-5"
                  max="5"
                  step="0.1"
                  value={adjustmentPoints}
                  onChange={(e) => setAdjustmentPoints(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-center text-lg font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="0"
                />
                <p className="text-xs text-gray-500 text-center mt-1">-5점에서 +5점 사이</p>
              </div>
            </div>

            {/* 저장 버튼 */}
            <div className="flex justify-center">
              <button
                onClick={handleSaveAdjustment}
                disabled={saving || !selectedSession}
                className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    저장 중...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    가감점 저장
                  </>
                )}
              </button>
            </div>

            {/* 최종 예상 점수 */}
            {adjustmentPoints !== 0 && (
              <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">최종 예상 점수:</span>
                  <div className="text-right">
                    <div className="text-sm text-gray-500">
                      {evaluationData.baseScore || '기본점수'} + ({adjustmentPoints > 0 ? '+' : ''}{adjustmentPoints})
                    </div>
                    <div className="text-xl font-bold text-purple-600">
                      {(evaluationData.baseScore || 0) + adjustmentPoints}점
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ✅ 가감점 가이드라인 */}
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="text-sm font-medium text-blue-900 mb-2 flex items-center">
            <TrendingUp className="h-4 w-4 mr-2" />
            가감점 부여 가이드라인
          </h4>
          <div className="text-sm text-blue-700 space-y-1">
            <p>• <strong>+3~+5점:</strong> 탁월한 성과, 혁신적 기여, 조직에 큰 도움</p>
            <p>• <strong>+1~+2점:</strong> 우수한 성과, 적극적 참여, 추가적 기여</p>
            <p>• <strong>0점:</strong> 기본적인 업무 수행, 특별한 가감 요소 없음</p>
            <p>• <strong>-1~-2점:</strong> 아쉬운 부분이 있음, 개선이 필요</p>
            <p>• <strong>-3~-5점:</strong> 상당한 문제가 있음, 적극적 개선 필요</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdjustmentEvaluation;
