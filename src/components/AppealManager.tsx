// src/components/AppealManager.tsx
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import {
  AlertCircle,
  CheckCircle,
  XCircle,
  Search,
  Filter,
  Eye,
  Clock,
  User,
  FileText,
  MessageSquare
} from 'lucide-react';

// ============================================================================
// 타입 정의
// ============================================================================

interface Appeal {
  id: string;
  created_at: string;
  updated_at: string;
  user_id: string;
  user_name: string;
  user_level: number;
  project_id: string;
  project_name: string;
  appeal_content: string;
  first_evaluation_score: number | null;
  adjustment_score: number | null;
  adjustment_points: number | null;
  final_score: number | null;
  final_grade: string | null;
  status: 'submitted' | 'under_review' | 'approved' | 'rejected';
  reviewed_by: string | null;
  reviewed_at: string | null;
  admin_response: string | null;
  is_active: boolean;
}

interface AppealWithReviewer extends Appeal {
  reviewer_name?: string;
}

// ============================================================================
// 메인 컴포넌트
// ============================================================================

const AppealManager: React.FC = () => {
  const [appeals, setAppeals] = useState<AppealWithReviewer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 필터 상태
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [levelFilter, setLevelFilter] = useState<string>('all');

  // 모달 상태
  const [selectedAppeal, setSelectedAppeal] = useState<AppealWithReviewer | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [adminResponse, setAdminResponse] = useState('');
  const [processing, setProcessing] = useState(false);

  // ✅ 새로 추가: 승인 시 수정할 점수 입력
  const [newAdjustmentScore, setNewAdjustmentScore] = useState<string>('');
  const [newAdjustmentPoints, setNewAdjustmentPoints] = useState<string>('');
  const [showScoreInput, setShowScoreInput] = useState(false);

  // ============================================================================
  // 데이터 로드
  // ============================================================================

  const fetchAppeals = async () => {
    try {
      setLoading(true);
      setError(null);

      // 1. appeals 테이블에서 데이터 가져오기
      const { data: appealsData, error: appealsError } = await supabase
        .from('appeals')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (appealsError) throw appealsError;

      if (!appealsData || appealsData.length === 0) {
        setAppeals([]);
        return;
      }

      // 2. 검토자 정보 가져오기 (reviewed_by가 있는 경우)
      const reviewerIds = appealsData
        .filter(appeal => appeal.reviewed_by)
        .map(appeal => appeal.reviewed_by);

      const uniqueReviewerIds = [...new Set(reviewerIds)];

      let reviewerMap: Record<string, string> = {};

      if (uniqueReviewerIds.length > 0) {
        const { data: usersData, error: usersError } = await supabase
          .from('users')
          .select('id, name')
          .in('id', uniqueReviewerIds);

        if (usersError) {
          console.error('Error fetching reviewer names:', usersError);
        } else if (usersData) {
          reviewerMap = usersData.reduce((acc, user) => {
            acc[user.id] = user.name;
            return acc;
          }, {} as Record<string, string>);
        }
      }

      // 3. 검토자 이름 병합
      const appealsWithReviewer: AppealWithReviewer[] = appealsData.map(appeal => ({
        ...appeal,
        reviewer_name: appeal.reviewed_by ? reviewerMap[appeal.reviewed_by] : undefined
      }));

      setAppeals(appealsWithReviewer);

    } catch (err) {
      console.error('Error fetching appeals:', err);
      setError(err instanceof Error ? err.message : '이의신청을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppeals();

    // 실시간 구독 설정
    const channel = supabase
      .channel('appeals_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'appeals'
        },
        () => {
          console.log('Appeals table changed, refetching...');
          fetchAppeals();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // ============================================================================
  // 필터링 로직
  // ============================================================================

  const filteredAppeals = appeals.filter(appeal => {
    // 검색어 필터
    const matchesSearch =
      appeal.user_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      appeal.project_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      appeal.appeal_content.toLowerCase().includes(searchTerm.toLowerCase());

    // 상태 필터
    const matchesStatus = statusFilter === 'all' || appeal.status === statusFilter;

    // 레벨 필터
    const matchesLevel = levelFilter === 'all' || appeal.user_level.toString() === levelFilter;

    return matchesSearch && matchesStatus && matchesLevel;
  });

  // ============================================================================
  // 상태 뱃지 컴포넌트
  // ============================================================================

  const getStatusBadge = (status: Appeal['status']) => {
    const statusConfig = {
      submitted: {
        icon: <Clock className="w-4 h-4" />,
        text: '제출됨',
        bgColor: 'bg-blue-100',
        textColor: 'text-blue-800',
        borderColor: 'border-blue-200'
      },
      under_review: {
        icon: <Eye className="w-4 h-4" />,
        text: '검토중',
        bgColor: 'bg-yellow-100',
        textColor: 'text-yellow-800',
        borderColor: 'border-yellow-200'
      },
      approved: {
        icon: <CheckCircle className="w-4 h-4" />,
        text: '승인',
        bgColor: 'bg-green-100',
        textColor: 'text-green-800',
        borderColor: 'border-green-200'
      },
      rejected: {
        icon: <XCircle className="w-4 h-4" />,
        text: '거부',
        bgColor: 'bg-red-100',
        textColor: 'text-red-800',
        borderColor: 'border-red-200'
      }
    };

    const config = statusConfig[status];

    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${config.bgColor} ${config.textColor} ${config.borderColor}`}>
        {config.icon}
        <span className="ml-1">{config.text}</span>
      </span>
    );
  };

  // ============================================================================
  // 상세 모달 열기
  // ============================================================================

  const openDetailModal = (appeal: AppealWithReviewer) => {
    setSelectedAppeal(appeal);
    setAdminResponse(appeal.admin_response || '');
    // ✅ 기존 점수를 초기값으로 설정
    setNewAdjustmentScore(appeal.adjustment_score?.toString() || '');
    setNewAdjustmentPoints(appeal.adjustment_points?.toString() || '');
    setShowScoreInput(false);
    setShowDetailModal(true);
  };

  // ============================================================================
  // 이의신청 처리 (승인/거부)
  // ============================================================================

  const handleProcessAppeal = async (action: 'approved' | 'rejected') => {
    if (!selectedAppeal) return;

    if (!adminResponse.trim()) {
      alert('관리자 응답을 입력해주세요.');
      return;
    }

    // ✅ 승인 시 점수 입력 검증
    if (action === 'approved') {
      if (!newAdjustmentScore.trim() || !newAdjustmentPoints.trim()) {
        alert('수정할 2차 조정 점수와 가감점을 입력해주세요.');
        return;
      }

      const scoreValue = parseFloat(newAdjustmentScore);
      const pointsValue = parseFloat(newAdjustmentPoints);

      if (isNaN(scoreValue) || isNaN(pointsValue)) {
        alert('점수는 숫자로 입력해주세요.');
        return;
      }

      if (scoreValue < 0 || scoreValue > 100) {
        alert('2차 조정 점수는 0~100 사이여야 합니다.');
        return;
      }
    }

    const confirmMessage = action === 'approved'
      ? `이의신청을 승인하고 점수를 수정하시겠습니까?\n\n수정 내용:\n- 2차 조정 점수: ${newAdjustmentScore}점\n- 가감점: ${newAdjustmentPoints}점`
      : '이의신청을 거부하시겠습니까?';

    if (!confirm(confirmMessage)) return;

    try {
      setProcessing(true);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('인증 정보를 찾을 수 없습니다.');

      // ✅ 승인 시 실제 점수 업데이트
      if (action === 'approved') {
        const scoreValue = parseFloat(newAdjustmentScore);
        const pointsValue = parseFloat(newAdjustmentPoints);

        // 1. adjustment_evaluations 테이블 업데이트
        const { error: adjustmentError } = await supabase
          .from('adjustment_evaluations')
          .update({
            adjustment_score: scoreValue,
            adjustment_points: pointsValue,
            updated_at: new Date().toISOString()
          })
          .eq('user_id', selectedAppeal.user_id)
          .eq('project_id', selectedAppeal.project_id);

        if (adjustmentError) throw adjustmentError;

        // 2. project_results 재계산
        // 1차 평가 점수 + 가감점 = 최종 점수
        const firstScore = selectedAppeal.first_evaluation_score || 0;
        const finalScore = firstScore + pointsValue;

        // 등급 계산 (0~1 스케일)
        const scoreValue01 = finalScore / 100;
        let finalGrade = 'D';
        if (scoreValue01 >= 0.9) finalGrade = 'S';
        else if (scoreValue01 >= 0.8) finalGrade = 'A';
        else if (scoreValue01 >= 0.65) finalGrade = 'B';
        else if (scoreValue01 >= 0.5) finalGrade = 'C';

        const { error: resultError } = await supabase
          .from('project_results')
          .update({
            final_score: scoreValue01,
            final_grade: finalGrade,
            updated_at: new Date().toISOString()
          })
          .eq('user_id', selectedAppeal.user_id)
          .eq('project_id', selectedAppeal.project_id);

        if (resultError) throw resultError;
      }

      // 3. appeals 테이블 상태 업데이트
      const { error: updateError } = await supabase
        .from('appeals')
        .update({
          status: action,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
          admin_response: adminResponse.trim(),
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedAppeal.id);

      if (updateError) throw updateError;

      alert(action === 'approved'
        ? '이의신청이 승인되었습니다.\n점수가 수정되었습니다.'
        : '이의신청이 거부되었습니다.');

      setShowDetailModal(false);
      setSelectedAppeal(null);
      setAdminResponse('');
      setNewAdjustmentScore('');
      setNewAdjustmentPoints('');
      setShowScoreInput(false);

      // 목록 새로고침
      fetchAppeals();

    } catch (err) {
      console.error('Error processing appeal:', err);
      alert(err instanceof Error ? err.message : '처리 중 오류가 발생했습니다.');
    } finally {
      setProcessing(false);
    }
  };

  // ============================================================================
  // 검토중으로 상태 변경
  // ============================================================================

  const handleSetUnderReview = async () => {
    if (!selectedAppeal) return;

    if (selectedAppeal.status !== 'submitted') {
      alert('제출됨 상태의 이의신청만 검토중으로 변경할 수 있습니다.');
      return;
    }

    try {
      setProcessing(true);

      const { error: updateError } = await supabase
        .from('appeals')
        .update({
          status: 'under_review',
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedAppeal.id);

      if (updateError) throw updateError;

      alert('검토중 상태로 변경되었습니다.');

      setShowDetailModal(false);
      setSelectedAppeal(null);

      // 목록 새로고침
      fetchAppeals();

    } catch (err) {
      console.error('Error updating appeal status:', err);
      alert(err instanceof Error ? err.message : '상태 변경 중 오류가 발생했습니다.');
    } finally {
      setProcessing(false);
    }
  };

  // ============================================================================
  // 렌더링
  // ============================================================================

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="flex items-center">
          <AlertCircle className="w-5 h-5 text-red-600 mr-2" />
          <p className="text-red-800">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 헤더 */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">이의신청 관리</h2>
        <p className="mt-1 text-sm text-gray-600">
          직원 및 실센터장의 2차 조정평가 이의신청을 검토하고 처리합니다.
        </p>
      </div>

      {/* 필터 섹션 */}
      <div className="bg-white rounded-lg shadow p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* 검색 */}
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Search className="w-4 h-4 inline mr-1" />
              검색
            </label>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="이름, 프로젝트명, 내용 검색..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* 상태 필터 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Filter className="w-4 h-4 inline mr-1" />
              상태
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">전체</option>
              <option value="submitted">제출됨</option>
              <option value="under_review">검토중</option>
              <option value="approved">승인</option>
              <option value="rejected">거부</option>
            </select>
          </div>

          {/* 레벨 필터 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <User className="w-4 h-4 inline mr-1" />
              레벨
            </label>
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">전체</option>
              <option value="1">Level 1 (직원)</option>
              <option value="3">Level 3 (실센터장)</option>
            </select>
          </div>
        </div>

        {/* 통계 */}
        <div className="border-t border-gray-200 pt-4 mt-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-center">
            <div>
              <div className="text-2xl font-bold text-gray-900">{appeals.length}</div>
              <div className="text-sm text-gray-600">전체</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-blue-600">
                {appeals.filter(a => a.status === 'submitted').length}
              </div>
              <div className="text-sm text-gray-600">제출됨</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-yellow-600">
                {appeals.filter(a => a.status === 'under_review').length}
              </div>
              <div className="text-sm text-gray-600">검토중</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-green-600">
                {appeals.filter(a => a.status === 'approved').length}
              </div>
              <div className="text-sm text-gray-600">승인</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-red-600">
                {appeals.filter(a => a.status === 'rejected').length}
              </div>
              <div className="text-sm text-gray-600">거부</div>
            </div>
          </div>
        </div>
      </div>

      {/* 이의신청 목록 */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {filteredAppeals.length === 0 ? (
          <div className="text-center py-12">
            <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">조회된 이의신청이 없습니다.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    신청자
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    프로젝트
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    평가정보
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    상태
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    신청일시
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    작업
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredAppeals.map((appeal) => (
                  <tr key={appeal.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {appeal.user_name}
                          </div>
                          <div className="text-sm text-gray-500">
                            Level {appeal.user_level}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900">{appeal.project_name}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        최종: {appeal.final_score?.toFixed(2) || '-'}점 ({appeal.final_grade || '-'})
                      </div>
                      <div className="text-sm text-gray-500">
                        가감점: {appeal.adjustment_points !== null ? `${appeal.adjustment_points > 0 ? '+' : ''}${appeal.adjustment_points.toFixed(2)}점` : '-'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(appeal.status)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(appeal.created_at).toLocaleString('ko-KR')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <button
                        onClick={() => openDetailModal(appeal)}
                        className="text-blue-600 hover:text-blue-900 flex items-center"
                      >
                        <Eye className="w-4 h-4 mr-1" />
                        상세보기
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 상세 모달 */}
      {showDetailModal && selectedAppeal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            {/* 모달 헤더 */}
            <div className="border-b border-gray-200 px-6 py-4 flex justify-between items-center sticky top-0 bg-white z-10">
              <h3 className="text-xl font-bold text-gray-900 flex items-center">
                <FileText className="w-6 h-6 mr-2" />
                이의신청 상세
              </h3>
              <button
                onClick={() => {
                  setShowDetailModal(false);
                  setSelectedAppeal(null);
                  setAdminResponse('');
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            {/* 모달 내용 */}
            <div className="px-6 py-4 space-y-6">
              {/* 기본 정보 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-sm font-medium text-gray-700 mb-2">신청자 정보</h4>
                  <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">이름:</span>
                      <span className="text-sm font-medium text-gray-900">{selectedAppeal.user_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">레벨:</span>
                      <span className="text-sm font-medium text-gray-900">Level {selectedAppeal.user_level}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">신청일시:</span>
                      <span className="text-sm font-medium text-gray-900">
                        {new Date(selectedAppeal.created_at).toLocaleString('ko-KR')}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-medium text-gray-700 mb-2">프로젝트 정보</h4>
                  <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">프로젝트명:</span>
                      <span className="text-sm font-medium text-gray-900">{selectedAppeal.project_name}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 평가 정보 */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-2">평가 정보</h4>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="text-center">
                      <div className="text-sm text-gray-600 mb-1">1차 평가</div>
                      <div className="text-lg font-bold text-gray-900">
                        {selectedAppeal.first_evaluation_score?.toFixed(2) || '-'}점
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-sm text-gray-600 mb-1">2차 조정</div>
                      <div className="text-lg font-bold text-gray-900">
                        {selectedAppeal.adjustment_score?.toFixed(2) || '-'}점
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-sm text-gray-600 mb-1">가감점</div>
                      <div className={`text-lg font-bold ${
                        selectedAppeal.adjustment_points && selectedAppeal.adjustment_points > 0
                          ? 'text-green-600'
                          : selectedAppeal.adjustment_points && selectedAppeal.adjustment_points < 0
                          ? 'text-red-600'
                          : 'text-gray-900'
                      }`}>
                        {selectedAppeal.adjustment_points !== null
                          ? `${selectedAppeal.adjustment_points > 0 ? '+' : ''}${selectedAppeal.adjustment_points.toFixed(2)}점`
                          : '-'}
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-sm text-gray-600 mb-1">최종 결과</div>
                      <div className="text-lg font-bold text-blue-600">
                        {selectedAppeal.final_score?.toFixed(2) || '-'}점 ({selectedAppeal.final_grade || '-'})
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 이의신청 내용 */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center">
                  <MessageSquare className="w-4 h-4 mr-1" />
                  이의신청 내용
                </h4>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">
                    {selectedAppeal.appeal_content}
                  </p>
                </div>
              </div>

              {/* 관리자 응답 */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-2">관리자 응답</h4>
                {selectedAppeal.status === 'approved' || selectedAppeal.status === 'rejected' ? (
                  <div className={`border rounded-lg p-4 ${
                    selectedAppeal.status === 'approved'
                      ? 'bg-green-50 border-green-200'
                      : 'bg-red-50 border-red-200'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">
                        검토자: {selectedAppeal.reviewer_name || '알 수 없음'}
                      </span>
                      <span className="text-sm text-gray-600">
                        {selectedAppeal.reviewed_at
                          ? new Date(selectedAppeal.reviewed_at).toLocaleString('ko-KR')
                          : '-'}
                      </span>
                    </div>
                    <p className="text-sm text-gray-800 whitespace-pre-wrap">
                      {selectedAppeal.admin_response || '응답 없음'}
                    </p>
                  </div>
                ) : (
                  <textarea
                    value={adminResponse}
                    onChange={(e) => setAdminResponse(e.target.value)}
                    placeholder="관리자 응답을 입력하세요..."
                    rows={6}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                )}
              </div>

              {/* ✅ 새로 추가: 승인 시 수정할 점수 입력 UI */}
              {(selectedAppeal.status === 'submitted' || selectedAppeal.status === 'under_review') && (
                <div className="bg-orange-50 border-2 border-orange-200 rounded-lg p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-sm font-medium text-orange-900 flex items-center">
                      <AlertCircle className="w-5 h-5 mr-2" />
                      승인 시 수정할 점수 (필수)
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        2차 조정 점수 <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={newAdjustmentScore}
                        onChange={(e) => setNewAdjustmentScore(e.target.value)}
                        placeholder="예: 85.50"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent text-lg font-medium"
                      />
                      <p className="text-xs text-gray-500 mt-1">0 ~ 100 사이의 점수</p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        가감점 <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={newAdjustmentPoints}
                        onChange={(e) => setNewAdjustmentPoints(e.target.value)}
                        placeholder="예: +3.00 또는 -2.00"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent text-lg font-medium"
                      />
                      <p className="text-xs text-gray-500 mt-1">양수(가점) 또는 음수(감점)</p>
                    </div>
                  </div>

                  <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <p className="text-sm text-yellow-800">
                      <strong>💡 안내:</strong> 승인 시 위 점수로 실제 평가 데이터가 수정됩니다.
                      <br/>
                      - adjustment_evaluations 테이블 업데이트
                      <br/>
                      - project_results 테이블 재계산 (등급 자동 산정)
                    </p>
                  </div>

                  {newAdjustmentScore && newAdjustmentPoints && (
                    <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-sm text-blue-800 font-medium">
                        📊 수정 후 예상 결과:
                      </p>
                      <p className="text-sm text-blue-700 mt-2">
                        • 1차 평가: {selectedAppeal.first_evaluation_score?.toFixed(2) || '0'}점
                        <br/>
                        • 가감점: {parseFloat(newAdjustmentPoints) > 0 ? '+' : ''}{newAdjustmentPoints}점
                        <br/>
                        • <strong>최종 점수: {(parseFloat(selectedAppeal.first_evaluation_score?.toString() || '0') + parseFloat(newAdjustmentPoints)).toFixed(2)}점</strong>
                        <br/>
                        • 예상 등급: {(() => {
                          const finalScore = (parseFloat(selectedAppeal.first_evaluation_score?.toString() || '0') + parseFloat(newAdjustmentPoints)) / 100;
                          if (finalScore >= 0.9) return 'S';
                          if (finalScore >= 0.8) return 'A';
                          if (finalScore >= 0.65) return 'B';
                          if (finalScore >= 0.5) return 'C';
                          return 'D';
                        })()}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 현재 상태 */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-2">현재 상태</h4>
                <div className="flex items-center">
                  {getStatusBadge(selectedAppeal.status)}
                </div>
              </div>
            </div>

            {/* 모달 푸터 - 액션 버튼 */}
            <div className="border-t border-gray-200 px-6 py-4 bg-gray-50 sticky bottom-0">
              <div className="flex justify-end space-x-3">
                {selectedAppeal.status === 'submitted' && (
                  <>
                    <button
                      onClick={handleSetUnderReview}
                      disabled={processing}
                      className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center"
                    >
                      <Eye className="w-4 h-4 mr-2" />
                      검토중으로 변경
                    </button>
                    <button
                      onClick={() => handleProcessAppeal('approved')}
                      disabled={processing}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center"
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      승인
                    </button>
                    <button
                      onClick={() => handleProcessAppeal('rejected')}
                      disabled={processing}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center"
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      거부
                    </button>
                  </>
                )}

                {selectedAppeal.status === 'under_review' && (
                  <>
                    <button
                      onClick={() => handleProcessAppeal('approved')}
                      disabled={processing}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center"
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      승인
                    </button>
                    <button
                      onClick={() => handleProcessAppeal('rejected')}
                      disabled={processing}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center"
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      거부
                    </button>
                  </>
                )}

                <button
                  onClick={() => {
                    setShowDetailModal(false);
                    setSelectedAppeal(null);
                    setAdminResponse('');
                  }}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400"
                >
                  닫기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppealManager;
