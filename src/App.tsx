import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { useAuth } from './contexts/AuthContext';
import Login from './pages/Login.tsx';
import Dashboard from './pages/Dashboard.tsx';
import AdminDashboard from './pages/AdminDashboard.tsx';
import AdminControl from './pages/AdminControl.tsx';
import ProjectForm from './pages/ProjectForm.tsx';
import ProjectDetail from './pages/ProjectDetail.tsx';
import Statistics from './pages/Statistics.tsx';
import DetailedResults from './pages/DetailedResults.tsx';
import Square from './pages/Square.tsx'; // ✅ 추가: 광장 페이지
import GradeEvaluation_v2 from './pages/GradeEvaluation_v2.tsx'; // ✅ 새로 추가: 등급평가 목록 페이지
import GradeEvaluation_v1 from './pages/GradeEvaluation_v1.tsx'; // ✅ 새로 추가: 개별 프로젝트 평가 페이지
// ✅ 새로 추가: 실적 평가 페이지
import PerformanceEvaluation from './pages/PerformanceEvaluation.tsx';
import AdjustmentEvaluation from './pages/AdjustmentEvaluation.tsx';
// ✅ 새로 추가: 실장센터장 성과 세부결과 페이지
import ManagerEvaluationResults from './pages/ManagerEvaluationResults.tsx';
// ✅ 새로 추가: 실장센터장 성과결과 개인 페이지
import ManagerResults from './pages/ManagerResults.tsx';
// ✅ 새로 추가: 성과평가 세션 리스트 페이지 (Level 4 전용)
import PerformanceEvaluationList from './pages/PerformanceEvaluationList.tsx';
// ✅ 새로 추가: 성과평가 세션별 1차평가 페이지 (Level 4 전용)  
import PerformanceEvaluationSession from './pages/PerformanceEvaluationSession.tsx';
// ✅ 새로 추가: 실적평가 시스템 (프로젝트 기반)
import ProjectPerformanceEvaluation from './pages/ProjectPerformanceEvaluation.tsx';
import ProjectAdjustmentEvaluation from './pages/ProjectAdjustmentEvaluation.tsx';
// ✅ 새로 추가: 직원 실적평가 시스템
import EmployeeAdjustmentList from './pages/EmployeeAdjustmentList.tsx';
import './App.css';
import Register from './pages/Register.tsx';

// 보호된 라우트 컴포넌트
const ProtectedRoute: React.FC<{ children: React.ReactNode; adminOnly?: boolean }> = ({
  children,
  adminOnly = false
}) => {
  const { user, loading, session, authReady } = useAuth();

  console.log('ProtectedRoute check:', {
    user: user?.name,
    role: user?.role,
    loading,
    adminOnly,
    hasSession: !!session,
    timestamp: new Date().toISOString()
  });

  // 인증 준비 중이면 스피너 표시
  if (!authReady || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
          <div className="text-gray-600 text-lg">인증 정보를 확인하는 중...</div>
        </div>
      </div>
    );
  }

  if (!session && !user) {
    return <Navigate to="/login" replace />;
  }

  if (session && !user) {
    return <Navigate to="/login" replace />;
  }

  if (user) {
    if (adminOnly && user.role !== 'admin') {
      alert('관리자 권한이 필요합니다.');
      return <Navigate to="/dashboard" replace />;
    }
    return <>{children}</>;
  }

  return <Navigate to="/login" replace />;
};

