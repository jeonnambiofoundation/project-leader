import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';
// ✅ 새로 추가: EvaluationManager import
import EvaluationManager from '../lib/EvaluationManager';
// ✅ 새로 추가: PerformanceEvaluationManager import
import PerformanceEvaluationManager from '../lib/PerformanceEvaluationManager';
// ⭐⭐⭐ [추가 2025-10-21] 평가보고서 관리 컴포넌트
import EvaluationReportManager from '../components/EvaluationReportManager';
// ⭐⭐⭐ [추가 2025-10-27] 예산 설정 관리 컴포넌트
import EvaluationBudgetManager from './EvaluationBudgetManager';
// ⭐⭐⭐ [추가 2025-12-22] 평가 결과 공개 관리 컴포넌트
import EvaluationPublicManager from './EvaluationPublicManager';
// ✅ 새로 추가: 이의신청 관리 컴포넌트
import AppealManager from '../components/AppealManager';
import {
  ArrowLeft,
  Settings,
  Clock,
  Calendar,
  Users,
  AlertCircle,
  Save,
  BarChart3,
  LogOut,
  User,
  Shield,
  Bell,
  Zap,
  CheckCircle,
  XCircle,
  RefreshCw,
  Eye,
  EyeOff,
  Plus,
  Star,
  Edit,
  Trash2,
  UserCheck,
  // ✅ 새로 추가: 블라인드 평가용 아이콘들
  Lock,
  Unlock,
  FileCheck,
  FileText, // ⭐⭐⭐ [추가 2025-10-21] 평가보고서 관리 탭용
  Award,
  // ✅ 새로 추가: 2단계 평가 관리용 아이콘들
  Target,
  Filter,
  TrendingUp,
  ArrowRight,
  Download,
  Crown,
  // ✅ 새로 추가: 기여율 조정용 아이콘
  Percent,
  // ⭐⭐⭐ [추가 2025-10-27] 예산 설정용 아이콘
  DollarSign,
  // ⭐⭐⭐ [추가 2025-10-28] 프로젝트 리더 승계용 아이콘
  UserCog,
  Search
} from 'lucide-react';

interface SystemSetting {
  id: number;
  setting_key: string;
  setting_value: string;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface SettingConfig {
  key: string;
  label: string;
  description: string;
  type: 'boolean' | 'datetime' | 'text' | 'textarea' | 'select'; // ✅ 새로 추가: textarea, select 타입
  category: 'project' | 'evaluation' | 'system';
}

// ✅ 새로 추가: 평가 관련 인터페이스들
interface EvaluationSession {
  id: string;
  name: string;
  year: number;
  session_type?: string;  // ⭐ 추가: 세션 타입 (performance, employee_performance, grade)
  phase?: number;  // ⭐ 추가: 평가 단계 (직원 실적평가용)
  is_open: boolean;
  is_finalized: boolean;
  created_at: string;
  updated_at: string;
}

interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  department: string;
  center: string;
  level?: number;
  created_at: string;
}

interface EvaluationConfig {
  id: number;
  s_min: number;
  a_min: number;
  min_reviewers: number;
  created_at: string;
  updated_at: string;
}

// ✅ 새로 추가: 평가 현황 관련 인터페이스
interface ProjectEvaluationStatus {
  id: string;
  title: string;
  status: string;
  pl_name: string;
  department: string;
  center: string;
  submitted_count: number;
  required_count: number;
  avg_score: number | null;
  final_grade: 'S' | 'A' | 'B' | null;
  is_evaluation_complete: boolean;
  is_results_public: boolean;
}

// ✅ 새로 추가: 실센터장 리더십 평가 지표 인터페이스
interface LeadershipMetric {
  manager_id: string;
  manager_name: string;
  center: string;
  department: string;
  employee_count: number;
  total_projects: number;

  // 신청 등급 (target_grade 기준)
  target_s_count: number;
  target_a_count: number;
  target_b_count: number;
  target_c_count: number;
  target_d_count: number;
  target_max_score: number;  // 신청 기준 만점 (100% 달성 가정)

  // 확정 등급 (final_grade 기준)
  final_s_count: number;
  final_s_avg_score: number;
  final_a_count: number;
  final_a_avg_score: number;
  final_b_count: number;
  final_b_avg_score: number;
  final_c_count: number;
  final_c_avg_score: number;
  final_d_count: number;
  final_d_avg_score: number;

  actual_score: number;      // 실제 달성점수
  achievement_rate: number;  // 달성률 (%)
  avg_per_employee: number;  // 직원당 평균
}

