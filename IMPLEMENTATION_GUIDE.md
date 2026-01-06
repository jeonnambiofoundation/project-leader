# 평가 결과 공개 제어 및 검증 시스템 구현 가이드

## 📋 구현 완료 현황

### ✅ 완료된 파일들

1. **`add_results_public_to_evaluation_sessions.sql`** ✅
   - evaluation_sessions 테이블에 is_results_public 컬럼 추가
   - 인덱스 생성 및 기존 데이터 마이그레이션
   - **실행 방법**: Supabase SQL Editor에서 실행

2. **`src/lib/EvaluationResultsAccess.ts`** ✅
   - 권한 체크 유틸리티 함수들
   - `canViewGradeResults()`, `canViewEmployeePhase1Results()` 등
   - `getEvaluationResultsAccess(userId)` 통합 함수
   - `subscribeToResultsPublicChanges()` 실시간 구독

3. **`src/lib/EvaluationValidationManager.ts`** ✅
   - 평가 완료 전 검증 매니저 클래스
   - 등급평가, 직원 실적평가, 실센터장 성과평가 검증
   - 완료율, 이상치, 예산 초과 등 검증

---

## 🚀 다음 단계: AdminControl.tsx 수정

### 1. Import 추가

파일 상단 (Line 1-60 근처)에 다음 import 추가:

```typescript
// ⭐ [추가 2025-12-22] 평가 결과 공개 제어 및 검증
import { EvaluationValidationManager, ValidationResult } from '../lib/EvaluationValidationManager';
import { Info, AlertTriangle } from 'lucide-react'; // 검증 아이콘
```

### 2. State 추가

State 선언 부분 (Line 160-250 근처)에 다음 state 추가:

```typescript
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ⭐ [추가 2025-12-22] 평가 결과 공개 관리
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const [resultPublicSettings, setResultPublicSettings] = useState<{
  sessionId: string;
  sessionName: string;
  sessionType: string;
  phase: number | null;
  isFinalized: boolean;
  isResultsPublic: boolean;
}[]>([]);

// ⭐ [추가 2025-12-22] 검증 결과 관리
const [validationResults, setValidationResults] = useState<Map<string, ValidationResult>>(new Map());
const [showValidationModal, setShowValidationModal] = useState(false);
const [currentValidation, setCurrentValidation] = useState<ValidationResult | null>(null);
```

### 3. 함수 추가

기존 함수들 다음에 (Line 1000-1500 근처) 다음 함수들 추가:

```typescript
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ⭐ 평가 결과 공개 관리 함수들
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// 세션 공개 설정 로드
const loadResultPublicSettings = async () => {
  try {
    const { data, error } = await supabase
      .from('evaluation_sessions')
      .select('id, name, session_type, phase, is_finalized, is_results_public')
      .order('created_at', { ascending: false });

    if (error) throw error;

    setResultPublicSettings(data.map(s => ({
      sessionId: s.id,
      sessionName: s.name,
      sessionType: s.session_type,
      phase: s.phase,
      isFinalized: s.is_finalized,
      isResultsPublic: s.is_results_public
    })));
  } catch (error) {
    console.error('Error loading result public settings:', error);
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
        ? '평가 결과가 공개되었습니다. 사용자에게 점수/기여율이 표시됩니다.'
        : '평가 결과가 비공개되었습니다. 관리자만 확인할 수 있습니다.'
    );
  } catch (error) {
    console.error('Error toggling results public:', error);
    alert('설정 변경 중 오류가 발생했습니다.');
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ⭐ 검증 관리 함수들
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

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

// 확정 전 검증 강제 (기존 handleFinalizeSession 수정)
const handleFinalizeSessionWithValidation = async (
  sessionId: string,
  sessionType: string,
  phase?: number
) => {
  // 1. 먼저 검증 실행
  const validation = await EvaluationValidationManager.validateSession(
    sessionId,
    sessionType,
    phase
  );

  // 2. 에러가 있으면 확정 불가
  if (!validation.isValid) {
    setCurrentValidation(validation);
    setShowValidationModal(true);
    alert(
      '검증 실패: 에러를 해결한 후 다시 시도해주세요.\n\n' +
      `에러 ${validation.errors.length}개\n` +
      validation.errors.map(e => `- ${e.message}`).join('\n')
    );
    return;
  }

  // 3. 경고만 있으면 확인 후 진행
  if (validation.warnings.length > 0) {
    const proceed = confirm(
      `경고 ${validation.warnings.length}개가 있습니다. 계속 진행하시겠습니까?\n\n` +
      validation.warnings.map(w => `- ${w.message}`).join('\n')
    );
    if (!proceed) return;
  }

  // 4. 검증 통과 → 기존 확정 로직 실행
  await handleFinalizeSession(sessionId);
};
```

### 4. useEffect 수정

기존 useEffect (Line 300-400 근처)에 loadResultPublicSettings 호출 추가:

