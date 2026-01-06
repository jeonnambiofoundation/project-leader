import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import ProjectWeightManager from '../lib/ProjectWeightManager';
import { useParams, useNavigate } from 'react-router-dom';
import { useSystemSettings } from '../hooks/useSystemSettings';
// ⭐⭐⭐ [추가 2025-12-22] 평가 결과 공개 관리
import { canViewContributionWeights, isAdmin } from '../lib/EvaluationResultsAccess';
import {
  ArrowLeft,
  Calendar,
  Users,
  Target,
  TrendingUp,
  Edit,
  Save,
  X,
  CheckCircle,
  Clock,
  AlertCircle,
  Percent,
  MessageSquare,
  Send,
  Paperclip,
  Reply,
  Bell,
  User,
  FileText,
  Image,
  ChevronDown,
  ChevronUp,
  Download,
  Trash2,
  Award,
  ChevronLeft,
  Home,
  FileUp,
  FileCheck,
  Star,
  ThumbsUp,
  BarChart3,
  FileQuestion,
  Lock // ⭐⭐⭐ [추가 2025-12-22] 잠금 아이콘
} from 'lucide-react';

interface Project {
  id: string;
  title: string;
  description: string;
  pl_id: string;
  start_date: string;
  end_date: string;
  progress: number;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  target_score: number;
  target_grade: string;
  actual_score: number;
  admin_evaluation: number;
  created_at: string;
  evaluation_grade?: string;
  // ✅ 새로 추가: 실적 파일 관련 필드
  performance_file_url?: string;
  performance_file_name?: string;
  performance_file_size?: number;
  performance_file_uploaded_at?: string;
  users: {
    name: string;
    department: string;
    center: string;
  };
}

interface ProjectMember {
  id: string;
  user_id: string;
  role: 'pl' | 'member';
  contribution_weight: number;
  personal_weight: number;
  users: {
    name: string;
    department: string;
    center: string;
  };
}

interface User {
  id: string;
  name: string;
  department: string;
  center: string;
}

interface Comment {
  id: string;
  project_id: string;
  author_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  author: {
    name: string;
    department: string;
    center: string;
  };
  comment_files: CommentFile[];
  comment_replies: Reply[];
}

interface Reply {
  id: string;
  comment_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author: {
    name: string;
    department: string;
    center: string;
  };
  comment_files: CommentFile[];
}

interface CommentFile {
  id: string;
  comment_id?: string;
  reply_id?: string;
  file_name: string;
  file_type: string;
  file_size: number;
  file_url: string;
  storage_path: string;
}

interface Notification {
  id: string;
  user_id: string;
  project_id: string;
  comment_id?: string;
  reply_id?: string;
  type: 'comment' | 'reply' | 'mention';
  message: string;
  read: boolean;
  created_at: string;
}

// ⭐⭐⭐ [추가 2025-10-17] 실적평가 내역 인터페이스
interface PerformanceEvaluation {
  id: string;
  project_id: string;
  score: number;
  comment: string;
  session_id: string;
  created_at: string;
}

