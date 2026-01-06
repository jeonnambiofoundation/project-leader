-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 평가 결과 공개 제어 컬럼 추가
-- 작성일: 2025-12-22
-- 목적: 평가 완료 후에도 관리자가 공개 시점 제어
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

-- 1. 컬럼 추가
ALTER TABLE evaluation_sessions
ADD COLUMN IF NOT EXISTS is_results_public BOOLEAN DEFAULT FALSE;

-- 2. 기존 데이터 처리 (확정된 세션은 자동 공개)
-- 이미 확정된 세션들은 기존 동작 유지를 위해 공개 상태로 설정
UPDATE evaluation_sessions
SET is_results_public = TRUE
WHERE is_finalized = TRUE;

-- 3. 인덱스 생성 (조회 성능 최적화)
CREATE INDEX IF NOT EXISTS idx_eval_sessions_results_public
  ON evaluation_sessions(session_type, is_results_public);

-- 4. 복합 인덱스 추가 (세션 타입 + Phase + 공개 여부)
CREATE INDEX IF NOT EXISTS idx_eval_sessions_type_phase_public
  ON evaluation_sessions(session_type, phase, is_results_public)
  WHERE is_finalized = TRUE;

-- 5. 코멘트 추가
COMMENT ON COLUMN evaluation_sessions.is_results_public IS
  '평가 결과 공개 여부 (TRUE: 사용자에게 점수/기여율 표시, FALSE: 관리자만 확인)';

-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- 사용 예시:
--
-- 1. 평가 확정 (관리자)
--    UPDATE evaluation_sessions
--    SET is_finalized = TRUE, is_open = FALSE
--    WHERE id = 'session-id';
--    → 평가 집계 완료, 추가 평가 불가능
--    → is_results_public = FALSE (아직 비공개)
--
-- 2. 결과 공개 (관리자)
--    UPDATE evaluation_sessions
--    SET is_results_public = TRUE
--    WHERE id = 'session-id';
--    → 사용자에게 점수/기여율 표시 시작
--
-- 3. 결과 비공개 전환 (관리자)
--    UPDATE evaluation_sessions
--    SET is_results_public = FALSE
--    WHERE id = 'session-id';
--    → 재검토 필요 시 다시 비공개 처리
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

-- 확인 쿼리
SELECT
  name,
  session_type,
  phase,
  is_finalized,
  is_results_public,
  created_at
FROM evaluation_sessions
ORDER BY created_at DESC
LIMIT 10;
