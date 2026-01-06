// 공통 타입 정의

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  department: string;
  center: string;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  pl_id: string;
  start_date: string;
  end_date: string;
  progress: number;
  status: ProjectStatus;
  target_score: number;
  actual_score: number;
  admin_evaluation: number;
  // ✅ 새로 추가: 평가 상태 필드 (평가 과정에서의 상태)
  evaluation_status?: EvaluationStatus;
  // ✅ 새로 추가: 실적 파일 관련 필드
  performance_file_url?: string;
  performance_file_name?: string;
  performance_file_size?: number;
  performance_file_uploaded_at?: string;
  created_at: string;
  updated_at: string;

  // 조인된 데이터
  users?: {
    name: string;
    department: string;
    center: string;
  };
  project_members?: ProjectMember[];
}

export type ProjectStatus = 'pending' | 'approved' | 'rejected' | 'completed';

// ✅ 새로 추가: 평가 과정에서의 상태
export type EvaluationStatus = 'not_started' | 'in_evaluation' | 'passed_phase1' | 'failed_phase1' | 'passed_final' | 'failed_final';

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  role: 'pl' | 'member';
  contribution_weight: number;
  created_at: string;
  
  // 조인된 데이터
  users?: {
    name: string;
    department: string;
    center: string;
  };
}

export interface Evaluation {
  id: string;
  user_id: string;
  project_id: string;
  score: number;
  period: string;
  created_at: string;
  
  // 조인된 데이터
  users?: User;
  projects?: Project;
}

// ✅ 새로 추가: 평가 세션 관련 타입들
export interface EvaluationSession {
  id: string;
  name: string;
  year: number;
  is_open: boolean;
  is_finalized: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectScore {
  id: string;
  project_id: string;
  session_id: string;
  reviewer_id: string;
  score_total: number;
  comment: string | null;
  detail: any; // JSON 필드
  status: 'draft' | 'submitted' | 'confirmed';
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  
  // 조인된 데이터
  users?: User;
  projects?: Project;
  evaluation_sessions?: EvaluationSession;
}

export interface ProjectResult {
  id: string;
  project_id: string;
  session_id: string;
  avg_score: number;
  reviewer_count: number;
  final_grade: 'S' | 'A' | 'B' | null;
  created_at: string;
  updated_at: string;
  
  // 조인된 데이터
  projects?: Project;
  evaluation_sessions?: EvaluationSession;
}

export interface EvaluationConfig {
  id: number;
  s_min: number; // S등급 최소점수 (예: 95)
  a_min: number; // A등급 최소점수 (예: 85)
  min_reviewers: number; // 최소 평가자 수
  created_at: string;
  updated_at: string;
}
