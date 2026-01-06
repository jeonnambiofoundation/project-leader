/**
 * 평가 결과 공개 관리 컴포넌트
 *
 * 목적:
 * 1. 평가 세션별 결과 공개/비공개 제어
 * 2. 평가 완료 전 검증 기능
 *
 * 작성일: 2025-12-22
 */

import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { EvaluationValidationManager, ValidationResult } from '../lib/EvaluationValidationManager';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Info,
  AlertTriangle,
  CheckCircle,
  RefreshCw
} from 'lucide-react';

interface SessionSetting {
  sessionId: string;
  sessionName: string;
  sessionType: string;
  phase: number | null;
  isFinalized: boolean;
  isResultsPublic: boolean;
  year: number;
}

const EvaluationPublicManager: React.FC = () => {
  const [resultPublicSettings, setResultPublicSettings] = useState<SessionSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [validationResults, setValidationResults] = useState<Map<string, ValidationResult>>(new Map());
  const [showValidationModal, setShowValidationModal] = useState(false);
  const [currentValidation, setCurrentValidation] = useState<ValidationResult | null>(null);

  // 세션 공개 설정 로드
  const loadResultPublicSettings = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('evaluation_sessions')
        .select('id, name, session_type, phase, is_finalized, is_results_public, year')
        .order('created_at', { ascending: false });

      if (error) throw error;

      setResultPublicSettings(data.map(s => ({
        sessionId: s.id,
        sessionName: s.name,
        sessionType: s.session_type,
        phase: s.phase,
        isFinalized: s.is_finalized,
        isResultsPublic: s.is_results_public,
        year: s.year
      })));
    } catch (error) {
      console.error('Error loading result public settings:', error);
      alert('설정을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // 결과 공개 토글
  const toggleResultsPublic = async (sessionId: string, currentValue: boolean) => {
    try {
      const { error } = await supabase
        .from('evaluation_sessions')
        .update({ is_results_public: !currentValue })
        .eq('id', sessionId);

      if (error) throw error;

      await loadResultPublicSettings();
      alert(
        !currentValue
          ? '✅ 평가 결과가 공개되었습니다.\n사용자에게 점수/기여율이 표시됩니다.'
          : '🔒 평가 결과가 비공개되었습니다.\n관리자만 확인할 수 있습니다.'
      );
    } catch (error) {
      console.error('Error toggling results public:', error);
      alert('설정 변경 중 오류가 발생했습니다.');
    }
  };

  // 검증 실행
  const runValidation = async (sessionId: string, sessionType: string, phase?: number) => {
    try {
      const result = await EvaluationValidationManager.validateSession(
        sessionId,
        sessionType,
        phase
      );

      setValidationResults(prev => new Map(prev).set(sessionId, result));
      setCurrentValidation(result);
      setShowValidationModal(true);
    } catch (error) {
      console.error('Validation error:', error);
      alert('검증 중 오류가 발생했습니다.');
    }
  };

  useEffect(() => {
    loadResultPublicSettings();
  }, []);

  // 세션 타입별 배지 색상
  const getSessionTypeBadge = (type: string) => {
    switch (type) {
      case 'grade':
        return 'bg-purple-100 text-purple-800';
      case 'performance':
        return 'bg-blue-100 text-blue-800';
      case 'employee_performance':
        return 'bg-green-100 text-green-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  // 세션 타입 한글명
  const getSessionTypeLabel = (type: string) => {
    switch (type) {
      case 'grade':
        return '등급평가';
      case 'performance':
        return '실센터장';
      case 'employee_performance':
        return '직원';
      default:
        return type;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="h-8 w-8 text-blue-600 animate-spin" />
        <span className="ml-3 text-gray-600">설정을 불러오는 중...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 헤더 섹션 */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <Eye className="h-6 w-6 mr-2 text-indigo-600" />
            <h3 className="text-xl font-semibold">평가 결과 공개 관리</h3>
          </div>
          <button
            onClick={loadResultPublicSettings}
            className="flex items-center px-3 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors"
          >
            <RefreshCw className="h-4 w-4 mr-1" />
            새로고침
          </button>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-sm text-blue-800">
            💡 <strong>평가 확정(Finalize)</strong>과 <strong>결과 공개</strong>는 별도로 관리됩니다.
          </p>
          <ul className="mt-2 text-xs text-blue-700 space-y-1 ml-4">
            <li>• <strong>확정</strong>: 평가 집계 완료, 추가 평가 불가</li>
            <li>• <strong>공개</strong>: 사용자에게 점수/기여율 표시 여부 제어</li>
            <li>• <strong>검증</strong>: 확정 전 데이터 무결성 및 완료율 체크</li>
            <li>• 확정 후에도 공개를 지연시켜 관리자가 검토 가능</li>
          </ul>
        </div>
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 세션 목록 테이블 */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  세션명
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  타입
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Phase
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  연도
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  확정 상태
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  결과 공개
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  액션
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {resultPublicSettings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    등록된 평가 세션이 없습니다.
                  </td>
                </tr>
              ) : (
                resultPublicSettings.map(session => {
                  const validationResult = validationResults.get(session.sessionId);

                  return (
                    <tr key={session.sessionId} className="hover:bg-gray-50">
                      {/* 세션명 */}
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {session.sessionName}
                      </td>

                      {/* 타입 */}
                      <td className="px-4 py-3 text-sm">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${getSessionTypeBadge(session.sessionType)}`}>
                          {getSessionTypeLabel(session.sessionType)}
                        </span>
                      </td>

                      {/* Phase */}
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {session.phase ? `${session.phase}차` : '-'}
                      </td>

                      {/* 연도 */}
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {session.year}
                      </td>

                      {/* 확정 상태 */}
                      <td className="px-4 py-3 text-sm">
                        {session.isFinalized ? (
                          <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                            ✓ 확정됨
                          </span>
                        ) : (
                          <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-medium">
                            진행 중
                          </span>
                        )}
                      </td>

                      {/* 결과 공개 */}
                      <td className="px-4 py-3 text-sm">
                        {session.isResultsPublic ? (
                          <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-semibold flex items-center inline-flex">
                            <Eye className="h-3 w-3 mr-1" />
                            공개됨
                          </span>
                        ) : (
                          <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-medium flex items-center inline-flex">
                            <Lock className="h-3 w-3 mr-1" />
                            비공개
                          </span>
                        )}
                      </td>

                      {/* 액션 */}
                      <td className="px-4 py-3 text-sm">
                        <div className="flex items-center space-x-2">
                          {/* 검증 버튼 */}
                          <button
                            onClick={() => runValidation(session.sessionId, session.sessionType, session.phase || undefined)}
                            className="px-3 py-1.5 bg-blue-100 text-blue-700 rounded-md hover:bg-blue-200 transition-colors text-xs font-medium flex items-center"
                            title="검증 실행"
                          >
                            <Info className="h-3 w-3 mr-1" />
                            검증
                          </button>

                          {/* 공개/비공개 버튼 */}
                          {session.isFinalized ? (
                            <button
                              onClick={() => toggleResultsPublic(session.sessionId, session.isResultsPublic)}
                              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center ${
                                session.isResultsPublic
                                  ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
                              }`}
                            >
                              {session.isResultsPublic ? (
                                <>
                                  <Lock className="h-3 w-3 mr-1" />
                                  비공개
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3 mr-1" />
                                  공개
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="text-xs text-gray-400">
                              (확정 후 공개)
                            </span>
                          )}

                          {/* 검증 결과 배지 */}
                          {validationResult && (
                            <span
                              className={`px-2 py-1 rounded-full text-xs flex items-center cursor-pointer ${
                                validationResult.isValid
                                  ? 'bg-green-100 text-green-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                              onClick={() => {
                                setCurrentValidation(validationResult);
                                setShowValidationModal(true);
                              }}
                              title="검증 결과 보기"
                            >
                              {validationResult.isValid ? (
                                <><CheckCircle className="h-3 w-3 mr-1" /> 통과</>
                              ) : (
                                <><AlertTriangle className="h-3 w-3 mr-1" /> 실패</>
                              )}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 검증 결과 모달 */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {showValidationModal && currentValidation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            {/* 헤더 */}
            <div className={`px-6 py-4 border-b sticky top-0 bg-white z-10 ${
              currentValidation.isValid
                ? 'border-green-200'
                : 'border-red-200'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  {currentValidation.isValid ? (
                    <CheckCircle className="h-6 w-6 text-green-600 mr-2" />
                  ) : (
                    <AlertTriangle className="h-6 w-6 text-red-600 mr-2" />
                  )}
                  <h3 className={`text-lg font-semibold ${
                    currentValidation.isValid ? 'text-green-800' : 'text-red-800'
                  }`}>
                    {currentValidation.isValid ? '✅ 검증 통과' : '❌ 검증 실패'}
                  </h3>
                </div>
                <button
                  onClick={() => setShowValidationModal(false)}
                  className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
                >
                  ×
                </button>
              </div>
            </div>

            {/* 통계 */}
            <div className="px-6 py-4 bg-gray-50 border-b">
              <h4 className="text-sm font-semibold mb-3 text-gray-700">📊 검증 통계</h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white rounded-lg p-3 border border-gray-200">
                  <p className="text-xs text-gray-500 mb-1">총 대상</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {currentValidation.stats.totalTargets}
                  </p>
                </div>
                <div className="bg-white rounded-lg p-3 border border-gray-200">
                  <p className="text-xs text-gray-500 mb-1">완료</p>
                  <p className="text-2xl font-bold text-green-600">
                    {currentValidation.stats.completedTargets}
                  </p>
                </div>
                <div className="bg-white rounded-lg p-3 border border-gray-200">
                  <p className="text-xs text-gray-500 mb-1">완료율</p>
                  <p className="text-2xl font-bold text-blue-600">
                    {currentValidation.stats.completionRate.toFixed(1)}%
                  </p>
                </div>
                {currentValidation.stats.avgScore !== undefined && (
                  <div className="bg-white rounded-lg p-3 border border-gray-200">
                    <p className="text-xs text-gray-500 mb-1">평균 점수</p>
                    <p className="text-2xl font-bold text-indigo-600">
                      {currentValidation.stats.avgScore.toFixed(1)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* 에러 목록 */}
            {currentValidation.errors.length > 0 && (
              <div className="px-6 py-4 border-b">
                <h4 className="text-sm font-semibold text-red-600 mb-3 flex items-center">
                  <AlertTriangle className="h-4 w-4 mr-1" />
                  에러 ({currentValidation.errors.length}개)
                </h4>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {currentValidation.errors.map((error, index) => (
                    <div key={index} className="bg-red-50 border border-red-200 rounded-lg p-3">
                      <div className="flex items-start">
                        <span className="px-2 py-0.5 bg-red-200 text-red-800 rounded text-xs font-semibold mr-2 whitespace-nowrap">
                          {error.category}
                        </span>
                        <p className="text-sm text-red-800 flex-1">{error.message}</p>
                      </div>
                      {error.details && (
                        <details className="mt-2">
                          <summary className="text-xs text-red-700 cursor-pointer hover:text-red-900">
                            상세 정보 보기
                          </summary>
                          <div className="mt-2 pl-2 border-l-2 border-red-300">
                            <pre className="text-xs text-red-700 overflow-x-auto bg-red-100 p-2 rounded">
                              {JSON.stringify(error.details, null, 2)}
                            </pre>
                          </div>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 경고 목록 */}
            {currentValidation.warnings.length > 0 && (
              <div className="px-6 py-4 border-b">
                <h4 className="text-sm font-semibold text-yellow-600 mb-3 flex items-center">
                  <Info className="h-4 w-4 mr-1" />
                  경고 ({currentValidation.warnings.length}개)
                </h4>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {currentValidation.warnings.map((warning, index) => (
                    <div key={index} className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                      <div className="flex items-start">
                        <span className="px-2 py-0.5 bg-yellow-200 text-yellow-800 rounded text-xs font-semibold mr-2 whitespace-nowrap">
                          {warning.category}
                        </span>
                        <p className="text-sm text-yellow-800 flex-1">{warning.message}</p>
                      </div>
                      {warning.details && (
                        <details className="mt-2">
                          <summary className="text-xs text-yellow-700 cursor-pointer hover:text-yellow-900">
                            상세 정보 보기
                          </summary>
                          <div className="mt-2 pl-2 border-l-2 border-yellow-300">
                            <pre className="text-xs text-yellow-700 overflow-x-auto bg-yellow-100 p-2 rounded">
                              {JSON.stringify(warning.details, null, 2)}
                            </pre>
                          </div>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 통과 메시지 */}
            {currentValidation.isValid && currentValidation.errors.length === 0 && currentValidation.warnings.length === 0 && (
              <div className="px-6 py-8 text-center">
                <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
                <p className="text-lg font-semibold text-green-800">모든 검증을 통과했습니다!</p>
                <p className="text-sm text-gray-600 mt-2">평가를 안전하게 확정할 수 있습니다.</p>
              </div>
            )}

            {/* 푸터 */}
            <div className="px-6 py-4 bg-gray-50 flex justify-end sticky bottom-0">
              <button
                onClick={() => setShowValidationModal(false)}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 transition-colors"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EvaluationPublicManager;
