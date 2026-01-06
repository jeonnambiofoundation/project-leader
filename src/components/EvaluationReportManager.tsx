import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import {
  FileText,
  CheckCircle,
  XCircle,
  Eye,
  MessageSquare,
  Clock,
  User,
  Calendar,
  Filter,
  RefreshCw
} from 'lucide-react';

// ⭐⭐⭐ [추가 2025-10-21] 평가보고서 관리 컴포넌트
interface EvaluationReport {
  id: string;
  session_id: string;
  evaluator_id: string;
  evaluator_level: number;
  evaluator_name: string;
  evaluator_department: string;
  evaluator_center: string;
  year: number;
  report_type: 'employee' | 'manager';
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  rejection_reason: string | null;
  created_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewer_id: string | null;
  evaluation_sessions: {
    name: string;
  } | null;
}

interface ReportItem {
  id: string;
  report_id: string;
  target_user_name: string | null;
  project_id: string;
  project_title: string;
  evaluation_table: string;
  evaluation_id: string;
  score: number;
  comment: string | null;
}

const EvaluationReportManager: React.FC = () => {
  const { user } = useAuth();
  const [reports, setReports] = useState<EvaluationReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterYear, setFilterYear] = useState<string>('all');

  // 선택된 보고서
  const [selectedReport, setSelectedReport] = useState<EvaluationReport | null>(null);
  const [reportItems, setReportItems] = useState<ReportItem[]>([]);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // 반려 모달
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('evaluation_reports')
        .select(`
          *,
          evaluation_sessions (name)
        `)
        .order('submitted_at', { ascending: false });

      if (error) throw error;

      setReports(data || []);
    } catch (error) {
      console.error('Error fetching reports:', error);
      alert('보고서 목록을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const fetchReportDetail = async (reportId: string) => {
    setLoadingDetail(true);
    try {
      const { data, error } = await supabase
        .from('evaluation_report_items')
        .select('*')
        .eq('report_id', reportId)
        .order('score', { ascending: false });

      if (error) throw error;

      setReportItems(data || []);
    } catch (error) {
      console.error('Error fetching report detail:', error);
      alert('보고서 상세 내역을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleViewReport = async (report: EvaluationReport) => {
    setSelectedReport(report);
    setShowDetailModal(true);
    await fetchReportDetail(report.id);
  };

  const handleApproveReport = async () => {
    if (!selectedReport) return;

    if (!confirm('이 보고서를 승인하시겠습니까?')) return;

    setSubmittingAction(true);
    try {
      const { error } = await supabase
        .from('evaluation_reports')
        .update({
          status: 'approved',
          reviewed_at: new Date().toISOString(),
          reviewer_id: (user as any).id
        })
        .eq('id', selectedReport.id);

      if (error) throw error;

      alert('보고서가 승인되었습니다.');
      setShowDetailModal(false);
      await fetchReports();
    } catch (error) {
      console.error('Error approving report:', error);
      alert('보고서 승인 중 오류가 발생했습니다.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleRejectReport = async () => {
    if (!selectedReport) return;

    const reason = rejectionReason.trim();
    if (reason.length < 10) {
      alert('반려 사유를 최소 10자 이상 상세히 작성해주세요.');
      return;
    }

    setSubmittingAction(true);
    try {
      const { error } = await supabase
        .from('evaluation_reports')
        .update({
          status: 'rejected',
          rejection_reason: reason,
          reviewed_at: new Date().toISOString(),
          reviewer_id: (user as any).id
        })
        .eq('id', selectedReport.id);

      if (error) throw error;

      alert('보고서가 반려되었습니다.');
      setShowRejectModal(false);
      setShowDetailModal(false);
      setRejectionReason('');
      await fetchReports();
    } catch (error) {
      console.error('Error rejecting report:', error);
      alert('보고서 반려 중 오류가 발생했습니다.');
    } finally {
      setSubmittingAction(false);
    }
  };

  // 필터링된 보고서 목록
  const filteredReports = reports.filter(report => {
    if (filterStatus !== 'all' && report.status !== filterStatus) return false;
    if (filterType !== 'all' && report.report_type !== filterType) return false;
    if (filterYear !== 'all' && report.year.toString() !== filterYear) return false;
    return true;
  });

  // 연도 목록 추출
  const years = Array.from(new Set(reports.map(r => r.year))).sort((a, b) => b - a);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'submitted':
        return <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 flex items-center">
          <Clock className="h-3 w-3 mr-1" />
          제출됨
        </span>;
      case 'approved':
        return <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800 flex items-center">
          <CheckCircle className="h-3 w-3 mr-1" />
          승인됨
        </span>;
      case 'rejected':
        return <span className="px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800 flex items-center">
          <XCircle className="h-3 w-3 mr-1" />
          반려됨
        </span>;
      default:
        return <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">임시저장</span>;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 헤더 */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">평가보고서 관리</h2>
          <p className="text-sm text-gray-600 mt-1">제출된 평가보고서를 검토하고 승인/반려 처리합니다</p>
        </div>
        <button
          onClick={fetchReports}
          className="flex items-center px-4 py-2 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          새로고침
        </button>
      </div>

      {/* 필터 */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex items-center space-x-4">
          <div className="flex items-center">
            <Filter className="h-4 w-4 mr-2 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">필터:</span>
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">전체 상태</option>
            <option value="submitted">제출됨</option>
            <option value="approved">승인됨</option>
            <option value="rejected">반려됨</option>
          </select>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">전체 유형</option>
            <option value="employee">직원평가</option>
            <option value="manager">실센터장평가</option>
          </select>

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">전체 연도</option>
            {years.map(year => (
              <option key={year} value={year}>{year}년</option>
            ))}
          </select>

          <div className="text-sm text-gray-600">
            총 {filteredReports.length}건
          </div>
        </div>
      </div>

      {/* 보고서 목록 */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                세션명
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                평가자
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                유형
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                제출일
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                상태
              </th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                작업
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredReports.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                  <FileText className="mx-auto h-12 w-12 text-gray-400 mb-2" />
                  <p>조건에 맞는 보고서가 없습니다.</p>
                </td>
              </tr>
            ) : (
              filteredReports.map(report => (
                <tr key={report.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <Calendar className="h-4 w-4 mr-2 text-gray-400" />
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {report.evaluation_sessions?.name || '세션 정보 없음'}
                        </div>
                        <div className="text-xs text-gray-500">{report.year}년</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <User className="h-4 w-4 mr-2 text-gray-400" />
                      <div>
                        <div className="text-sm font-medium text-gray-900">{report.evaluator_name}</div>
                        <div className="text-xs text-gray-500">
                          {report.evaluator_department} • Level {report.evaluator_level}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      report.report_type === 'employee'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-orange-100 text-orange-800'
                    }`}>
                      {report.report_type === 'employee' ? '직원평가' : '실센터장평가'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {report.submitted_at
                      ? new Date(report.submitted_at).toLocaleDateString('ko-KR', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : '-'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getStatusBadge(report.status)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <button
                      onClick={() => handleViewReport(report)}
                      className="text-indigo-600 hover:text-indigo-900 flex items-center ml-auto"
                    >
                      <Eye className="h-4 w-4 mr-1" />
                      상세보기
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 상세보기 모달 */}
      {showDetailModal && selectedReport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-6xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              {/* 헤더 */}
              <div className="flex items-center justify-between mb-4 border-b pb-4">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">평가보고서 상세</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    {selectedReport.evaluator_name} • {selectedReport.evaluator_department} • {selectedReport.evaluator_center}
                  </p>
                </div>
                <div className="flex items-center space-x-3">
                  {getStatusBadge(selectedReport.status)}
                </div>
              </div>

              {/* 반려 사유 표시 */}
              {selectedReport.status === 'rejected' && selectedReport.rejection_reason && (
                <div className="mb-4 p-4 bg-red-50 border-l-4 border-red-500 rounded">
                  <div className="flex items-start">
                    <MessageSquare className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                    <div className="ml-3">
                      <h4 className="text-sm font-semibold text-red-800">반려 사유</h4>
                      <p className="text-sm text-red-700 mt-1">{selectedReport.rejection_reason}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* 보고서 정보 */}
              <div className="bg-gray-50 rounded-lg p-4 mb-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">세션:</span>
                    <span className="ml-2 font-medium">{selectedReport.evaluation_sessions?.name}</span>
                  </div>
                  <div>
                    <span className="text-gray-600">연도:</span>
                    <span className="ml-2 font-medium">{selectedReport.year}년</span>
                  </div>
                  <div>
                    <span className="text-gray-600">유형:</span>
                    <span className="ml-2 font-medium">
                      {selectedReport.report_type === 'employee' ? '직원평가' : '실센터장평가'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-600">제출일시:</span>
                    <span className="ml-2 font-medium">
                      {selectedReport.submitted_at
                        ? new Date(selectedReport.submitted_at).toLocaleString('ko-KR')
                        : '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 평가 항목 테이블 */}
              <div className="bg-gray-50 rounded-lg p-4 mb-6">
                <h4 className="font-semibold text-gray-900 mb-3">평가 항목 목록</h4>
                {loadingDetail ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-200">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">No.</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">대상자</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">프로젝트명</th>
                          <th className="px-3 py-2 text-center font-medium text-gray-700">점수</th>
                          <th className="px-3 py-2 text-left font-medium text-gray-700">평가 의견</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {reportItems.map((item, index) => {
                          const showComment = item.score >= 85 || item.score < 50;

                          return (
                            <tr key={item.id}>
                              <td className="px-3 py-3">{index + 1}</td>
                              <td className="px-3 py-3 font-medium">{item.target_user_name || '-'}</td>
                              <td className="px-3 py-3">{item.project_title}</td>
                              <td className="px-3 py-3 text-center">
                                <span className={`font-semibold ${
                                  item.score >= 85
                                    ? 'text-green-600'
                                    : item.score < 50
                                    ? 'text-red-600'
                                    : 'text-gray-700'
                                }`}>
                                  {item.score}점
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                {showComment ? (
                                  item.comment ? (
                                    <div className="text-gray-700">{item.comment}</div>
                                  ) : (
                                    <div className="text-yellow-600">⚠️ 평가 의견 누락</div>
                                  )
                                ) : (
                                  <div className="text-gray-400 italic">(공란)</div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="mt-3 text-xs text-gray-600">
                  <p>* 85점 이상, 50점 미만인 경우 평가 의견이 표시됩니다.</p>
                  <p>* 51~84점 범위는 평가 의견이 (공란)으로 표시됩니다.</p>
                </div>
              </div>

              {/* 버튼 */}
              <div className="flex justify-between items-center border-t pt-4">
                <button
                  onClick={() => setShowDetailModal(false)}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  닫기
                </button>

                {selectedReport.status === 'submitted' && (
                  <div className="flex space-x-3">
                    <button
                      onClick={() => setShowRejectModal(true)}
                      disabled={submittingAction}
                      className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 flex items-center"
                    >
                      <XCircle className="h-4 w-4 mr-2" />
                      반려
                    </button>
                    <button
                      onClick={handleApproveReport}
                      disabled={submittingAction}
                      className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 flex items-center"
                    >
                      {submittingAction && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>}
                      <CheckCircle className="h-4 w-4 mr-2" />
                      승인
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 반려 모달 */}
      {showRejectModal && selectedReport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">보고서 반려</h3>
            <p className="text-sm text-gray-600 mb-4">
              반려 사유를 상세히 작성해주세요. 평가자는 이 사유를 확인하고 수정 후 재제출할 수 있습니다.
            </p>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="반려 사유를 입력하세요 (최소 10자)"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
              rows={4}
            />
            <div className="flex justify-end space-x-3 mt-4">
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectionReason('');
                }}
                disabled={submittingAction}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
              >
                취소
              </button>
              <button
                onClick={handleRejectReport}
                disabled={submittingAction || rejectionReason.trim().length < 10}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 flex items-center"
              >
                {submittingAction && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>}
                반려 확정
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EvaluationReportManager;
