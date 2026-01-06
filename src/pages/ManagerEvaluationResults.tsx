import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  User, 
  Award, 
  BarChart3, 
  Users, 
  Shield, 
  AlertTriangle,
  BookOpen,
  RefreshCw,
  Crown,
  Lock,
  Info
} from 'lucide-react';

interface ManagerProject {
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  target_score: number;
  actual_score: number;
  final_score?: number;
  personal_weight?: number;
  category: string;
}

interface LeadershipItem {
  id: string;
  name: string;
  description: string;
  score: number;
  maxScore: number;
  minScore: number;
  icon: React.ComponentType<any>;
}

const ManagerEvaluationResults: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ManagerProject[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  
  // ✅ 새로 추가: 인사부서 권한 체크 (리더십 평가 가감점 수정 권한)
  const isHRAdmin = user?.email === 'admin@jbf.kr';

  // ✅ 새로 추가: 리더십 평가 항목들
  const [leadershipItems, setLeadershipItems] = useState<LeadershipItem[]>([
    {
      id: 'workload_management',
      name: '소속직원 업무비율 적정성',
      description: '소속 직원들의 업무 분배와 업무량 관리의 적정성',
      score: 0,
      maxScore: 5,
      minScore: -5,
      icon: Users
    },
    {
      id: 'overtime_management', 
      name: '연차초과근무등관리',
      description: '연차 및 초과근무 관리의 적절성',
      score: 0,
      maxScore: 5,
      minScore: -5,
      icon: BarChart3
    },
    {
      id: 'safety_management',
      name: '안전관리',
      description: '업무 안전 관리 및 사고 예방 노력',
      score: 0,
      maxScore: 5,
      minScore: -5,
      icon: Shield
    },
    {
      id: 'integrity_management',
      name: '부정부패',
      description: '청렴성 및 부정부패 방지 노력',
      score: 0,
      maxScore: 5,
      minScore: -10,
      icon: AlertTriangle
    },
    {
      id: 'ai_education',
      name: 'AI연계교육',
      description: 'AI 관련 교육 참여 및 활용도',
      score: 0,
      maxScore: 5,
      minScore: -3,
      icon: BookOpen
    }
  ]);

  useEffect(() => {
    if (user?.level === 3) {
      fetchManagerProjects();
      loadLeadershipScores();
    }
  }, [user]);

  // ✅ Level 3 사용자 권한 체크
  if (user?.level !== 3) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Crown className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900">접근 권한 없음</h2>
          <p className="text-gray-600 mt-2">실장센터장만 접근할 수 있는 페이지입니다.</p>
          <button
            onClick={() => navigate('/dashboard')}
            className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            대시보드로 돌아가기
          </button>
        </div>
      </div>
    );
  }

  const fetchManagerProjects = async () => {
    if (!user) return;
    if (!refreshing) setLoading(true);

    try {
      // ✅ 새로 추가: 실센터장성과평가 카테고리 프로젝트만 조회
      const { data: memberProjects, error } = await supabase
        .from('project_members')
        .select(`
          personal_weight,
          projects!inner (
            id, title, description, status, target_score, actual_score,
            project_categories!inner ( name )
          )
        `)
        .eq('user_id', user.id)
        .eq('projects.project_categories.name', '실센터장성과평가')
        .order('projects(created_at)', { ascending: false });

      if (error) {
        console.error('Error fetching manager projects:', error);
        setProjects([]);
      } else {
        const projectsData = (memberProjects || []).map(mp => ({
          ...mp.projects,
          personal_weight: mp.personal_weight || 0,
          category: mp.projects.project_categories?.name || '실센터장성과평가',
          final_score: mp.projects.actual_score || 0 // 임시로 actual_score 사용
        })) as ManagerProject[];

        setProjects(projectsData);
      }
    } catch (error) {
      console.error('Error in fetchManagerProjects:', error);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  const loadLeadershipScores = async () => {
    if (!user?.id) return;
    
    try {
      // ✅ 새로 추가: DB에서 admin이 저장한 리더십 평가 데이터 조회
      const { data: leadershipEval, error } = await supabase
        .from('leadership_evaluations')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
        console.error('Error loading leadership scores:', error);
        return;
      }

      // ✅ admin이 설정한 점수가 있으면 적용, 없으면 기본값(0) 유지
      if (leadershipEval) {
        setLeadershipItems(prev => prev.map(item => ({
          ...item,
          score: leadershipEval[item.id] || 0
        })));
      }
    } catch (error) {
      console.error('Error loading leadership scores:', error);
    }
  };

  const saveLeadershipScores = async () => {
    // ✅ 향후 DB에 리더십 점수 저장
    // 현재는 로컬 상태로만 관리
  };

  const handleLeadershipScoreChange = (itemId: string, newScore: number) => {
    setLeadershipItems(prev => prev.map(item => 
      item.id === itemId ? { ...item, score: newScore } : item
    ));
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchManagerProjects();
    setRefreshing(false);
  };

  // ✅ 새로 추가: 성과 점수 계산
  const calculatePerformanceScore = () => {
    if (projects.length === 0) return 0;
    const totalScore = projects.reduce((sum, project) => sum + (project.final_score || 0), 0);
    return Math.min(100, totalScore / projects.length);
  };

  // ✅ 새로 추가: 리더십 총점 계산
  const calculateLeadershipTotal = () => {
    return leadershipItems.reduce((sum, item) => sum + item.score, 0);
  };

  // ✅ 새로 추가: 최종 점수 계산
  const calculateFinalScore = () => {
    const performanceScore = calculatePerformanceScore();
    const leadershipScore = calculateLeadershipTotal();
    return Math.max(0, Math.min(100, performanceScore + leadershipScore));
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">데이터를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between py-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate('/dashboard')}
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft className="h-5 w-5 mr-1" />
                <span className="text-sm">대시보드로 돌아가기</span>
              </button>
              <div className="flex items-center space-x-2">
                <Crown className="h-6 w-6 text-purple-600" />
                <h1 className="text-2xl font-bold text-gray-900">실장센터장 성과 세부결과</h1>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50"
                title="새로고침"
              >
                <RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              
              <div className="text-sm text-gray-600">
                {user?.name} ({user?.department})
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* ✅ 새로 추가: 종합 점수 요약 카드 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <Award className="h-8 w-8 text-blue-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">성과실적</p>
                <p className="text-2xl font-bold text-gray-900">{calculatePerformanceScore().toFixed(1)}점</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <Users className="h-8 w-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">리더십</p>
                <p className="text-2xl font-bold text-gray-900">{calculateLeadershipTotal().toFixed(1)}점</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <Crown className="h-8 w-8 text-purple-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">최종점수</p>
                <p className="text-2xl font-bold text-gray-900">{calculateFinalScore().toFixed(1)}점</p>
              </div>
            </div>
          </div>
        </div>

        {/* ✅ 새로 추가: 평가 세부 테이블 */}
        <div className="bg-white shadow overflow-hidden rounded-lg">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-medium text-gray-900">평가 세부 내역</h2>
          </div>
          
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">구분</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">지표</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">평가자점수</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">산식</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">반영값</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {/* ✅ 성과실적 행 */}
                <tr className="bg-blue-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <Award className="h-5 w-5 text-blue-600 mr-2" />
                      <span className="text-sm font-medium text-gray-900">성과실적</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-900">실센터장성과평가 프로젝트</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-900">
                      {projects.length > 0 ? `${calculatePerformanceScore().toFixed(1)}점` : '-'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-500">프로젝트 점수 100% 반영</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm font-semibold text-blue-600">
                      {calculatePerformanceScore().toFixed(1)}점
                    </span>
                  </td>
                </tr>

                {/* ✅ 리더십 섹션 헤더 */}
                <tr className="bg-green-50">
                  <td rowSpan={leadershipItems.length + 2} className="px-6 py-4 whitespace-nowrap align-top">
                    <div className="flex items-center">
                      <Users className="h-5 w-5 text-green-600 mr-2" />
                      <span className="text-sm font-medium text-gray-900">리더십</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm font-medium text-gray-700">리더십 종합</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-900">{calculateLeadershipTotal().toFixed(1)}점</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-500">각 항목 가감점 합계</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm font-semibold text-green-600">
                      {calculateLeadershipTotal() >= 0 ? '+' : ''}{calculateLeadershipTotal().toFixed(1)}점
                    </span>
                  </td>
                </tr>

                {/* ✅ 새로 추가: 권한 안내 행 */}
                <tr className="bg-blue-50">
                  <td colSpan={4} className="px-6 py-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        {isHRAdmin ? (
                          <>
                            <Info className="h-4 w-4 text-blue-600" />
                            <span className="text-sm text-blue-800 font-medium">
                              인사부서 권한: 리더십 평가 가감점을 수정할 수 있습니다
                            </span>
                          </>
                        ) : (
                          <>
                            <Lock className="h-4 w-4 text-gray-600" />
                            <span className="text-sm text-gray-700">
                              리더십 평가 가감점은 인사부서(admin@jbf.kr)에서만 수정 가능합니다
                            </span>
                          </>
                        )}
                      </div>
                      {isHRAdmin && (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          편집 권한
                        </span>
                      )}
                    </div>
                  </td>
                </tr>

                {/* ✅ 리더십 세부 항목들 */}
                {leadershipItems.map((item, index) => (
                  <tr key={item.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <item.icon className="h-4 w-4 text-gray-600 mr-2" />
                        <span className="text-sm text-gray-900">{item.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center space-x-2">
                        {isHRAdmin ? (
                          // ✅ 인사부서: 편집 가능한 select
                          <select
                            value={item.score}
                            onChange={(e) => handleLeadershipScoreChange(item.id, parseInt(e.target.value))}
                            className="text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            {Array.from({ length: item.maxScore - item.minScore + 1 }, (_, i) => {
                              const value = item.minScore + i;
                              return (
                                <option key={value} value={value}>
                                  {value >= 0 ? '+' : ''}{value}점
                                </option>
                              );
                            })}
                          </select>
                        ) : (
                          // ✅ 일반 사용자: 읽기 전용 표시
                          <div className="flex items-center space-x-2">
                            <span className="text-sm border border-gray-200 rounded px-2 py-1 bg-gray-50 text-gray-700">
                              {item.score >= 0 ? '+' : ''}{item.score}점
                            </span>
                            <Lock className="h-3 w-3 text-gray-400" />
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-gray-500">{item.description}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`text-sm font-semibold ${
                        item.score >= 0 ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {item.score >= 0 ? '+' : ''}{item.score}점
                      </span>
                    </td>
                  </tr>
                ))}

                {/* ✅ 최종 합계 행 */}
                <tr className="bg-purple-50 border-t-2 border-purple-200">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <Crown className="h-5 w-5 text-purple-600 mr-2" />
                      <span className="text-sm font-bold text-gray-900">최종점수</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-900">성과실적 + 리더십</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-900">-</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-500">
                      {calculatePerformanceScore().toFixed(1)} + ({calculateLeadershipTotal().toFixed(1)})
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-lg font-bold text-purple-600">
                      {calculateFinalScore().toFixed(1)}점
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ✅ 새로 추가: 실센터장성과평가 프로젝트 목록 */}
        {projects.length > 0 && (
          <div className="mt-8 bg-white shadow overflow-hidden rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">실센터장성과평가 프로젝트</h3>
            </div>
            
            <div className="divide-y divide-gray-200">
              {projects.map((project) => (
                <div key={project.id} className="px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h4 className="text-sm font-medium text-blue-600">{project.title}</h4>
                      <p className="text-sm text-gray-500 mt-1">{project.description}</p>
                      <div className="flex items-center space-x-4 mt-2">
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                          project.status === 'completed' ? 'bg-green-100 text-green-800' :
                          project.status === 'approved' ? 'bg-blue-100 text-blue-800' :
                          project.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {project.status === 'completed' ? '완료' :
                           project.status === 'approved' ? '진행중' :
                           project.status === 'pending' ? '승인대기' : '반려'}
                        </span>
                        <span className="text-sm text-gray-500">
                          점수: {project.final_score || 0}/{project.target_score}
                        </span>
                        {project.personal_weight && project.personal_weight > 0 && (
                          <span className="text-sm text-purple-600">
                            비중: {project.personal_weight}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ✅ 프로젝트가 없는 경우 */}
        {projects.length === 0 && (
          <div className="mt-8 bg-white shadow rounded-lg p-6 text-center">
            <Award className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">실센터장성과평가 프로젝트가 없습니다</h3>
            <p className="text-gray-600 mb-4">
              실센터장성과평가 카테고리로 프로젝트를 등록하시면 여기에 표시됩니다.
            </p>
            <button
              onClick={() => navigate('/project/new?category=실센터장성과평가')}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-purple-600 hover:bg-purple-700"
            >
              <Award className="h-4 w-4 mr-2" />
              실센터장성과평가 프로젝트 등록
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ManagerEvaluationResults;