```typescript
useEffect(() => {
  if (activeTab === 'evaluation') {
    loadEvaluationData();
    loadResultPublicSettings();  // ⭐ 추가
  }
}, [activeTab]);
```

### 5. UI 추가 (평가 관리 탭)

"평가 관리" 탭 내용 부분 (Line 2600-3000 근처)에 다음 섹션 추가:

#### A. 평가 결과 공개 관리 섹션

```tsx
{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
{/* ⭐ 평가 결과 공개 관리 섹션 */}
{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}

<div className="bg-white rounded-lg shadow-md p-6 mb-6">
  <div className="flex items-center mb-4">
    <Eye className="h-5 w-5 mr-2 text-indigo-600" />
    <h3 className="text-lg font-semibold">평가 결과 공개 관리</h3>
  </div>

  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
    <p className="text-sm text-blue-800">
      💡 <strong>평가 확정(Finalize)</strong>과 <strong>결과 공개</strong>는 별도로 관리됩니다.
    </p>
    <ul className="mt-2 text-xs text-blue-700 space-y-1 ml-4">
      <li>• 확정: 평가 집계 완료, 추가 평가 불가</li>
      <li>• 공개: 사용자에게 점수/기여율 표시 여부 제어</li>
      <li>• 확정 후에도 공개를 지연시켜 관리자가 검토 가능</li>
    </ul>
  </div>

  <div className="overflow-x-auto">
    <table className="min-w-full divide-y divide-gray-200">
      <thead className="bg-gray-50">
        <tr>
          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
            세션명
          </th>
          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
            타입
          </th>
          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
            Phase
          </th>
          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
            확정 상태
          </th>
          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
            결과 공개
          </th>
          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
            액션
          </th>
        </tr>
      </thead>
      <tbody className="bg-white divide-y divide-gray-200">
        {resultPublicSettings.map(session => (
          <tr key={session.sessionId}>
            <td className="px-4 py-3 text-sm text-gray-900">
              {session.sessionName}
            </td>
            <td className="px-4 py-3 text-sm">
              <span className={`px-2 py-1 rounded-full text-xs ${
                session.sessionType === 'grade' ? 'bg-purple-100 text-purple-800' :
                session.sessionType === 'performance' ? 'bg-blue-100 text-blue-800' :
                'bg-green-100 text-green-800'
              }`}>
                {session.sessionType === 'grade' ? '등급평가' :
                 session.sessionType === 'performance' ? '실센터장' : '직원'}
              </span>
            </td>
            <td className="px-4 py-3 text-sm text-gray-600">
              {session.phase ? `${session.phase}차` : '-'}
            </td>
            <td className="px-4 py-3 text-sm">
              {session.isFinalized ? (
                <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">
                  ✓ 확정됨
                </span>
              ) : (
                <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs">
                  진행 중
                </span>
              )}
            </td>
            <td className="px-4 py-3 text-sm">
              {session.isResultsPublic ? (
                <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-semibold">
                  👁️ 공개됨
                </span>
              ) : (
                <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs">
                  🔒 비공개
                </span>
              )}
            </td>
            <td className="px-4 py-3 text-sm">
              {session.isFinalized ? (
                <button
                  onClick={() => toggleResultsPublic(session.sessionId, session.isResultsPublic)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    session.isResultsPublic
                      ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700'
                  }`}
                >
                  {session.isResultsPublic ? '🔒 비공개로 전환' : '👁️ 공개하기'}
                </button>
              ) : (
                <span className="text-xs text-gray-400">
                  (확정 후 공개 가능)
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</div>
```

#### B. 검증 결과 모달

```tsx
{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
{/* ⭐ 검증 결과 모달 */}
{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}

{showValidationModal && currentValidation && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[80vh] overflow-y-auto m-4">
      {/* 헤더 */}
      <div className={`px-6 py-4 border-b ${
        currentValidation.isValid
          ? 'bg-green-50 border-green-200'
          : 'bg-red-50 border-red-200'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            {currentValidation.isValid ? (
              <CheckCircle className="h-6 w-6 text-green-600 mr-2" />
            ) : (
              <AlertTriangle className="h-6 w-6 text-red-600 mr-2" />
            )}
            <h3 className="text-lg font-semibold">
              {currentValidation.isValid ? '검증 통과' : '검증 실패'}
            </h3>
          </div>
          <button
            onClick={() => setShowValidationModal(false)}
            className="text-gray-400 hover:text-gray-600"
          >
            ✕
          </button>
        </div>
      </div>

      {/* 통계 */}
      <div className="px-6 py-4 bg-gray-50 border-b">
        <h4 className="text-sm font-semibold mb-2">검증 통계</h4>
        <div className="grid grid-cols-4 gap-4">
          <div>
            <p className="text-xs text-gray-500">총 대상</p>
            <p className="text-lg font-bold text-gray-900">
              {currentValidation.stats.totalTargets}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">완료</p>
            <p className="text-lg font-bold text-green-600">
              {currentValidation.stats.completedTargets}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">완료율</p>
            <p className="text-lg font-bold text-blue-600">
              {currentValidation.stats.completionRate.toFixed(1)}%
            </p>
          </div>
          {currentValidation.stats.avgScore !== undefined && (
            <div>
              <p className="text-xs text-gray-500">평균 점수</p>
              <p className="text-lg font-bold text-indigo-600">
                {currentValidation.stats.avgScore.toFixed(1)}점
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
          <div className="space-y-2">
            {currentValidation.errors.map((error, index) => (
              <div key={index} className="bg-red-50 border border-red-200 rounded-lg p-3">
                <div className="flex items-start">
                  <span className="px-2 py-0.5 bg-red-200 text-red-800 rounded text-xs font-semibold mr-2">
                    {error.category}
                  </span>
                  <p className="text-sm text-red-800 flex-1">{error.message}</p>
                </div>
                {error.details && (
                  <div className="mt-2 pl-2 border-l-2 border-red-300">
                    <pre className="text-xs text-red-700 overflow-x-auto">
                      {JSON.stringify(error.details, null, 2)}
                    </pre>
                  </div>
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
          <div className="space-y-2">
            {currentValidation.warnings.map((warning, index) => (
              <div key={index} className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                <div className="flex items-start">
                  <span className="px-2 py-0.5 bg-yellow-200 text-yellow-800 rounded text-xs font-semibold mr-2">
                    {warning.category}
                  </span>
                  <p className="text-sm text-yellow-800 flex-1">{warning.message}</p>
                </div>
                {warning.details && (
                  <div className="mt-2 pl-2 border-l-2 border-yellow-300">
                    <pre className="text-xs text-yellow-700 overflow-x-auto">
                      {JSON.stringify(warning.details, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 푸터 */}
      <div className="px-6 py-4 bg-gray-50 flex justify-end space-x-2">
        <button
          onClick={() => setShowValidationModal(false)}
          className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
        >
          닫기
        </button>
      </div>
    </div>
  </div>
)}
```

---

## 📝 다음 구현 파일들

### 4. ProjectDetail.tsx 수정

**위치**: `src/pages/ProjectDetail.tsx`

**수정 사항**:
1. Import 추가
2. State 추가
3. 권한 체크 useEffect
4. 기여율 조건부 렌더링

**상세 가이드는 별도 파일 참조**: `PROJECTDETAIL_GUIDE.md`

### 5. Dashboard.tsx 수정

**위치**: `src/pages/Dashboard.tsx`

**수정 사항**:
1. Import 추가
2. State 추가
3. 권한 체크 useEffect
4. 점수 조건부 렌더링

**상세 가이드는 별도 파일 참조**: `DASHBOARD_GUIDE.md`

### 6. DetailedResults.tsx 수정

**위치**: `src/pages/DetailedResults.tsx`

**수정 사항**:
1. Import 추가
2. State 추가
3. 권한 체크 useEffect
4. 등급/점수/기여율 조건부 렌더링

**상세 가이드는 별도 파일 참조**: `DETAILEDRESULTS_GUIDE.md`

---

## ✅ 구현 체크리스트

- [x] DB 마이그레이션 SQL 파일 생성
- [x] EvaluationResultsAccess.ts 유틸리티 구현
- [x] EvaluationValidationManager.ts 검증 매니저 구현
- [ ] AdminControl.tsx 수정
  - [ ] Import 추가
  - [ ] State 추가
  - [ ] 함수 추가
  - [ ] useEffect 수정
  - [ ] 평가 결과 공개 관리 UI 추가
  - [ ] 검증 결과 모달 추가
- [ ] ProjectDetail.tsx 수정
- [ ] Dashboard.tsx 수정
- [ ] DetailedResults.tsx 수정
- [ ] 통합 테스트

---

## 🎯 테스트 방법

### 1. DB 마이그레이션 테스트
```sql
-- Supabase SQL Editor에서 실행
\i add_results_public_to_evaluation_sessions.sql

-- 확인
SELECT name, is_finalized, is_results_public
FROM evaluation_sessions
LIMIT 10;
```

### 2. 권한 체크 테스트
```typescript
// 브라우저 콘솔에서
import { getEvaluationResultsAccess } from './lib/EvaluationResultsAccess';

const access = await getEvaluationResultsAccess(currentUserId);
console.log(access);
```

### 3. 검증 테스트
```typescript
// 브라우저 콘솔에서
import { EvaluationValidationManager } from './lib/EvaluationValidationManager';

const result = await EvaluationValidationManager.validateSession(
  'session-id',
  'grade'
);
console.log(result);
```

---

## 📞 문의 및 지원

문제 발생 시 다음 정보 포함하여 문의:
1. 에러 메시지 (콘솔 로그)
2. 수정한 파일 및 라인
3. 재현 단계

---

**작성일**: 2025-12-22
**버전**: 1.0
**예상 작업 시간**: 총 13시간
