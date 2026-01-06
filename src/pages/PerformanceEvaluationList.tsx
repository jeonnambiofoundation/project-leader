import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { 
  ArrowLeft, 
  Calendar, 
  Clock, 
  CheckCircle, 
  AlertCircle,
  TrendingUp,
  Users,
  Target,
  ChevronRight,
  Briefcase
} from 'lucide-react';

// ✅ 성과평가 세션 인터페이스
interface PerformanceSession {
  id: string;
  name: string;
  year: number;
  is_open: boolean;
  is_finalized: boolean;
  created_at: string;
  session_type: 'performance';
}

// ✅ 성과평가 세션 통계 인터페이스  
interface SessionStats {
  totalProjects: number;
  evaluatedProjects: number;
  pendingProjects: number;
}

const PerformanceEvaluationList: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [sessions, setSessions] = useState<PerformanceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionStats, setSessionStats] = useState<Record<string, SessionStats>>({});

  // ✅ Level 4 권한 체크
  useEffect(() => {
    if (!user || user.level !== 4) {
      alert('본부장 권한이 필요합니다.');
      navigate('/dashboard');
      return;
    }
  }, [user, navigate]);

  // ✅ 성과평가 세션 로드
  useEffect(() => {
    loadPerformanceSessions();
  }, []);

  const loadPerformanceSessions = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .eq('session_type', 'performance')
        .eq('is_open', true)
        .order('year', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;

      const sessionsData = data || [];
      setSessions(sessionsData);

      // ✅ 각 세션별 통계 로드
      await loadSessionStats(sessionsData);
    } catch (error) {
      console.error('Error loading performance sessions:', error);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  };

  // ✅ 세션별 프로젝트 통계 로드
  const loadSessionStats = async (sessions: PerformanceSession[]) => {
    const stats: Record<string, SessionStats> = {};
    
    for (const session of sessions) {
      try {
        // Level 3 사용자들의 프로젝트 조회
        const { data: projects, error: projectError } = await supabase
          .from('projects')
          .select(`
            id,
            project_scores!inner (
              session_id,
              evaluator_id,
              score
            )
          `)
          .eq('project_scores.session_id', session.id);

        if (projectError) throw projectError;

        const totalProjects = projects?.length || 0;
        
        // 1차 평가가 완료된 프로젝트 수 계산 (Level 4 사용자가 평가한 것)
        const evaluatedProjects = projects?.filter(project => 
          project.project_scores?.some((score: any) => 
            score.session_id === session.id
          )
        ).length || 0;

        stats[session.id] = {
          totalProjects,
          evaluatedProjects,
          pendingProjects: totalProjects - evaluatedProjects
        };
      } catch (error) {
        console.error(`Error loading stats for session ${session.id}:`, error);
        stats[session.id] = {
          totalProjects: 0,
          evaluatedProjects: 0,
          pendingProjects: 0
        };
      }
    }
    
    setSessionStats(stats);
  };

  // ✅ 세션 상태 표시 컴포넌트
  const getSessionStatusBadge = (session: PerformanceSession) => {
    if (session.is_finalized) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
          <CheckCircle className="w-3 h-3 mr-1" />
          완료됨
        </span>
      );
    }
    
    if (session.is_open) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
          <Clock className="w-3 h-3 mr-1" />
          평가 진행중
        </span>
      );
    }
    
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
        <AlertCircle className="w-3 h-3 mr-1" />
        비활성
      </span>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
          <div className="text-gray-600">성과평가 세션을 불러오는 중...</div>
        </div>
      </div>
    );
  }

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
              <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-emerald-600" />
              <h1 className="text-lg sm:text-2xl font-bold text-gray-900 truncate">실센터장 1차 평가</h1>
              <span className="hidden sm:inline text-sm text-gray-500">
                Level 3(실센터장)의 성과계약 프로젝트에 대한 1차 평가를 진행합니다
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
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* 안내 메시지 */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 mb-6">
          <div className="flex items-start">
            <Briefcase className="h-5 w-5 text-emerald-600 mt-0.5 mr-3" />
            <div>
              <h3 className="text-sm font-medium text-emerald-800">본부장 성과평가</h3>
              <p className="mt-1 text-sm text-emerald-700">
                Level 3(실장센터장)의 성과계약 프로젝트에 대한 1차 평가를 진행합니다.
              </p>
            </div>
          </div>
        </div>

        {/* ✅ 성과평가 세션 리스트 */}
        <div className="bg-white shadow rounded-lg">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-medium text-gray-900">성과평가 세션 목록</h2>
            <p className="text-sm text-gray-500">관리자가 개설한 성과평가 세션에서 1차 평가를 진행할 수 있습니다.</p>
          </div>

          <div className="divide-y divide-gray-200">
            {sessions.map((session) => {
              const stats = sessionStats[session.id] || { totalProjects: 0, evaluatedProjects: 0, pendingProjects: 0 };
              const progressPercentage = stats.totalProjects > 0 ? (stats.evaluatedProjects / stats.totalProjects) * 100 : 0;
              
              return (
                <div key={session.id} className="p-6 hover:bg-gray-50 transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-3">
                        <h3 className="text-lg font-medium text-gray-900">{session.name}</h3>
                        {getSessionStatusBadge(session)}
                      </div>
                      
                      <div className="mt-2 flex items-center space-x-4 text-sm text-gray-500">
                        <div className="flex items-center">
                          <Calendar className="h-4 w-4 mr-1" />
                          {session.year}년
                        </div>
                        <div className="flex items-center">
                          <Target className="h-4 w-4 mr-1" />
                          총 {stats.totalProjects}개 프로젝트
                        </div>
                        <div className="flex items-center">
                          <CheckCircle className="h-4 w-4 mr-1 text-green-500" />
                          {stats.evaluatedProjects}개 완료
                        </div>
                        <div className="flex items-center">
                          <Clock className="h-4 w-4 mr-1 text-amber-500" />
                          {stats.pendingProjects}개 대기
                        </div>
                      </div>

                      {/* ✅ 진행률 바 */}
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                          <span>평가 진행률</span>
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

                    {/* ✅ 평가 시작 버튼 */}
                    <div className="ml-6">
                      {session.is_open && !session.is_finalized ? (
                        <Link
                          to={`/performance-evaluation-session/${session.id}`}
                          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-colors"
                        >
                          평가 진행
                          <ChevronRight className="ml-2 h-4 w-4" />
                        </Link>
                      ) : (
                        <span className="inline-flex items-center px-4 py-2 text-sm font-medium text-gray-400 bg-gray-100 rounded-md">
                          {session.is_finalized ? '완료됨' : '비활성'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ✅ 세션이 없을 때 메시지 */}
          {sessions.length === 0 && (
            <div className="text-center py-12">
              <TrendingUp className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">활성 성과평가 세션이 없습니다</h3>
              <p className="mt-1 text-sm text-gray-500">
                관리자가 성과평가 세션을 개설하면 여기에 표시됩니다.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PerformanceEvaluationList;