const AdminControl: React.FC = () => {
  const { user, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<SystemSetting[]>([]);
  const [activeTab, setActiveTab] = useState<'project' | 'evaluation' | 'system' | 'results' | 'leadership' | 'reports' | 'budget' | 'public'>('project'); // ⭐⭐⭐ [수정 2025-12-22] public 탭 추가
  const [formData, setFormData] = useState<Record<string, any>>({});
  // ✅ 새로 추가: 기여율 조정 설정 관련 상태
  const [savingContributionSetting, setSavingContributionSetting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // ✅ 새로 추가: 평가 관련 상태들
  const [sessions, setSessions] = useState<EvaluationSession[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [evaluationConfig, setEvaluationConfig] = useState<EvaluationConfig | null>(null);
  const [showSessionForm, setShowSessionForm] = useState(false);
  const [editingSession, setEditingSession] = useState<EvaluationSession | null>(null);
  const [sessionFormData, setSessionFormData] = useState({
    name: '',
    year: new Date().getFullYear(),
    is_open: true,
    is_finalized: false
  });

  // ✅ 새로 추가: 블라인드 평가 관리 상태들
  const [selectedSessionForManagement, setSelectedSessionForManagement] = useState<string>('');
  const [evaluationStatusList, setEvaluationStatusList] = useState<ProjectEvaluationStatus[]>([]);
  const [loadingEvaluationStatus, setLoadingEvaluationStatus] = useState(false);

  // ✅ 새로 추가: 2단계 평가 관리 상태들
  const [selectedPhaseOneSession, setSelectedPhaseOneSession] = useState<string>('');
  const [firstPhasePassScore, setFirstPhasePassScore] = useState<number>(70);
  const [processingPhaseTransition, setProcessingPhaseTransition] = useState(false);
  const [phaseTransitionResult, setPhaseTransitionResult] = useState<any>(null);

  // ✅ 새로 추가: 실적 평가 세션 관리 상태들
  const [performanceSessions, setPerformanceSessions] = useState<EvaluationSession[]>([]);
  const [showPerformanceSessionForm, setShowPerformanceSessionForm] = useState(false);
  const [performanceSessionFormData, setPerformanceSessionFormData] = useState({
    name: '',
    year: new Date().getFullYear(),
    session_type: 'performance' as 'performance' | 'employee_performance', // ⭐ 추가: 세션 타입
    phase: 1, // ⭐ 추가: 평가 단계 (직원 실적평가용)
    is_open: true,
    is_finalized: false
  });
  const [updatingLegacySessions, setUpdatingLegacySessions] = useState(false);
  // ✅ 새로 추가: 실적평가 기존 세션 복구 상태
  const [updatingLegacyPerformanceSessions, setUpdatingLegacyPerformanceSessions] = useState(false);

  // ✅ 새로 추가: 개인별 결과 관리 상태들
  const [individualResults, setIndividualResults] = useState<any[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);
  const [selectedResultsSession, setSelectedResultsSession] = useState<string>('');
  const [resultsFilter, setResultsFilter] = useState<'all' | 'employees' | 'managers'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // ✅ 새로 추가: 리더십 평가 관리 상태들
  const [level3Users, setLevel3Users] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [leadershipScores, setLeadershipScores] = useState<Record<string, any>>({});
  const [loadingLeadership, setLoadingLeadership] = useState(false);
  const [savingLeadership, setSavingLeadership] = useState(false);

  // ✅ 새로 추가: 실센터장 리더십 지표 상태들
  const [leadershipMetrics, setLeadershipMetrics] = useState<LeadershipMetric[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [loadingMetrics, setLoadingMetrics] = useState(false);

  // ⭐⭐⭐ [추가 2025-10-28] 프로젝트 리더 승계 상태들
  const [projectSearchQuery, setProjectSearchQuery] = useState('');
  const [searchedProjects, setSearchedProjects] = useState<any[]>([]);
  const [selectedProject, setSelectedProject] = useState<any>(null);
  const [allEmployees, setAllEmployees] = useState<any[]>([]);
  const [selectedNewLeader, setSelectedNewLeader] = useState<string>('');
  const [loadingSuccession, setLoadingSuccession] = useState(false);

  // ⭐⭐⭐ [추가 2025-12-01] 프로젝트 멤버 추가 상태들
  const [memberAddProjectSearch, setMemberAddProjectSearch] = useState('');
  const [memberAddSearchedProjects, setMemberAddSearchedProjects] = useState<any[]>([]);
  const [memberAddSelectedProject, setMemberAddSelectedProject] = useState<any>(null);
  const [memberAddSelectedUser, setMemberAddSelectedUser] = useState<string>('');
  const [memberAddContributionWeight, setMemberAddContributionWeight] = useState<number>(0.5);
  const [loadingMemberAdd, setLoadingMemberAdd] = useState(false);
  const [memberAddProjectMembers, setMemberAddProjectMembers] = useState<any[]>([]);

  // ⭐⭐⭐ [추가 2025-11-21] 평가 제외 설정 상태들
  const [exclusionEvaluatorSearch, setExclusionEvaluatorSearch] = useState('');
  const [exclusionTargetSearch, setExclusionTargetSearch] = useState('');
  const [searchedEvaluators, setSearchedEvaluators] = useState<any[]>([]);
  const [searchedTargets, setSearchedTargets] = useState<any[]>([]);
  const [selectedExclusionEvaluator, setSelectedExclusionEvaluator] = useState<any>(null);
  const [selectedExclusionTarget, setSelectedExclusionTarget] = useState<any>(null);
  const [exclusionReason, setExclusionReason] = useState('');
  const [evaluationExclusions, setEvaluationExclusions] = useState<any[]>([]);
  const [loadingExclusions, setLoadingExclusions] = useState(false);

  // ✅ 등급별 가중치 (기존 시스템과 동일)
  const gradeValues = {
    S: 1.0,
    A: 0.8,
    B: 0.65,
    C: 0.5,
    D: 0.3
  } as const;

  // ✅ 완전 수정: 입력한 시간 = DB 저장 시간으로 정확하게 보정
  const convertUTCToLocalDateTime = (utcString: string): string => {
    if (!utcString) return '';
    
    try {
      // UTC 시간을 그대로 로컬 datetime-local input에 맞는 형식으로 변환
      const date = new Date(utcString);
      const year = date.getUTCFullYear();
      const month = String(date.getUTCMonth() + 1).padStart(2, '0');
      const day = String(date.getUTCDate()).padStart(2, '0');
      const hours = String(date.getUTCHours()).padStart(2, '0');
      const minutes = String(date.getUTCMinutes()).padStart(2, '0');
      
      return `${year}-${month}-${day}T${hours}:${minutes}`;
    } catch (error) {
      console.error('Date conversion error:', error);
      return '';
    }
  };

  const convertLocalToUTC = (localDateTime: string): string => {
    if (!localDateTime) return '';
    
    try {
      // datetime-local 값을 UTC로 변환
      const date = new Date(localDateTime);
      return date.toISOString();
    } catch (error) {
      console.error('Date conversion error:', error);
      return '';
    }
  };

  const SETTING_CONFIGS: SettingConfig[] = [
    // 프로젝트 관련 설정
    {
      key: 'project_creation_enabled',
      label: '프로젝트 생성 허용',
      description: '사용자가 새로운 프로젝트를 생성할 수 있는지 설정합니다.',
      type: 'boolean',
      category: 'project'
    },
    {
      key: 'auto_approval_enabled',
      label: '자동 승인 활성화',
      description: '프로젝트 제출 시 관리자 승인 없이 자동으로 승인됩니다.',
      type: 'boolean',
      category: 'project'
    },
    // ✅ 프로젝트 등록 기간 설정
    {
      key: 'project_registration_start',
      label: '프로젝트 등록 시작일',
      description: '프로젝트 등록이 시작되는 날짜와 시간을 설정합니다.',
      type: 'datetime',
      category: 'project'
    },
    {
      key: 'project_registration_end',
      label: '프로젝트 등록 마감일',
      description: '프로젝트 등록이 마감되는 날짜와 시간을 설정합니다.',
      type: 'datetime',
      category: 'project'
    },
    {
      key: 'max_projects_per_user',
      label: '사용자당 최대 프로젝트 수',
      description: '한 사용자가 동시에 진행할 수 있는 프로젝트의 최대 개수입니다.',
      type: 'text',
      category: 'project'
    },

    // 평가 관련 설정
    {
      key: 'evaluation_enabled',
      label: '평가 시스템 활성화',
      description: '프로젝트 평가 시스템을 활성화합니다.',
      type: 'boolean',
      category: 'evaluation'
    },
    {
      key: 'evaluation_start_date',
      label: '평가 시작일',
      description: '프로젝트 평가를 시작할 날짜를 설정합니다.',
      type: 'datetime',
      category: 'evaluation'
    },
    {
      key: 'evaluation_end_date',
      label: '평가 마감일',
      description: '프로젝트 평가 마감일을 설정합니다.',
      type: 'datetime',
      category: 'evaluation'
    },
    {
      key: 'min_evaluation_score',
      label: '최소 평가 점수',
      description: '프로젝트 평가 시 부여할 수 있는 최소 점수입니다.',
      type: 'text',
      category: 'evaluation'
    },
    // ✅ 새로 추가: 실적 파일 업로드 설정
    {
      key: 'performance_upload_enabled',
      label: '실적 파일 업로드 허용',
      description: 'PL이 프로젝트 실적 파일(PDF)을 업로드할 수 있도록 허용합니다.',
      type: 'boolean',
      category: 'evaluation'
    },
    // ✅ 새로 추가: 이의신청 설정
    {
      key: 'appeals_enabled',
      label: '이의신청 활성화',
      description: '2차 조정평가 이후 직원 및 실센터장의 이의신청을 허용합니다.',
      type: 'boolean',
      category: 'evaluation'
    },
    {
      key: 'appeals_start_date',
      label: '이의신청 시작일',
      description: '이의신청을 받을 시작 날짜 및 시간',
      type: 'datetime',
      category: 'evaluation'
    },
    {
      key: 'appeals_end_date',
      label: '이의신청 종료일',
      description: '이의신청을 받을 종료 날짜 및 시간',
      type: 'datetime',
      category: 'evaluation'
    },

    // 시스템 관련 설정
    {
      key: 'maintenance_mode',
      label: '점검 모드',
      description: '시스템 점검 모드를 활성화하면 일반 사용자의 접근이 제한됩니다.',
      type: 'boolean',
      category: 'system'
    },
    {
      key: 'notification_enabled',
      label: '알림 기능',
      description: '이메일 및 시스템 알림 기능을 활성화합니다.',
      type: 'boolean',
      category: 'system'
    },
    // ✅ 새로 추가: 공지사항 관련 설정들
    {
      key: 'announcement_enabled',
      label: '공지사항 표시',
      description: '페이지 상단에 공지사항을 표시합니다.',
      type: 'boolean',
      category: 'system'
    },
    {
      key: 'announcement_title',
      label: '공지사항 제목',
      description: '페이지 상단에 표시될 공지사항 제목을 입력하세요.',
      type: 'text',
      category: 'system'
    },
    {
      key: 'announcement_content',
      label: '공지사항 내용',
      description: '페이지 상단에 표시될 공지사항 내용을 입력하세요.',
      type: 'textarea',
      category: 'system'
    },
    {
      key: 'announcement_type',
      label: '공지사항 유형',
      description: '공지사항의 중요도를 설정합니다. (info: 일반, warning: 주의, error: 긴급)',
      type: 'select',
      category: 'system'
    },
    {
      key: 'backup_schedule',
      label: '백업 주기',
      description: '데이터베이스 자동 백업 주기를 설정합니다 (시간 단위).',
      type: 'text',
      category: 'system'
    }
  ];

  const filteredConfigs = SETTING_CONFIGS.filter(config => config.category === activeTab);

  useEffect(() => {
    initializePage();
  }, []);

  useEffect(() => {
    if (activeTab === 'evaluation') {
      loadEvaluationData();
      loadAllEmployees(); // ⭐⭐⭐ [추가 2025-10-28] 프로젝트 리더 승계용 직원 목록 로드
      loadEvaluationExclusions(); // ⭐⭐⭐ [추가 2025-11-21] 평가 제외 설정 로드
    }
  }, [activeTab]);

  // ✅ 새로 추가: 개인별 결과 탭 초기화
  useEffect(() => {
    if (activeTab === 'results') {
      // 첫 번째 세션을 기본 선택 (등급 평가 세션 우선)
      const allSessions = [...sessions, ...performanceSessions];
      if (allSessions.length > 0 && !selectedResultsSession) {
        setSelectedResultsSession(allSessions[0].id);
      }
    }
  }, [activeTab, sessions, performanceSessions]);

  // ✅ 새로 추가: 개인별 결과 데이터 로드
  useEffect(() => {
    if (activeTab === 'results' && selectedResultsSession) {
      loadIndividualResults();
    }
  }, [activeTab, selectedResultsSession, resultsFilter, searchQuery]);

  // ✅ 새로 추가: 리더십 평가 탭 초기화
  useEffect(() => {
    if (activeTab === 'leadership') {
      loadLevel3Users();
    }
  }, [activeTab]);

  // ✅ 새로 추가: 2단계 평가 관리용 초기화
  useEffect(() => {
    if (activeTab === 'evaluation') {
      loadFirstPhasePassScore();
    }
  }, [activeTab]);

  // ✅ 새로 추가: 선택된 세션의 평가 현황 로드
  useEffect(() => {
    if (selectedSessionForManagement) {
      loadEvaluationStatus();
    }
  }, [selectedSessionForManagement]);

  const initializePage = async () => {
    setLoading(true);
    try {
      await fetchSettings();
    } catch (error) {
      console.error('Error initializing page:', error);
    } finally {
      setLoading(false);
    }
  };

  // ✅ 새로 추가: 평가 관련 데이터 로드
  const loadEvaluationData = async () => {
    try {
      await Promise.all([
        loadEvaluationSessions(),
        loadUsers(),
        loadEvaluationConfig(),
        loadPerformanceSessions() // ✅ 실적 평가 세션 로드 추가
      ]);
    } catch (error) {
      console.error('Error loading evaluation data:', error);
    }
  };

  // ✅ 새로 추가: 평가 세션 목록 로드 (등급평가용)
  const loadEvaluationSessions = async () => {
    try {
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .or('session_type.eq.grade,session_type.is.null') // 등급평가 세션 + session_type이 null인 기존 세션
        .order('year', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSessions(data || []);

      // 첫 번째 세션 자동 선택
      if (data && data.length > 0 && !selectedSessionForManagement) {
        setSelectedSessionForManagement(data[0].id);
      }
    } catch (error) {
      console.error('Error loading sessions:', error);
      setSessions([]);
    }
  };

  // ✅ 새로 추가: 실적 평가 세션 목록 로드
  const loadPerformanceSessions = async () => {
    try {
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('*')
        .in('session_type', ['performance', 'employee_performance']) // ⭐ 수정: 실센터장 성과평가 + 직원 실적평가
        .order('year', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPerformanceSessions(data || []);
    } catch (error) {
      console.error('Error loading performance sessions:', error);
      setPerformanceSessions([]);
    }
  };

  // ✅ 새로 추가: 기존 세션들의 session_type 업데이트 (한 번만 실행하면 됨)
  const updateLegacySessions = async () => {
    if (updatingLegacySessions) return;
    
    setUpdatingLegacySessions(true);
    try {
      console.log('기존 세션들의 session_type 업데이트 시작...');
      
      // 먼저 현재 세션들 확인
      const { data: allSessions, error: checkError } = await supabase
        .from('evaluation_sessions')
        .select('id, name, session_type');
      
      console.log('현재 모든 세션들:', allSessions);
      
      if (checkError) {
        console.error('Error checking sessions:', checkError);
        alert('세션 확인 중 오류가 발생했습니다: ' + checkError.message);
        return;
      }

      // session_type이 null인 기존 세션들을 'grade'로 설정
      const { data: updatedSessions, error } = await supabase
        .from('evaluation_sessions')
        .update({ session_type: 'grade' })
        .is('session_type', null)
        .select();

      if (error) {
        console.error('Error updating legacy sessions:', error);
        alert('세션 업데이트 중 오류가 발생했습니다: ' + error.message);
        return;
      }

      console.log('업데이트된 세션들:', updatedSessions);
      console.log('기존 세션들이 등급평가 세션으로 업데이트되었습니다.');
      
      // 데이터 새로고침
      await loadEvaluationSessions();
      
      alert(`${updatedSessions?.length || 0}개의 기존 세션이 등급평가 세션으로 복구되었습니다.`);
      
    } catch (error) {
      console.error('Error in updateLegacySessions:', error);
      alert('복구 중 오류가 발생했습니다: ' + (error as Error).message);
    } finally {
      setUpdatingLegacySessions(false);
    }
  };

  // ✅ 새로 추가: 실적평가 기존 세션 복구
  const updateLegacyPerformanceSessions = async () => {
    if (updatingLegacyPerformanceSessions) return;
    
    setUpdatingLegacyPerformanceSessions(true);
    try {
      console.log('기존 세션들을 실적평가 세션으로 복구 시작...');
      
      // 먼저 현재 세션들 확인
      const { data: allSessions, error: checkError } = await supabase
        .from('evaluation_sessions')
        .select('id, name, session_type');
      
      console.log('현재 모든 세션들:', allSessions);
      
      if (checkError) {
        console.error('Error checking sessions:', checkError);
        alert('세션 확인 중 오류가 발생했습니다: ' + checkError.message);
        return;
      }

      // session_type이 null인 기존 세션들을 'performance'로 설정
      const { data: updatedSessions, error } = await supabase
        .from('evaluation_sessions')
        .update({ session_type: 'performance' })
        .is('session_type', null)
        .select();

      if (error) {
        console.error('Error updating legacy performance sessions:', error);
        alert('실적평가 세션 업데이트 중 오류가 발생했습니다: ' + error.message);
        return;
      }

      console.log('실적평가로 업데이트된 세션들:', updatedSessions);
      
      // 데이터 새로고침
      await loadPerformanceSessions();
      
      alert(`${updatedSessions?.length || 0}개의 기존 세션이 실적평가 세션으로 복구되었습니다.`);
      
    } catch (error) {
      console.error('Error in updateLegacyPerformanceSessions:', error);
      alert('실적평가 세션 복구 중 오류가 발생했습니다: ' + (error as Error).message);
    } finally {
      setUpdatingLegacyPerformanceSessions(false);
    }
  };

  // ✅ 새로 추가: Level 3 사용자 목록 로드
  const loadLevel3Users = async () => {
    setLoadingLeadership(true);
    try {
      const { data: users, error } = await supabase
        .from('users')
        .select('id, name, email, department, center')
        .eq('level', 3)
        .order('name');

      if (error) throw error;

      setLevel3Users(users || []);
      
      // 기존 리더십 평가 데이터 로드
      await loadLeadershipEvaluations(users || []);
      
    } catch (error) {
      console.error('Error loading Level 3 users:', error);
      alert('실장센터장 목록을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoadingLeadership(false);
    }
  };

  // ✅ 새로 추가: 리더십 평가 데이터 로드
  const loadLeadershipEvaluations = async (users: any[]) => {
    try {
      const { data: evaluations, error } = await supabase
        .from('leadership_evaluations')
        .select('*')
        .in('user_id', users.map(u => u.id));

      if (error) throw error;

      const scoresMap: Record<string, any> = {};
      evaluations?.forEach(evaluation => {
        scoresMap[evaluation.user_id] = {
          workload_management: evaluation.workload_management,
          overtime_management: evaluation.overtime_management,
          safety_management: evaluation.safety_management,
          integrity_management: evaluation.integrity_management,
          ai_education: evaluation.ai_education
        };
      });

      setLeadershipScores(scoresMap);
    } catch (error) {
      console.error('Error loading leadership evaluations:', error);
    }
  };

  // ✅ 새로 추가: 리더십 평가 점수 저장
  const saveLeadershipEvaluation = async (userId: string, scores: any) => {
    setSavingLeadership(true);
    try {
      const { error } = await supabase
        .from('leadership_evaluations')
        .upsert({
          user_id: userId,
          evaluator_id: user?.id,
          workload_management: scores.workload_management,
          overtime_management: scores.overtime_management,
          safety_management: scores.safety_management,
          integrity_management: scores.integrity_management,
          ai_education: scores.ai_education,
          updated_at: new Date().toISOString()
        });

      if (error) throw error;

      // 로컬 상태 업데이트
      setLeadershipScores(prev => ({
        ...prev,
        [userId]: scores
      }));

      alert('리더십 평가가 저장되었습니다.');
    } catch (error) {
      console.error('Error saving leadership evaluation:', error);
      alert('리더십 평가 저장 중 오류가 발생했습니다.');
    } finally {
      setSavingLeadership(false);
    }
  };

  // ✅ 새로 추가: 실센터장 리더십 지표 계산
  const calculateLeadershipMetrics = async (year: number) => {
    setLoadingMetrics(true);
    try {
      // 1. Level 3 실센터장 조회
      const { data: managers, error: managersError } = await supabase
        .from('users')
        .select('id, name, department, center')
        .eq('level', 3)
        .order('center')
        .order('department')
        .order('name');

      if (managersError) throw managersError;

      const metrics: LeadershipMetric[] = [];

      for (const manager of managers || []) {
        // 2. 같은 department의 Level 1 직원 조회
        const { data: employees, error: employeesError } = await supabase
          .from('users')
          .select('id')
          .eq('department', manager.department)
          .eq('level', 1);

        if (employeesError) throw employeesError;

        if (!employees || employees.length === 0) {
          // 직원이 없는 경우 0점 처리
          metrics.push({
            manager_id: manager.id,
            manager_name: manager.name,
            center: manager.center,
            department: manager.department,
            employee_count: 0,
            total_projects: 0,
            target_s_count: 0,
            target_a_count: 0,
            target_b_count: 0,
            target_c_count: 0,
            target_d_count: 0,
            target_max_score: 0,
            final_s_count: 0,
            final_s_avg_score: 0,
            final_a_count: 0,
            final_a_avg_score: 0,
            final_b_count: 0,
            final_b_avg_score: 0,
            final_c_count: 0,
            final_c_avg_score: 0,
            final_d_count: 0,
            final_d_avg_score: 0,
            actual_score: 0,
            achievement_rate: 0,
            avg_per_employee: 0
          });
          continue;
        }

        // 3. 직원별 프로젝트 조회 (approved, completed만, 연도 필터)
        const { data: projectMembers, error: projectsError } = await supabase
          .from('project_members')
          .select(`
            projects!inner (
              id, target_grade, progress, created_at, status,
              project_results (
                final_grade,
                avg_score
              ),
              project_evaluations (
                score
              )
            )
          `)
          .in('user_id', employees.map(e => e.id))
          .in('projects.status', ['approved', 'completed'])
          .gte('projects.created_at', `${year}-01-01`)
          .lt('projects.created_at', `${year + 1}-01-01`);

        if (projectsError) throw projectsError;

        // 4. 등급별 집계 및 점수 계산
        let targetMaxScore = 0;  // 신청 기준 만점
        let actualScore = 0;     // 실제 달성점수

        // 신청 등급 통계 (target_grade 기준)
        const targetStats: Record<string, number> = {
          S: 0, A: 0, B: 0, C: 0, D: 0
        };

        // 확정 등급 통계 (final_grade 기준)
        const finalStats: Record<string, { count: number; scoreSum: number }> = {
          S: { count: 0, scoreSum: 0 },
          A: { count: 0, scoreSum: 0 },
          B: { count: 0, scoreSum: 0 },
          C: { count: 0, scoreSum: 0 },
          D: { count: 0, scoreSum: 0 }
        };

        // ✅ 프로젝트 중복 제거 (한 프로젝트에 여러 멤버가 있을 수 있음)
        const uniqueProjects = new Map<string, any>();
        for (const pm of projectMembers || []) {
          const project = pm.projects;
          if (!uniqueProjects.has(project.id)) {
            uniqueProjects.set(project.id, project);
          }
        }

        // 중복 제거된 프로젝트만 집계
        for (const project of uniqueProjects.values()) {
          // ✅ 신청 등급 집계 (target_grade)
          const targetGrade = (project.target_grade || 'D').toUpperCase();
          if (targetGrade in targetStats) {
            targetStats[targetGrade]++;
            // 신청 기준 만점: 등급 가중치 × 1.0 (100% 달성 가정)
            const targetWeight = gradeValues[targetGrade as keyof typeof gradeValues] || 0;
            targetMaxScore += targetWeight;
          }

          // ✅ 확정된 등급 사용 (등급심사 결과)
          const finalGrade = project.project_results?.[0]?.final_grade || project.target_grade || 'D';
          const grade = finalGrade.toUpperCase();

          // ✅ 실적평가 점수 사용 (project_evaluations.score만 사용)
          const performanceScore = project.project_evaluations?.[0]?.score || 0;

          // 확정 등급별 카운트 및 점수 합계
          if (grade in finalStats) {
            finalStats[grade].count++;
            finalStats[grade].scoreSum += performanceScore;
          }

          // ✅ 실제 달성 점수 계산: 등급 가중치 × (실적평가점수 / 100)
          const gradeWeight = gradeValues[grade as keyof typeof gradeValues] || 0;
          const achievementScore = gradeWeight * (performanceScore / 100);
          actualScore += achievementScore;
        }

        // 달성률 계산
        const achievementRate = targetMaxScore > 0
          ? (actualScore / targetMaxScore) * 100
          : 0;

        // 5. 지표 생성
        metrics.push({
          manager_id: manager.id,
          manager_name: manager.name,
          center: manager.center,
          department: manager.department,
          employee_count: employees.length,
          total_projects: (projectMembers || []).length,

          // 신청 등급 (target_grade)
          target_s_count: targetStats.S,
          target_a_count: targetStats.A,
          target_b_count: targetStats.B,
          target_c_count: targetStats.C,
          target_d_count: targetStats.D,
          target_max_score: Number(targetMaxScore.toFixed(2)),

          // 확정 등급 (final_grade)
          final_s_count: finalStats.S.count,
          final_s_avg_score: finalStats.S.count > 0 ? finalStats.S.scoreSum / finalStats.S.count : 0,
          final_a_count: finalStats.A.count,
          final_a_avg_score: finalStats.A.count > 0 ? finalStats.A.scoreSum / finalStats.A.count : 0,
          final_b_count: finalStats.B.count,
          final_b_avg_score: finalStats.B.count > 0 ? finalStats.B.scoreSum / finalStats.B.count : 0,
          final_c_count: finalStats.C.count,
          final_c_avg_score: finalStats.C.count > 0 ? finalStats.C.scoreSum / finalStats.C.count : 0,
          final_d_count: finalStats.D.count,
          final_d_avg_score: finalStats.D.count > 0 ? finalStats.D.scoreSum / finalStats.D.count : 0,

          actual_score: Number(actualScore.toFixed(2)),
          achievement_rate: Number(achievementRate.toFixed(1)),
          avg_per_employee: employees.length > 0 ? Number((actualScore / employees.length).toFixed(2)) : 0
        });
      }

      // 달성률 내림차순 정렬 (1순위: 달성률, 2순위: 실제 달성점수)
      setLeadershipMetrics(metrics.sort((a, b) => {
        if (b.achievement_rate !== a.achievement_rate) {
          return b.achievement_rate - a.achievement_rate;
        }
        return b.actual_score - a.actual_score;
      }));
    } catch (error) {
      console.error('Error calculating leadership metrics:', error);
      alert('리더십 지표 계산 중 오류가 발생했습니다.');
    } finally {
      setLoadingMetrics(false);
    }
  };

  // ✅ 새로 추가: 실센터장 리더십 지표 엑셀 다운로드
  const downloadLeadershipExcel = async () => {
    if (leadershipMetrics.length === 0) {
      alert('다운로드할 데이터가 없습니다.');
      return;
    }

    try {
      const XLSX = await import('xlsx');

      const excelData = leadershipMetrics.map(m => ({
        '실센터장명': m.manager_name,
        '본부': m.center,
        '실/센터': m.department,
        '소속 직원 수': m.employee_count,
        '총 프로젝트 수': m.total_projects,

        // 신청 등급
        '신청_S급': m.target_s_count,
        '신청_A급': m.target_a_count,
        '신청_B급': m.target_b_count,
        '신청_C급': m.target_c_count,
        '신청_D급': m.target_d_count,
        '신청 기준 만점': m.target_max_score.toFixed(2),

        // 확정 등급
        '확정_S급 개수': m.final_s_count,
        '확정_S급 평균점수': m.final_s_avg_score.toFixed(1),
        '확정_A급 개수': m.final_a_count,
        '확정_A급 평균점수': m.final_a_avg_score.toFixed(1),
        '확정_B급 개수': m.final_b_count,
        '확정_B급 평균점수': m.final_b_avg_score.toFixed(1),
        '확정_C급 개수': m.final_c_count,
        '확정_C급 평균점수': m.final_c_avg_score.toFixed(1),
        '확정_D급 개수': m.final_d_count,
        '확정_D급 평균점수': m.final_d_avg_score.toFixed(1),

        // 달성 결과
        '실제 달성점수': m.actual_score.toFixed(2),
        '달성률(%)': m.achievement_rate.toFixed(1),
        '직원당 평균점수': m.avg_per_employee.toFixed(2)
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(excelData);

      // 열 너비 설정
      ws['!cols'] = [
        { wch: 12 }, { wch: 15 }, { wch: 15 }, { wch: 12 },
        { wch: 15 }, { wch: 10 }, { wch: 18 }, { wch: 10 },
        { wch: 18 }, { wch: 10 }, { wch: 18 }, { wch: 10 },
        { wch: 10 }, { wch: 15 }, { wch: 18 }
      ];

      XLSX.utils.book_append_sheet(wb, ws, '실센터장 리더십 평가');

      const today = new Date().toISOString().split('T')[0];
      const fileName = `실센터장_리더십_평가_${selectedYear}년_${today}.xlsx`;
      XLSX.writeFile(wb, fileName);
    } catch (error) {
      console.error('Error downloading Excel:', error);
      alert('Excel 다운로드 중 오류가 발생했습니다.');
    }
  };

  // ✅ 새로 추가: 기여율 조정 활성화/비활성화 토글
  const toggleContributionAdjustment = async () => {
    try {
      setSavingContributionSetting(true);

      const currentValue = settings.find(s => s.setting_key === 'contribution_adjustment_enabled')?.setting_value || 'false';
      const newValue = currentValue === 'true' ? 'false' : 'true';

      console.log('기여율 조정 설정 변경:', currentValue, '→', newValue);

      const { error } = await supabase
        .from('system_settings')
        .upsert({
          setting_key: 'contribution_adjustment_enabled',
          setting_value: newValue,
          description: 'PL이 프로젝트 구성원의 기여율을 조정할 수 있도록 허용',
          is_active: true
        }, {
          onConflict: 'setting_key'
        });

      if (error) throw error;

      // 설정 목록 새로고침
      await fetchSettings();

      alert(`기여율 조정이 ${newValue === 'true' ? '활성화' : '비활성화'}되었습니다.`);
    } catch (error) {
      console.error('Error toggling contribution adjustment:', error);
      alert('기여율 조정 설정 변경 중 오류가 발생했습니다.');
    } finally {
      setSavingContributionSetting(false);
    }
  };

  // ✅ 새로 추가: 실적 파일 업로드 허용/비허용 토글
  const togglePerformanceUpload = async () => {
    try {
      const currentValue = settings.find(s => s.setting_key === 'performance_upload_enabled')?.setting_value || 'false';
      const newValue = currentValue === 'true' ? 'false' : 'true';

      console.log('실적 파일 업로드 설정 변경:', currentValue, '→', newValue);

      const { error } = await supabase
        .from('system_settings')
        .upsert({
          setting_key: 'performance_upload_enabled',
          setting_value: newValue,
          description: 'PL의 프로젝트 실적 파일 업로드 허용 여부',
          is_active: true
        }, {
          onConflict: 'setting_key'
        });

      if (error) throw error;

      // 설정 목록 새로고침
      await fetchSettings();

      alert(`실적 파일 업로드가 ${newValue === 'true' ? '활성화' : '비활성화'}되었습니다.`);
    } catch (error) {
      console.error('Error toggling performance upload:', error);
      alert('실적 파일 업로드 설정 변경 중 오류가 발생했습니다.');
    }
  };

  // ⭐⭐⭐ [추가 2025-10-28] 프로젝트 리더 승계 관련 함수들

  // 전체 직원 목록 로드
  const loadAllEmployees = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, email, name, department, center')
        .order('name', { ascending: true });

      if (error) throw error;
      setAllEmployees(data || []);
    } catch (error) {
      console.error('Error loading employees:', error);
      setAllEmployees([]);
    }
  };

  // 프로젝트 검색 (프로젝트명 또는 현재 PL 이름으로)
  const searchProjects = async () => {
    if (!projectSearchQuery.trim()) {
      alert('검색어를 입력해주세요.');
      return;
    }

    try {
      setLoadingSuccession(true);

      const searchTerm = projectSearchQuery.trim();

      // 1. 프로젝트명으로 검색
      const { data: projectsByTitle, error: titleError } = await supabase
        .from('projects')
        .select(`
          id,
          title,
          status,
          created_at,
          project_members!inner(
            user_id,
            role,
            users(id, name, email)
          )
        `)
        .eq('project_members.role', 'pl')
        .ilike('title', `%${searchTerm}%`)
        .order('created_at', { ascending: false })
        .limit(20);

      if (titleError) throw titleError;

      // 2. PL 이름으로 검색 (users 테이블에서 먼저 찾기)
      const { data: usersByName, error: userError } = await supabase
        .from('users')
        .select('id')
        .ilike('name', `%${searchTerm}%`);

      if (userError) throw userError;

      const userIds = (usersByName || []).map(u => u.id);

      let projectsByPL: any[] = [];
      if (userIds.length > 0) {
        const { data, error: plError } = await supabase
          .from('projects')
          .select(`
            id,
            title,
            status,
            created_at,
            project_members!inner(
              user_id,
              role,
              users(id, name, email)
            )
          `)
          .eq('project_members.role', 'pl')
          .in('project_members.user_id', userIds)
          .order('created_at', { ascending: false })
          .limit(20);

        if (plError) throw plError;
        projectsByPL = data || [];
      }

      // 3. 두 결과 합치기 (중복 제거)
      const allProjects = [...(projectsByTitle || []), ...projectsByPL];
      const uniqueProjectsMap = new Map();

      for (const project of allProjects) {
        if (!uniqueProjectsMap.has(project.id)) {
          uniqueProjectsMap.set(project.id, {
            ...project,
            current_pl: project.project_members?.[0]?.users || null
          });
        }
      }

      const projectsWithPL = Array.from(uniqueProjectsMap.values());

      setSearchedProjects(projectsWithPL);

      if (projectsWithPL.length === 0) {
        alert('검색 결과가 없습니다.');
      }
    } catch (error) {
      console.error('Error searching projects:', error);
      alert('프로젝트 검색 중 오류가 발생했습니다.');
      setSearchedProjects([]);
    } finally {
      setLoadingSuccession(false);
    }
  };

  // 프로젝트 선택
  const selectProjectForSuccession = (project: any) => {
    setSelectedProject(project);
    setSelectedNewLeader('');
  };

  // 리더 승계 실행
  const executeLeaderSuccession = async () => {
    if (!selectedProject || !selectedNewLeader) {
      alert('프로젝트와 새 리더를 선택해주세요.');
      return;
    }

    const currentPL = selectedProject.current_pl;
    const newPL = allEmployees.find(emp => emp.id === selectedNewLeader);

    if (!newPL) {
      alert('새 리더 정보를 찾을 수 없습니다.');
      return;
    }

    if (currentPL.id === newPL.id) {
      alert('현재 리더와 동일한 사람입니다. 다른 사람을 선택해주세요.');
      return;
    }

    // 확인 다이얼로그
    const confirmed = window.confirm(
      `프로젝트 리더를 변경하시겠습니까?\n\n` +
      `프로젝트: ${selectedProject.title}\n` +
      `현재 리더: ${currentPL.name} (${currentPL.email})\n` +
      `→ 새 리더: ${newPL.name} (${newPL.email})`
    );

    if (!confirmed) return;

    try {
      setLoadingSuccession(true);

      // 1. 기존 PL의 role을 'member'로 변경
      const { error: updateOldPLError } = await supabase
        .from('project_members')
        .update({ role: 'member' })
        .eq('project_id', selectedProject.id)
        .eq('user_id', currentPL.id)
        .eq('role', 'pl');

      if (updateOldPLError) throw updateOldPLError;

      // 2. 새 리더가 이미 프로젝트 멤버인지 확인
      const { data: existingMember, error: checkError } = await supabase
        .from('project_members')
        .select('*')
        .eq('project_id', selectedProject.id)
        .eq('user_id', newPL.id)
        .maybeSingle();

      if (checkError) throw checkError;

      if (existingMember) {
        // Case 1: 이미 멤버 → role을 'pl'로 변경
        const { error: updateNewPLError } = await supabase
          .from('project_members')
          .update({ role: 'pl' })
          .eq('project_id', selectedProject.id)
          .eq('user_id', newPL.id);

        if (updateNewPLError) throw updateNewPLError;
      } else {
        // Case 2: 멤버가 아님 → 신규 추가
        const { error: insertNewPLError } = await supabase
          .from('project_members')
          .insert({
            project_id: selectedProject.id,
            user_id: newPL.id,
            role: 'pl',
            contribution_weight: 1.0
          });

        if (insertNewPLError) throw insertNewPLError;
      }

      // 3. projects 테이블의 pl_id도 새 리더로 업데이트
      const { error: updateProjectPLError } = await supabase
        .from('projects')
        .update({ pl_id: newPL.id })
        .eq('id', selectedProject.id);

      if (updateProjectPLError) throw updateProjectPLError;

      alert(
        `프로젝트 리더가 성공적으로 변경되었습니다!\n\n` +
        `${currentPL.name} → ${newPL.name}`
      );

      // 상태 초기화
      setSelectedProject(null);
      setSelectedNewLeader('');
      setSearchedProjects([]);
      setProjectSearchQuery('');

    } catch (error) {
      console.error('Error executing leader succession:', error);
      alert('리더 승계 중 오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      setLoadingSuccession(false);
    }
  };

  // ⭐⭐⭐ [추가 2025-12-01] 프로젝트 멤버 추가 관련 함수들

  // 프로젝트 검색 (멤버 추가용)
  const searchProjectsForMemberAdd = async () => {
    const searchTerm = memberAddProjectSearch.trim();
    if (!searchTerm) {
      alert('검색어를 입력해주세요.');
      return;
    }

    setLoadingMemberAdd(true);
    try {
      // 1. 프로젝트명으로 검색
      const { data: projectsByTitle, error: titleError } = await supabase
        .from('projects')
        .select(`
          id,
          title,
          description,
          status,
          pl_id,
          project_members!inner(user_id, role, users(id, name, email))
        `)
        .ilike('title', `%${searchTerm}%`)
        .eq('project_members.role', 'pl');

      if (titleError) throw titleError;

      // 2. PL 이름으로 검색
      const { data: usersByName, error: userError } = await supabase
        .from('users')
        .select('id, name, email')
        .ilike('name', `%${searchTerm}%`);

      if (userError) throw userError;

      let projectsByPLName: any[] = [];
      if (usersByName && usersByName.length > 0) {
        const userIds = usersByName.map((u: any) => u.id);
        const { data, error } = await supabase
          .from('projects')
          .select(`
            id,
            title,
            description,
            status,
            pl_id,
            project_members!inner(user_id, role, users(id, name, email))
          `)
          .eq('project_members.role', 'pl')
          .in('project_members.user_id', userIds);

        if (error) throw error;
        projectsByPLName = data || [];
      }

      // 3. 결과 합치기 및 중복 제거
      const allProjects = [...(projectsByTitle || []), ...projectsByPLName];
      const uniqueProjectsMap = new Map();

      for (const project of allProjects) {
        if (!uniqueProjectsMap.has(project.id)) {
          const plMember = project.project_members.find((m: any) => m.role === 'pl');
          uniqueProjectsMap.set(project.id, {
            id: project.id,
            title: project.title,
            description: project.description,
            status: project.status,
            pl_id: project.pl_id,
            current_pl: plMember?.users || null
          });
        }
      }

      const uniqueProjects = Array.from(uniqueProjectsMap.values());
      setMemberAddSearchedProjects(uniqueProjects);

      if (uniqueProjects.length === 0) {
        alert('검색 결과가 없습니다.');
      }
    } catch (error) {
      console.error('Error searching projects:', error);
      alert('프로젝트 검색 중 오류가 발생했습니다.');
    } finally {
      setLoadingMemberAdd(false);
    }
  };

  // 프로젝트 선택 시 멤버 목록 로드
  const selectProjectForMemberAdd = async (project: any) => {
    setMemberAddSelectedProject(project);
    setMemberAddSelectedUser('');
    setMemberAddContributionWeight(0.5);

    try {
      const { data, error } = await supabase
        .from('project_members')
        .select(`
          id,
          user_id,
          role,
          contribution_weight,
          users(id, name, email, department, center)
        `)
        .eq('project_id', project.id);

      if (error) throw error;
      setMemberAddProjectMembers(data || []);
    } catch (error) {
      console.error('Error loading project members:', error);
      alert('프로젝트 멤버 로드 중 오류가 발생했습니다.');
    }
  };

  // 멤버 추가 실행
  const executeMemberAdd = async () => {
    if (!memberAddSelectedProject || !memberAddSelectedUser) {
      alert('프로젝트와 추가할 구성원을 선택해주세요.');
      return;
    }

    if (memberAddContributionWeight <= 0 || memberAddContributionWeight > 1) {
      alert('기여도는 0보다 크고 1 이하여야 합니다.');
      return;
    }

    // 이미 멤버인지 확인
    const existingMember = memberAddProjectMembers.find((m: any) => m.user_id === memberAddSelectedUser);
    if (existingMember) {
      alert('이미 프로젝트 구성원입니다.');
      return;
    }

    const selectedUser = allEmployees.find((u: any) => u.id === memberAddSelectedUser);
    if (!selectedUser) {
      alert('선택된 사용자를 찾을 수 없습니다.');
      return;
    }

    const confirmed = window.confirm(
      `프로젝트에 구성원을 추가하시겠습니까?\n\n` +
      `프로젝트: ${memberAddSelectedProject.title}\n` +
      `추가할 구성원: ${selectedUser.name} (${selectedUser.email})\n` +
      `기여도: ${memberAddContributionWeight}`
    );

    if (!confirmed) return;

    try {
      setLoadingMemberAdd(true);

      const { error } = await supabase
        .from('project_members')
        .insert({
          project_id: memberAddSelectedProject.id,
          user_id: memberAddSelectedUser,
          role: 'member',
          contribution_weight: memberAddContributionWeight,
          personal_weight: 0
        });

      if (error) throw error;

      alert(
        `구성원이 성공적으로 추가되었습니다!\n\n` +
        `프로젝트: ${memberAddSelectedProject.title}\n` +
        `구성원: ${selectedUser.name}`
      );

      // 멤버 목록 다시 로드
      await selectProjectForMemberAdd(memberAddSelectedProject);

      // 입력 필드 초기화
      setMemberAddSelectedUser('');
      setMemberAddContributionWeight(0.5);

    } catch (error) {
      console.error('Error adding project member:', error);
      alert('구성원 추가 중 오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      setLoadingMemberAdd(false);
    }
  };

  // 멤버 제거
  const removeMemberFromProject = async (memberId: string, memberName: string) => {
    const member = memberAddProjectMembers.find((m: any) => m.id === memberId);
    if (member?.role === 'pl') {
      alert('PL은 제거할 수 없습니다. 리더 승계 기능을 사용해주세요.');
      return;
    }

    const confirmed = window.confirm(
      `정말로 이 구성원을 제거하시겠습니까?\n\n` +
      `프로젝트: ${memberAddSelectedProject?.title}\n` +
      `구성원: ${memberName}`
    );

    if (!confirmed) return;

    try {
      setLoadingMemberAdd(true);

      const { error } = await supabase
        .from('project_members')
        .delete()
        .eq('id', memberId);

      if (error) throw error;

      alert('구성원이 성공적으로 제거되었습니다.');

      // 멤버 목록 다시 로드
      if (memberAddSelectedProject) {
        await selectProjectForMemberAdd(memberAddSelectedProject);
      }

    } catch (error) {
      console.error('Error removing member:', error);
      alert('구성원 제거 중 오류가 발생했습니다.');
    } finally {
      setLoadingMemberAdd(false);
    }
  };

  // ⭐⭐⭐ [추가 2025-11-21] 평가 제외 설정 관련 함수들

  // 평가 제외 목록 로드
  const loadEvaluationExclusions = async () => {
    try {
      const { data: settingData, error } = await supabase
        .from('system_settings')
        .select('setting_value')
        .eq('setting_key', 'evaluation_exclusions')
        .maybeSingle();

      if (error) throw error;

      if (settingData?.setting_value) {
        try {
          const exclusions = JSON.parse(settingData.setting_value);
          setEvaluationExclusions(exclusions || []);
        } catch (parseError) {
          console.error('Error parsing exclusions:', parseError);
          setEvaluationExclusions([]);
        }
      } else {
        setEvaluationExclusions([]);
      }
    } catch (error) {
      console.error('Error loading evaluation exclusions:', error);
      setEvaluationExclusions([]);
    }
  };

  // 평가자 검색
  const searchEvaluators = async () => {
    if (!exclusionEvaluatorSearch.trim()) {
      alert('평가자 검색어를 입력해주세요.');
      return;
    }

    try {
      setLoadingExclusions(true);
      const searchTerm = exclusionEvaluatorSearch.trim();

      const { data, error } = await supabase
        .from('users')
        .select('id, email, name, department, center, level')
        .or(`name.ilike.%${searchTerm}%,email.ilike.%${searchTerm}%`)
        .order('name', { ascending: true })
        .limit(10);

      if (error) throw error;

      setSearchedEvaluators(data || []);
      if (!data || data.length === 0) {
        alert('검색 결과가 없습니다.');
      }
    } catch (error) {
      console.error('Error searching evaluators:', error);
      alert('평가자 검색 중 오류가 발생했습니다.');
      setSearchedEvaluators([]);
    } finally {
      setLoadingExclusions(false);
    }
  };

  // 피평가자 검색
  const searchTargets = async () => {
    if (!exclusionTargetSearch.trim()) {
      alert('피평가자 검색어를 입력해주세요.');
      return;
    }

    try {
      setLoadingExclusions(true);
      const searchTerm = exclusionTargetSearch.trim();

      const { data, error } = await supabase
        .from('users')
        .select('id, email, name, department, center, level')
        .or(`name.ilike.%${searchTerm}%,email.ilike.%${searchTerm}%`)
        .order('name', { ascending: true })
        .limit(10);

      if (error) throw error;

      setSearchedTargets(data || []);
      if (!data || data.length === 0) {
        alert('검색 결과가 없습니다.');
      }
    } catch (error) {
      console.error('Error searching targets:', error);
      alert('피평가자 검색 중 오류가 발생했습니다.');
      setSearchedTargets([]);
    } finally {
      setLoadingExclusions(false);
    }
  };

  // 평가 제외 등록
  const addEvaluationExclusion = async () => {
    if (!selectedExclusionEvaluator || !selectedExclusionTarget) {
      alert('평가자와 피평가자를 모두 선택해주세요.');
      return;
    }

    if (selectedExclusionEvaluator.id === selectedExclusionTarget.id) {
      alert('평가자와 피평가자가 동일합니다. 다른 사람을 선택해주세요.');
      return;
    }

    // 중복 확인
    const isDuplicate = evaluationExclusions.some(
      ex => ex.evaluator_id === selectedExclusionEvaluator.id && ex.target_id === selectedExclusionTarget.id
    );

    if (isDuplicate) {
      alert('이미 등록된 제외 설정입니다.');
      return;
    }

    const confirmed = window.confirm(
      `평가 제외를 등록하시겠습니까?\n\n` +
      `평가자: ${selectedExclusionEvaluator.name} (${selectedExclusionEvaluator.email})\n` +
      `→ 피평가자: ${selectedExclusionTarget.name} (${selectedExclusionTarget.email})\n` +
      `사유: ${exclusionReason || '(미입력)'}\n\n` +
      `등록 시, 위 평가자는 해당 피평가자를 평가할 수 없게 됩니다.`
    );

    if (!confirmed) return;

    try {
      setLoadingExclusions(true);

      const newExclusion = {
        evaluator_id: selectedExclusionEvaluator.id,
        evaluator_email: selectedExclusionEvaluator.email,
        evaluator_name: selectedExclusionEvaluator.name,
        target_id: selectedExclusionTarget.id,
        target_email: selectedExclusionTarget.email,
        target_name: selectedExclusionTarget.name,
        reason: exclusionReason || '자기평가 제외',
        created_at: new Date().toISOString()
      };

      const updatedExclusions = [...evaluationExclusions, newExclusion];

      // system_settings에 저장
      const { data: existingSetting } = await supabase
        .from('system_settings')
        .select('id')
        .eq('setting_key', 'evaluation_exclusions')
        .maybeSingle();

      if (existingSetting) {
        // 업데이트
        const { error } = await supabase
          .from('system_settings')
          .update({
            setting_value: JSON.stringify(updatedExclusions),
            updated_at: new Date().toISOString()
          })
          .eq('setting_key', 'evaluation_exclusions');

        if (error) throw error;
      } else {
        // 신규 생성
        const { error } = await supabase
          .from('system_settings')
          .insert({
            setting_key: 'evaluation_exclusions',
            setting_value: JSON.stringify(updatedExclusions),
            description: '평가 제외 설정 (자기평가 제외 등)',
            is_active: true
          });

        if (error) throw error;
      }

      setEvaluationExclusions(updatedExclusions);
      alert('평가 제외 설정이 등록되었습니다.');

      // 상태 초기화
      setSelectedExclusionEvaluator(null);
      setSelectedExclusionTarget(null);
      setExclusionReason('');
      setSearchedEvaluators([]);
      setSearchedTargets([]);
      setExclusionEvaluatorSearch('');
      setExclusionTargetSearch('');

    } catch (error) {
      console.error('Error adding evaluation exclusion:', error);
      alert('평가 제외 등록 중 오류가 발생했습니다.');
    } finally {
      setLoadingExclusions(false);
    }
  };

  // 평가 제외 삭제
  const deleteEvaluationExclusion = async (evaluatorId: string, targetId: string) => {
    const exclusion = evaluationExclusions.find(
      ex => ex.evaluator_id === evaluatorId && ex.target_id === targetId
    );

    if (!exclusion) return;

    const confirmed = window.confirm(
      `평가 제외 설정을 삭제하시겠습니까?\n\n` +
      `평가자: ${exclusion.evaluator_name} (${exclusion.evaluator_email})\n` +
      `피평가자: ${exclusion.target_name} (${exclusion.target_email})\n\n` +
      `삭제 시, 위 평가자는 해당 피평가자를 다시 평가할 수 있게 됩니다.`
    );

    if (!confirmed) return;

    try {
      setLoadingExclusions(true);

      const updatedExclusions = evaluationExclusions.filter(
        ex => !(ex.evaluator_id === evaluatorId && ex.target_id === targetId)
      );

      const { error } = await supabase
        .from('system_settings')
        .update({
          setting_value: JSON.stringify(updatedExclusions),
          updated_at: new Date().toISOString()
        })
        .eq('setting_key', 'evaluation_exclusions');

      if (error) throw error;

      setEvaluationExclusions(updatedExclusions);
      alert('평가 제외 설정이 삭제되었습니다.');

    } catch (error) {
      console.error('Error deleting evaluation exclusion:', error);
      alert('평가 제외 삭제 중 오류가 발생했습니다.');
    } finally {
      setLoadingExclusions(false);
    }
  };

  // ✅ 수정: 사용자 목록 로드 (평가위원 관리용) - 디버깅 추가
  const loadUsers = async () => {
    try {
      console.log('사용자 목록 로드 시작...');
      
      const { data, error } = await supabase
        .from('users')
        .select('id, email, name, role, department, center, level, created_at')
        .order('department', { ascending: true })
        .order('name', { ascending: true });

      console.log('사용자 데이터 로드 결과:', { data, error });

      if (error) {
        console.error('사용자 데이터 로드 에러:', error);
        throw error;
      }
      
      setUsers(data || []);
      console.log('사용자 목록 업데이트 완료:', data?.length, '명');
    } catch (error) {
      console.error('Error loading users:', error);
      setUsers([]);
    }
  };

  // ✅ 새로 추가: 평가 설정 로드
  const loadEvaluationConfig = async () => {
    try {
      const { data, error } = await supabase
        .from('evaluation_config')
        .select('*')
        .single();

      if (error && error.code !== 'PGRST116') {
        throw error;
      }

      setEvaluationConfig(data || {
        id: 1,
        s_min: 95,
        a_min: 85,
        min_reviewers: 3,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error loading evaluation config:', error);
    }
  };

  // ✅ 새로 추가: 평가 현황 로드
  const loadEvaluationStatus = async () => {
    if (!selectedSessionForManagement) return;

    setLoadingEvaluationStatus(true);
    try {
      // ⭐⭐⭐ [수정 2025-10-16] 선택된 세션 정보 조회
      const { data: sessionData, error: sessionError } = await supabase
        .from('evaluation_sessions')
        .select('session_type, phase')
        .eq('id', selectedSessionForManagement)
        .single();

      if (sessionError) {
        console.error('❌ 세션 조회 실패:', sessionError);
        throw sessionError;
      }

      // ⭐⭐⭐ [수정 2025-10-16] 실적평가 세션인지 확인 (performance 또는 employee_performance + phase 1)
      const isPerformanceSession =
        sessionData?.session_type === 'performance' ||
        (sessionData?.session_type === 'employee_performance' && sessionData?.phase === 1);

      console.log('🔍 [AdminControl] 선택된 세션 ID:', selectedSessionForManagement);
      console.log('🔍 [AdminControl] 세션 타입:', sessionData?.session_type);
      console.log('🔍 [AdminControl] 세션 Phase:', sessionData?.phase);
      console.log('🔍 [AdminControl] 실적평가 세션 여부:', isPerformanceSession);

      // ⭐⭐⭐ [수정 2025-10-16] 프로젝트 목록 조회
      let query = supabase
        .from('projects')
        .select(`
          id, title, status, progress,
          users:pl_id ( name, department, center )
        `);

      // ⭐⭐⭐ [수정 2025-10-16-v2] 실적평가 세션인 경우 완료된 프로젝트만 필터링
      if (isPerformanceSession) {
        console.log('✅ [AdminControl v2] 완료된 프로젝트만 필터링 적용: status = completed ONLY');
        query = query
          .eq('status', 'completed')
      } else {
        console.log('ℹ️ [AdminControl] 등급평가 세션 - 모든 프로젝트 조회');
      }

      const { data: projects, error: projectsError } = await query
        .order('created_at', { ascending: false });

      console.log('📊 [AdminControl] 조회된 프로젝트 수:', projects?.length);
      if (projects && projects.length > 0) {
        console.log('📋 [AdminControl] 첫 번째 프로젝트:', projects[0].title, '- 상태:', projects[0].status, '- 진행률:', projects[0].progress);
      }

      if (projectsError) throw projectsError;

      // 2. 각 프로젝트의 평가 현황 조회
      const evaluationStatus: ProjectEvaluationStatus[] = await Promise.all(
        (projects || []).map(async (project: any) => {
          // 제출된 평가 수 조회
          const { data: scoresData, count: submittedCount } = await supabase
            .from('project_scores')
            .select('id', { count: 'exact' })
            .eq('project_id', project.id)
            .eq('session_id', selectedSessionForManagement)
            .eq('status', 'submitted');

          // 평가 결과 조회
          const { data: resultData } = await supabase
            .from('project_results')
            .select('avg_score, reviewer_count, final_grade')
            .eq('project_id', project.id)
            .eq('session_id', selectedSessionForManagement)
            .maybeSingle();

          // ✅ 수정: 세션명 기반으로 최소 평가자 수 결정
          const session = sessions.find(s => s.id === selectedSessionForManagement);
          const sessionName = session?.name || '';
          const isSecondPhase = sessionName.includes('2차') || sessionName.includes('본부장');
          const requiredCount = evaluationConfig?.min_reviewers || (isSecondPhase ? 3 : 12);
          const isComplete = (submittedCount || 0) >= requiredCount;

          return {
            id: project.id,
            title: project.title,
            status: project.status,
            pl_name: project.users?.name || '알 수 없음',
            department: project.users?.department || '-',
            center: project.users?.center || '-',
            submitted_count: submittedCount || 0,
            required_count: requiredCount,
            avg_score: resultData?.avg_score || null,
            final_grade: resultData?.final_grade || null,
            is_evaluation_complete: isComplete,
            is_results_public: isComplete // 현재는 완료되면 자동 공개
          };
        })
      );

      setEvaluationStatusList(evaluationStatus);
    } catch (error) {
      console.error('Error loading evaluation status:', error);
      setEvaluationStatusList([]);
    } finally {
      setLoadingEvaluationStatus(false);
    }
  };

  // ✅ 새로 추가: 평가 결과 확정/공개 토글
  const handleToggleResultsPublic = async (projectId: string, isCurrentlyPublic: boolean) => {
    try {
      // 여기서는 간단히 project_results 테이블에 is_public 컬럼이 있다고 가정
      // 실제 구현에서는 별도의 평가 공개 설정 테이블을 만들거나
      // evaluation_sessions 테이블에 전체 공개 설정을 추가할 수 있습니다
      
      const { error } = await supabase
        .from('project_results')
        .update({ is_results_public: !isCurrentlyPublic })
        .eq('project_id', projectId)
        .eq('session_id', selectedSessionForManagement);

      if (error) throw error;

      // 목록 새로고침
      await loadEvaluationStatus();
      
      alert(isCurrentlyPublic ? '평가 결과가 비공개로 설정되었습니다.' : '평가 결과가 공개되었습니다.');
    } catch (error) {
      console.error('Error toggling results public:', error);
      alert('설정 변경 중 오류가 발생했습니다.');
    }
  };

  // ✅ 새로 추가: 평가 결과 집계 함수
  const calculateEvaluationResults = async (sessionId: string) => {
    try {
      console.log('평가 결과 집계 시작:', sessionId);

      // 1. 세션 정보 조회 (1차/2차 구분을 위해)
      const { data: sessionInfo, error: sessionError } = await supabase
        .from('evaluation_sessions')
        .select('name')
        .eq('id', sessionId)
        .single();

      if (sessionError) throw sessionError;

      // ✅ 새로 추가: 1차/2차 세션 구분
      const sessionName = sessionInfo?.name || '';
      const isFirstPhase = !sessionName.includes('2차') && !sessionName.includes('본부장');

      console.log(`세션 구분: ${isFirstPhase ? '1차 (극단값 제거)' : '2차 (단순 평균)'}`);

      // 2. 해당 세션의 모든 프로젝트 조회
      const { data: projects, error: projectsError } = await supabase
        .from('projects')
        .select('id, title')
        .eq('status', 'approved'); // 승인된 프로젝트만

      if (projectsError) throw projectsError;

      if (!projects || projects.length === 0) {
        console.log('집계할 프로젝트가 없습니다.');
        return;
      }

      console.log(`${projects.length}개 프로젝트에 대한 평가 집계 시작`);

      // 3. 각 프로젝트별로 평가 결과 계산
      for (const project of projects) {
        console.log(`프로젝트 ${project.title} 집계 중...`);

        // 3-1. 해당 프로젝트의 제출된 평가 점수들 조회
        const { data: scores, error: scoresError } = await supabase
          .from('project_scores')
          .select('score_total, reviewer_id')
          .eq('project_id', project.id)
          .eq('session_id', sessionId)
          .eq('status', 'submitted');

        if (scoresError) throw scoresError;

        if (!scores || scores.length === 0) {
          console.log(`프로젝트 ${project.title}: 제출된 평가가 없음`);
          continue;
        }

        // ✅ 3-2. 평균 점수 계산 (1차/2차 구분)
        let avgScore: number;
        let reviewerCount = scores.length;

        if (isFirstPhase && scores.length >= 3) {
          // 1차 평가: 최고/최저 점수 제거 후 평균 계산
          const sortedScores = scores.map(s => s.score_total).sort((a, b) => a - b);
          const trimmedScores = sortedScores.slice(1, -1); // 첫 번째(최저)와 마지막(최고) 제거
          const totalScore = trimmedScores.reduce((sum, score) => sum + score, 0);
          avgScore = totalScore / trimmedScores.length;
          console.log(`프로젝트 ${project.title}: 극단값 제거 후 평균 ${avgScore.toFixed(1)}점 (${trimmedScores.length}명, 원본 ${reviewerCount}명)`);
        } else {
          // 2차 평가 또는 평가자 3명 미만: 단순 평균 계산
          const totalScore = scores.reduce((sum, score) => sum + score.score_total, 0);
          avgScore = totalScore / scores.length;
          console.log(`프로젝트 ${project.title}: 단순 평균 ${avgScore.toFixed(1)}점 (${reviewerCount}명 평가)`);
        }

        // ✅ 3-3. 등급 결정 (evaluation_config 기준 사용)
        let finalGrade: 'S' | 'A' | 'B' = 'B'; // 기본값
        
        if (evaluationConfig) {
          if (avgScore >= evaluationConfig.s_min) {
            finalGrade = 'S';
          } else if (avgScore >= evaluationConfig.a_min) {
            finalGrade = 'A';
          } else {
            finalGrade = 'B';
          }
        }

        console.log(`프로젝트 ${project.title}: ${finalGrade}등급 결정`);

        // ✅ 3-4. project_results 테이블에 결과 저장 (upsert 사용)
        const { error: resultError } = await supabase
          .from('project_results')
          .upsert({
            project_id: project.id,
            session_id: sessionId,
            avg_score: Number(avgScore.toFixed(1)),
            reviewer_count: reviewerCount,
            final_grade: finalGrade,
            is_results_public: false, // 기본적으로 비공개
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }, {
            onConflict: 'project_id,session_id'
          });

        if (resultError) {
          console.error(`프로젝트 ${project.title} 결과 저장 에러:`, resultError);
          throw resultError;
        }

        console.log(`프로젝트 ${project.title} 결과 저장 완료`);
      }

      console.log('모든 평가 결과 집계 완료');
      return true;

    } catch (error) {
      console.error('평가 결과 집계 중 오류:', error);
      throw error;
    }
  };

  // ✅ 수정: 세션 전체 확정 (평가 결과 집계 포함)
  const handleFinalizeSession = async (sessionId: string) => {
    if (!confirm('이 평가 세션을 확정하시겠습니까?\n\n확정 과정:\n1. 모든 평가 점수 집계\n2. 평균 점수 계산 및 등급 결정\n3. 추가 평가 불가능하게 변경\n\n진행하시겠습니까?')) {
      return;
    }

    try {
      // 1. 먼저 평가 결과 집계
      console.log('1단계: 평가 결과 집계 시작');
      await calculateEvaluationResults(sessionId);

      // 2. 세션 상태 업데이트
      console.log('2단계: 세션 상태 업데이트');
      const { error } = await supabase
        .from('evaluation_sessions')
        .update({ 
          is_finalized: true,
          is_open: false,
          updated_at: new Date().toISOString()
        })
        .eq('id', sessionId);

      if (error) throw error;

      // 3. UI 새로고침
      await loadEvaluationSessions();
      await loadEvaluationStatus(); // 평가 현황도 새로고침

      alert('평가 세션이 확정되었습니다.\n- 모든 평가 결과가 집계되었습니다.\n- 평균 점수와 등급이 결정되었습니다.\n- 추가 평가는 불가능합니다.');
      
    } catch (error) {
      console.error('Error finalizing session:', error);
      alert('세션 확정 중 오류가 발생했습니다: ' + (error as Error).message);
    }
  };

  // ✅ 새로 추가: 세션 확정 되돌리기
  const unfinalizeSession = async (sessionId: string) => {
    if (!confirm('이 평가 세션의 확정을 되돌리시겠습니까?\n\n되돌리기 과정:\n1. 세션 상태를 진행중으로 변경\n2. 추가 평가가 다시 가능해집니다\n\n진행하시겠습니까?')) {
      return;
    }

    try {
      // 세션 확정 상태 되돌리기
      const { error } = await supabase
        .from('evaluation_sessions')
        .update({ 
          is_finalized: false,
          is_open: true  // ✅ 세션을 다시 열어서 1차→2차 전환이 가능하도록 함
        })
        .eq('id', sessionId);

      if (error) throw error;

      // UI 새로고침
      await loadEvaluationSessions();
      await loadEvaluationStatus();
      
      alert('평가 세션 확정이 되돌려졌습니다.\n- 추가 평가가 다시 가능합니다.\n- 필요시 1차→2차 전환을 진행하세요.');
      
    } catch (error) {
      console.error('Error unfinalizing session:', error);
      alert('세션 확정 되돌리기 중 오류가 발생했습니다: ' + (error as Error).message);
    }
  };

  // ✅ 새로 추가: 수동 평가 결과 재계산
  const handleRecalculateResults = async (sessionId: string) => {
    if (!confirm('선택한 세션의 평가 결과를 재계산하시겠습니까?\n\n주의: 기존 계산 결과가 새로운 결과로 덮어씌워집니다.')) {
      return;
    }

    try {
      console.log('수동 재계산 시작');
      await calculateEvaluationResults(sessionId);
      await loadEvaluationStatus(); // UI 새로고침
      alert('평가 결과가 재계산되었습니다.');
    } catch (error) {
      console.error('Error recalculating results:', error);
      alert('결과 재계산 중 오류가 발생했습니다: ' + (error as Error).message);
    }
  };

  // ✅ 새로 추가: 개인별 결과 데이터 로드
  const loadIndividualResults = async () => {
    if (!selectedResultsSession) return;
    
    setLoadingResults(true);
    try {
      // 모든 사용자 조회
      let usersQuery = supabase
        .from('users')
        .select('id, name, email, department, center, level');

      // 필터 적용
      if (resultsFilter === 'employees') {
        usersQuery = usersQuery.eq('level', 1);
      } else if (resultsFilter === 'managers') {
        usersQuery = usersQuery.eq('level', 3);
      }

      const { data: users, error: usersError } = await usersQuery;
      if (usersError) throw usersError;

      // 각 사용자별 결과 데이터 조회
      const results = await Promise.all(
        (users || []).map(async (user) => {
          const userResult = {
            id: user.id,
            name: user.name,
            email: user.email,
            department: user.department,
            center: user.center,
            level: user.level,
            performanceEvaluation: null
          };

          // 실적 평가 결과 조회
          try {
            // 1차 점수 조회 (project_scores에서)
            const { data: baseScores } = await supabase
              .from('project_scores')
              .select('score_total')
              .eq('session_id', selectedResultsSession)
              .eq('project_id', user.id) // 실적평가에서는 project_id가 사용자 ID
              .eq('status', 'submitted');

            // 2차 가감점 조회 (adjustment_scores에서)
            const { data: adjustments } = await supabase
              .from('adjustment_scores')
              .select('adjustment_points')
              .eq('session_id', selectedResultsSession)
              .eq('user_id', user.id);

            if (baseScores && baseScores.length > 0) {
              const baseScore = baseScores.reduce((sum, s) => sum + s.score_total, 0) / baseScores.length;
              const adjustmentScore = (adjustments || []).reduce((sum, adj) => sum + (adj.adjustment_points || 0), 0);
              
              userResult.performanceEvaluation = {
                baseScore,
                adjustmentScore,
                finalScore: baseScore + adjustmentScore
              };
            }
          } catch (performanceError) {
            console.warn(`Performance evaluation error for user ${user.id}:`, performanceError);
          }

          return userResult;
        })
      );

      // 검색 필터 적용
      let filteredResults = results;
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        filteredResults = results.filter(user => 
          user.name.toLowerCase().includes(query) ||
          user.email.toLowerCase().includes(query) ||
          user.department.toLowerCase().includes(query) ||
          user.center.toLowerCase().includes(query)
        );
      }

      setIndividualResults(filteredResults);
    } catch (error) {
      console.error('Error loading individual results:', error);
      alert('개인별 결과를 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoadingResults(false);
    }
  };

  // ✅ 새로 추가: Excel 다운로드
  // ⭐⭐⭐ [수정 2025-10-17] 개인별 상세 프로젝트 데이터 가져오기
  const fetchUserProjectDetails = async (userId: string, year: number) => {
    try {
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
        .eq('user_id', userId)
        .in('projects.status', ['approved', 'completed'])
        .gte('projects.created_at', `${year}-01-01`)
        .lt('projects.created_at', `${year + 1}-01-01`)
        .gte('personal_weight', 0)
        .order('created_at', {
          referencedTable: 'projects.project_evaluations',
          ascending: false
        })
        .limit(1, {
          referencedTable: 'projects.project_evaluations'
        })
        .order('created_at', {
          referencedTable: 'projects.project_results',
          ascending: false
        })
        .limit(1, {
          referencedTable: 'projects.project_results'
        });

      const { data: memberProjects, error } = await query;

      if (error || !memberProjects) {
        console.error('Error fetching user projects:', error);
        return [];
      }

      return (memberProjects as any[]).map((mp) => {
        const gradeEvalScore = mp.projects?.project_results?.[0]?.avg_score ?? 0;
        const performanceScore = mp.projects?.project_evaluations?.[0]?.score ?? 0;
        const finalGrade = mp.projects?.project_results?.[0]?.final_grade || null;
        const actualScore = gradeEvalScore > 0 ? gradeEvalScore : performanceScore;
        const category = mp.projects?.project_categories?.name || '미분류';
        const isOther = category.toLowerCase() === 'other';

        return {
          title: mp.projects?.title,
          personal_weight: mp.personal_weight ?? 0,
          contribution_weight: mp.contribution_weight ?? 0,
          target_grade: mp.projects?.target_grade,
          final_grade: finalGrade,
          actual_grade: finalGrade || mp.projects?.target_grade || 'D',
          performance_score: performanceScore,
          grade_eval_score: actualScore,
          status: mp.projects?.status,
          category,
          isOther,
          pl_id: mp.projects?.pl_id || '',
          pl_name: mp.projects?.users?.name || '알 수 없음'
        };
      });
    } catch (error) {
      console.error('Error in fetchUserProjectDetails:', error);
      return [];
    }
  };

  // ⭐⭐⭐ [수정 2025-10-17] 직원별 개별 시트로 Excel 생성
  const downloadResultsAsExcel = async () => {
    if (individualResults.length === 0) {
      alert('다운로드할 데이터가 없습니다.');
      return;
    }

    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();

      // 등급별 가중치
      const gradeValues: Record<string, number> = {
        S: 1.0,
        A: 0.8,
        B: 0.65,
        C: 0.5,
        D: 0.3
      };

      // 현재 연도 가져오기
      const currentYear = new Date().getFullYear();

      // 1. 요약 시트 생성
      const summaryData = individualResults.map((user: any) => ({
        '이름': user.name,
        '부서': user.department,
        '센터': user.center,
        '직급': user.level === 1 ? '직원' : user.level === 2 ? '등급심사위원' : user.level === 3 ? '실장센터장' : user.level === 4 ? '본부장' : '원장',
        '실적평가_최종점수': user.performanceEvaluation?.finalScore?.toFixed(2) || '-',
        '실적평가_1차점수': user.performanceEvaluation?.baseScore?.toFixed(2) || '-',
        '실적평가_가감점': user.performanceEvaluation?.adjustmentScore?.toFixed(2) || '-'
      }));

      const summaryWs = XLSX.utils.json_to_sheet(summaryData);
      summaryWs['!cols'] = [
        { wch: 10 }, { wch: 15 }, { wch: 15 }, { wch: 15 },
        { wch: 18 }, { wch: 18 }, { wch: 15 }
      ];
      XLSX.utils.book_append_sheet(wb, summaryWs, '전체요약');

      // 2. 각 직원별 개별 시트 생성
      let userIndex = 0; // 동명이인 처리를 위한 인덱스
      for (const user of individualResults) {
        userIndex++;
        const projects = await fetchUserProjectDetails(user.id, currentYear);

        if (projects.length === 0) {
          // 프로젝트가 없는 경우에도 시트 생성
          const emptyData = [{
            '프로젝트명': '평가 가능한 프로젝트가 없습니다.',
            '역할': '-',
            '비중': '-',
            '기여율': '-',
            '신청등급': '-',
            '확정등급': '-',
            '실적평가점수': '-',
            '등급가중치': '-',
            '산식': '-',
            '반영값': '-'
          }];
          const ws = XLSX.utils.json_to_sheet(emptyData);
          ws['!cols'] = [{ wch: 30 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 40 }, { wch: 12 }];
          // ⭐⭐⭐ [수정 2025-10-17] 시트명에 인덱스 추가하여 중복 방지
          const sheetName = `${userIndex}_${user.name}`.substring(0, 31);
          XLSX.utils.book_append_sheet(wb, ws, sheetName);
          continue;
        }

        // 점수 계산
        let baseFromOther = 0;
        let sumBonuses = 0;
        let totalWeight = 0;

        const projectData = projects.map((proj: any, idx: number) => {
          const gradeWeight = gradeValues[proj.actual_grade] ?? 0;
          const scoreRatio = Math.min(Math.max(proj.performance_score / 100, 0), 1);
          const contribution = Math.min(Math.max(proj.contribution_weight ?? 1, 0), 1);
          const role = proj.pl_id === user.id ? 'PL' : `(${proj.pl_name})`;

          totalWeight += proj.personal_weight;

          let formula = '';
          let reflectedValue = 0;

          if (proj.isOther) {
            // 고유업무: 0.65 × 점수비율
            const baseScore = Math.min(0.65, 0.65 * scoreRatio);
            baseFromOther = Math.max(baseFromOther, baseScore);
            formula = `0.65 × ${scoreRatio.toFixed(2)}`;
            reflectedValue = baseScore;
          } else {
            // 프로젝트: 등급가중치 × 점수비율 × 0.1 × 기여도
            const bonus = gradeWeight * scoreRatio * 0.1 * contribution;
            sumBonuses += bonus;
            formula = `${gradeWeight.toFixed(2)} × ${scoreRatio.toFixed(2)} × 0.10 × ${contribution.toFixed(2)}`;
            reflectedValue = bonus;
          }

          return {
            '프로젝트명': `${idx + 1}. ${proj.title}${proj.isOther ? ' (Other)' : ''}`,
            '역할': role,
            '비중': `${proj.personal_weight}%`,
            '기여율': proj.isOther ? '-' : contribution.toFixed(2),
            '신청등급': proj.target_grade || '-',
            '확정등급': proj.final_grade || '-',
            '실적평가점수': proj.performance_score > 0 ? proj.performance_score.toFixed(1) : '-',
            '등급가중치': proj.isOther ? '0.65 (B상한)' : gradeWeight.toFixed(2),
            '산식': formula,
            '반영값': reflectedValue.toFixed(3)
          };
        });

        // 최종 점수 및 등급 계산
        const finalTotal = baseFromOther + sumBonuses;
        let finalGrade = '-';
        if (finalTotal >= 0.9) finalGrade = 'S';
        else if (finalTotal >= 0.8) finalGrade = 'A';
        else if (finalTotal >= 0.65) finalGrade = 'B';
        else if (finalTotal >= 0.5) finalGrade = 'C';
        else if (finalTotal > 0) finalGrade = 'D';

        // 총계 행 추가
        projectData.push({
          '프로젝트명': '【총계】',
          '역할': '-',
          '비중': `${totalWeight}%`,
          '기여율': '-',
          '신청등급': '-',
          '확정등급': '-',
          '실적평가점수': '-',
          '등급가중치': '-',
          '산식': '최종점수',
          '반영값': finalTotal.toFixed(3)
        });

        projectData.push({
          '프로젝트명': '【최종등급】',
          '역할': '-',
          '비중': '-',
          '기여율': '-',
          '신청등급': '-',
          '확정등급': '-',
          '실적평가점수': '-',
          '등급가중치': '-',
          '산식': '-',
          '반영값': finalGrade
        });

        // 시트 생성
        const ws = XLSX.utils.json_to_sheet(projectData);
        ws['!cols'] = [
          { wch: 35 }, // 프로젝트명
          { wch: 12 }, // 역할
          { wch: 8 },  // 비중
          { wch: 8 },  // 기여율
          { wch: 10 }, // 신청등급
          { wch: 10 }, // 확정등급
          { wch: 14 }, // 실적평가점수
          { wch: 15 }, // 등급가중치
          { wch: 40 }, // 산식
          { wch: 12 }  // 반영값
        ];

        // ⭐⭐⭐ [수정 2025-10-17] 시트명에 인덱스 추가하여 중복 방지
        const sheetName = `${userIndex}_${user.name}`.substring(0, 31);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      }

      // 파일명 생성
      const allSessions = [...sessions, ...performanceSessions];
      const currentSession = allSessions.find(s => s.id === selectedResultsSession);
      const fileName = `개인별상세결과_${currentSession?.name || '세션'}_${new Date().toISOString().split('T')[0]}.xlsx`;

      // 다운로드
      XLSX.writeFile(wb, fileName);
      alert(`${individualResults.length}명의 상세 결과가 Excel로 다운로드되었습니다.`);
    } catch (error) {
      console.error('Error downloading Excel:', error);
      alert('Excel 다운로드 중 오류가 발생했습니다: ' + (error as Error).message);
    }
  };

  // ✅ 새로 추가: 블라인드 평가 현황 Excel 다운로드
  const handleDownloadEvaluationExcel = async () => {
    try {
      const XLSX = await import('xlsx');
      
      // 세션 정보 가져오기
      const currentSession = sessions.find(s => s.id === selectedSessionForManagement);
      const sessionName = currentSession?.name || '평가세션';
      
      // 데이터 준비
      const excelData = evaluationStatusList.map(item => ({
        '프로젝트명': item.title,
        'PL이름': item.pl_name,
        '부서': item.department,
        '센터': item.center,
        '평가현황': `${item.submitted_count}/${item.required_count}`,
        '평균점수': item.avg_score?.toFixed(1) || '-',
        '등급': item.final_grade || '-',
        '상태': item.status === 'completed' ? '완료' : item.status === 'pending' ? '대기' : item.status === 'approved' ? '진행중' : '기타'
      }));
      
      // 워크북 생성
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(excelData);
      
      // 열 너비 설정
      const colWidths = [
        { wch: 30 }, // 프로젝트명
        { wch: 15 }, // PL이름  
        { wch: 15 }, // 부서
        { wch: 15 }, // 센터
        { wch: 12 }, // 평가현황
        { wch: 12 }, // 평균점수
        { wch: 8 },  // 등급
        { wch: 10 }  // 상태
      ];
      ws['!cols'] = colWidths;
      
      // 워크시트 추가
      XLSX.utils.book_append_sheet(wb, ws, '1차평가현황');
      
      // 파일명 생성
      const today = new Date();
      const dateStr = `${today.getFullYear()}${(today.getMonth() + 1).toString().padStart(2, '0')}${today.getDate().toString().padStart(2, '0')}`;
      const fileName = `1차평가현황_${sessionName}_${dateStr}.xlsx`;
      
      // 다운로드
      XLSX.writeFile(wb, fileName);
    } catch (error) {
      console.error('Error downloading evaluation Excel:', error);
      alert('Excel 다운로드 중 오류가 발생했습니다.');
    }
  };

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('*')
        .eq('is_active', true)
        .order('setting_key', { ascending: true });

      if (error) throw error;

      setSettings(data || []);
      
      // 폼 데이터 초기화
      const initialData: Record<string, any> = {};
      (data || []).forEach(setting => {
        const config = SETTING_CONFIGS.find(c => c.key === setting.setting_key);
        if (config?.type === 'datetime') {
          // datetime 타입 필드는 UTC에서 로컬 시간으로 변환
          initialData[setting.setting_key] = convertUTCToLocalDateTime(setting.setting_value);
        } else if (setting.setting_value === 'true' || setting.setting_value === 'false') {
          initialData[setting.setting_key] = setting.setting_value === 'true';
        } else {
          initialData[setting.setting_key] = setting.setting_value;
        }
      });

      // 설정에 없는 기본값들도 추가
      SETTING_CONFIGS.forEach(config => {
        if (!(config.key in initialData)) {
          if (config.type === 'boolean') {
            initialData[config.key] = false;
          } else {
            initialData[config.key] = '';
          }
        }
      });

      setFormData(initialData);
    } catch (error) {
      console.error('Error fetching settings:', error);
      alert('설정을 불러오는 중 오류가 발생했습니다.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const promises = Object.entries(formData).map(async ([key, value]) => {
        let processedValue = value;

        // 날짜 필드 처리 - datetime 타입의 설정 찾기
        const config = SETTING_CONFIGS.find(c => c.key === key);
        if (config?.type === 'datetime' && typeof value === 'string' && value) {
          processedValue = convertLocalToUTC(value);
        }
        // 불린 값을 문자열로 변환
        else if (typeof value === 'boolean') {
          processedValue = value.toString();
        }
        // 문자열 값 처리
        else {
          processedValue = String(value);
        }

        const existingSetting = settings.find(s => s.setting_key === key);

        if (existingSetting) {
          // 기존 설정 업데이트
          return supabase
            .from('system_settings')
            .update({
              setting_value: processedValue,
              updated_at: new Date().toISOString()
            })
            .eq('id', existingSetting.id);
        } else {
          // 새 설정 생성
          const config = SETTING_CONFIGS.find(c => c.key === key);
          if (config) {
            return supabase
              .from('system_settings')
              .insert({
                setting_key: key,
                setting_value: processedValue,
                description: config.description,
                is_active: true
              });
          }
        }
      });

      const results = await Promise.all(promises);
      const hasError = results.some(result => result?.error);

      if (hasError) {
        throw new Error('일부 설정 저장에 실패했습니다.');
      }

      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
      
      // 설정 다시 로드
      await fetchSettings();
    } catch (error) {
      console.error('Error saving settings:', error);
      alert('설정 저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  // ✅ 새로 추가: 평가 세션 생성 (기존 미달 프로젝트 자동 포함)
  const handleCreateSession = async () => {
    try {
      const { error } = await supabase
        .from('evaluation_sessions')
        .insert([{
          ...sessionFormData,
          session_type: 'grade' // 등급평가 세션으로 설정
        }]);

      if (error) throw error;

      // ✅ 새로 추가: 기존 1차 미달 프로젝트들을 새 평가에 포함
      const includeResult = await EvaluationManager.includeFailedPhase1Projects();
      
      let successMessage = '평가 세션이 생성되었습니다.';
      if (includeResult.success && includeResult.includedCount > 0) {
        successMessage += `\n\n✅ 추가로 ${includeResult.includedCount}개의 1차 미달 프로젝트가 새 평가에 포함되었습니다.`;
      } else if (includeResult.includedCount === 0) {
        successMessage += '\n\n📋 포함할 1차 미달 프로젝트가 없습니다.';
      }

      await loadEvaluationSessions();
      setShowSessionForm(false);
      setSessionFormData({
        name: '',
        year: new Date().getFullYear(),
        is_open: true,
        is_finalized: false
      });
      
      alert(successMessage);
    } catch (error) {
      console.error('Error creating session:', error);
      alert('세션 생성 중 오류가 발생했습니다.');
    }
  };

  // ✅ 수정: 실적 평가 세션 생성 (세션 타입 및 Phase 지원)
  const handleCreatePerformanceSession = async () => {
    try {
      // ⭐⭐⭐ [수정 2025-10-17] 모든 세션 타입에 phase 저장
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .insert({
          name: performanceSessionFormData.name,
          year: performanceSessionFormData.year,
          session_type: performanceSessionFormData.session_type,
          phase: performanceSessionFormData.phase, // 모든 타입에 phase 적용
          is_open: true,
          is_finalized: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) throw error;

      await loadPerformanceSessions();
      setShowPerformanceSessionForm(false);
      setPerformanceSessionFormData({
        name: '',
        year: new Date().getFullYear(),
        session_type: 'employee_performance',
        phase: 1,
        is_open: true,
        is_finalized: false
      });

      const sessionTypeLabel = performanceSessionFormData.session_type === 'employee_performance'
        ? `직원 실적평가 ${performanceSessionFormData.phase}차`
        : `실센터장 성과평가 ${performanceSessionFormData.phase}차`;

      alert(`${sessionTypeLabel} 세션이 생성되었습니다.`);
    } catch (error) {
      console.error('Error creating performance session:', error);
      alert('실적 평가 세션 생성 중 오류가 발생했습니다: ' + (error as Error).message);
    }
  };

  // ✅ 새로 추가: 평가 세션 수정
  const handleUpdateSession = async () => {
    if (!editingSession) return;

    try {
      const { error } = await supabase
        .from('evaluation_sessions')
        .update({
          ...sessionFormData,
          updated_at: new Date().toISOString()
        })
        .eq('id', editingSession.id);

      if (error) throw error;

      await loadEvaluationSessions();
      setShowSessionForm(false);
      setEditingSession(null);
      setSessionFormData({
        name: '',
        year: new Date().getFullYear(),
        is_open: true,
        is_finalized: false
      });
      
      alert('평가 세션이 업데이트되었습니다.');
    } catch (error) {
      console.error('Error updating session:', error);
      alert('세션 업데이트 중 오류가 발생했습니다.');
    }
  };

  // ✅ 새로 추가: 평가 설정 업데이트
  const handleUpdateEvaluationConfig = async (config: Partial<EvaluationConfig>) => {
    try {
      const { error } = await supabase
        .from('evaluation_config')
        .upsert({
          id: 1, // 단일 설정 레코드
          ...config,
          updated_at: new Date().toISOString()
        });

      if (error) throw error;

      await loadEvaluationConfig();
      alert('평가 설정이 저장되었습니다.');
    } catch (error) {
      console.error('Error updating evaluation config:', error);
      alert('설정 저장 중 오류가 발생했습니다.');
    }
  };

  // ✅ 새로 추가: 1차 통과 기준점 로드
  const loadFirstPhasePassScore = async () => {
    try {
      const currentScore = await EvaluationManager.getFirstPhasePassScore();
      setFirstPhasePassScore(currentScore);
    } catch (error) {
      console.warn('Error loading first phase pass score:', error);
    }
  };

  // ✅ 새로 추가: 1차 통과 기준점 업데이트
  const handleUpdateFirstPhasePassScore = async () => {
    try {
      const result = await EvaluationManager.setFirstPhasePassScore(firstPhasePassScore);
      
      if (result.success) {
        alert(`1차 통과 기준점이 ${firstPhasePassScore}점으로 변경되었습니다.`);
      } else {
        alert(`기준점 변경 실패: ${result.error}`);
      }
    } catch (error) {
      console.error('Error updating first phase pass score:', error);
      alert('기준점 변경 중 오류가 발생했습니다.');
    }
  };

  // ✅ 새로 추가: 1차→2차 전환 처리
  const handlePhaseTransition = async () => {
    if (!selectedPhaseOneSession) {
      alert('1차 세션을 선택해주세요.');
      return;
    }

    const confirmed = confirm(
      `1차 평가를 완료하고 2차 평가로 전환하시겠습니까?\n\n` +
      `처리 과정:\n` +
      `• 극단값 제거(최고/최저점 1개씩) 후 평균 계산\n` +
      `• ${firstPhasePassScore}점 미만 프로젝트 pending 상태로 변경\n` +
      `• 2차 평가 세션 자동 생성\n` +
      `• 1차 세션 마감 처리\n\n` +
      `⚠️ 이 작업은 되돌릴 수 없습니다!`
    );

    if (!confirmed) return;

    setProcessingPhaseTransition(true);
    try {
      const result = await EvaluationManager.transitionToSecondPhase(selectedPhaseOneSession);
      
      if (result.success) {
        setPhaseTransitionResult(result.summary);
        
        alert(
          `1차→2차 전환이 완료되었습니다!\n\n` +
          `📊 결과 요약:\n` +
          `• 총 프로젝트: ${result.summary.totalProjects}개\n` +
          `• Pending 변경 프로젝트: ${result.summary.droppedProjects}개 (${result.summary.passScore}점 미만)\n` +
          `• 2차 진출 프로젝트: ${result.summary.remainingProjects}개\n` +
          `• 새 2차 세션이 생성되었습니다\n\n` +
          `본부장들에게 2차 평가를 안내해주세요.`
        );
        
        // 세션 목록 새로고침
        await loadEvaluationSessions();
      } else {
        alert(`1차→2차 전환 실패:\n${result.error}`);
      }
    } catch (error) {
      console.error('Error during phase transition:', error);
      alert('1차→2차 전환 중 오류가 발생했습니다.');
    } finally {
      setProcessingPhaseTransition(false);
    }
  };

  // ✅ 새로 추가: 세션별 통계 조회
  const getSessionStats = async (sessionId: string) => {
    try {
      const aggregationResult = await EvaluationManager.aggregateSessionResults(sessionId);
      
      if (aggregationResult.success) {
        const { results } = aggregationResult;
        const totalProjects = results.length;
        const droppedProjects = results.filter(r => r.should_drop).length;
        const remainingProjects = totalProjects - droppedProjects;
        
        return {
          totalProjects,
          droppedProjects,
          remainingProjects,
          passScore: aggregationResult.passScore
        };
      }
    } catch (error) {
      console.warn('Error getting session stats:', error);
    }
    
    return null;
  };

  // ✅ 수정: 사용자 평가위원 권한 토글 (상세 디버깅)
  const handleToggleReviewer = async (userId: string, currentLevel: number | undefined) => {
    console.log('평가위원 권한 토글 시작:', { userId, currentLevel, userType: typeof userId });
    
    try {
      // 먼저 해당 사용자가 존재하는지 확인
      const { data: existingUser, error: selectError } = await supabase
        .from('users')
        .select('id, level, name')
        .eq('id', userId)
        .single();

      console.log('기존 사용자 조회 결과:', { existingUser, selectError });

      if (selectError) {
        console.error('사용자 조회 에러:', selectError);
        alert('사용자 조회 중 오류가 발생했습니다: ' + selectError.message);
        return;
      }

      if (!existingUser) {
        alert('해당 사용자를 찾을 수 없습니다.');
        return;
      }

      const newLevel = currentLevel === 2 ? 1 : 2; // 평가위원(2) <-> 일반(1)
      console.log('새로운 레벨:', newLevel);
      
      // level 컬럼이 있는지 확인하기 위해 다른 방법으로 시도
      const { data, error, count } = await supabase
        .from('users')
        .update({ level: newLevel })
        .eq('id', userId)
        .select('*', { count: 'exact' });

      console.log('Supabase 업데이트 응답:', { data, error, count, affectedRows: data?.length });

      if (error) {
        console.error('Supabase 업데이트 에러:', error);
        
        // level 컬럼이 없는 경우의 에러인지 확인
        if (error.message.includes('column "level" does not exist')) {
          alert('users 테이블에 level 컬럼이 없습니다. 데이터베이스 스키마를 확인하세요.');
          return;
        }
        
        throw error;
      }

      if (!data || data.length === 0) {
        console.warn('업데이트된 데이터가 없습니다. RLS 권한을 확인하세요.');
        alert('권한 없음: 해당 사용자 정보를 수정할 권한이 없을 수 있습니다.');
        return;
      }

      console.log('업데이트 성공:', data);
      await loadUsers();
      alert(newLevel === 2 ? '평가위원 권한이 부여되었습니다.' : '평가위원 권한이 해제되었습니다.');
    } catch (error) {
      console.error('Error toggling reviewer status:', error);
      alert('권한 변경 중 오류가 발생했습니다: ' + (error as Error).message);
    }
  };

  const renderSettingInput = (config: SettingConfig) => {
    const value = formData[config.key];

    switch (config.type) {
      case 'boolean':
        return (
          <button
            type="button"
            onClick={() => setFormData({...formData, [config.key]: !value})}
            className={`relative inline-flex h-6 w-11 items-center rounded-full ${
              value ? 'bg-indigo-600' : 'bg-gray-200'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                value ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        );
      case 'datetime':
        return (
          <input
            type="datetime-local"
            value={value || ''}
            onChange={(e) => setFormData({...formData, [config.key]: e.target.value})}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        );
      // ✅ 새로 추가: textarea 타입 (공지사항 내용용)
      case 'textarea':
        return (
          <textarea
            value={value || ''}
            onChange={(e) => setFormData({...formData, [config.key]: e.target.value})}
            rows={4}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="공지사항 내용을 입력하세요..."
          />
        );
      // ✅ 새로 추가: select 타입 (공지사항 유형용)
      case 'select':
        if (config.key === 'announcement_type') {
          return (
            <select
              value={value || 'info'}
              onChange={(e) => setFormData({...formData, [config.key]: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="info">일반 (파란색)</option>
              <option value="warning">주의 (노란색)</option>
              <option value="error">긴급 (빨간색)</option>
            </select>
          );
        }
        return null;
      case 'text':
      default:
        return (
          <input
            type="text"
            value={value || ''}
            onChange={(e) => setFormData({...formData, [config.key]: e.target.value})}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        );
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'S': return 'bg-green-100 text-green-800';
      case 'A': return 'bg-blue-100 text-blue-800';
      case 'B': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">설정을 불러오는 중...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <Link
                to="/admin"
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft className="h-5 w-5 mr-2" />
                관리자 대시보드로
              </Link>
              <Settings className="h-6 w-6 text-indigo-600" />
              <h1 className="text-2xl font-bold text-gray-900">시스템 관리</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-500">관리자: {user?.name}</span>
              <button
                onClick={signOut}
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <LogOut className="h-4 w-4 mr-1" />
                로그아웃
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* 성공 메시지 */}
        {showSuccess && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-md p-4">
            <div className="flex">
              <CheckCircle className="h-5 w-5 text-green-400" />
              <div className="ml-3">
                <p className="text-sm font-medium text-green-800">
                  설정이 성공적으로 저장되었습니다.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 탭 네비게이션 */}
        <div className="mb-8">
          <nav className="flex space-x-8" aria-label="Tabs">
            {[
              { key: 'project', label: '프로젝트 설정', icon: BarChart3 },
              { key: 'evaluation', label: '평가 관리', icon: Star },
              { key: 'public', label: '결과 공개 관리', icon: Eye }, // ⭐⭐⭐ [추가 2025-12-22]
              { key: 'reports', label: '평가보고서 관리', icon: FileText }, // ⭐⭐⭐ [추가 2025-10-21]
              { key: 'appeals', label: '이의신청 관리', icon: AlertCircle }, // ✅ 새로 추가: 이의신청 관리
              { key: 'budget', label: '예산 설정', icon: DollarSign }, // ⭐⭐⭐ [추가 2025-10-27]
              { key: 'results', label: '개인별 결과', icon: FileCheck },
              { key: 'leadership', label: '실센터장 리더십 평가', icon: Crown },
              { key: 'system', label: '시스템 설정', icon: Settings }
            ].filter(({ key }) => key !== 'leadership' || user?.email === 'admin@jbf.kr').map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key as any)}
                className={`${
                  activeTab === key
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm flex items-center`}
              >
                <Icon className="h-4 w-4 mr-2" />
                {label}
              </button>
            ))}
          </nav>
        </div>

        {/* 설정 폼 */}
        {activeTab === 'evaluation' ? (
          <div className="space-y-6">
            {/* ✅ 새로 추가: 기여율 조정 활성화 설정 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <Percent className="h-5 w-5 mr-2 text-blue-600" />
                    <div>
                      <h3 className="text-lg font-medium text-gray-900">기여율 조정 활성화</h3>
                      <p className="text-sm text-gray-500 mt-1">PL이 프로젝트 구성원의 기여율을 조정할 수 있도록 허용합니다.</p>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleContributionAdjustment()}
                    disabled={savingContributionSetting}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                      settings.find(s => s.setting_key === 'contribution_adjustment_enabled')?.setting_value === 'true'
                        ? 'bg-blue-600'
                        : 'bg-gray-200'
                    }`}
                  >
                    <span className="sr-only">기여율 조정 활성화</span>
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        settings.find(s => s.setting_key === 'contribution_adjustment_enabled')?.setting_value === 'true'
                          ? 'translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
                {savingContributionSetting && (
                  <div className="mt-4 flex items-center text-sm text-blue-600">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-2"></div>
                    설정 저장 중...
                  </div>
                )}
              </div>
            </div>

            {/* ⭐⭐⭐ [추가 2025-11-21] 평가 제외 설정 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex items-center mb-4">
                  <Shield className="h-5 w-5 mr-2 text-red-600" />
                  <div>
                    <h3 className="text-lg font-medium text-gray-900">평가 제외 설정</h3>
                    <p className="text-sm text-gray-500 mt-1">특정 평가자가 특정 피평가자를 평가하지 못하도록 설정합니다. (예: 본부장 대행의 자기평가 제외)</p>
                  </div>
                </div>

                {/* 평가자 검색 */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    평가자 검색 (이름 또는 이메일)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={exclusionEvaluatorSearch}
                      onChange={(e) => setExclusionEvaluatorSearch(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && searchEvaluators()}
                      placeholder="평가자 이름 또는 이메일 입력..."
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                    <button
                      onClick={searchEvaluators}
                      disabled={loadingExclusions}
                      className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
                    >
                      <Search className="h-4 w-4 mr-2" />
                      검색
                    </button>
                  </div>
                </div>

                {/* 평가자 검색 결과 */}
                {searchedEvaluators.length > 0 && (
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      평가자 검색 결과 ({searchedEvaluators.length}명)
                    </label>
                    <div className="border border-gray-200 rounded-md overflow-hidden max-h-40 overflow-y-auto">
                      {searchedEvaluators.map((user) => (
                        <div
                          key={user.id}
                          onClick={() => {
                            setSelectedExclusionEvaluator(user);
                            setSearchedEvaluators([]);
                          }}
                          className={`px-4 py-2 cursor-pointer hover:bg-red-50 border-b border-gray-100 last:border-b-0 ${
                            selectedExclusionEvaluator?.id === user.id ? 'bg-red-50' : ''
                          }`}
                        >
                          <div className="text-sm font-medium text-gray-900">{user.name}</div>
                          <div className="text-xs text-gray-500">{user.email} · {user.department} · Level {user.level}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 선택된 평가자 표시 */}
                {selectedExclusionEvaluator && (
                  <div className="mb-4 bg-red-50 rounded-lg p-3 flex items-center justify-between">
                    <div>
                      <span className="text-sm font-medium text-gray-700">선택된 평가자: </span>
                      <span className="text-sm text-gray-900">{selectedExclusionEvaluator.name} ({selectedExclusionEvaluator.email})</span>
                    </div>
                    <button
                      onClick={() => setSelectedExclusionEvaluator(null)}
                      className="text-red-600 hover:text-red-700 text-sm"
                    >
                      취소
                    </button>
                  </div>
                )}

                {/* 피평가자 검색 (평가자 선택 후에만 표시) */}
                {selectedExclusionEvaluator && (
                  <>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        피평가자 검색 (이름 또는 이메일)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={exclusionTargetSearch}
                          onChange={(e) => setExclusionTargetSearch(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && searchTargets()}
                          placeholder="피평가자 이름 또는 이메일 입력..."
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                        <button
                          onClick={searchTargets}
                          disabled={loadingExclusions}
                          className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
                        >
                          <Search className="h-4 w-4 mr-2" />
                          검색
                        </button>
                      </div>
                    </div>

                    {/* 피평가자 검색 결과 */}
                    {searchedTargets.length > 0 && (
                      <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          피평가자 검색 결과 ({searchedTargets.length}명)
                        </label>
                        <div className="border border-gray-200 rounded-md overflow-hidden max-h-40 overflow-y-auto">
                          {searchedTargets.map((user) => (
                            <div
                              key={user.id}
                              onClick={() => {
                                setSelectedExclusionTarget(user);
                                setSearchedTargets([]);
                              }}
                              className={`px-4 py-2 cursor-pointer hover:bg-red-50 border-b border-gray-100 last:border-b-0 ${
                                selectedExclusionTarget?.id === user.id ? 'bg-red-50' : ''
                              }`}
                            >
                              <div className="text-sm font-medium text-gray-900">{user.name}</div>
                              <div className="text-xs text-gray-500">{user.email} · {user.department} · Level {user.level}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 선택된 피평가자 표시 */}
                    {selectedExclusionTarget && (
                      <div className="mb-4 bg-red-50 rounded-lg p-3 flex items-center justify-between">
                        <div>
                          <span className="text-sm font-medium text-gray-700">선택된 피평가자: </span>
                          <span className="text-sm text-gray-900">{selectedExclusionTarget.name} ({selectedExclusionTarget.email})</span>
                        </div>
                        <button
                          onClick={() => setSelectedExclusionTarget(null)}
                          className="text-red-600 hover:text-red-700 text-sm"
                        >
                          취소
                        </button>
                      </div>
                    )}

                    {/* 사유 입력 및 등록 버튼 */}
                    {selectedExclusionTarget && (
                      <div className="border-t border-gray-200 pt-4">
                        <div className="mb-4">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            제외 사유 (선택)
                          </label>
                          <input
                            type="text"
                            value={exclusionReason}
                            onChange={(e) => setExclusionReason(e.target.value)}
                            placeholder="예: 본부장 대행 - 자기평가 제외"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500"
                          />
                        </div>
                        <button
                          onClick={addEvaluationExclusion}
                          disabled={loadingExclusions}
                          className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {loadingExclusions ? (
                            <>
                              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                              등록 중...
                            </>
                          ) : (
                            <>
                              <Shield className="h-4 w-4 mr-2" />
                              평가 제외 등록
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* 현재 제외 목록 */}
                <div className="mt-6 border-t border-gray-200 pt-4">
                  <h4 className="text-sm font-medium text-gray-700 mb-3">현재 평가 제외 목록</h4>
                  {evaluationExclusions.length === 0 ? (
                    <p className="text-sm text-gray-500 text-center py-4">등록된 평가 제외 설정이 없습니다.</p>
                  ) : (
                    <div className="border border-gray-200 rounded-md overflow-hidden">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">평가자</th>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">피평가자</th>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">사유</th>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">삭제</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {evaluationExclusions.map((exclusion, index) => (
                            <tr key={index}>
                              <td className="px-4 py-2 text-sm text-gray-900">
                                {exclusion.evaluator_name}
                                <br />
                                <span className="text-xs text-gray-400">{exclusion.evaluator_email}</span>
                              </td>
                              <td className="px-4 py-2 text-sm text-gray-900">
                                {exclusion.target_name}
                                <br />
                                <span className="text-xs text-gray-400">{exclusion.target_email}</span>
                              </td>
                              <td className="px-4 py-2 text-sm text-gray-600">{exclusion.reason || '-'}</td>
                              <td className="px-4 py-2 text-sm">
                                <button
                                  onClick={() => deleteEvaluationExclusion(exclusion.evaluator_id, exclusion.target_id)}
                                  disabled={loadingExclusions}
                                  className="text-red-600 hover:text-red-700 font-medium disabled:opacity-50"
                                >
                                  삭제
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ⭐⭐⭐ [추가 2025-10-28] 프로젝트 리더 승계 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex items-center mb-4">
                  <UserCog className="h-5 w-5 mr-2 text-orange-600" />
                  <div>
                    <h3 className="text-lg font-medium text-gray-900">프로젝트 리더 승계</h3>
                    <p className="text-sm text-gray-500 mt-1">PL 퇴사/휴직 시 새로운 리더에게 권한을 이전합니다.</p>
                  </div>
                </div>

                {/* 프로젝트 검색 */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    프로젝트 검색 (프로젝트명 또는 현재 PL 이름)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={projectSearchQuery}
                      onChange={(e) => setProjectSearchQuery(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && searchProjects()}
                      placeholder="프로젝트명 또는 PL 이름 입력..."
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    <button
                      onClick={searchProjects}
                      disabled={loadingSuccession}
                      className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50"
                    >
                      <Search className="h-4 w-4 mr-2" />
                      검색
                    </button>
                  </div>
                </div>

                {/* 검색 결과 */}
                {searchedProjects.length > 0 && (
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      검색 결과 ({searchedProjects.length}개)
                    </label>
                    <div className="border border-gray-200 rounded-md overflow-hidden">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">프로젝트명</th>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">현재 PL</th>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">상태</th>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">선택</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {searchedProjects.map((project) => (
                            <tr key={project.id} className={selectedProject?.id === project.id ? 'bg-orange-50' : ''}>
                              <td className="px-4 py-2 text-sm text-gray-900">{project.title}</td>
                              <td className="px-4 py-2 text-sm text-gray-600">
                                {project.current_pl?.name || '-'}
                                <br />
                                <span className="text-xs text-gray-400">{project.current_pl?.email || ''}</span>
                              </td>
                              <td className="px-4 py-2 text-sm">
                                <span className={`px-2 py-1 rounded-full text-xs ${
                                  project.status === 'approved' ? 'bg-green-100 text-green-800' :
                                  project.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                  'bg-gray-100 text-gray-800'
                                }`}>
                                  {project.status}
                                </span>
                              </td>
                              <td className="px-4 py-2 text-sm">
                                <button
                                  onClick={() => selectProjectForSuccession(project)}
                                  className="text-orange-600 hover:text-orange-700 font-medium"
                                >
                                  선택
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 선택된 프로젝트 정보 및 새 리더 선택 */}
                {selectedProject && (
                  <div className="border-t border-gray-200 pt-4">
                    <div className="bg-orange-50 rounded-lg p-4 mb-4">
                      <h4 className="text-sm font-medium text-gray-900 mb-2">선택된 프로젝트</h4>
                      <p className="text-sm text-gray-700"><strong>프로젝트명:</strong> {selectedProject.title}</p>
                      <p className="text-sm text-gray-700">
                        <strong>현재 PL:</strong> {selectedProject.current_pl?.name} ({selectedProject.current_pl?.email})
                      </p>
                    </div>

                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        새 PL 선택 (전체 직원 중 선택)
                      </label>
                      <select
                        value={selectedNewLeader}
                        onChange={(e) => setSelectedNewLeader(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="">-- 새 리더 선택 --</option>
                        {allEmployees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.email}) - {emp.department} / {emp.center}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      onClick={executeLeaderSuccession}
                      disabled={!selectedNewLeader || loadingSuccession}
                      className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingSuccession ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                          승계 처리 중...
                        </>
                      ) : (
                        <>
                          <UserCog className="h-4 w-4 mr-2" />
                          리더 승계 실행
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* ⭐⭐⭐ [추가 2025-12-01] 프로젝트 멤버 추가/제거 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex items-center mb-6">
                  <Users className="h-5 w-5 mr-2 text-teal-600" />
                  <div>
                    <h3 className="text-lg font-medium text-gray-900">프로젝트 멤버 추가/제거</h3>
                    <p className="text-sm text-gray-500 mt-1">프로젝트에 구성원을 추가하거나 제거합니다.</p>
                  </div>
                </div>

                {/* 프로젝트 검색 */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">프로젝트 검색</label>
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      value={memberAddProjectSearch}
                      onChange={(e) => setMemberAddProjectSearch(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && searchProjectsForMemberAdd()}
                      placeholder="프로젝트명 또는 PL 이름 입력..."
                      className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      onClick={searchProjectsForMemberAdd}
                      disabled={loadingMemberAdd}
                      className="px-4 py-2 bg-teal-600 text-white text-sm font-medium rounded-md hover:bg-teal-700 transition-colors disabled:opacity-50 flex items-center"
                    >
                      {loadingMemberAdd ? (
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      ) : (
                        <Search className="h-4 w-4 mr-1" />
                      )}
                      검색
                    </button>
                  </div>
                </div>

                {/* 검색 결과 테이블 */}
                {memberAddSearchedProjects.length > 0 && (
                  <div className="mb-6">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">검색 결과</h4>
                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">프로젝트명</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">현재 PL</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">상태</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">선택</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {memberAddSearchedProjects.map((project: any) => (
                            <tr
                              key={project.id}
                              className={memberAddSelectedProject?.id === project.id ? 'bg-teal-50' : ''}
                            >
                              <td className="px-4 py-3 text-sm text-gray-900">{project.title}</td>
                              <td className="px-4 py-3 text-sm text-gray-600">
                                {project.current_pl ? `${project.current_pl.name} (${project.current_pl.email})` : 'N/A'}
                              </td>
                              <td className="px-4 py-3">
                                <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                  project.status === 'approved' ? 'bg-green-100 text-green-800' :
                                  project.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                  'bg-gray-100 text-gray-800'
                                }`}>
                                  {project.status === 'approved' ? '진행중' :
                                   project.status === 'pending' ? '승인대기' :
                                   project.status === 'completed' ? '완료' : project.status}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  onClick={() => selectProjectForMemberAdd(project)}
                                  className="text-teal-600 hover:text-teal-900 text-sm font-medium"
                                >
                                  선택
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 선택된 프로젝트 정보 및 멤버 관리 */}
                {memberAddSelectedProject && (
                  <div className="bg-teal-50 border-2 border-teal-200 rounded-lg p-4">
                    <div className="mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-semibold text-gray-900">선택된 프로젝트</h4>
                        <button
                          onClick={() => {
                            setMemberAddSelectedProject(null);
                            setMemberAddProjectMembers([]);
                            setMemberAddSelectedUser('');
                          }}
                          className="text-teal-600 hover:text-teal-800 text-xs"
                        >
                          취소
                        </button>
                      </div>
                      <p className="text-sm text-gray-900 font-medium">{memberAddSelectedProject.title}</p>
                      <p className="text-xs text-gray-600 mt-1">
                        PL: {memberAddSelectedProject.current_pl?.name || 'N/A'}
                      </p>
                    </div>

                    {/* 현재 멤버 목록 */}
                    <div className="mb-4">
                      <h5 className="text-sm font-medium text-gray-700 mb-2">현재 팀 구성원 ({memberAddProjectMembers.length}명)</h5>
                      <div className="bg-white rounded border border-teal-200 divide-y divide-gray-200 max-h-40 overflow-y-auto">
                        {memberAddProjectMembers.map((member: any) => (
                          <div key={member.id} className="px-3 py-2 flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                                member.role === 'pl' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-800'
                              }`}>
                                {member.role === 'pl' ? 'PL' : 'M'}
                              </span>
                              <span className="text-sm text-gray-900">{member.users?.name}</span>
                              <span className="text-xs text-gray-500">({member.users?.department} - {member.users?.center})</span>
                              <span className="text-xs text-gray-600">기여도: {member.contribution_weight}</span>
                            </div>
                            {member.role !== 'pl' && (
                              <button
                                onClick={() => removeMemberFromProject(member.id, member.users?.name)}
                                className="text-red-600 hover:text-red-800 text-xs"
                              >
                                제거
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 새 멤버 추가 폼 */}
                    <div className="bg-white rounded-lg border border-teal-300 p-3">
                      <h5 className="text-sm font-medium text-gray-900 mb-3">새 구성원 추가</h5>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-gray-700 mb-1">구성원 선택</label>
                          <select
                            value={memberAddSelectedUser}
                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setMemberAddSelectedUser(e.target.value)}
                            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                          >
                            <option value="">선택해주세요</option>
                            {allEmployees
                              .filter((u: any) => !memberAddProjectMembers.some((m: any) => m.user_id === u.id))
                              .map((user: any) => (
                                <option key={user.id} value={user.id}>
                                  {user.name} ({user.email}) - {user.department} / {user.center}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">기여도</label>
                          <input
                            type="number"
                            value={memberAddContributionWeight}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMemberAddContributionWeight(parseFloat(e.target.value) || 0.5)}
                            min="0"
                            max="1"
                            step="0.1"
                            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </div>
                      </div>
                      <button
                        onClick={executeMemberAdd}
                        disabled={!memberAddSelectedUser || loadingMemberAdd}
                        className="mt-3 w-full px-4 py-2 bg-teal-600 text-white text-sm font-medium rounded-md hover:bg-teal-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {loadingMemberAdd ? (
                          <>
                            <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                            처리 중...
                          </>
                        ) : (
                          <>멤버 추가</>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ✅ 새로 추가: 실적 파일 업로드 허용 설정 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <FileCheck className="h-5 w-5 mr-2 text-purple-600" />
                    <div>
                      <h3 className="text-lg font-medium text-gray-900">실적 파일 업로드 허용</h3>
                      <p className="text-sm text-gray-500 mt-1">PL이 프로젝트 실적 파일(PDF)을 업로드할 수 있도록 허용합니다.</p>
                    </div>
                  </div>
                  <button
                    onClick={() => togglePerformanceUpload()}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 ${
                      settings.find(s => s.setting_key === 'performance_upload_enabled')?.setting_value === 'true'
                        ? 'bg-purple-600'
                        : 'bg-gray-200'
                    }`}
                  >
                    <span className="sr-only">실적 파일 업로드 허용</span>
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        settings.find(s => s.setting_key === 'performance_upload_enabled')?.setting_value === 'true'
                          ? 'translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* ✅ 실적 평가 세션 관리 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg font-medium text-gray-900 flex items-center">
                      <TrendingUp className="h-5 w-5 mr-2 text-green-600" />
                      실적 평가 세션 관리
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">직원과 실장센터장의 실적 평가 세션을 관리합니다.</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => {
                        setShowPerformanceSessionForm(true);
                        setPerformanceSessionFormData({
                          name: '',
                          year: new Date().getFullYear(),
                          session_type: 'employee_performance', // ⭐⭐⭐ [수정 2025-10-17] 기본값 추가
                          phase: 1, // ⭐⭐⭐ [수정 2025-10-17] 기본값 추가
                          is_open: true,
                          is_finalized: false
                        });
                      }}
                      className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      실적 평가 세션 생성
                    </button>
                    
                    {/* ✅ 새로 추가: 기존 세션을 실적평가 세션으로 복구하는 버튼 */}
                    <button
                      onClick={() => {
                        console.log('실적평가 기존 세션 복구 버튼 클릭됨');
                        updateLegacyPerformanceSessions();
                      }}
                      disabled={updatingLegacyPerformanceSessions}
                      className="inline-flex items-center px-4 py-2 border border-green-600 text-sm font-medium rounded-md text-green-600 bg-white hover:bg-green-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      title="session_type이 null인 기존 세션들을 실적평가 세션으로 복구합니다"
                    >
                      {updatingLegacyPerformanceSessions ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-green-600 mr-1"></div>
                          복구 중...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-4 w-4 mr-1" />
                          기존 세션 복구
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {performanceSessions.map(session => (
                    <div key={session.id} className="border border-green-200 rounded-lg p-4 bg-green-50">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <h4 className="text-lg font-medium text-gray-900">{session.name}</h4>
                          <p className="text-sm text-gray-500">{session.year}년 실적 평가</p>
                          <div className="mt-2 flex items-center space-x-3">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              session.is_open ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                            }`}>
                              {session.is_open ? '평가 진행중' : '평가 중단'}
                            </span>
                            {/* ⭐ 추가: 세션 타입 표시 */}
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              session.session_type === 'employee_performance'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}>
                              {session.session_type === 'employee_performance'
                                ? `직원 실적평가 ${session.phase || 1}차`
                                : '실센터장 성과평가'}
                            </span>
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              session.is_finalized ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800'
                            }`}>
                              {session.is_finalized ? '평가 완료' : '평가 진행중'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <TrendingUp className="h-4 w-4 text-green-600" />
                          <span className="text-sm text-green-600 font-medium">실적평가</span>
                        </div>
                      </div>
                    </div>
                  ))}
                  {performanceSessions.length === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <TrendingUp className="h-12 w-12 mx-auto mb-2 text-gray-400" />
                      <p>실적 평가 세션이 없습니다.</p>
                      <p className="text-sm">새 세션을 생성해보세요.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 등급 평가 세션 관리 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg font-medium text-gray-900 flex items-center">
                      <Star className="h-5 w-5 mr-2 text-purple-600" />
                      등급 평가 세션 관리
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">프로젝트 등급 평가 세션을 생성하고 관리합니다.</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => {
                        console.log('기존 세션 복구 버튼 클릭됨');
                        updateLegacySessions();
                      }}
                      disabled={updatingLegacySessions}
                      className={`inline-flex items-center px-3 py-2 border rounded-md shadow-sm text-sm font-medium ${
                        updatingLegacySessions
                          ? 'border-gray-300 text-gray-500 bg-gray-100 cursor-not-allowed'
                          : 'border-orange-300 text-orange-700 bg-orange-50 hover:bg-orange-100'
                      }`}
                      title="기존 등급평가 세션들이 보이지 않으면 클릭하세요"
                    >
                      {updatingLegacySessions ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-orange-600 mr-1"></div>
                          복구 중...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-4 w-4 mr-1" />
                          기존 세션 복구
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => {
                        setShowSessionForm(true);
                        setEditingSession(null);
                        setSessionFormData({
                          name: '',
                          year: new Date().getFullYear(),
                          is_open: true,
                          is_finalized: false
                        });
                      }}
                      className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      등급 평가 세션 생성
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {sessions.map(session => (
                    <div key={session.id} className="border border-purple-200 rounded-lg p-4 bg-purple-50">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <h4 className="text-lg font-medium text-gray-900">{session.name}</h4>
                          <p className="text-sm text-gray-500">{session.year}년 등급 평가</p>
                          <div className="mt-2 flex items-center space-x-3">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              session.is_open ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                            }`}>
                              {session.is_open ? '평가 진행중' : '평가 중단'}
                            </span>
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              session.is_finalized ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800'
                            }`}>
                              {session.is_finalized ? '평가 완료' : '평가 진행중'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => {
                              setEditingSession(session);
                              setSessionFormData({
                                name: session.name,
                                year: session.year,
                                is_open: session.is_open,
                                is_finalized: session.is_finalized
                              });
                              setShowSessionForm(true);
                            }}
                            className="p-2 text-purple-600 hover:text-purple-900"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          {!session.is_finalized && (
                            <button
                              onClick={() => handleFinalizeSession(session.id)}
                              className="p-2 text-red-600 hover:text-red-900"
                              title="세션 확정"
                            >
                              <Lock className="h-4 w-4" />
                            </button>
                          )}
                          <Star className="h-4 w-4 text-purple-600" />
                          <span className="text-sm text-purple-600 font-medium">등급평가</span>
                        </div>
                      </div>
                    </div>
                  ))}
                  {sessions.length === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <Star className="h-12 w-12 mx-auto mb-2 text-gray-400" />
                      <p>등급 평가 세션이 없습니다.</p>
                      <p className="text-sm">새 세션을 생성해보세요.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ✅ 새로 추가: 블라인드 평가 현황 관리 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-medium text-gray-900 flex items-center">
                    <Shield className="h-5 w-5 mr-2" />
                    블라인드 평가 현황 관리
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">프로젝트별 평가 현황을 확인하고 결과 공개를 관리합니다.</p>
                </div>

                {/* 세션 선택 및 관리 버튼 */}
                <div className="mb-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex-1">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        관리할 평가 세션 선택
                      </label>
                      <select
                        value={selectedSessionForManagement}
                        onChange={(e) => setSelectedSessionForManagement(e.target.value)}
                        className="w-full max-w-md px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="">세션을 선택하세요</option>
                        {sessions.map(session => (
                          <option key={session.id} value={session.id}>
                            {session.name} ({session.year}) - {session.is_finalized ? '확정됨' : '진행중'}
                          </option>
                        ))}
                      </select>
                    </div>
                    
                    {/* ✅ 새로 추가: 평가 결과 관리 버튼들 */}
                    {selectedSessionForManagement && (
                      <div className="flex items-center space-x-2 ml-4">
                        {/* ✅ 새로 추가: Excel 다운로드 버튼 */}
                        <button
                          onClick={handleDownloadEvaluationExcel}
                          disabled={evaluationStatusList.length === 0}
                          className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                          title="1차 평가 결과 Excel 다운로드"
                        >
                          <Download className="h-4 w-4 mr-1" />
                          Excel
                        </button>
                        
                        <button
                          onClick={() => handleRecalculateResults(selectedSessionForManagement)}
                          className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                          title="평가 결과 재계산"
                        >
                          <RefreshCw className="h-4 w-4 mr-1" />
                          재계산
                        </button>
                        
                        {/* 선택된 세션이 진행중인 경우만 확정 버튼 표시 */}
                        {sessions.find(s => s.id === selectedSessionForManagement && !s.is_finalized) && (
                          <button
                            onClick={() => handleFinalizeSession(selectedSessionForManagement)}
                            className="inline-flex items-center px-3 py-2 border border-transparent shadow-sm text-sm leading-4 font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                            title="세션 확정 (평가 결과 집계 및 세션 종료)"
                          >
                            <Lock className="h-4 w-4 mr-1" />
                            세션 확정
                          </button>
                        )}
                        
                        {/* ✅ 새로 추가: 선택된 세션이 확정된 경우만 되돌리기 버튼 표시 */}
                        {sessions.find(s => s.id === selectedSessionForManagement && s.is_finalized) && (
                          <button
                            onClick={() => unfinalizeSession(selectedSessionForManagement)}
                            className="inline-flex items-center px-3 py-2 border border-transparent shadow-sm text-sm leading-4 font-medium rounded-md text-white bg-orange-600 hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500"
                            title="세션 확정 되돌리기 (추가 평가 재개)"
                          >
                            <Unlock className="h-4 w-4 mr-1" />
                            확정 되돌리기
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* 평가 현황 테이블 */}
                {selectedSessionForManagement && (
                  <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 rounded-lg">
                    {loadingEvaluationStatus ? (
                      <div className="p-8 text-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto mb-4"></div>
                        <p className="text-gray-600">평가 현황을 불러오는 중...</p>
                      </div>
                    ) : (
                      <table className="min-w-full divide-y divide-gray-300">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                              프로젝트
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                              담당자
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                              평가 현황
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                              평균 점수
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                              등급
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                              결과 공개
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {evaluationStatusList.map((item) => (
                            <tr key={item.id} className="hover:bg-gray-50">
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm font-medium text-gray-900">
                                  {item.title}
                                </div>
                                <div className="text-sm text-gray-500">
                                  상태: {item.status}
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm text-gray-900">{item.pl_name}</div>
                                <div className="text-sm text-gray-500">
                                  {item.center} {item.department}
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="flex items-center">
                                  <div className={`flex items-center space-x-2 ${
                                    item.is_evaluation_complete ? 'text-green-600' : 'text-yellow-600'
                                  }`}>
                                    {item.is_evaluation_complete ? (
                                      <CheckCircle className="h-4 w-4" />
                                    ) : (
                                      <Clock className="h-4 w-4" />
                                    )}
                                    <span className="text-sm font-medium">
                                      {item.submitted_count} / {item.required_count}명
                                    </span>
                                  </div>
                                </div>
                                <div className="text-xs text-gray-500 mt-1">
                                  {item.is_evaluation_complete ? '평가 완료' : '평가 진행중'}
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm text-gray-900">
                                  {item.avg_score ? `${item.avg_score.toFixed(1)}점` : '미집계'}
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {item.final_grade ? (
                                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(item.final_grade)}`}>
                                    {item.final_grade}등급
                                  </span>
                                ) : (
                                  <span className="text-sm text-gray-400">미산정</span>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <button
                                  onClick={() => handleToggleResultsPublic(item.id, item.is_results_public)}
                                  disabled={!item.is_evaluation_complete}
                                  className={`inline-flex items-center space-x-2 px-3 py-1 rounded-md text-sm font-medium ${
                                    item.is_results_public
                                      ? 'bg-green-100 text-green-800 hover:bg-green-200'
                                      : 'bg-gray-100 text-gray-800 hover:bg-gray-200'
                                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                  {item.is_results_public ? (
                                    <>
                                      <Unlock className="h-4 w-4" />
                                      <span>공개됨</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="h-4 w-4" />
                                      <span>비공개</span>
                                    </>
                                  )}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* ✅ 새로 추가: 2단계 평가 전환 관리 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-medium text-gray-900 flex items-center">
                    <TrendingUp className="h-5 w-5 mr-2 text-red-600" />
                    2단계 평가 전환 관리
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    1차 실장센터장 평가 완료 후, 기준점 미달 프로젝트를 pending 상태로 변경하고 2차 본부장 평가로 전환합니다.
                  </p>
                </div>

                <div className="space-y-6">
                  {/* 1차 통과 기준점 설정 */}
                  <div className="bg-blue-50 rounded-lg p-4">
                    <h4 className="text-sm font-medium text-blue-900 mb-3 flex items-center">
                      <Target className="h-4 w-4 mr-2" />
                      1차 통과 기준점 설정
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                      <div>
                        <label className="block text-sm font-medium text-blue-800 mb-2">
                          현재 기준점
                        </label>
                        <div className="text-2xl font-bold text-blue-900">{firstPhasePassScore}점</div>
                        <p className="text-xs text-blue-600">미만은 pending 상태로 변경</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-blue-800 mb-2">
                          새 기준점 설정
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={firstPhasePassScore}
                          onChange={(e) => setFirstPhasePassScore(parseInt(e.target.value) || 0)}
                          className="w-full px-3 py-2 border border-blue-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <button
                          onClick={handleUpdateFirstPhasePassScore}
                          className="w-full flex items-center justify-center px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700"
                        >
                          <Save className="h-4 w-4 mr-2" />
                          기준점 적용
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 p-2 bg-blue-100 rounded text-xs text-blue-800">
                      💡 극단값 제거: 최고점과 최저점을 1개씩 제거한 후 평균을 계산합니다.
                    </div>
                  </div>

                  {/* 1차 세션 선택 및 전환 */}
                  <div className="border border-gray-200 rounded-lg p-4">
                    <h4 className="text-sm font-medium text-gray-900 mb-4 flex items-center">
                      <ArrowRight className="h-4 w-4 mr-2" />
                      1차→2차 전환 실행
                    </h4>
                    
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          완료할 1차 세션 선택
                        </label>
                        <select
                          value={selectedPhaseOneSession}
                          onChange={(e) => setSelectedPhaseOneSession(e.target.value)}
                          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                        >
                          <option value="">1차 세션을 선택하세요</option>
                          {sessions
                            .filter(s => s.is_open && !s.is_finalized && s.phase !== 2)
                            .map(session => (
                              <option key={session.id} value={session.id}>
                                {session.name} ({session.year})
                                {session.phase === 2 ? ' [2차]' : ' [1차]'}
                              </option>
                            ))
                          }
                        </select>
                      </div>

                      <div className="flex flex-col justify-end">
                        <button
                          onClick={handlePhaseTransition}
                          disabled={!selectedPhaseOneSession || processingPhaseTransition}
                          className={`w-full flex items-center justify-center px-6 py-3 border border-transparent text-sm font-medium rounded-md text-white ${
                            !selectedPhaseOneSession || processingPhaseTransition
                              ? 'bg-gray-400 cursor-not-allowed'
                              : 'bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500'
                          }`}
                        >
                          {processingPhaseTransition ? (
                            <>
                              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                              전환 처리 중...
                            </>
                          ) : (
                            <>
                              <Filter className="h-4 w-4 mr-2" />
                              1차 완료 및 2차 전환
                            </>
                          )}
                        </button>
                        <p className="text-xs text-gray-500 mt-2 text-center">
                          ⚠️ {firstPhasePassScore}점 미만 pending 변경 → 2차 세션 생성
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 전환 결과 표시 */}
                  {phaseTransitionResult && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <h4 className="text-sm font-medium text-green-900 mb-3 flex items-center">
                        <CheckCircle className="h-4 w-4 mr-2" />
                        최근 전환 결과
                      </h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="text-center p-3 bg-white rounded-lg">
                          <div className="text-lg font-bold text-gray-900">{phaseTransitionResult.totalProjects}</div>
                          <div className="text-xs text-gray-600">총 프로젝트</div>
                        </div>
                        <div className="text-center p-3 bg-white rounded-lg">
                          <div className="text-lg font-bold text-red-600">{phaseTransitionResult.droppedProjects}</div>
                          <div className="text-xs text-red-600">Pending 변경</div>
                        </div>
                        <div className="text-center p-3 bg-white rounded-lg">
                          <div className="text-lg font-bold text-green-600">{phaseTransitionResult.remainingProjects}</div>
                          <div className="text-xs text-green-600">2차 진출</div>
                        </div>
                        <div className="text-center p-3 bg-white rounded-lg">
                          <div className="text-lg font-bold text-blue-600">{phaseTransitionResult.passScore}</div>
                          <div className="text-xs text-blue-600">기준점</div>
                        </div>
                      </div>
                      {phaseTransitionResult.newSessionId && (
                        <div className="mt-3 p-2 bg-green-100 rounded text-xs text-green-800">
                          ✅ 새 2차 평가 세션이 생성되었습니다. 본부장들에게 평가를 안내해주세요.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 평가위원 관리 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-medium text-gray-900 flex items-center">
                    <UserCheck className="h-5 w-5 mr-2" />
                    평가위원 권한 관리
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">사용자의 평가위원 권한을 부여하거나 해제합니다.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {users.map(user => (
                    <div key={user.id} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <h4 className="text-sm font-medium text-gray-900">{user.name}</h4>
                          <p className="text-xs text-gray-500">{user.department} - {user.center}</p>
                          <p className="text-xs text-gray-400">ID: {user.id}</p>
                          <div className="mt-2 space-y-1">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                              user.role === 'admin' ? 'bg-purple-100 text-purple-800' : 
                              user.level === 2 ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-800'
                            }`}>
                              {user.role === 'admin' ? '관리자' : 
                               user.level === 2 ? '평가위원' : '일반사용자'} (level: {user.level})
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => handleToggleReviewer(user.id, user.level)}
                          className={`ml-2 inline-flex items-center px-2 py-1 rounded-md text-xs font-medium ${
                            user.level === 2 
                              ? 'bg-red-100 text-red-800 hover:bg-red-200' 
                              : 'bg-blue-100 text-blue-800 hover:bg-blue-200'
                          }`}
                        >
                          {user.level === 2 ? '권한 해제' : '권한 부여'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 평가 설정 관리 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-medium text-gray-900 flex items-center">
                    <Star className="h-5 w-5 mr-2" />
                    평가 등급 기준 설정
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">프로젝트 평가 등급(S, A, B) 기준점수를 설정합니다.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">S등급 최소점수</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={evaluationConfig?.s_min || 95}
                      onChange={(e) => setEvaluationConfig(prev => prev ? {...prev, s_min: parseInt(e.target.value)} : null)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">A등급 최소점수</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={evaluationConfig?.a_min || 85}
                      onChange={(e) => setEvaluationConfig(prev => prev ? {...prev, a_min: parseInt(e.target.value)} : null)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">최소 평가자 수</label>
                    <input
                      type="number"
                      min="1"
                      value={evaluationConfig?.min_reviewers || 3}
                      onChange={(e) => setEvaluationConfig(prev => prev ? {...prev, min_reviewers: parseInt(e.target.value)} : null)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    onClick={() => handleUpdateEvaluationConfig({
                      s_min: evaluationConfig?.s_min || 95,
                      a_min: evaluationConfig?.a_min || 85,
                      min_reviewers: evaluationConfig?.min_reviewers || 3
                    })}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
                  >
                    <Save className="h-4 w-4 mr-2" />
                    설정 저장
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'reports' ? (
          // ⭐⭐⭐ [추가 2025-10-21] 평가보고서 관리 탭
          <EvaluationReportManager />
        ) : activeTab === 'appeals' ? (
          // ✅ 새로 추가: 이의신청 관리 탭
          <AppealManager />
        ) : activeTab === 'budget' ? (
          // ⭐⭐⭐ [추가 2025-10-27] 예산 설정 탭
          <EvaluationBudgetManager />
        ) : activeTab === 'public' ? (
          // ⭐⭐⭐ [추가 2025-12-22] 결과 공개 관리 탭
          <EvaluationPublicManager />
        ) : activeTab === 'results' ? (
          // ✅ 새로 추가: 개인별 결과 탭
          <div className="space-y-6">
            {/* 헤더 섹션 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-medium text-gray-900 flex items-center">
                      <FileCheck className="h-5 w-5 mr-2 text-blue-600" />
                      개인별 평가 결과
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">모든 사용자의 실적평가 결과를 확인하고 다운로드할 수 있습니다.</p>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    {/* 세션 선택 */}
                    <select
                      value={selectedResultsSession}
                      onChange={(e) => setSelectedResultsSession(e.target.value)}
                      className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">세션 선택</option>
                      <optgroup label="등급 평가 세션">
                        {sessions.map(session => (
                          <option key={session.id} value={session.id}>
                            [등급] {session.name} ({session.year})
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="실적 평가 세션">
                        {performanceSessions.map(session => (
                          <option key={session.id} value={session.id}>
                            [실적] {session.name} ({session.year})
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    
                    {/* Excel 다운로드 버튼 */}
                    <button
                      onClick={downloadResultsAsExcel}
                      disabled={!selectedResultsSession || individualResults.length === 0}
                      className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Award className="h-4 w-4 mr-2" />
                      Excel 다운로드
                    </button>
                  </div>
                </div>

                {/* 필터 섹션 */}
                <div className="mt-6 flex flex-col sm:flex-row gap-4">
                  {/* 직급 필터 */}
                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-gray-700">직급:</span>
                    <div className="flex space-x-2">
                      {[
                        { key: 'all', label: '전체' },
                        { key: 'employees', label: '직원' },
                        { key: 'managers', label: '실장센터장' }
                      ].map(({ key, label }) => (
                        <button
                          key={key}
                          onClick={() => setResultsFilter(key as any)}
                          className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                            resultsFilter === key
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  
                  {/* 검색 */}
                  <div className="flex-1 max-w-md">
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <User className="h-4 w-4 text-gray-400" />
                      </div>
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="이름, 부서, 센터로 검색..."
                        className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md text-sm placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 결과 테이블 */}
            {selectedResultsSession && (
              <div className="bg-white rounded-lg shadow overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h4 className="text-lg font-medium text-gray-900">
                    개인별 평가 결과 ({individualResults.length}명)
                  </h4>
                </div>
                
                {loadingResults ? (
                  <div className="p-12 text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
                    <p className="text-gray-600">결과를 불러오는 중...</p>
                  </div>
                ) : individualResults.length === 0 ? (
                  <div className="p-12 text-center">
                    <FileCheck className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">결과가 없습니다</h3>
                    <p className="text-gray-600">선택한 세션과 필터에 맞는 결과가 없습니다.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">사용자</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">부서/센터</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">직급</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">실적평가</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">상세보기</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {individualResults.map((user) => (
                          <tr key={user.id} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="flex items-center">
                                <div>
                                  <div className="text-sm font-medium text-gray-900">{user.name}</div>
                                  <div className="text-sm text-gray-500">{user.email}</div>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-sm text-gray-900">{user.center}</div>
                              <div className="text-sm text-gray-500">{user.department}</div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                user.level === 1 ? 'bg-blue-100 text-blue-800' :
                                user.level === 2 ? 'bg-purple-100 text-purple-800' :
                                user.level === 3 ? 'bg-green-100 text-green-800' :
                                user.level === 4 ? 'bg-yellow-100 text-yellow-800' :
                                'bg-red-100 text-red-800'
                              }`}>
                                {user.level === 1 ? '직원' :
                                 user.level === 2 ? '등급심사위원' :
                                 user.level === 3 ? '실장센터장' :
                                 user.level === 4 ? '본부장' : '원장'}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {user.performanceEvaluation ? (
                                <div className="text-sm">
                                  <div className="font-medium text-gray-900">
                                    {user.performanceEvaluation.finalScore.toFixed(1)}점
                                  </div>
                                  <div className="text-xs text-gray-500">
                                    1차: {user.performanceEvaluation.baseScore.toFixed(1)} 
                                    ({user.performanceEvaluation.adjustmentScore >= 0 ? '+' : ''}{user.performanceEvaluation.adjustmentScore.toFixed(1)})
                                  </div>
                                </div>
                              ) : (
                                <span className="text-sm text-gray-400">미평가</span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <Link
                                to={`/detailed-results?userId=${user.id}`}
                                className="text-blue-600 hover:text-blue-900 text-sm font-medium"
                              >
                                상세보기
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : activeTab === 'leadership' ? (
          // ✅ 실센터장 리더십 평가 탭
          <div className="space-y-6">
            {/* 헤더 섹션 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-medium text-gray-900 flex items-center">
                      <Crown className="h-5 w-5 mr-2 text-purple-600" />
                      실센터장 리더십 평가
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">Level 3 사용자(실장센터장)의 리더십 평가를 관리합니다.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* ✅ 새로 추가: 소속 직원 프로젝트 달성률 지표 섹션 */}
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg shadow-md border border-blue-200">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 flex items-center">
                      <BarChart3 className="h-5 w-5 mr-2 text-indigo-600" />
                      소속 직원 프로젝트 달성률 지표
                    </h4>
                    <p className="text-sm text-gray-600 mt-1">
                      실센터장별 소속 직원의 프로젝트 수행 달성률을 기준으로 리더십을 평가합니다.
                    </p>
                  </div>
                </div>

                {/* 조회 필터 */}
                <div className="bg-white rounded-lg shadow p-4 mb-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    조회 연도
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    {[2025, 2024, 2023, 2022, 2021].map(year => (
                      <option key={year} value={year}>{year}년</option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={() => calculateLeadershipMetrics(selectedYear)}
                  disabled={loadingMetrics}
                  className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                >
                  {loadingMetrics ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      계산 중...
                    </>
                  ) : (
                    <>
                      <BarChart3 className="h-4 w-4 mr-2" />
                      지표 계산
                    </>
                  )}
                </button>

                {leadershipMetrics.length > 0 && (
                  <button
                    onClick={downloadLeadershipExcel}
                    className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    엑셀 다운로드
                  </button>
                )}
              </div>
            </div>

            {/* 결과 테이블 */}
            {leadershipMetrics.length > 0 && (
              <div className="bg-white rounded-lg shadow overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r">
                          순위
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r">
                          실센터장명
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r">
                          본부
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r">
                          실/센터
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r">
                          직원수
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r">
                          PJ수
                        </th>
                        <th colSpan={3} className="px-3 py-2 text-center text-xs font-medium text-blue-700 bg-blue-50 uppercase tracking-wider border-r">
                          신청 등급
                        </th>
                        <th colSpan={3} className="px-3 py-2 text-center text-xs font-medium text-green-700 bg-green-50 uppercase tracking-wider border-r">
                          확정 등급
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r">
                          신청<br/>만점
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r">
                          실제<br/>달성
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-purple-600 uppercase tracking-wider border-r">
                          달성률
                        </th>
                        <th rowSpan={2} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                          직원당<br/>평균
                        </th>
                      </tr>
                      <tr>
                        <th className="px-2 py-2 text-center text-xs font-medium text-blue-600 bg-blue-50 uppercase">S</th>
                        <th className="px-2 py-2 text-center text-xs font-medium text-blue-600 bg-blue-50 uppercase">A</th>
                        <th className="px-2 py-2 text-center text-xs font-medium text-blue-600 bg-blue-50 uppercase border-r">B</th>
                        <th className="px-2 py-2 text-center text-xs font-medium text-green-600 bg-green-50 uppercase">S</th>
                        <th className="px-2 py-2 text-center text-xs font-medium text-green-600 bg-green-50 uppercase">A</th>
                        <th className="px-2 py-2 text-center text-xs font-medium text-green-600 bg-green-50 uppercase border-r">B</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {leadershipMetrics.map((metric, index) => (
                        <tr key={metric.manager_id} className="hover:bg-gray-50">
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center text-gray-900 font-bold border-r">
                            {index + 1}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center font-medium text-gray-900 border-r">
                            {metric.manager_name}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center text-gray-600 border-r">
                            {metric.center}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center text-gray-600 border-r">
                            {metric.department}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center text-gray-900 border-r">
                            {metric.employee_count}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center text-gray-900 border-r">
                            {metric.total_projects}
                          </td>

                          {/* 신청 등급 */}
                          <td className="px-2 py-3 whitespace-nowrap text-sm text-center bg-blue-50">
                            {metric.target_s_count > 0 ? (
                              <span className="font-medium text-blue-700">{metric.target_s_count}</span>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>
                          <td className="px-2 py-3 whitespace-nowrap text-sm text-center bg-blue-50">
                            {metric.target_a_count > 0 ? (
                              <span className="font-medium text-blue-700">{metric.target_a_count}</span>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>
                          <td className="px-2 py-3 whitespace-nowrap text-sm text-center bg-blue-50 border-r">
                            {metric.target_b_count > 0 ? (
                              <span className="font-medium text-blue-700">{metric.target_b_count}</span>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>

                          {/* 확정 등급 */}
                          <td className="px-2 py-3 whitespace-nowrap text-sm text-center bg-green-50">
                            {metric.final_s_count > 0 ? (
                              <div>
                                <div className="font-medium text-green-700">{metric.final_s_count}</div>
                                <div className="text-xs text-gray-500">{metric.final_s_avg_score.toFixed(0)}점</div>
                              </div>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>
                          <td className="px-2 py-3 whitespace-nowrap text-sm text-center bg-green-50">
                            {metric.final_a_count > 0 ? (
                              <div>
                                <div className="font-medium text-green-700">{metric.final_a_count}</div>
                                <div className="text-xs text-gray-500">{metric.final_a_avg_score.toFixed(0)}점</div>
                              </div>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>
                          <td className="px-2 py-3 whitespace-nowrap text-sm text-center bg-green-50 border-r">
                            {metric.final_b_count > 0 ? (
                              <div>
                                <div className="font-medium text-green-700">{metric.final_b_count}</div>
                                <div className="text-xs text-gray-500">{metric.final_b_avg_score.toFixed(0)}점</div>
                              </div>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>

                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center font-medium text-gray-900 border-r">
                            {metric.target_max_score.toFixed(2)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center font-semibold text-blue-600 border-r">
                            {metric.actual_score.toFixed(2)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center border-r">
                            <span className={`font-bold text-lg ${
                              metric.achievement_rate >= 80 ? 'text-green-600' :
                              metric.achievement_rate >= 60 ? 'text-yellow-600' :
                              'text-red-600'
                            }`}>
                              {metric.achievement_rate.toFixed(1)}%
                            </span>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-sm text-center font-medium text-gray-700">
                            {metric.avg_per_employee.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 설명 */}
            {leadershipMetrics.length > 0 && (
              <div className="bg-blue-50 rounded-lg p-4">
                <h4 className="text-sm font-semibold text-blue-900 mb-3">📊 계산 방식</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h5 className="text-sm font-semibold text-blue-900 mb-2">기본 정보</h5>
                    <ul className="text-sm text-blue-800 space-y-1">
                      <li>• <strong>등급별 가중치:</strong> S=1.0, A=0.8, B=0.65, C=0.5, D=0.3</li>
                      <li>• <strong>신청 등급:</strong> 직원이 처음 프로젝트 신청 시 선택한 등급 (target_grade)</li>
                      <li>• <strong>확정 등급:</strong> 등급심사 후 최종 결정된 등급 (final_grade)</li>
                      <li>• <strong>실적평가 점수:</strong> 등급평가 평균 점수 (avg_score)</li>
                      <li>• <strong>대상:</strong> 승인/완료 상태 프로젝트만 포함 (대기 제외)</li>
                      <li>• <strong>범위:</strong> Level 1 직원의 프로젝트만 포함 (실센터장 본인 제외)</li>
                    </ul>
                  </div>
                  <div>
                    <h5 className="text-sm font-semibold text-blue-900 mb-2">점수 계산</h5>
                    <ul className="text-sm text-blue-800 space-y-1">
                      <li>• <strong>신청 기준 만점:</strong> 신청 등급 가중치의 합 (100% 달성 가정)</li>
                      <li className="ml-4 text-xs text-blue-700">예: S급 2개 + A급 3개 = 1.0×2 + 0.8×3 = 4.4점</li>
                      <li>• <strong>실제 달성점수:</strong> 확정 등급 가중치 × (실적평가점수 / 100)의 합</li>
                      <li className="ml-4 text-xs text-blue-700">예: A등급(확정) 80점 = 0.8 × 0.8 = 0.64점</li>
                      <li>• <strong>달성률:</strong> (실제 달성점수 / 신청 기준 만점) × 100%</li>
                      <li className="ml-4 text-xs text-blue-700">
                        <span className="text-green-600">≥ 80%: 우수</span> /
                        <span className="text-yellow-600"> 60-80%: 보통</span> /
                        <span className="text-red-600"> &lt; 60%: 미흡</span>
                      </li>
                      <li>• <strong>직원당 평균:</strong> 실제 달성점수 ÷ 소속 직원 수</li>
                    </ul>
                  </div>
                </div>
                <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded">
                  <p className="text-xs text-yellow-800">
                    <strong>💡 평가 기준:</strong> 달성률이 낮다는 것은 무분별하게 높은 등급을 신청했거나, 실적 관리가 소홀함을 의미합니다.
                    달성률이 높을수록 적절한 프로젝트 관리와 실적 달성이 우수함을 나타냅니다.
                  </p>
                </div>
              </div>
            )}
              </div>
            </div>

            {/* ✅ 기존 수동 입력 리더십 평가 섹션 */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6">
                <h4 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
                  <Users className="h-5 w-5 mr-2 text-purple-600" />
                  실센터장별 리더십 평가 (수동 입력)
                </h4>

                {/* 실센터장 목록 */}
                {loadingLeadership ? (
                  <div className="p-12 text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-4"></div>
                    <p className="text-gray-600">실센터장 목록을 불러오는 중...</p>
                  </div>
                ) : level3Users.length === 0 ? (
                  <div className="p-12 text-center">
                    <Crown className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">실센터장이 없습니다</h3>
                    <p className="text-gray-600">Level 3 사용자가 등록되어 있지 않습니다.</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* 실센터장 카드 목록 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {level3Users.map(user => {
                        const userScores = leadershipScores[user.id] || {};
                        const totalScore = Object.values(userScores).reduce((sum: number, score: any) => sum + (score || 0), 0);

                        return (
                          <div key={user.id} className="bg-white border rounded-lg shadow-sm hover:shadow-md transition-shadow">
                            <div className="p-4">
                              <div className="flex items-center justify-between mb-3">
                                <div>
                                  <h4 className="font-medium text-gray-900">{user.name}</h4>
                                  <p className="text-sm text-gray-500">{user.department}</p>
                                  {user.center && (
                                    <p className="text-xs text-gray-400">{user.center}</p>
                                  )}
                                </div>
                                <div className="text-right">
                                  <div className={`text-lg font-bold ${totalScore >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    {totalScore >= 0 ? '+' : ''}{totalScore}점
                                  </div>
                                  <div className="text-xs text-gray-500">총합</div>
                                </div>
                              </div>

                              <button
                                onClick={() => setSelectedUser(selectedUser?.id === user.id ? null : user)}
                                className={`w-full px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                                  selectedUser?.id === user.id
                                    ? 'bg-purple-100 text-purple-800 border border-purple-300'
                                    : 'bg-purple-600 text-white hover:bg-purple-700'
                                }`}
                              >
                                {selectedUser?.id === user.id ? '평가 닫기' : '리더십 평가하기'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* 선택된 사용자 평가 폼 */}
                    {selectedUser && (
                      <div className="bg-gray-50 border border-gray-200 rounded-lg p-6">
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="text-lg font-medium text-gray-900">
                            {selectedUser.name} 리더십 평가
                          </h4>
                          <span className="text-sm text-gray-500">
                            {selectedUser.department} {selectedUser.center && `• ${selectedUser.center}`}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {[
                            { key: 'workload_management', label: '소속직원 업무비율 적정성', min: -5, max: 5 },
                            { key: 'overtime_management', label: '연차초과근무등관리', min: -5, max: 5 },
                            { key: 'safety_management', label: '안전관리', min: -5, max: 5 },
                            { key: 'integrity_management', label: '부정부패', min: -10, max: 5 },
                            { key: 'ai_education', label: 'AI연계교육', min: -3, max: 5 }
                          ].map(item => {
                            const currentScore = leadershipScores[selectedUser.id]?.[item.key] || 0;

                            return (
                              <div key={item.key} className="bg-white p-4 rounded-lg border">
                                <div className="flex items-center justify-between mb-2">
                                  <label className="text-sm font-medium text-gray-700">
                                    {item.label}
                                  </label>
                                  <span className={`text-sm font-bold ${currentScore >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    {currentScore >= 0 ? '+' : ''}{currentScore}점
                                  </span>
                                </div>
                                <select
                                  value={currentScore}
                                  onChange={(e) => {
                                    const newScore = parseInt(e.target.value);
                                    setLeadershipScores(prev => ({
                                      ...prev,
                                      [selectedUser.id]: {
                                        ...prev[selectedUser.id],
                                        [item.key]: newScore
                                      }
                                    }));
                                  }}
                                  className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                >
                                  {Array.from({ length: item.max - item.min + 1 }, (_, i) => {
                                    const value = item.min + i;
                                    return (
                                      <option key={value} value={value}>
                                        {value >= 0 ? '+' : ''}{value}점
                                      </option>
                                    );
                                  })}
                                </select>
                              </div>
                            );
                          })}
                        </div>

                        <div className="mt-6 flex justify-end space-x-3">
                          <button
                            onClick={() => setSelectedUser(null)}
                            className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                          >
                            취소
                          </button>
                          <button
                            onClick={() => {
                              const scores = leadershipScores[selectedUser.id] || {
                                workload_management: 0,
                                overtime_management: 0,
                                safety_management: 0,
                                integrity_management: 0,
                                ai_education: 0
                              };
                              saveLeadershipEvaluation(selectedUser.id, scores);
                            }}
                            disabled={savingLeadership}
                            className="px-4 py-2 bg-purple-600 text-white rounded-md text-sm font-medium hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {savingLeadership ? '저장 중...' : '저장'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          // ✅ 기본 설정 탭들 (project, system)
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">
                {activeTab === 'project' ? '프로젝트 설정' : '시스템 설정'}
              </h3>
            </div>
            <div className="p-6">
              <div className="space-y-6">
                {filteredConfigs.map((config, index) => (
                  <div key={config.key} className={`pb-6 ${index < filteredConfigs.length - 1 ? 'border-b border-gray-200' : ''}`}>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                      <div className="flex-1">
                        <label className="block text-sm font-medium text-gray-900 mb-1">
                          {config.label}
                        </label>
                        <p className="text-sm text-gray-500 mb-3">
                          {config.description}
                        </p>
                      </div>
                      <div className="flex-shrink-0 w-full sm:w-80">
                        {renderSettingInput(config)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ✅ 수정: evaluation, results, leadership 탭이 아닐 때만 저장 버튼 표시 */}
        {activeTab !== 'evaluation' && activeTab !== 'results' && activeTab !== 'leadership' && (
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 rounded-b-lg">
              <div className="flex justify-end space-x-3">
                <button
                  onClick={fetchSettings}
                  disabled={saving}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  새로고침
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={saving}
                  className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      저장 중...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      설정 저장
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 등급 평가 세션 생성/수정 모달 */}
        {showSessionForm && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 transition-opacity" onClick={() => setShowSessionForm(false)}>
                <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
              </div>

              <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="mb-4">
                    <h3 className="text-lg font-medium text-gray-900 flex items-center">
                      <Star className="h-5 w-5 mr-2 text-purple-600" />
                      {editingSession ? '등급 평가 세션 수정' : '새 등급 평가 세션 생성'}
                    </h3>
                  </div>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">세션 이름</label>
                      <input
                        type="text"
                        value={sessionFormData.name}
                        onChange={(e) => setSessionFormData({...sessionFormData, name: e.target.value})}
                        placeholder="예: 2024년 상반기 프로젝트 평가"
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">연도</label>
                      <input
                        type="number"
                        value={sessionFormData.year}
                        onChange={(e) => setSessionFormData({...sessionFormData, year: parseInt(e.target.value)})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <label className="block text-sm font-medium text-gray-700">평가 진행 여부</label>
                      <button
                        type="button"
                        onClick={() => setSessionFormData({...sessionFormData, is_open: !sessionFormData.is_open})}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full ${
                          sessionFormData.is_open ? 'bg-indigo-600' : 'bg-gray-200'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                            sessionFormData.is_open ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <label className="block text-sm font-medium text-gray-700">평가 완료 여부</label>
                      <button
                        type="button"
                        onClick={() => setSessionFormData({...sessionFormData, is_finalized: !sessionFormData.is_finalized})}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full ${
                          sessionFormData.is_finalized ? 'bg-indigo-600' : 'bg-gray-200'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                            sessionFormData.is_finalized ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
                
                <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                  <button
                    type="button"
                    onClick={editingSession ? handleUpdateSession : handleCreateSession}
                    className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-purple-600 text-base font-medium text-white hover:bg-purple-700 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                    {editingSession ? '수정' : '생성'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSessionForm(false)}
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                    취소
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ✅ 새로 추가: 실적 평가 세션 생성 모달 */}
        {showPerformanceSessionForm && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 transition-opacity" onClick={() => setShowPerformanceSessionForm(false)}>
                <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
              </div>

              <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="mb-4">
                    <h3 className="text-lg font-medium text-gray-900 flex items-center">
                      <TrendingUp className="h-5 w-5 mr-2 text-green-600" />
                      새 실적 평가 세션 생성
                    </h3>
                  </div>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">세션 이름</label>
                      <input
                        type="text"
                        value={performanceSessionFormData.name}
                        onChange={(e) => setPerformanceSessionFormData({...performanceSessionFormData, name: e.target.value})}
                        placeholder="예: 2024년 프로젝트 실적평가"
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">연도</label>
                      <input
                        type="number"
                        value={performanceSessionFormData.year}
                        onChange={(e) => setPerformanceSessionFormData({...performanceSessionFormData, year: parseInt(e.target.value)})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    {/* ⭐ 추가: 세션 타입 선택 */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">세션 타입</label>
                      <select
                        value={performanceSessionFormData.session_type}
                        onChange={(e) => setPerformanceSessionFormData({
                          ...performanceSessionFormData,
                          session_type: e.target.value as 'performance' | 'employee_performance',
                          phase: 1 // 타입 변경 시 phase 초기화
                        })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                      >
                        <option value="performance">실센터장 성과평가</option>
                        <option value="employee_performance">직원 실적평가</option>
                      </select>
                    </div>

                    {/* ⭐⭐⭐ [수정 2025-10-17] 모든 세션 타입에 Phase 선택 적용 */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">평가 단계</label>
                      <select
                        value={performanceSessionFormData.phase}
                        onChange={(e) => setPerformanceSessionFormData({
                          ...performanceSessionFormData,
                          phase: parseInt(e.target.value)
                        })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                      >
                        <option value={1}>1차 평가</option>
                        <option value={2}>2차 평가</option>
                      </select>
                      <p className="mt-1 text-xs text-gray-500">
                        {performanceSessionFormData.session_type === 'employee_performance'
                          ? (performanceSessionFormData.phase === 1
                              ? '실센터장(Level 3)이 소속 직원의 프로젝트 실적을 평가합니다.'
                              : '본부장(Level 4)이 소속 센터 직원에게 가감점을 부여합니다.')
                          : (performanceSessionFormData.phase === 1
                              ? '본부장(Level 4)이 실센터장의 성과계약 프로젝트를 평가합니다.'
                              : '원장(Level 5)이 모든 실센터장에게 가감점을 부여합니다.')}
                      </p>
                    </div>
                  </div>
                </div>
                
                <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                  <button
                    type="button"
                    onClick={handleCreatePerformanceSession}
                    className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-green-600 text-base font-medium text-white hover:bg-green-700 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                    생성
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPerformanceSessionForm(false)}
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                    취소
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminControl;
