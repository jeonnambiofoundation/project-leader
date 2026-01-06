import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  FileText,
  Trophy,
  Target,
  Calculator,
  Printer,
  User,
  Crown,
  Award,
  Users,
  Shield,
  AlertTriangle,
  BookOpen
} from 'lucide-react';

// ✅ 실장센터장 성과계약 프로젝트 인터페이스
interface ManagerProject {
  id: string;
  title: string;
  description: string;
  personal_weight: number;
  contribution_weight: number;
  target_grade: string;
  final_grade?: string | null;
  actual_score: number;
  status: string;
  category: string;
}

// ✅ 리더십 평가 항목 인터페이스
interface LeadershipItem {
  id: string;
  name: string;
  description: string;
  score: number;
  maxScore: number;
  minScore: number;
  icon: React.ComponentType<any>;
}

// ✅ 성과결과 계산 인터페이스
interface PerformanceResult {
  performanceScore: number;  // 성과실적 점수
  leadershipScore: number;   // 리더십 가감점
  finalScore: number;        // 최종점수
  grade: string;             // 최종등급
}

const ManagerResults: React.FC = () => {
  const { user } = useAuth();

  const [projects, setProjects] = useState<ManagerProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [performanceResult, setPerformanceResult] = useState<PerformanceResult>({
    performanceScore: 0,
    leadershipScore: 0,
    finalScore: 0,
    grade: 'B'
  });

  // ✅ 리더십 평가 항목들 (ManagerEvaluationResults와 동일)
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
    fetchManagerResults();
  }, [user]);

  // ✅ Level 3 권한 체크
  if (user?.level !== 3) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Crown className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900">접근 권한 없음</h2>
          <p className="text-gray-600 mt-2">실장센터장만 접근할 수 있는 페이지입니다.</p>
          <Link
            to="/dashboard"
            className="mt-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            대시보드로 돌아가기
          </Link>
        </div>
      </div>
    );
  }

  // ✅ 실장센터장 성과계약 프로젝트 데이터 가져오기
  const fetchManagerResults = async () => {
    if (!user) return;

    setLoading(true);
    try {
      // 실센터장성과평가 카테고리 프로젝트 조회
      const { data: memberProjects, error } = await supabase
        .from('project_members')
        .select(`
          personal_weight,
          contribution_weight,
          projects!inner (
            id,
            title,
            description,
            target_grade,
            status,
            project_categories!inner ( name ),
            project_evaluations ( score, created_at )
          )
        `)
        .eq('user_id', user.id)
        .eq('projects.project_categories.name', '실센터장성과평가')
        .order('created_at', {
          referencedTable: 'projects.project_evaluations',
          ascending: false
        })
        .limit(1, {
          referencedTable: 'projects.project_evaluations'
        });

      if (error) throw error;

      // 프로젝트 데이터 변환
      const projectsData = (memberProjects || []).map(mp => ({
        id: mp.projects.id,
        title: mp.projects.title,
        description: mp.projects.description,
        personal_weight: mp.personal_weight || 0,
        contribution_weight: mp.contribution_weight || 1,
        target_grade: mp.projects.target_grade || 'A',
        actual_score: mp.projects.project_evaluations?.[0]?.score || 0,
        status: mp.projects.status,
        category: mp.projects.project_categories?.name || '실센터장성과평가'
      })) as ManagerProject[];

      setProjects(projectsData);

      // ✅ 새로 추가: admin이 설정한 리더십 평가 데이터 조회 및 성과 결과 계산
      await loadLeadershipScores(projectsData);

    } catch (error) {
      console.error('Error fetching manager results:', error);
    } finally {
      setLoading(false);
    }
  };

  // ✅ 성과 결과 계산
  const calculatePerformanceResult = (projectsData: ManagerProject[]) => {
    // 성과실적 점수 (프로젝트 점수 평균)
    const performanceScore = projectsData.length > 0
      ? projectsData.reduce((sum, project) => sum + project.actual_score, 0) / projectsData.length
      : 0;

    // 리더십 가감점 합계
    const leadershipScore = leadershipItems.reduce((sum, item) => sum + item.score, 0);

    // 최종점수
    const finalScore = Math.max(0, Math.min(100, performanceScore + leadershipScore));

    // 최종등급 결정 (개인 종합평가 기준: S≥90, A≥80, B≥65, C≥50, D<50)
    let grade = 'D';
    if (finalScore >= 90) grade = 'S';
    else if (finalScore >= 80) grade = 'A';
    else if (finalScore >= 65) grade = 'B';
    else if (finalScore >= 50) grade = 'C';

    setPerformanceResult({
      performanceScore,
      leadershipScore,
      finalScore,
      grade
    });
  };

  // ✅ 새로 추가: 리더십 점수를 포함한 성과 결과 계산
  const calculatePerformanceResultWithLeadership = (projectsData: ManagerProject[], leadershipScore: number) => {
    // 성과실적 점수 (프로젝트 점수 평균)
    const performanceScore = projectsData.length > 0
      ? projectsData.reduce((sum, project) => sum + project.actual_score, 0) / projectsData.length
      : 0;

    // 최종점수
    const finalScore = Math.max(0, Math.min(100, performanceScore + leadershipScore));

    // 최종등급 결정 (개인 종합평가 기준: S≥90, A≥80, B≥65, C≥50, D<50)
    let grade = 'D';
    if (finalScore >= 90) grade = 'S';
    else if (finalScore >= 80) grade = 'A';
    else if (finalScore >= 65) grade = 'B';
    else if (finalScore >= 50) grade = 'C';

    setPerformanceResult({
      performanceScore,
      leadershipScore,
      finalScore,
      grade
    });
  };

  // ✅ 새로 추가: admin이 저장한 리더십 평가 데이터 조회
  const loadLeadershipScores = async (projectsData?: ManagerProject[]) => {
    if (!user?.id) return null;
    
    try {
      const { data: leadershipEval, error } = await supabase
        .from('leadership_evaluations')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
        console.error('Error loading leadership scores:', error);
        return null;
      }

      // admin이 설정한 점수가 있으면 적용, 없으면 기본값(0) 유지
      let updatedItems = leadershipItems;
      if (leadershipEval) {
        updatedItems = leadershipItems.map(item => ({
          ...item,
          score: leadershipEval[item.id] || 0
        }));
        setLeadershipItems(updatedItems);
      }

      // 리더십 점수가 로드된 후 성과 결과 재계산
      if (projectsData) {
        const leadershipScore = updatedItems.reduce((sum, item) => sum + item.score, 0);
        calculatePerformanceResultWithLeadership(projectsData, leadershipScore);
      }

      return updatedItems;
    } catch (error) {
      console.error('Error loading leadership scores:', error);
      return null;
    }
  };


  // ✅ 등급 배지 컴포넌트
  const GradeBadge: React.FC<{ grade: string }> = ({ grade }) => {
    const getGradeColor = (g: string) => {
      switch (g.toUpperCase()) {
        case 'S': return 'bg-red-100 text-red-800 border-red-300';
        case 'A': return 'bg-purple-100 text-purple-800 border-purple-300';
        case 'B': return 'bg-blue-100 text-blue-800 border-blue-300';
        case 'C': return 'bg-green-100 text-green-800 border-green-300';
        case 'D': return 'bg-gray-100 text-gray-800 border-gray-300';
        default: return 'bg-gray-100 text-gray-800 border-gray-300';
      }
    };

    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${getGradeColor(grade)}`}>
        {grade}등급
      </span>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">성과 결과를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b print:shadow-none">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between py-4">
            <div className="flex items-center space-x-4">
              <Link
                to="/dashboard"
                className="flex items-center text-gray-600 hover:text-gray-900 no-print"
              >
                <ArrowLeft className="h-5 w-5 mr-1" />
                <span className="text-sm">대시보드</span>
              </Link>
              <div className="flex items-center space-x-2">
                <Crown className="h-6 w-6 text-purple-600" />
                <h1 className="text-2xl font-bold text-gray-900">실장센터장 성과 결과</h1>
              </div>
            </div>
            
            <div className="flex items-center space-x-4 no-print">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
              >
                <Printer className="h-4 w-4 mr-2" />
                인쇄
              </button>
              <span className="text-sm text-gray-600">
                {user?.name} ({user?.department})
                <span className="ml-2 px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded">
                  실장센터장
                </span>
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* 인쇄용 사용자 정보 - 화면에서는 숨김 */}
        <div className="print-user-info print-only" style={{ display: 'none' }}>
          <strong>성명: {user?.name}</strong><br />
          소속: {user?.department}<br />
          평가일: {new Date().toLocaleDateString('ko-KR')}
        </div>

        {/* 종합 결과 카드 */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <Award className="h-8 w-8 text-blue-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">성과실적</p>
                <p className="text-2xl font-bold text-gray-900">{performanceResult.performanceScore.toFixed(1)}점</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <Users className="h-8 w-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">리더십</p>
                <p className={`text-2xl font-bold ${performanceResult.leadershipScore >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {performanceResult.leadershipScore >= 0 ? '+' : ''}{performanceResult.leadershipScore.toFixed(1)}점
                </p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <Calculator className="h-8 w-8 text-purple-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">최종점수</p>
                <p className="text-2xl font-bold text-purple-600">{performanceResult.finalScore.toFixed(1)}점</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <Trophy className="h-8 w-8 text-yellow-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">최종등급</p>
                <div className="mt-1">
                  <GradeBadge grade={performanceResult.grade} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 성과계약 프로젝트 목록 */}
        {projects.length > 0 && (
          <div className="bg-white shadow overflow-hidden rounded-lg mb-8">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">성과계약 프로젝트</h3>
            </div>
            
            <div className="divide-y divide-gray-200">
              {projects.map((project) => (
                <div key={project.id} className="px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h4 className="text-sm font-medium text-purple-600">{project.title}</h4>
                      <p className="text-sm text-gray-500 mt-1 whitespace-pre-wrap">{project.description}</p>
                      <div className="flex items-center space-x-4 mt-2">
                        <span className="text-sm text-gray-500">
                          평가점수: <span className="font-medium">{project.actual_score}점</span>
                        </span>
                        <span className="text-sm text-gray-500">
                          개인비중: <span className="font-medium">{project.personal_weight}%</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 리더십 평가 */}
        <div className="bg-white shadow overflow-hidden rounded-lg">
          <div className="px-6 py-4 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-medium text-gray-900">리더십 평가</h3>
                <p className="text-sm text-gray-500 mt-1">인사부서에서 설정한 리더십 평가 점수입니다</p>
              </div>
              <div className="flex items-center space-x-2">
                <div className="flex items-center space-x-1">
                  <div className="w-3 h-3 bg-gray-400 rounded-full"></div>
                  <span className="text-xs text-gray-600">인사부서 전용</span>
                </div>
              </div>
            </div>
          </div>
          
          <div className="divide-y divide-gray-200">
            {leadershipItems.map((item) => (
              <div key={item.id} className="px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center">
                      <item.icon className="h-5 w-5 text-gray-600 mr-3" />
                      <div>
                        <h4 className="text-sm font-medium text-gray-900">{item.name}</h4>
                        <p className="text-sm text-gray-500">{item.description}</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                      <span className="text-sm border border-gray-200 rounded px-2 py-1 bg-gray-50 text-gray-700">
                        {item.score >= 0 ? '+' : ''}{item.score}점
                      </span>
                    </div>
                    <span className={`text-sm font-semibold ${
                      item.score >= 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {item.score >= 0 ? '+' : ''}{item.score}점
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 프로젝트가 없는 경우 */}
        {projects.length === 0 && (
          <div className="bg-white shadow rounded-lg p-8 text-center">
            <Crown className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">성과계약 프로젝트가 없습니다</h3>
            <p className="text-gray-600 mb-4">
              실장센터장 성과계약 프로젝트를 등록하면 여기에 표시됩니다.
            </p>
            <Link
              to="/project/new?category=실센터장성과평가"
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-purple-600 hover:bg-purple-700"
            >
              <Award className="h-4 w-4 mr-2" />
              성과계약 프로젝트 등록
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default ManagerResults;