const ProjectDetail: React.FC = () => {
  const { user } = useAuth();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // ✅ 새로 수정: 기여율 조정 설정을 직접 DB에서 조회
  const [contributionAdjustmentEnabled, setContributionAdjustmentEnabled] = useState(false);
  // ✅ 새로 추가: 실적 파일 업로드 활성화 Hook
  const { isPerformanceUploadEnabled, isAppealsActive } = useSystemSettings();

  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  // ✅ 새로 추가: 파일 업로드 관련 State
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [editingProject, setEditingProject] = useState(false);
  const [editingTeamMembers, setEditingTeamMembers] = useState(false);
  const [editData, setEditData] = useState({
    progress: 0,
    actual_score: 0,
    admin_evaluation: 0
  });
  const [projectEditData, setProjectEditData] = useState({
    title: '',
    description: '',
    target_score: 0,
    target_grade: '',
    start_date: '',
    end_date: ''
  });
  const [membersEditData, setMembersEditData] = useState<ProjectMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [newMemberWeight, setNewMemberWeight] = useState(0.5);
  // ✅ 복구: 프로젝트 비중 편집 상태 추가
  const [editingWeight, setEditingWeight] = useState(false);
  const [personalWeight, setPersonalWeight] = useState(0);
  const [weightSummary, setWeightSummary] = useState({
    totalWeight: 0,
    availableWeight: 100,
    canSet: true,
    error: '',
    newTotalWeight: 0
  });
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [expandedComments, setExpandedComments] = useState<{[key: string]: boolean}>({});
  const [showComments, setShowComments] = useState(true);
  const [uploading, setUploading] = useState(false);
  // ⭐⭐⭐ [추가 2025-10-17] 실적평가 내역 State
  const [performanceEvaluations, setPerformanceEvaluations] = useState<PerformanceEvaluation[]>([]);
  // ✅ 새로 추가: 이의신청 관련 State
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [appealContent, setAppealContent] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [hasExistingAppeal, setHasExistingAppeal] = useState(false);
  const [adjustmentScore, setAdjustmentScore] = useState<number | null>(null);
  // ⭐⭐⭐ [추가 2025-12-22] 기여율 공개 권한 State
  const [canShowContributions, setCanShowContributions] = useState(false);
  const [isUserAdmin, setIsUserAdmin] = useState(false);

  // ✅ 새로 추가: 기여율 조정 설정 조회 함수
  const fetchContributionSetting = async () => {
    console.log('fetchContributionSetting 함수 실행 시작');
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('setting_value')
        .eq('setting_key', 'contribution_adjustment_enabled')
        .single();

      console.log('DB 조회 결과:', { data, error });

      if (error && error.code !== 'PGRST116') {
        console.error('기여율 조정 설정 조회 오류:', error);
        return;
      }

      const isEnabled = data?.setting_value === 'true';
      setContributionAdjustmentEnabled(isEnabled);
      console.log('기여율 조정 설정 조회 결과:', isEnabled, 'DB값:', data?.setting_value);
    } catch (error) {
      console.error('기여율 조정 설정 조회 중 오류:', error);
      setContributionAdjustmentEnabled(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchProject();
      fetchMembers();
      fetchAllUsers();
      fetchPersonalWeight();
      fetchContributionSetting(); // ✅ 새로 추가: 기여율 조정 설정 조회
      fetchComments();
      fetchNotifications();
      fetchPerformanceEvaluations(); // ⭐⭐⭐ [추가 2025-10-17] 실적평가 내역 조회
      checkAppealEligibility(); // ✅ 새로 추가: 이의신청 가능 여부 조회
    }
  }, [id, user?.id]);

  // ⭐⭐⭐ [추가 2025-12-22] 기여율 공개 권한 확인
  useEffect(() => {
    const checkContributionPermissions = async () => {
      if (!user?.id) return;

      try {
        const [canView, adminStatus] = await Promise.all([
          canViewContributionWeights(),
          isAdmin(user.id)
        ]);

        setCanShowContributions(canView);
        setIsUserAdmin(adminStatus);

        console.log('기여율 공개 권한:', { canView, adminStatus });
      } catch (error) {
        console.error('기여율 공개 권한 확인 오류:', error);
        setCanShowContributions(false);
        setIsUserAdmin(false);
      }
    };

    checkContributionPermissions();
  }, [user?.id]);

  // ✅ 새로 수정: 평가 등급 조회 함수 - 간단한 쿼리로 변경
  const fetchEvaluationGrade = async (projectId: string): Promise<string | null> => {
    try {
      const { data, error } = await supabase
        .from('project_results')
        .select('final_grade')
        .eq('project_id', projectId)
        .limit(1)
        .maybeSingle();

      if (error) {
        console.warn('Error fetching evaluation grade:', error);
        return null;
      }

      return data?.final_grade || null;
    } catch (error) {
      console.warn('Error in fetchEvaluationGrade:', error);
      return null;
    }
  };

  const fetchProject = async () => {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select(`
          *,
          users (name, department, center)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;

      const evaluationGrade = await fetchEvaluationGrade(data.id);
      const projectWithEvaluation = { ...data, evaluation_grade: evaluationGrade };

      setProject(projectWithEvaluation);
      setEditData({
        progress: data.progress,
        actual_score: data.actual_score,
        admin_evaluation: data.admin_evaluation
      });
      setProjectEditData({
        title: data.title,
        description: data.description,
        target_score: data.target_score,
        target_grade: data.target_grade,
        start_date: data.start_date,
        end_date: data.end_date
      });
    } catch (error) {
      console.error('Error fetching project:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMembers = async () => {
    try {
      const { data, error } = await supabase
        .from('project_members')
        .select(`
          *,
          users (name, department, center)
        `)
        .eq('project_id', id)
        .order('role', { ascending: false });

      if (error) throw error;
      setMembers(data || []);
    } catch (error) {
      console.error('Error fetching members:', error);
    }
  };

  const fetchAllUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, department, center')
        .order('department', { ascending: true })
        .order('name', { ascending: true });

      if (error) throw error;
      setAllUsers(data || []);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const fetchPersonalWeight = async () => {
    if (!user?.id || !id) return;

    try {
      const weight = await ProjectWeightManager.getProjectWeight(user.id, id);
      setPersonalWeight(weight);

      const summary = await ProjectWeightManager.canSetWeight(user.id, id, weight);
      setWeightSummary(summary);
    } catch (error) {
      console.error('Error fetching personal weight:', error);
    }
  };

  // ✅ 복구: 프로젝트 비중 편집 관련 함수들
  const handleWeightChange = async (newWeight: number) => {
    setPersonalWeight(newWeight);

    if (!user?.id || !id) return;

    try {
      const validation = await ProjectWeightManager.canSetWeight(user.id, id, newWeight);
      setWeightSummary(validation);
    } catch (error) {
      setWeightSummary({
        totalWeight: 0,
        availableWeight: 0,
        canSet: false,
        error: (error as Error).message,
        newTotalWeight: 0
      });
    }
  };

  const handleWeightUpdate = async () => {
    if (!user?.id || !id) return;

    try {
      const result = await ProjectWeightManager.setProjectWeight(user.id, id, personalWeight);

      if (result.success) {
        setWeightSummary({
          totalWeight: result.newTotalWeight,
          availableWeight: result.availableWeight,
          canSet: true,
          error: '',
          newTotalWeight: result.newTotalWeight
        });
        setEditingWeight(false);
        alert(`개인 비중이 ${personalWeight}%로 설정되었습니다.`);

        await fetchMembers();
      }
    } catch (error) {
      alert((error as Error).message);
      console.error('Error updating personal weight:', error);
    }
  };

  const fetchComments = async () => {
    try {
      const { data, error } = await supabase
        .from('project_comments')
        .select(`
          *,
          author:users (name, department, center),
          comment_files (*),
          comment_replies (
            *,
            author:users (name, department, center),
            comment_files (*)
          )
        `)
        .eq('project_id', id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setComments(data || []);
    } catch (error) {
      console.error('Error fetching comments:', error);
    }
  };

  const fetchNotifications = async () => {
    if (!user?.id) return;

    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .eq('project_id', id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setNotifications(data || []);
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  // ⭐⭐⭐ [추가 2025-10-17] 실적평가 내역 조회 함수
  const fetchPerformanceEvaluations = async () => {
    if (!id) return;

    try {
      const { data, error } = await supabase
        .from('project_evaluations')
        .select('id, project_id, score, comment, session_id, created_at')
        .eq('project_id', id)
        .order('created_at', { ascending: true }); // 오래된 평가부터 표시

      if (error) throw error;
      setPerformanceEvaluations(data || []);
    } catch (error) {
      console.error('Error fetching performance evaluations:', error);
    }
  };

  // ✅ 새로 추가: 이의신청 가능 여부 및 기존 이의신청 조회
  const checkAppealEligibility = async () => {
    if (!user?.id || !id) return;

    try {
      // 1. 기존 이의신청 확인
      const { data: existingAppeal, error: appealError } = await supabase
        .from('appeals')
        .select('id, status')
        .eq('user_id', user.id)
        .eq('project_id', id)
        .eq('is_active', true)
        .maybeSingle();

      if (appealError && appealError.code !== 'PGRST116') {
        console.error('Error checking existing appeal:', appealError);
      }

      setHasExistingAppeal(!!existingAppeal);

      // 2. 2차 조정평가 점수 조회 (adjustment_evaluations 테이블)
      const { data: adjustmentData, error: adjustmentError } = await supabase
        .from('adjustment_evaluations')
        .select('adjustment_score, adjustment_points')
        .eq('user_id', user.id)
        .eq('project_id', id)
        .maybeSingle();

      if (adjustmentError && adjustmentError.code !== 'PGRST116') {
        console.error('Error fetching adjustment score:', adjustmentError);
      }

      if (adjustmentData) {
        setAdjustmentScore(adjustmentData.adjustment_score);
      }

    } catch (error) {
      console.error('Error checking appeal eligibility:', error);
    }
  };

  // ✅ 새로 추가: 이의신청 제출
  const handleSubmitAppeal = async () => {
    if (!user || !project || !id) return;

    if (!appealContent.trim()) {
      alert('이의신청 내용을 입력해주세요.');
      return;
    }

    if (hasExistingAppeal) {
      alert('이미 이의신청을 제출하셨습니다.');
      return;
    }

    if (!confirm('이의신청을 제출하시겠습니까?\n제출 후에는 수정할 수 없습니다.')) {
      return;
    }

    try {
      setAppealSubmitting(true);

      // 최종 점수 및 등급 조회
      const { data: resultData } = await supabase
        .from('project_results')
        .select('first_evaluation_score, final_score, final_grade')
        .eq('user_id', user.id)
        .eq('project_id', id)
        .maybeSingle();

      // 가감점 조회
      const { data: adjustmentData } = await supabase
        .from('adjustment_evaluations')
        .select('adjustment_score, adjustment_points')
        .eq('user_id', user.id)
        .eq('project_id', id)
        .maybeSingle();

      // 이의신청 제출
      const { error: insertError } = await supabase
        .from('appeals')
        .insert({
          user_id: user.id,
          user_name: user.name,
          user_level: user.level,
          project_id: id,
          project_name: project.title,
          appeal_content: appealContent.trim(),
          first_evaluation_score: resultData?.first_evaluation_score || null,
          adjustment_score: adjustmentData?.adjustment_score || null,
          adjustment_points: adjustmentData?.adjustment_points || null,
          final_score: resultData?.final_score || null,
          final_grade: resultData?.final_grade || null,
          status: 'submitted',
          is_active: true
        });

      if (insertError) throw insertError;

      alert('이의신청이 제출되었습니다.');
      setShowAppealModal(false);
      setAppealContent('');
      setHasExistingAppeal(true);

    } catch (error) {
      console.error('Error submitting appeal:', error);
      alert(error instanceof Error ? error.message : '이의신청 제출 중 오류가 발생했습니다.');
    } finally {
      setAppealSubmitting(false);
    }
  };

  const handleSave = async () => {
    if (!project || !user) return;

    try {
      const updateData: any = {
        progress: editData.progress,
        updated_at: new Date().toISOString()
      };

      if (editData.progress === 100 && editData.actual_score > 0) {
        updateData.actual_score = editData.actual_score;
        updateData.status = 'completed';
      }

      const { error } = await supabase
        .from('projects')
        .update(updateData)
        .eq('id', project.id);

      if (error) throw error;

      setProject(prev => prev ? { ...prev, ...updateData } : null);
      setEditing(false);
      alert('프로젝트가 성공적으로 업데이트되었습니다.');
    } catch (error) {
      console.error('Error updating project:', error);
      alert('프로젝트 업데이트 중 오류가 발생했습니다.');
    }
  };

  const handleProjectUpdate = async () => {
    try {
      const { error } = await supabase
        .from('projects')
        .update({
          title: projectEditData.title,
          description: projectEditData.description,
          target_score: projectEditData.target_score,
          target_grade: projectEditData.target_grade,
          start_date: projectEditData.start_date,
          end_date: projectEditData.end_date
        })
        .eq('id', id);

      if (error) throw error;

      await fetchProject();
      setEditingProject(false);
      alert('프로젝트 정보가 성공적으로 업데이트되었습니다.');
    } catch (error) {
      console.error('Error updating project:', error);
      alert('프로젝트 업데이트 중 오류가 발생했습니다.');
    }
  };

  const addMember = async () => {
    if (!selectedUserId) {
      alert('추가할 구성원을 선택해주세요.');
      return;
    }

    if (newMemberWeight <= 0 || newMemberWeight > 1) {
      alert('기여도는 0보다 크고 1 이하여야 합니다.');
      return;
    }

    const existingMember = members.find(m => m.user_id === selectedUserId);
    if (existingMember) {
      alert('이미 프로젝트 구성원입니다.');
      return;
    }

    try {
      const selectedUser = allUsers.find(u => u.id === selectedUserId);
      if (!selectedUser) {
        alert('선택된 사용자를 찾을 수 없습니다.');
        return;
      }

      const { data, error } = await supabase
        .from('project_members')
        .insert({
          project_id: id,
          user_id: selectedUserId,
          role: 'member',
          contribution_weight: newMemberWeight,
          personal_weight: 0,
          users: {
            name: selectedUser.name,
            department: selectedUser.department,
            center: selectedUser.center
          }
        })
        .select(`
          *,
          users (name, department, center)
        `)
        .single();

      if (error) throw error;

      setMembers(prev => [...prev, data]);
      setSelectedUserId('');
      setNewMemberWeight(0.5);
      alert('구성원이 성공적으로 추가되었습니다.');
    } catch (error) {
      console.error('Error adding member:', error);
      alert('구성원 추가 중 오류가 발생했습니다.');
    }
  };

  const updateMemberWeight = (memberId: string, weight: number) => {
    setMembersEditData(prev =>
      prev.map(member =>
        member.id === memberId
          ? { ...member, contribution_weight: weight }
          : member
      )
    );
  };

  const removeMember = async (memberId: string) => {
    const memberToRemove = members.find(m => m.id === memberId);
    if (memberToRemove?.role === 'pl') {
      alert('PL은 제거할 수 없습니다.');
      return;
    }

    if (confirm('정말로 이 구성원을 제거하시겠습니까?')) {
      try {
        const { error } = await supabase
          .from('project_members')
          .delete()
          .eq('id', memberId);

        if (error) throw error;

        await fetchMembers();
        alert('구성원이 성공적으로 제거되었습니다.');
      } catch (error) {
        console.error('Error removing member:', error);
        alert('구성원 제거 중 오류가 발생했습니다.');
      }
    }
  };

  const handleTeamMembersUpdate = async () => {
    try {
      const invalidMembers = membersEditData.filter(member => member.contribution_weight <= 0 || member.contribution_weight > 1);
      if (invalidMembers.length > 0) {
        alert('모든 팀원의 기여도는 0보다 크고 1 이하여야 합니다.');
        return;
      }

      const updates = membersEditData.map(member => ({
        id: member.id,
        project_id: id,
        user_id: member.user_id,
        role: member.role,
        contribution_weight: member.contribution_weight
      }));

      const { error: updateError } = await supabase
        .from('project_members')
        .upsert(updates);

      if (updateError) throw updateError;

      const plMember = membersEditData.find(m => m.role === 'pl');
      if (plMember) {
        const { error: updatePLError } = await supabase
          .from('project_members')
          .update({ contribution_weight: plMember.contribution_weight })
          .eq('project_id', project.id)
          .eq('role', 'pl');

        if (updatePLError) throw updatePLError;
      }

      await fetchMembers();
      setEditingTeamMembers(false);
      alert('팀 구성원이 성공적으로 업데이트되었습니다.');
    } catch (error) {
      console.error('Error updating team members:', error);
      alert('팀 구성원 업데이트 중 오류가 발생했습니다.');
    }
  };

  // ✅ 새로 추가: 파일 업로드 핸들러
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // 파일 타입 검증
    if (file.type !== 'application/pdf') {
      setUploadError('2MB 이하 PDF만 업로드 가능합니다');
      return;
    }

    // 파일 크기 검증 (2MB = 2 * 1024 * 1024 bytes)
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('2MB 이하 PDF만 업로드 가능합니다');
      return;
    }

    setUploadingFile(true);
    setUploadError('');

    try {
      // Supabase Storage에 업로드
      const fileName = `${project?.id}_${Date.now()}.pdf`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('project-performance-files')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // Public URL 가져오기
      const { data: urlData } = supabase.storage
        .from('project-performance-files')
        .getPublicUrl(fileName);

      // projects 테이블 업데이트
      const { error: updateError } = await supabase
        .from('projects')
        .update({
          performance_file_url: urlData.publicUrl,
          performance_file_name: file.name,
          performance_file_size: file.size,
          performance_file_uploaded_at: new Date().toISOString()
        })
        .eq('id', project?.id);

      if (updateError) throw updateError;

      // 로컬 상태 업데이트
      setProject(prev => prev ? {
        ...prev,
        performance_file_url: urlData.publicUrl,
        performance_file_name: file.name,
        performance_file_size: file.size,
        performance_file_uploaded_at: new Date().toISOString()
      } : null);

      alert('실적 파일이 업로드되었습니다.');
    } catch (error) {
      console.error('File upload error:', error);
      setUploadError('파일 업로드 중 오류가 발생했습니다.');
    } finally {
      setUploadingFile(false);
      // input 초기화
      event.target.value = '';
    }
  };

  // ✅ 새로 추가: 파일 삭제
  const handleFileDelete = async () => {
    if (!confirm('실적 파일을 삭제하시겠습니까?')) return;

    try {
      // Storage에서 파일 삭제
      if (project?.performance_file_url) {
        const fileName = project.performance_file_url.split('/').pop();
        if (fileName) {
          await supabase.storage
            .from('project-performance-files')
            .remove([fileName]);
        }
      }

      // DB 업데이트
      const { error } = await supabase
        .from('projects')
        .update({
          performance_file_url: null,
          performance_file_name: null,
          performance_file_size: null,
          performance_file_uploaded_at: null
        })
        .eq('id', project?.id);

      if (error) throw error;

      // 로컬 상태 업데이트
      setProject(prev => prev ? {
        ...prev,
        performance_file_url: undefined,
        performance_file_name: undefined,
        performance_file_size: undefined,
        performance_file_uploaded_at: undefined
      } : null);

      alert('실적 파일이 삭제되었습니다.');
    } catch (error) {
      console.error('File delete error:', error);
      alert('파일 삭제 중 오류가 발생했습니다.');
    }
  };

  // ✅ 새로 추가: 파일 다운로드
  const handleFileDownload = () => {
    if (project?.performance_file_url) {
      window.open(project.performance_file_url, '_blank');
    }
  };

  // ⭐⭐⭐ [추가 2025-11-21] 댓글 등록 함수
  const submitComment = async () => {
    if (!newComment.trim() || !user || !id) return;

    setUploading(true);
    try {
      // 1. 댓글 저장
      const { data: commentData, error: commentError } = await supabase
        .from('project_comments')
        .insert({
          project_id: id,
          author_id: user.id,
          content: newComment.trim()
        })
        .select('id')
        .single();

      if (commentError) throw commentError;

      // 2. 첨부파일 업로드 (있는 경우)
      if (attachedFiles.length > 0 && commentData) {
        for (const file of attachedFiles) {
          const fileName = `${Date.now()}_${file.name}`;
          const storagePath = `comments/${commentData.id}/${fileName}`;

          // Storage에 파일 업로드
          const { error: uploadError } = await supabase.storage
            .from('comment-files')
            .upload(storagePath, file);

          if (uploadError) {
            console.error('File upload error:', uploadError);
            continue;
          }

          // Public URL 가져오기
          const { data: urlData } = supabase.storage
            .from('comment-files')
            .getPublicUrl(storagePath);

          // comment_files 테이블에 저장
          await supabase.from('comment_files').insert({
            comment_id: commentData.id,
            file_name: file.name,
            file_type: file.type,
            file_size: file.size,
            file_url: urlData.publicUrl,
            storage_path: storagePath
          });
        }
      }

      // 3. 상태 초기화 및 댓글 목록 새로고침
      setNewComment('');
      setAttachedFiles([]);
      await fetchComments();

    } catch (error) {
      console.error('Error submitting comment:', error);
      alert('댓글 등록 중 오류가 발생했습니다.');
    } finally {
      setUploading(false);
    }
  };

  // ⭐⭐⭐ [추가 2025-11-21] 답글 등록 함수
  const submitReply = async (commentId: string) => {
    if (!replyContent.trim() || !user) return;

    setUploading(true);
    try {
      const { error } = await supabase
        .from('comment_replies')
        .insert({
          comment_id: commentId,
          author_id: user.id,
          content: replyContent.trim()
        });

      if (error) throw error;

      // 상태 초기화 및 댓글 목록 새로고침
      setReplyTo(null);
      setReplyContent('');
      await fetchComments();

    } catch (error) {
      console.error('Error submitting reply:', error);
      alert('답글 등록 중 오류가 발생했습니다.');
    } finally {
      setUploading(false);
    }
  };

  const isPL = user?.id === project?.pl_id;
  const canEditProgress = isPL && (project?.status === 'approved' || project?.status === 'completed');
  const canEditProject = isPL && (project?.status === 'pending' || project?.status === 'rejected');
  const canEditWeight = project?.status !== 'completed';
  // ✅ 새로 수정: 팀 구성원 편집은 PL만 가능하고 프로젝트가 완료되지 않은 경우 + 어드민이 활성화한 경우만
  const canEditTeamMembers = isPL && project?.status !== 'completed' && contributionAdjustmentEnabled;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900">프로젝트를 찾을 수 없습니다.</h2>
          <button
            onClick={() => navigate('/dashboard')}
            className="mt-4 inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            대시보드로 돌아가기
          </button>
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
            <div className="flex items-center space-x-3">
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

              <h1 className="text-2xl font-bold text-gray-900">프로젝트 상세</h1>
            </div>

            <div className="flex items-center space-x-2">
              {/* ✅ 복구: 진행률 편집 버튼 */}
              {canEditProgress && (
                <button
                  onClick={() => setEditing(!editing)}
                  className="flex items-center px-3 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                >
                  {editing ? (
                    <>
                      <X className="h-4 w-4 mr-1" />
                      취소
                    </>
                  ) : (
                    <>
                      <Edit className="h-4 w-4 mr-1" />
                      진행률 수정
                    </>
                  )}
                </button>
              )}

              <div className="relative">
                <button
                  onClick={() => setShowNotifications(!showNotifications)}
                  className="p-2 text-gray-400 hover:text-gray-600 relative"
                >
                  <Bell className="h-5 w-5" />
                  {notifications.filter(n => !n.read).length > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 w-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                      {notifications.filter(n => !n.read).length}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* 좌측: 프로젝트 정보 */}
          <div className="lg:col-span-2">
            {/* ✅ 복구: 프로젝트 비중 설정 UI */}
            {editingWeight && (
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-6 mb-6">
                <h3 className="text-lg font-medium text-purple-900 mb-4 flex items-center">
                  <Percent className="h-5 w-5 mr-2" />
                  프로젝트 비중 설정
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-purple-700 mb-2">
                      이 프로젝트가 본인 전체 프로젝트에서 차지하는 비중 (%)
                    </label>
                    <div className="space-y-3">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={personalWeight}
                        onChange={(e) => handleWeightChange(parseFloat(e.target.value) || 0)}
                        className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${
                          weightSummary.canSet
                            ? 'border-purple-300 focus:ring-purple-500 focus:border-transparent'
                            : 'border-red-300 focus:ring-red-500 focus:border-red-300'
                        }`}
                        placeholder="0.0"
                      />

                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        value={personalWeight}
                        onChange={(e) => handleWeightChange(parseFloat(e.target.value))}
                        className="w-full h-2 bg-purple-200 rounded-lg appearance-none cursor-pointer"
                      />
                    </div>

                    {weightSummary.error && (
                      <p className="text-sm text-red-600 mt-2">{weightSummary.error}</p>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="bg-white p-4 rounded-lg border border-purple-200">
                      <h4 className="text-sm font-medium text-purple-700 mb-3">비중 현황</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600">현재 총 비중:</span>
                          <span className="font-medium">{(weightSummary.totalWeight || 0).toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">이 프로젝트 비중:</span>
                          <span className="font-medium text-purple-600">{(personalWeight || 0).toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">설정 후 총 비중:</span>
                          <span className={`font-medium ${weightSummary.canSet ? 'text-green-600' : 'text-red-600'}`}>
                            {((weightSummary.totalWeight || 0) + (personalWeight || 0)).toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">남은 비중:</span>
                          <span className="font-medium text-gray-800">
                            {Math.max(0, 100 - ((weightSummary.totalWeight || 0) + (personalWeight || 0))).toFixed(1)}%
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full transition-all ${
                            weightSummary.totalWeight + personalWeight <= 100
                              ? 'bg-purple-500'
                              : 'bg-red-500'
                          }`}
                          style={{
                            width: `${Math.min(100, weightSummary.totalWeight + personalWeight)}%`
                          }}
                        />
                      </div>
                    </div>

                    <div className="bg-blue-50 p-3 rounded text-xs text-blue-800">
                      💡 프로젝트 비중은 나의 전체 업무에서 이 프로젝트가 차지하는 중요도를 나타냅니다.
                      모든 프로젝트의 비중 합계는 100%를 넘을 수 없습니다.
                    </div>
                  </div>
                </div>

                <div className="flex space-x-3 mt-6">
                  <button
                    onClick={handleWeightUpdate}
                    disabled={!weightSummary.canSet}
                    className={`flex items-center px-4 py-2 rounded-md font-medium ${
                      weightSummary.canSet
                        ? 'bg-purple-600 text-white hover:bg-purple-700'
                        : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    }`}
                  >
                    <Save className="h-4 w-4 mr-1" />
                    비중 저장
                  </button>
                  <button
                    onClick={() => setEditingWeight(false)}
                    className="px-4 py-2 border border-purple-300 text-purple-700 rounded-md hover:bg-purple-50"
                  >
                    취소
                  </button>
                </div>
              </div>
            )}

            {/* 프로젝트 기본 정보 */}
            <div className="bg-white rounded-lg shadow p-6 mb-6">
              <div className="flex justify-between items-start mb-6">
                <div className="flex-1">
                  {editingProject ? (
                    <input
                      type="text"
                      value={projectEditData.title}
                      onChange={(e) => setProjectEditData(prev => ({ ...prev, title: e.target.value }))}
                      className="text-2xl font-bold text-gray-900 border border-gray-300 rounded-md px-3 py-2 w-full"
                    />
                  ) : (
                    <h2 className="text-2xl font-bold text-gray-900 mb-2">{project.title}</h2>
                  )}

                  <div className="flex items-center space-x-4 text-sm text-gray-500 mb-4">
                    <div className="flex items-center">
                      <User className="h-4 w-4 mr-1" />
                      {project.users.name} ({project.users.department} - {project.users.center})
                    </div>
                    <div className="flex items-center">
                      <Calendar className="h-4 w-4 mr-1" />
                      {new Date(project.start_date).toLocaleDateString()} ~ {new Date(project.end_date).toLocaleDateString()}
                    </div>
                  </div>

                  <div className="flex items-center space-x-4 mb-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      project.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                      project.status === 'approved' ? 'bg-green-100 text-green-800' :
                      project.status === 'rejected' ? 'bg-red-100 text-red-800' :
                      'bg-blue-100 text-blue-800'
                    }`}>
                      {project.status === 'pending' ? '승인 대기' :
                       project.status === 'approved' ? '승인됨' :
                       project.status === 'rejected' ? '반려됨' :
                       '완료됨'}
                    </span>

                    {project.evaluation_grade && (
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        project.evaluation_grade === 'S' ? 'bg-purple-100 text-purple-800' :
                        project.evaluation_grade === 'A' ? 'bg-blue-100 text-blue-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        <Award className="h-3 w-3 mr-1" />
                        {project.evaluation_grade}등급
                      </span>
                    )}

                    <div className="text-sm text-gray-500">
                      진행률: {project.progress}%
                    </div>
                  </div>
                </div>

                {canEditProject && !editingProject && !editingTeamMembers && (
                  <button
                    onClick={() => setEditingProject(true)}
                    className="ml-4 inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
                  >
                    <Edit className="h-4 w-4 mr-2" />
                    편집
                  </button>
                )}
              </div>

              {/* 설명 */}
              <div className="mb-6">
                <h4 className="text-sm font-medium text-gray-900 mb-2">프로젝트 설명</h4>
                {editingProject ? (
                  <textarea
                    value={projectEditData.description}
                    onChange={(e) => setProjectEditData(prev => ({ ...prev, description: e.target.value }))}
                    rows={4}
                    className="w-full border border-gray-300 rounded-md px-3 py-2"
                  />
                ) : (
                  <p className="text-gray-700 whitespace-pre-wrap">{project.description}</p>
                )}
              </div>

              {/* 목표 및 실적 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-sm font-medium text-gray-900 mb-2">목표</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">목표 점수:</span>
                      {editingProject ? (
                        <input
                          type="number"
                          value={projectEditData.target_score}
                          onChange={(e) => setProjectEditData(prev => ({ ...prev, target_score: parseFloat(e.target.value) || 0 }))}
                          className="border border-gray-300 rounded px-2 py-1 w-20 text-sm"
                        />
                      ) : (
                        <span className="font-medium text-gray-900">{project.target_score}점</span>
                      )}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">목표 등급:</span>
                      {editingProject ? (
                        <select
                          value={projectEditData.target_grade}
                          onChange={(e) => setProjectEditData(prev => ({ ...prev, target_grade: e.target.value }))}
                          className="border border-gray-300 rounded px-2 py-1 text-sm"
                        >
                          <option value="S">S등급</option>
                          <option value="A">A등급</option>
                          <option value="B">B등급</option>
                        </select>
                      ) : (
                        <span className="font-medium text-gray-900">{project.target_grade}등급</span>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-medium text-gray-900 mb-2">실적</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">실제 점수:</span>
                      {editing ? (
                        <input
                          type="number"
                          value={editData.actual_score}
                          onChange={(e) => setEditData(prev => ({ ...prev, actual_score: parseFloat(e.target.value) || 0 }))}
                          className="border border-gray-300 rounded px-2 py-1 w-20 text-sm"
                        />
                      ) : (
                        <span className="font-medium text-gray-900">{project.actual_score}점</span>
                      )}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">관리자 평가:</span>
                      {editing ? (
                        <input
                          type="number"
                          value={editData.admin_evaluation}
                          onChange={(e) => setEditData(prev => ({ ...prev, admin_evaluation: parseFloat(e.target.value) || 0 }))}
                          className="border border-gray-300 rounded px-2 py-1 w-20 text-sm"
                        />
                      ) : (
                        <span className="font-medium text-gray-900">{project.admin_evaluation}점</span>
                      )}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500">개인 가중치:</span>
                      <span className="font-medium text-gray-900">{personalWeight.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 편집 버튼들 */}
              {(editingProject || editingTeamMembers) && (
                <div className="flex justify-end space-x-3 mt-6 pt-4 border-t">
                  <button
                    onClick={editingProject ? handleProjectUpdate : handleTeamMembersUpdate}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
                  >
                    <Save className="h-4 w-4 mr-2" />
                    저장
                  </button>
                  <button
                    onClick={() => {
                      if (editingProject) {
                        setEditingProject(false);
                        setProjectEditData({
                          title: project.title,
                          description: project.description,
                          target_score: project.target_score,
                          target_grade: project.target_grade,
                          start_date: project.start_date,
                          end_date: project.end_date
                        });
                      } else {
                        setEditingTeamMembers(false);
                        setMembersEditData([...members]);
                      }
                    }}
                    className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                  >
                    <X className="h-4 w-4 mr-2" />
                    취소
                  </button>
                </div>
              )}

              {/* ⭐⭐⭐ [수정 2025-10-20] 실적 파일 업로드 섹션 - 파일이 있거나 업로드 기간이면 표시 */}
              {(project.performance_file_url || isPerformanceUploadEnabled()) && (
                <div className="mt-6 pt-6 border-t">
                  <h4 className="text-lg font-semibold mb-3 flex items-center gap-2">
                    <FileCheck className="w-5 h-5 text-purple-600" />
                    프로젝트 실적 파일
                  </h4>

                  {/* 업로드된 파일 표시 - 항상 다운로드 가능 */}
                  {project.performance_file_url ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between bg-purple-50 p-4 rounded-lg border border-purple-200">
                        <div className="flex items-center gap-3">
                          <FileText className="w-6 h-6 text-red-500" />
                          <div>
                            <p className="font-medium text-gray-900">{project.performance_file_name}</p>
                            <p className="text-sm text-gray-500">
                              {project.performance_file_size && `${(project.performance_file_size / 1024).toFixed(2)} KB`}
                              {project.performance_file_uploaded_at &&
                                ` · ${new Date(project.performance_file_uploaded_at).toLocaleDateString('ko-KR')}`
                              }
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={handleFileDownload}
                            className="flex items-center gap-1 px-3 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors"
                            title="다운로드"
                          >
                            <Download className="w-4 h-4" />
                            <span className="text-sm">다운로드</span>
                          </button>
                          {isPL && (
                            <button
                              onClick={handleFileDelete}
                              className="flex items-center gap-1 px-3 py-2 bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors"
                              title="삭제"
                            >
                              <Trash2 className="w-4 h-4" />
                              <span className="text-sm">삭제</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* ⭐⭐⭐ [수정 2025-10-20] 업로드 버튼 - PL이고 업로드 기간일 때만 표시 */
                    (isPL && isPerformanceUploadEnabled()) ? (
                      <div className="space-y-3">
                        <label className="flex items-center justify-center gap-2 px-4 py-4 bg-purple-600 text-white rounded-lg cursor-pointer hover:bg-purple-700 transition-colors">
                          <FileUp className="w-5 h-5" />
                          <span className="font-medium">
                            {uploadingFile ? '업로드 중...' : '실적 파일 업로드 (PDF, 2MB 이하)'}
                          </span>
                          <input
                            type="file"
                            accept=".pdf"
                            onChange={handleFileUpload}
                            disabled={uploadingFile}
                            className="hidden"
                          />
                        </label>
                        {uploadError && (
                          <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 p-3 rounded-md">
                            <AlertCircle className="w-4 h-4" />
                            <span>{uploadError}</span>
                          </div>
                        )}
                        <p className="text-sm text-gray-500 text-center">
                          프로젝트 실적을 증명할 수 있는 PDF 파일을 업로드하세요
                        </p>
                      </div>
                    ) : (
                      <div className="text-center py-6">
                        <p className="text-gray-500 bg-gray-50 rounded-lg p-4">
                          {isPL
                            ? '실적 파일 업로드 기간이 아닙니다'
                            : '아직 실적 파일이 업로드되지 않았습니다'
                          }
                        </p>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>

            {/* 팀 구성원 */}
            <div className="bg-white rounded-lg shadow p-6 mb-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium text-gray-900 flex items-center">
                  <Users className="h-5 w-5 mr-2 text-blue-600" />
                  팀 구성원
                </h3>
                <div className="flex items-center space-x-3">
                  {canEditWeight && !editingProject && !editing && (
                    <div className="text-sm text-gray-500 bg-yellow-100 px-3 py-1 rounded-full">
                      기여도는 0~1 사이의 값입니다 (예: PL 1.0, 참여자 0.8)
                    </div>
                  )}
                  {/* ✅ 복구: 프로젝트 비중 설정 버튼 */}
                  {canEditWeight && !editingProject && !editingTeamMembers && (
                    <button
                      onClick={() => setEditingWeight(!editingWeight)}
                      className="flex items-center px-3 py-2 border border-purple-300 rounded-md text-sm font-medium text-purple-700 bg-white hover:bg-purple-50"
                    >
                      {editingWeight ? (
                        <>
                          <X className="h-4 w-4 mr-1" />
                          취소
                        </>
                      ) : (
                        <>
                          <Percent className="h-4 w-4 mr-1" />
                          프로젝트 비율 설정
                        </>
                      )}
                    </button>
                  )}
                  {/* ✅ 새로 수정: 팀 구성원만 편집하는 버튼 (PL만 가능) */}
                  {canEditTeamMembers && !editingProject && !editingTeamMembers && (
                    <button
                      onClick={() => {
                        setEditingTeamMembers(true);
                        setMembersEditData([...members]);
                        setSelectedUserId('');
                        setNewMemberWeight(0.5);
                      }}
                      className="flex items-center px-3 py-2 border border-purple-300 rounded-md text-sm font-medium text-purple-700 bg-white hover:bg-purple-50"
                    >
                      <Edit className="h-4 w-4 mr-1" />
                      편집
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {(editingTeamMembers ? membersEditData : members).map((member) => (
                  <div key={member.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                    <div className="flex items-center">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                        member.role === 'pl' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-800'
                      }`}>
                        {member.role === 'pl' ? 'PL' : 'M'}
                      </div>
                      <div className="ml-3">
                        <div className="text-sm font-medium text-gray-900">{member.users.name}</div>
                        <div className="text-sm text-gray-500">{member.users.department} - {member.users.center}</div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3">
                      {editingTeamMembers ? (
                        <>
                          <input
                            type="number"
                            value={member.contribution_weight}
                            onChange={(e) => updateMemberWeight(member.id, parseFloat(e.target.value) || 0)}
                            min="0"
                            max="1"
                            step="0.1"
                            className="w-20 border border-gray-300 rounded px-2 py-1 text-sm"
                          />
                          {member.role !== 'pl' && (
                            <button
                              onClick={() => removeMember(member.id)}
                              className="text-red-600 hover:text-red-800"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </>
                      ) : (
                        // ⭐⭐⭐ [수정 2025-12-22] 기여율 조건부 렌더링
                        <div className="text-sm text-gray-600">
                          {canShowContributions || isUserAdmin ? (
                            <>기여도: {member.contribution_weight}</>
                          ) : (
                            <div className="flex items-center gap-1 text-gray-400">
                              <Lock className="h-3 w-3" />
                              <span>평가 완료 후 공개</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* ⭐⭐⭐ [2025-11-24] 새 구성원 추가 섹션 - 주석처리
               * 공정성 문제로 PL이 기여도 확정 시 새 구성원 추가 기능 비활성화
               * 추후 AdminControl 페이지에서 관리자가 추가할 수 있도록 구현 예정
              {editingTeamMembers && (
                <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                  <h4 className="text-sm font-medium text-gray-900 mb-3">새 구성원 추가</h4>
                  <div className="flex items-end space-x-3">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-gray-700 mb-1">구성원 선택</label>
                      <select
                        value={selectedUserId}
                        onChange={(e) => setSelectedUserId(e.target.value)}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                      >
                        <option value="">선택해주세요</option>
                        {allUsers.filter(u => !members.some(m => m.user_id === u.id)).map(user => (
                          <option key={user.id} value={user.id}>
                            {user.name} ({user.department} - {user.center})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">기여도</label>
                      <input
                        type="number"
                        value={newMemberWeight}
                        onChange={(e) => setNewMemberWeight(parseFloat(e.target.value) || 0.5)}
                        min="0"
                        max="1"
                        step="0.1"
                        className="w-20 border border-gray-300 rounded-md px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      onClick={addMember}
                      className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700"
                    >
                      추가
                    </button>
                  </div>
                </div>
              )}
              */}
            </div>

            {/* ⭐⭐⭐ [추가 2025-10-17] 실적평가 내역 섹션 */}
            {performanceEvaluations.length > 0 && (
              <div className="bg-white rounded-lg shadow p-6 mb-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                    <BarChart3 className="h-6 w-6 text-indigo-600" />
                    실적평가 내역
                  </h3>
                  <span className="text-sm text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
                    총 {performanceEvaluations.length}건의 평가
                  </span>
                </div>

                <div className="space-y-4">
                  {performanceEvaluations.map((evaluation, index) => {
                    // 점수 색상 결정
                    const getScoreColor = (score: number) => {
                      if (score >= 90) return 'bg-gradient-to-r from-purple-500 to-pink-500';
                      if (score >= 85) return 'bg-gradient-to-r from-blue-500 to-cyan-500';
                      if (score >= 70) return 'bg-gradient-to-r from-green-500 to-emerald-500';
                      if (score >= 50) return 'bg-gradient-to-r from-yellow-500 to-orange-500';
                      return 'bg-gradient-to-r from-red-500 to-rose-500';
                    };

                    const getScoreBadgeColor = (score: number) => {
                      if (score >= 90) return 'bg-purple-100 text-purple-800 border-purple-300';
                      if (score >= 85) return 'bg-blue-100 text-blue-800 border-blue-300';
                      if (score >= 70) return 'bg-green-100 text-green-800 border-green-300';
                      if (score >= 50) return 'bg-yellow-100 text-yellow-800 border-yellow-300';
                      return 'bg-red-100 text-red-800 border-red-300';
                    };

                    return (
                      <div
                        key={evaluation.id}
                        className="border-2 border-gray-200 rounded-xl p-5 hover:shadow-lg transition-all duration-200 hover:border-indigo-300"
                      >
                        {/* 평가자 및 점수 헤더 */}
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-3">
                            {/* 평가자 아이콘 */}
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold shadow-md">
                              {index + 1}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-lg font-semibold text-gray-800">
                                  평가자 {index + 1}
                                </span>
                                {evaluation.score >= 85 && (
                                  <ThumbsUp className="h-4 w-4 text-blue-500" />
                                )}
                                {evaluation.score >= 90 && (
                                  <Star className="h-5 w-5 text-yellow-500 fill-yellow-500" />
                                )}
                              </div>
                              <span className="text-xs text-gray-500">
                                {new Date(evaluation.created_at).toLocaleDateString('ko-KR', {
                                  year: 'numeric',
                                  month: 'long',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                            </div>
                          </div>

                          {/* 점수 배지 */}
                          <div className="flex items-center gap-2">
                            <div className={`px-4 py-2 rounded-lg border-2 font-bold text-lg ${getScoreBadgeColor(evaluation.score)}`}>
                              {evaluation.score}점
                            </div>
                          </div>
                        </div>

                        {/* 점수 진행 바 */}
                        <div className="mb-4">
                          <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden shadow-inner">
                            <div
                              className={`h-full rounded-full ${getScoreColor(evaluation.score)} transition-all duration-500`}
                              style={{ width: `${evaluation.score}%` }}
                            />
                          </div>
                        </div>

                        {/* 평가 메모 */}
                        {evaluation.comment && (
                          <div className="bg-gray-50 border-l-4 border-indigo-500 rounded-r-lg p-4">
                            <div className="flex items-start gap-2">
                              <MessageSquare className="h-5 w-5 text-indigo-600 mt-0.5 flex-shrink-0" />
                              <div className="flex-1">
                                <p className="text-sm font-medium text-gray-700 mb-1">평가 의견</p>
                                <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">
                                  {evaluation.comment}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* 추가 정보 배지들 */}
                        <div className="mt-4 flex items-center gap-2 flex-wrap">
                          {evaluation.score >= 85 && (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                              우수 평가
                            </span>
                          )}
                          {evaluation.score < 50 && (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
                              개선 필요
                            </span>
                          )}
                          {evaluation.comment && evaluation.comment.length >= 50 && (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                              상세 의견
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 평가 통계 요약 */}
                <div className="mt-6 pt-6 border-t-2 border-gray-200">
                  <div className="grid grid-cols-3 gap-4">
                    <div className="text-center p-4 bg-blue-50 rounded-lg border border-blue-200">
                      <p className="text-xs text-blue-600 font-medium mb-1">평균 점수</p>
                      <p className="text-2xl font-bold text-blue-800">
                        {(performanceEvaluations.reduce((sum, e) => sum + e.score, 0) / performanceEvaluations.length).toFixed(1)}점
                      </p>
                    </div>
                    <div className="text-center p-4 bg-green-50 rounded-lg border border-green-200">
                      <p className="text-xs text-green-600 font-medium mb-1">최고 점수</p>
                      <p className="text-2xl font-bold text-green-800">
                        {Math.max(...performanceEvaluations.map(e => e.score))}점
                      </p>
                    </div>
                    <div className="text-center p-4 bg-purple-50 rounded-lg border border-purple-200">
                      <p className="text-xs text-purple-600 font-medium mb-1">평가 건수</p>
                      <p className="text-2xl font-bold text-purple-800">
                        {performanceEvaluations.length}건
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 우측: 진행률 편집 및 댓글 섹션 */}
          <div className="lg:col-span-1">
            {/* ✅ 복구: 진행률 편집 섹션 */}
            {editing && canEditProgress && (
              <div className="bg-white rounded-lg shadow p-6 mb-6">
                <h2 className="text-lg font-medium text-gray-900 mb-4">진행 상황</h2>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      진행률 (%)
                    </label>
                    <input
                      type="number"
                      value={editData.progress}
                      onChange={(e) => setEditData(prev => ({ ...prev, progress: parseInt(e.target.value) || 0 }))}
                      min="0"
                      max="100"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>

                  {editData.progress === 100 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        실제 달성 점수
                      </label>
                      <input
                        type="number"
                        value={editData.actual_score}
                        onChange={(e) => setEditData(prev => ({ ...prev, actual_score: parseInt(e.target.value) || 0 }))}
                        min="0"
                        max="100"
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="실제 달성한 점수를 입력하세요"
                      />
                    </div>
                  )}

                  <div className="flex space-x-2">
                    <button
                      onClick={handleSave}
                      className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                    >
                      <Save className="h-4 w-4 mr-1" />
                      저장
                    </button>
                    <button
                      onClick={() => {
                        setEditing(false);
                        setEditData({
                          progress: project?.progress || 0,
                          actual_score: project?.actual_score || 0,
                          admin_evaluation: project?.admin_evaluation || 0
                        });
                      }}
                      className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
                    >
                      취소
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium text-gray-900 flex items-center">
                  <MessageSquare className="h-5 w-5 mr-2 text-green-600" />
                  댓글 ({comments.length})
                </h3>
                <button
                  onClick={() => setShowComments(!showComments)}
                  className="text-sm text-gray-500 hover:text-gray-700"
                >
                  {showComments ? '숨기기' : '보기'}
                </button>
              </div>

              {showComments && (
                <div className="space-y-4">
                  {/* 댓글 입력 */}
                  <div className="border-t pt-4">
                    <textarea
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="댓글을 입력하세요..."
                      rows={3}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                    />
                    <div className="flex justify-between items-center mt-2">
                      <label className="text-xs text-gray-500 cursor-pointer">
                        <Paperclip className="h-4 w-4 inline mr-1" />
                        파일 첨부
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => setAttachedFiles(Array.from(e.target.files || []))}
                        />
                      </label>
                      <button
                        onClick={submitComment}
                        disabled={!newComment.trim() || uploading}
                        className="px-3 py-1 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* 댓글 목록 */}
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {comments.map((comment) => (
                      <div key={comment.id} className="border border-gray-200 rounded-lg p-3">
                        <div className="flex justify-between items-start mb-2">
                          <div className="text-sm font-medium text-gray-900">
                            {comment.author.name}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(comment.created_at).toLocaleString()}
                          </div>
                        </div>
                        <p className="text-sm text-gray-700 mb-2">{comment.content}</p>

                        {/* 파일 첨부 */}
                        {comment.comment_files.length > 0 && (
                          <div className="mb-2">
                            {comment.comment_files.map((file) => (
                              <a
                                key={file.id}
                                href={file.file_url}
                                download={file.file_name}
                                className="inline-flex items-center text-xs text-blue-600 hover:text-blue-800 mr-3"
                              >
                                <Paperclip className="h-3 w-3 mr-1" />
                                {file.file_name}
                              </a>
                            ))}
                          </div>
                        )}

                        {/* 답글 */}
                        {comment.comment_replies.length > 0 && (
                          <div className="ml-4 border-l-2 border-gray-200 pl-3">
                            {comment.comment_replies.map((reply) => (
                              <div key={reply.id} className="mb-2">
                                <div className="flex justify-between items-start mb-1">
                                  <div className="text-xs font-medium text-gray-900">
                                    {reply.author.name}
                                  </div>
                                  <div className="text-xs text-gray-400">
                                    {new Date(reply.created_at).toLocaleString()}
                                  </div>
                                </div>
                                <p className="text-xs text-gray-600">{reply.content}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          onClick={() => setReplyTo(replyTo === comment.id ? null : comment.id)}
                          className="text-xs text-gray-500 hover:text-gray-700 flex items-center"
                        >
                          <Reply className="h-3 w-3 mr-1" />
                          답글
                        </button>

                        {/* 답글 입력 */}
                        {replyTo === comment.id && (
                          <div className="mt-2 ml-4">
                            <textarea
                              value={replyContent}
                              onChange={(e) => setReplyContent(e.target.value)}
                              placeholder="답글을 입력하세요..."
                              rows={2}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm"
                            />
                            <div className="flex justify-end mt-1 space-x-2">
                              <button
                                onClick={() => {
                                  setReplyTo(null);
                                  setReplyContent('');
                                }}
                                className="text-xs text-gray-500 hover:text-gray-700"
                              >
                                취소
                              </button>
                              <button
                                onClick={() => submitReply(comment.id)}
                                disabled={!replyContent.trim() || uploading}
                                className="text-xs text-indigo-600 hover:text-indigo-700 disabled:opacity-50"
                              >
                                등록
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ✅ 새로 추가: 이의신청 버튼 섹션 (페이지 하단) */}
        {isPL && isAppealsActive() && adjustmentScore !== null && (
          <div className="mt-8 mb-6">
            <div className="bg-gradient-to-r from-orange-50 to-yellow-50 border-2 border-orange-200 rounded-lg p-6 shadow-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className="w-12 h-12 bg-orange-500 rounded-full flex items-center justify-center">
                    <FileQuestion className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">2차 조정평가 이의신청</h3>
                    <p className="text-sm text-gray-600 mt-1">
                      조정평가 결과에 이의가 있으신 경우 이의신청을 제출할 수 있습니다.
                      {hasExistingAppeal && (
                        <span className="ml-2 text-green-600 font-medium">✓ 이의신청이 제출되었습니다</span>
                      )}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAppealModal(true)}
                  disabled={hasExistingAppeal}
                  className={`px-6 py-3 rounded-lg font-medium shadow-md transition-colors flex items-center space-x-2 ${
                    hasExistingAppeal
                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                      : 'bg-orange-600 text-white hover:bg-orange-700'
                  }`}
                >
                  <FileQuestion className="h-5 w-5" />
                  <span>{hasExistingAppeal ? '이의신청 제출 완료' : '이의신청 제출'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ✅ 새로 추가: 이의신청 모달 */}
        {showAppealModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              {/* 모달 헤더 */}
              <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center sticky top-0 bg-white z-10">
                <h3 className="text-xl font-bold text-gray-900 flex items-center">
                  <FileQuestion className="w-6 h-6 mr-2 text-orange-600" />
                  이의신청 제출
                </h3>
                <button
                  onClick={() => {
                    setShowAppealModal(false);
                    setAppealContent('');
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* 모달 내용 */}
              <div className="px-6 py-4 space-y-6">
                {/* 프로젝트 정보 */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="text-sm font-medium text-gray-700 mb-2">프로젝트 정보</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">프로젝트명:</span>
                      <span className="text-sm font-medium text-gray-900">{project?.title}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">신청자:</span>
                      <span className="text-sm font-medium text-gray-900">{user?.name}</span>
                    </div>
                  </div>
                </div>

                {/* 평가 정보 */}
                {adjustmentScore !== null && (
                  <div className="bg-blue-50 rounded-lg p-4">
                    <h4 className="text-sm font-medium text-gray-700 mb-2">2차 조정평가 점수</h4>
                    <div className="text-center">
                      <div className="text-3xl font-bold text-blue-600">{adjustmentScore.toFixed(2)}점</div>
                    </div>
                  </div>
                )}

                {/* 이의신청 내용 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    이의신청 내용 <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={appealContent}
                    onChange={(e) => setAppealContent(e.target.value)}
                    placeholder="이의신청 사유를 구체적으로 작성해주세요.&#10;&#10;예시:&#10;- 프로젝트 기여도가 평가에 제대로 반영되지 않았습니다.&#10;- 성과 지표 산정 기준에 오류가 있습니다.&#10;- 평가 점수 계산에 착오가 있습니다."
                    rows={10}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                  />
                  <p className="text-sm text-gray-500 mt-2">
                    * 이의신청 제출 후에는 수정할 수 없습니다. 신중하게 작성해주세요.
                  </p>
                </div>

                {/* 안내사항 */}
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <h4 className="text-sm font-medium text-yellow-800 mb-2 flex items-center">
                    <AlertCircle className="w-4 h-4 mr-2" />
                    안내사항
                  </h4>
                  <ul className="text-sm text-yellow-700 space-y-1 list-disc list-inside">
                    <li>이의신청은 프로젝트당 1회만 가능합니다.</li>
                    <li>제출된 이의신청은 수정 또는 취소할 수 없습니다.</li>
                    <li>관리자가 검토 후 승인 또는 거부 결정을 내립니다.</li>
                    <li>처리 결과는 별도로 안내됩니다.</li>
                  </ul>
                </div>
              </div>

              {/* 모달 푸터 */}
              <div className="border-t border-gray-200 px-6 py-4 bg-gray-50 sticky bottom-0 flex justify-end space-x-3">
                <button
                  onClick={() => {
                    setShowAppealModal(false);
                    setAppealContent('');
                  }}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400"
                >
                  취소
                </button>
                <button
                  onClick={handleSubmitAppeal}
                  disabled={appealSubmitting || !appealContent.trim()}
                  className="px-6 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center space-x-2"
                >
                  {appealSubmitting ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      <span>제출 중...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>이의신청 제출</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectDetail;