const AppRoutes: React.FC = () => {
  const { user, session, authReady } = useAuth();

  console.log('AppRoutes render:', {
    user: user?.name,
    hasSession: !!session
  });

  // 인증 준비 완료 전에는 전체 라우트 렌더링 중지
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-24 w-24 border-b-2 border-blue-600"></div>
          <div className="text-gray-600 text-lg">인증 상태를 확인하는 중...</div>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/dashboard" replace /> : <Login />}
      />
      <Route
        path="/register"
        element={user ? <Navigate to="/dashboard" replace /> : <Register />}
      />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/project/new"
        element={
          <ProtectedRoute>
            <ProjectForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/project/:id"
        element={
          <ProtectedRoute>
            <ProjectDetail />
          </ProtectedRoute>
        }
      />

      {/* 세부결과 */}
      <Route
        path="/detailed-results"
        element={
          <ProtectedRoute>
            <DetailedResults />
          </ProtectedRoute>
        }
      />

      {/* ✅ 광장(전 직원 열람 가능, 관리자 아님) */}
      <Route
        path="/square"
        element={
          <ProtectedRoute>
            <Square />
          </ProtectedRoute>
        }
      />

      {/* ✅ 새로 추가: 등급평가 (평가위원 전용) */}
      <Route
        path="/grade-evaluation"
        element={
          <ProtectedRoute>
            <GradeEvaluation_v2 />
          </ProtectedRoute>
        }
      />
      <Route
        path="/grade-evaluation/:projectId"
        element={
          <ProtectedRoute>
            <GradeEvaluation_v1 />
          </ProtectedRoute>
        }
      />

      {/* ✅ 새로 추가: 성과평가 (실장센터장 이상 전용) */}
      <Route
        path="/performance-evaluation"
        element={
          <ProtectedRoute>
            <PerformanceEvaluation />
          </ProtectedRoute>
        }
      />
      <Route
        path="/performance-evaluation/:userName/:projectId"
        element={
          <ProtectedRoute>
            <PerformanceEvaluation />
          </ProtectedRoute>
        }
      />
      <Route
        path="/adjustment-evaluation/:userName/:projectId"
        element={
          <ProtectedRoute>
            <AdjustmentEvaluation />
          </ProtectedRoute>
        }
      />

      {/* ✅ 새로 추가: 실장센터장 성과 세부결과 (Level 3 전용) */}
      <Route
        path="/manager-evaluation-results"
        element={
          <ProtectedRoute>
            <ManagerEvaluationResults />
          </ProtectedRoute>
        }
      />

      {/* ✅ 새로 추가: 실장센터장 성과결과 개인 페이지 (Level 3 전용) */}
      <Route
        path="/manager-results"
        element={
          <ProtectedRoute>
            <ManagerResults />
          </ProtectedRoute>
        }
      />

      {/* ✅ 새로 추가: 성과평가 세션 리스트 (Level 4 전용) */}
      <Route
        path="/performance-evaluation-list"
        element={
          <ProtectedRoute>
            <PerformanceEvaluationList />
          </ProtectedRoute>
        }
      />

      {/* ✅ 새로 추가: 성과평가 세션별 1차평가 페이지 (Level 4 전용) */}
      <Route
        path="/performance-evaluation-session/:sessionId"
        element={
          <ProtectedRoute>
            <PerformanceEvaluationSession />
          </ProtectedRoute>
        }
      />


      {/* ✅ 새로 추가: 실적평가 시스템 (프로젝트 기반) */}
      <Route
        path="/project-performance-evaluation"
        element={
          <ProtectedRoute>
            <ProjectPerformanceEvaluation />
          </ProtectedRoute>
        }
      />
      <Route
        path="/project-adjustment-evaluation"
        element={
          <ProtectedRoute>
            <ProjectAdjustmentEvaluation />
          </ProtectedRoute>
        }
      />

      {/* ✅ 새로 추가: 직원 실적평가 시스템 */}
      <Route
        path="/employee-adjustment-list"
        element={
          <ProtectedRoute>
            <EmployeeAdjustmentList />
          </ProtectedRoute>
        }
      />
      <Route
        path="/employee-adjustment/:userId"
        element={
          <ProtectedRoute>
            <AdjustmentEvaluation />
          </ProtectedRoute>
        }
      />

      {/* 관리자 전용 */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute adminOnly>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-control"
        element={
          <ProtectedRoute adminOnly>
            <AdminControl />
          </ProtectedRoute>
        }
      />
      <Route
        path="/statistics"
        element={
          <ProtectedRoute adminOnly>
            <Statistics />
          </ProtectedRoute>
        }
      />

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-gray-50">
          <AppRoutes />
        </div>
      </Router>
    </AuthProvider>
  );
};

export default App;
