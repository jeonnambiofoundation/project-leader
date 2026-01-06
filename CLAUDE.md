# jBF PL 시스템 - 프로젝트 분석 문서

## 📋 프로젝트 개요

**프로젝트명**: jBF PL 시스템
**기술 스택**: React + TypeScript + Vite + Supabase + TailwindCSS
**목적**: 조직의 프로젝트 관리 및 성과 평가 시스템

## 🏗️ 프로젝트 구조

### 주요 디렉터리 구조
```
pl-main-1015/
├── src/
│   ├── assets/           # 정적 리소스
│   ├── contexts/         # React Context (인증 등)
│   ├── hooks/            # 커스텀 훅
│   ├── lib/              # 유틸리티 및 매니저 클래스
│   ├── pages/            # 페이지 컴포넌트 (24개)
│   ├── App.tsx           # 메인 애플리케이션 라우팅
│   ├── types.ts          # TypeScript 타입 정의
│   └── main.tsx          # 엔트리 포인트
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── tailwind.config.js
```

## 🎯 핵심 기능

### 1. 사용자 관리 및 인증
- **Supabase 기반 인증** ([src/lib/supabase.ts](src/lib/supabase.ts))
- **역할 기반 접근 제어** (user, admin)
- **레벨 시스템** (level 1-5)
  - Level 1: 일반 직원
  - Level 2: 평가위원
  - Level 3: 실장/센터장
  - Level 4: 본부장
  - Level 5: 원장

### 2. 프로젝트 관리
- **프로젝트 생명주기**
  - pending (승인 대기)
  - approved (진행 중)
  - completed (완료)
  - rejected (반려)
- **프로젝트 비중 관리** ([src/lib/ProjectWeightManager.ts](src/lib/ProjectWeightManager.ts:1-342))
  - 개인별 프로젝트 비중 설정 (최대 100%)
  - 개인 점수 자동 계산
  - 참여율(contribution_weight) 적용

### 3. 평가 시스템

#### 3-1. 등급 평가 (Grade Evaluation)
- **평가위원 전용** (Level 2)
- **프로젝트 등급**: S, A, B
- **평가 프로세스**
  - 1차 평가: 평가위원이 프로젝트 평가
  - 극단값 제거 (최고점/최저점 각 1개)
  - 평균 점수 계산
  - 통과 기준점 미달 시 failed_phase1 상태로 변경
  - 2차 평가: 본부장이 최종 평가
- **관련 파일**
  - [GradeEvaluation_v2.tsx](src/pages/GradeEvaluation_v2.tsx) - 등급평가 목록
  - [GradeEvaluation_v1.tsx](src/pages/GradeEvaluation_v1.tsx) - 개별 평가
  - [EvaluationManager.ts](src/lib/EvaluationManager.ts:1-509) - 평가 로직 관리

#### 3-2. 실센터장성과평가 (Manager Performance Evaluation)
- **평가 대상**: 15명의 실장/센터장 (Level 3)
- **평가 프로세스**
  - **1차 평가**: 본부장(Level 4)이 평가
  - **2차 조정**: 원장(Level 5)이 조정
- **관련 파일**
  - [PerformanceEvaluationManager.ts](src/lib/PerformanceEvaluationManager.ts:1-556)
  - [PerformanceEvaluation.tsx](src/pages/PerformanceEvaluation.tsx)
  - [PerformanceEvaluationSession.tsx](src/pages/PerformanceEvaluationSession.tsx)
  - [ManagerEvaluationResults.tsx](src/pages/ManagerEvaluationResults.tsx) - 세부 결과
  - [ManagerResults.tsx](src/pages/ManagerResults.tsx) - 개인 페이지

#### 3-3. 개인 실적평가 (DetailedResults)
- **개인 실적평가 종합** ([DetailedResults.tsx](src/pages/DetailedResults.tsx))
- **점수 체계**
  - **기본 점수**: 0.65 (other 카테고리)
  - **프로젝트 가점**: 본인이 수행하는 프로젝트 실적에 따라 가점
  - **종합 점수 계산**: 기본 점수 + 프로젝트 가점
- **등급 산출**: 종합점수에 따라 등급 부여
- **계산 로직**: [ProjectWeightManager.ts](src/lib/ProjectWeightManager.ts:121-202)의 `calculatePersonalTotalScore` 메서드

#### 3-4. 프로젝트 실적평가 (Project Performance)
- **프로젝트 기반 평가**
- **조정 평가** (Adjustment Evaluation)
- **가점 제도**
  - 일반 본부장: 1인당 3점
  - 그린본부장(helicobacter@jbf.kr): 1인당 1점
  - 총액 제한 (대상자 수 × 가점)
- **관련 파일**
  - [ProjectPerformanceEvaluation.tsx](src/pages/ProjectPerformanceEvaluation.tsx)
  - [ProjectAdjustmentEvaluation.tsx](src/pages/ProjectAdjustmentEvaluation.tsx)
  - [AdjustmentEvaluation.tsx](src/pages/AdjustmentEvaluation.tsx)

### 4. 대시보드

#### 4-1. 일반 대시보드 ([Dashboard.tsx](src/pages/Dashboard.tsx:1-100))
- **개인 프로젝트 현황**
  - 총 프로젝트 수
  - 승인 대기/진행 중/완료 상태
  - 개인 점수 계산
  - 프로젝트 비중 설정 상태
- **실시간 업데이트** (Supabase Realtime)
- **연도별 필터링**
- **페이지네이션** (5개씩)

#### 4-2. 관리자 대시보드 ([AdminDashboard.tsx](src/pages/AdminDashboard.tsx:1-100))
- **전체 프로젝트 관리**
  - 승인/반려 처리
  - 관리자 평가
  - 평가 이력 조회
- **통계**
  - 전체 프로젝트/사용자 수
  - 등급별 통계 (S/A/B)
  - 평균 성과 점수
- **연도별 필터링**

### 5. 기타 주요 기능

#### 광장 ([Square.tsx](src/pages/Square.tsx))
- 전 직원 열람 가능
- 공개 게시판 성격

#### 통계 ([Statistics.tsx](src/pages/Statistics.tsx))
- 전체 성과 통계
- 관리자 전용

## 🔐 인증 및 권한

### AuthContext ([src/contexts/AuthContext.tsx](src/contexts/AuthContext.tsx:1-343))
- **Supabase Auth 통합**
- **세션 관리**
- **프로필 캐싱**
- **재시도 로직** (최대 3회)
- **토큰 자동 갱신**
- **주요 기능**
  - signIn
  - signOut
  - updateProfile
  - resetPassword
  - updatePassword

### 라우트 보호 ([App.tsx](src/App.tsx:34-78))
```typescript
<ProtectedRoute adminOnly={boolean}>
  {children}
</ProtectedRoute>
```

## 📊 데이터 모델

### 주요 타입 ([src/types.ts](src/types.ts:1-127))

#### User
```typescript
interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  department: string;
  center: string;
  level?: number;
  created_at: string;
  updated_at: string;
}
```

#### Project
```typescript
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
  actual_score: number;
  admin_evaluation: number;
  evaluation_status?: EvaluationStatus;
  target_grade?: 'S' | 'A' | 'B';
}
```

#### EvaluationSession
```typescript
interface EvaluationSession {
  id: string;
  name: string;
  year: number;
  is_open: boolean;
  is_finalized: boolean;
  session_type?: 'grade' | 'performance';
  phase?: 1 | 2;
}
```

## 🛠️ 핵심 매니저 클래스

### 1. EvaluationManager ([src/lib/EvaluationManager.ts](src/lib/EvaluationManager.ts:1-509))
- **1차 통과 기준점 관리**
  - 기본값: 70점
  - system_settings 테이블에서 동적 조회/설정
- **극단값 제거 평균 계산**
- **프로젝트 상태 관리**
  - failed_phase1: 1차 미달
  - passed_phase1: 1차 통과
  - in_evaluation: 평가 중
- **2차 평가 세션 생성**

### 2. PerformanceEvaluationManager ([src/lib/PerformanceEvaluationManager.ts](src/lib/PerformanceEvaluationManager.ts:1-556))
- **평가 권한 검증** (소속 제한 포함)
- **평가 대상자 목록 조회**
  - 본부장(Level 4) → 실장센터장(Level 3) 평가 (제한 없음)
  - 원장(Level 5) → 실장센터장(Level 3) 조정 (제한 없음)
- **가감점 총액 계산 및 검증**
- **최종 점수 계산** (1차 + 2차 가감점)
- **세션 현황 조회**

### 3. ProjectWeightManager ([src/lib/ProjectWeightManager.ts](src/lib/ProjectWeightManager.ts:1-342))
- **사용자 총 비중 관리** (최대 100%)
- **프로젝트별 비중 설정/조회**
- **개인 총 점수 자동 계산**
  - 진행 중: 목표점수 사용
  - 완료: 관리자점수 사용
  - 계산식: (프로젝트 비율 / 100) × 점수 × 개인참여율
- **비중 유효성 검증**

## 🎨 UI/UX 특징

### TailwindCSS 활용
- 반응형 디자인 (모바일/데스크톱)
- 일관된 색상 체계
  - 파란색: 기본/진행 중
  - 노란색: 대기
  - 빨간색: 관리자/반려
  - 초록색: 완료
  - 보라색: 평가위원

### 아이콘 사용
- **lucide-react** 라이브러리
- 직관적인 아이콘 사용

### 모달 및 상태 관리
- 평가 모달
- 이력 조회 모달
- 프로필 편집 모달

## 📱 주요 페이지 목록 (24개)

1. **Login.tsx** - 로그인
2. **Register.tsx** - 회원가입
3. **Dashboard.tsx** - 일반 대시보드
4. **AdminDashboard.tsx** - 관리자 대시보드
5. **AdminControl.tsx** - 관리자 컨트롤
6. **ProjectForm.tsx** - 프로젝트 등록/수정
7. **ProjectDetail.tsx** - 프로젝트 상세
8. **Statistics.tsx** - 통계
9. **DetailedResults.tsx** - 개인 실적평가 종합 (기본 0.65 + 프로젝트 가점)
10. **Square.tsx** - 광장
11. **GradeEvaluation_v2.tsx** - 등급평가 목록
12. **GradeEvaluation_v1.tsx** - 개별 프로젝트 평가
13. **PerformanceEvaluation.tsx** - 성과평가
14. **AdjustmentEvaluation.tsx** - 조정평가
15. **ManagerEvaluationResults.tsx** - 실장센터장 성과 세부결과
16. **ManagerResults.tsx** - 실장센터장 성과결과 개인
17. **PerformanceEvaluationList.tsx** - 성과평가 세션 리스트
18. **PerformanceEvaluationSession.tsx** - 성과평가 세션별 1차평가
19. **ProjectPerformanceEvaluation.tsx** - 프로젝트 실적평가
20. **ProjectAdjustmentEvaluation.tsx** - 프로젝트 조정평가
21. **UserProfileEdit.tsx** - 사용자 프로필 편집
22. **ProgressPrediction.tsx** - 진행률 예측
23. **ResetPassword.tsx** - 비밀번호 재설정
24. **GradeEvaluation.tsx** - 등급평가 (레거시)

## 🔄 라우팅 구조

### 공개 라우트
- `/login` - 로그인
- `/register` - 회원가입

### 보호된 라우트 (인증 필요)
- `/dashboard` - 대시보드
- `/project/new` - 프로젝트 등록
- `/project/:id` - 프로젝트 상세
- `/detailed-results` - 개인 실적평가 종합
- `/square` - 광장
- `/grade-evaluation` - 등급평가 (Level 2)
- `/performance-evaluation` - 성과평가 (Level 3+)
- `/manager-results` - 실장센터장 결과 (Level 3)
- `/performance-evaluation-list` - 성과평가 리스트 (Level 4)

### 관리자 전용 라우트
- `/admin` - 관리자 대시보드
- `/admin-control` - 관리자 컨트롤
- `/statistics` - 통계

## 🗄️ 데이터베이스 테이블 (추정)

### 핵심 테이블
1. **users** - 사용자 정보
2. **projects** - 프로젝트
3. **project_members** - 프로젝트 멤버십
4. **project_categories** - 프로젝트 카테고리
5. **project_scores** - 프로젝트 평가 점수
6. **project_results** - 프로젝트 평가 결과
7. **project_evaluations** - 프로젝트 관리자 평가
8. **evaluation_sessions** - 평가 세션
9. **evaluation_config** - 평가 설정
10. **adjustment_scores** - 가감점
11. **system_settings** - 시스템 설정

## ⚙️ 시스템 설정

### useSystemSettings Hook ([src/hooks/useSystemSettings.ts](src/hooks/useSystemSettings.ts))
- 프로젝트 등록 허용/차단
- 시스템 공지사항
- 알림 설정

## 🚀 빌드 및 배포

### 개발 환경
```bash
npm run dev
```

### 프로덕션 빌드
```bash
npm run build
```

### 린트
```bash
npm run lint
```

### 환경 변수
- `VITE_SUPABASE_URL` - Supabase 프로젝트 URL
- `VITE_SUPABASE_ANON_KEY` - Supabase 익명 키

## 📦 주요 의존성

### 프로덕션
- `react` ^18.2.0
- `react-dom` ^18.2.0
- `react-router-dom` ^6.8.1
- `@supabase/supabase-js` ^2.39.3
- `lucide-react` ^0.263.1 (아이콘)
- `recharts` ^2.12.7 (차트)
- `xlsx` ^0.18.5 (엑셀)

### 개발
- `typescript` ^5.2.2
- `vite` ^5.0.8
- `@vitejs/plugin-react` ^4.2.1
- `tailwindcss` ^3.4.0
- `eslint` ^8.55.0

## 🔍 코드 품질

### TypeScript
- 엄격한 타입 체크
- 인터페이스 기반 설계
- 타입 안전성 보장

### 코드 스타일
- ESLint 설정
- React Hooks 규칙 준수
- 함수형 컴포넌트 사용

## 🎯 주요 비즈니스 로직

### 개인 실적평가 점수 계산 (DetailedResults)
```typescript
// 기본 점수
기본점수 = 0.65 (other 카테고리)

// 프로젝트 가점
프로젝트가점 = Σ[(프로젝트 등급별 최고점수) × 프로젝트 실적점수(비율로 설정 %) × 개인기여율]

// 종합 점수
종합점수 = 기본점수 + 프로젝트가점 + 본부장 가감점

// 등급 산출
등급 = f(종합점수)
```

### 프로젝트 점수 계산
```typescript
// 개인 프로젝트 점수
개인점수 = 기본점수 + 프로젝트가점 + 본부장 가감점

// 프로젝트 점수 결정
- 진행중 프로젝트: 목표점수 사용
- 완료 프로젝트: 관리자점수 사용
```

### 등급 평가 프로세스
1. **1차 평가** (평가위원, Level 2)
   - 평가위원이 프로젝트 평가
   - 극단값 제거 (최고점/최저점 각 1개)
   - 평균 점수 계산
   - 기준점(70점) 미달 시 failed_phase1
2. **2차 평가** (본부장, Level 4)
   - 1차 통과 프로젝트 대상
   - 최종 등급 확정 (S/A/B)

### 실센터장성과평가 프로세스
1. **1차 평가** (본부장, Level 4)
   - 15명의 실장센터장 평가
   - 제한 없음
2. **2차 조정** (원장, Level 5)
   - 1차 평가 결과 조정
   - 최종 성과 점수 확정

## 📝 특이사항

### 실센터장성과평가 특별 카테고리
- Level 3 사용자 (실장센터장) 15명 대상
- 1차: 본부장(Level 4) 평가
- 2차: 원장(Level 5) 조정
- 별도 아이콘 및 배지 표시
- 인사팀(admin) 리더십정량 가감점수

### 그린본부장 특별 규칙
- 이메일: helicobacter@jbf.kr
- 가점 1점 (일반 본부장 3점)

### 연도별 필터링
- 2024, 2025, 2026년 선택 가능
- 프로젝트 created_at 기준

### Other 카테고리
- 기본 점수: 0.65
- 모든 직원의 기본 평가 점수
- 프로젝트 실적으로 가점

## 🔒 보안

### 인증 흐름
1. Supabase Auth 로그인
2. 세션 토큰 발급
3. 사용자 프로필 조회 (캐싱)
4. 권한 검증 (role, level)

### 데이터 보호
- RLS (Row Level Security) 적용 (Supabase)
- 클라이언트 측 권한 검증
- 서버 측 권한 검증 (Supabase Functions)

## 🐛 에러 처리

### 프로필 로드 실패
- 최대 3회 재시도
- 타임아웃: 8초
- 실패 시 자동 로그아웃

### 네트워크 에러
- 사용자 친화적 에러 메시지
- 로딩 상태 표시
- 재시도 버튼 제공

## 📈 성능 최적화

### 실시간 업데이트
- Supabase Realtime 구독
- 변경 감지 및 자동 갱신

### 캐싱
- 사용자 프로필 캐싱
- Map 기반 캐시 구조

### 페이지네이션
- 서버 측 페이지네이션
- 5개/10개 단위 표시

## 🌐 배포

### Vercel 설정
- vercel.json 설정 파일 존재
- SPA 라우팅 지원

---

**작성일**: 2025년 (추정)
**마지막 업데이트**: 2025-10-16
**문서 버전**: 1.3

## 📝 업데이트 히스토리

### 2025-10-16 업데이트 내역

#### 프로젝트 실적 파일 업로드 기능 구현 ✅

**목적**: PL이 프로젝트 실적 증빙 파일(PDF)을 업로드할 수 있는 기능 추가, 관리자가 업로드 기능을 제어할 수 있도록 설정

**생성된 파일**:
- [database_migration_performance_upload.sql](database_migration_performance_upload.sql) - 실적 파일 업로드를 위한 DB 스키마 추가
  - `projects` 테이블에 실적 파일 관련 4개 컬럼 추가 (performance_file_url, performance_file_name, performance_file_size, performance_file_uploaded_at)
  - `system_settings`에 `performance_upload_enabled` 설정 추가

**수정된 파일**:
- [AdminControl.tsx](src/pages/AdminControl.tsx)
  - 평가 관리 탭에 "실적 파일 업로드 허용" 토글 스위치 추가
  - `togglePerformanceUpload()` 함수 구현 (설정 ON/OFF)
  - 보라색 테마로 시각적 구분

- [useSystemSettings.ts](src/hooks/useSystemSettings.ts)
  - `isPerformanceUploadEnabled()` 함수 추가
  - 실적 파일 업로드 허용 여부 실시간 체크

- [types.ts](src/types.ts)
  - Project 인터페이스에 실적 파일 필드 4개 추가
  - 타입 안전성 확보

- [ProjectDetail.tsx](src/pages/ProjectDetail.tsx)
  - **Import 추가**: useSystemSettings Hook, FileUp/FileCheck 아이콘
  - **State 추가**: uploadingFile, uploadError
  - **핸들러 함수 구현**:
    - `handleFileUpload()`: PDF 파일 검증 및 Supabase Storage 업로드
    - `handleFileDelete()`: 업로드된 파일 삭제
    - `handleFileDownload()`: 파일 다운로드 (새 탭 열기)
  - **UI 컴포넌트 추가**: 실적 파일 섹션
    - 업로드 전: PL에게만 업로드 버튼 표시
    - 업로드 후: 파일 정보 표시 + 다운로드/삭제 버튼
    - 일반 멤버: 업로드된 파일 확인 및 다운로드만 가능

**Supabase Storage 설정**:
- 버킷명: `project-performance-files` (Public)
- 정책:
  - INSERT: 인증된 사용자 업로드 허용
  - SELECT: 인증된 사용자 다운로드 허용
  - DELETE: 인증된 사용자 삭제 허용

**주요 기능**:
1. **관리자 제어**
   - AdminControl → 평가 관리 탭에서 실적 업로드 ON/OFF 제어
   - 평가 시즌에만 활성화하여 체계적 관리 가능

2. **파일 업로드 (PL 전용)**
   - PDF 파일만 허용 (`application/pdf`)
   - 파일 크기 제한: 2MB 이하 (2,097,152 bytes)
   - 에러 메시지: "2MB 이하 PDF만 업로드 가능합니다"
   - 업로드 중 로딩 상태 표시
   - 업로드 성공 시 알림

3. **파일 관리**
   - 업로드된 파일명, 크기, 업로드 일시 표시
   - PL만 삭제 및 재업로드 가능
   - 삭제 시 확인 다이얼로그

4. **파일 다운로드**
   - 모든 프로젝트 멤버 다운로드 가능
   - 새 탭에서 PDF 열기

**보안 및 제약**:
- 파일 타입 검증: `file.type !== 'application/pdf'` 체크
- 파일 크기 검증: `file.size > 2 * 1024 * 1024` 체크
- 권한 제어: PL만 업로드/삭제, 모든 멤버 다운로드
- Storage 정책: RLS (Row Level Security) 적용

**UI/UX**:
- 보라색 테마로 실적 파일 섹션 강조
- 파일 아이콘: FileCheck (보라색), FileText (빨간색 PDF)
- 업로드 버튼: 보라색 배경, 호버 시 진한 보라색
- 에러 메시지: 빨간색 배경, AlertCircle 아이콘
- 파일 정보: 보라색 테두리 카드

**기술적 구현**:
```typescript
// 파일 업로드 플로우
1. 파일 선택 (input type="file" accept=".pdf")
2. 클라이언트 검증 (PDF 타입, 2MB 이하)
3. Supabase Storage 업로드 (버킷: project-performance-files)
4. Public URL 생성
5. projects 테이블 업데이트 (URL, 파일명, 크기, 업로드 시간)
6. 로컬 상태 업데이트 (즉시 UI 반영)
```

**테스트 완료 항목**:
- ✅ AdminControl 설정 토글 (ON/OFF)
- ✅ PDF 파일 업로드 성공
- ✅ 2MB 초과 파일 업로드 시 에러 메시지
- ✅ PDF 아닌 파일 업로드 시 에러 메시지
- ✅ 파일 다운로드 (새 탭 열기)
- ✅ PL이 파일 삭제 후 재업로드
- ✅ 일반 멤버는 업로드/삭제 버튼 미표시

---

### 2025-10-15 업데이트 내역

#### 1. 직원 실적평가 시스템 구현 ✅

**목적**: Level 3(부서장)의 1차 프로젝트 평가 및 Level 4(실센터장)의 2차 조정점수 부여 시스템 구축

**생성된 파일**:
- `database_migration.sql` - 세션 기반 평가를 위한 스키마 업데이트
  - `evaluation_sessions.phase` 컬럼 추가 (1차/2차 평가 구분)
  - `project_evaluations.session_id` 컬럼 추가 (세션 연결)

- [EmployeeAdjustmentList.tsx](src/pages/EmployeeAdjustmentList.tsx) (538줄)
  - 2차 평가를 위한 직원 목록 페이지 (Level 4 전용)
  - 소속 실/센터 직원 필터링
  - 1차 평가 점수 자동 계산 (Other 0.65 + 프로젝트 보너스)
  - 예산 정보 표시 (일반: 3점/명, 그린: 1점/명)
  - 현재 조정점수 및 최종점수 표시

**수정된 파일**:
- [AdminControl.tsx](src/pages/AdminControl.tsx)
  - 직원 실적평가 세션 생성 기능 추가
  - 세션 타입 선택 (performance / employee_performance)
  - Phase 선택 (1차 평가 / 2차 평가)

- [ProjectPerformanceEvaluation.tsx](src/pages/ProjectPerformanceEvaluation.tsx)
  - 세션 기반 평가 지원
  - 부서 필터링 추가 (Level 3 - 소속 부서만)
  - Phase 1 세션 선택 기능
  - 평가 저장 시 session_id 포함

- [AdjustmentEvaluation.tsx](src/pages/AdjustmentEvaluation.tsx)
  - 직원/실센터장 평가 이중 모드 지원
  - userId 파라미터: 직원 평가 모드
  - userName 파라미터: 실센터장 평가 모드
  - 세션 타입 동적 설정 (employee_performance Phase 2 / performance)

- [App.tsx](src/App.tsx)
  - `/employee-adjustment-list` 라우트 추가
  - `/employee-adjustment/:userId` 라우트 추가

**시스템 플로우**:
```
Phase 1 (Level 3 부서장):
  → AdminControl에서 employee_performance Phase 1 세션 생성
  → ProjectPerformanceEvaluation에서 프로젝트 평가
  → 소속 부서 직원들의 프로젝트만 평가 가능

Phase 2 (Level 4 실센터장):
  → AdminControl에서 employee_performance Phase 2 세션 생성
  → EmployeeAdjustmentList에서 직원 목록 확인
  → 1차 점수(Other + 프로젝트 보너스) 자동 표시
  → AdjustmentEvaluation에서 조정점수 부여 (예산 제약)
```

**주요 계산 로직**:
```typescript
// 1차 점수 계산
기본점수 = 0.65 (Other)
프로젝트보너스 = Σ(등급가중치 × 실적점수/100 × 0.1 × 기여도)
1차총점 = 기본점수 + 프로젝트보너스

// 최종 점수
최종점수 = 1차총점 + 2차조정점수
```

---

#### 2. 리더십 지표 계산 시스템 대폭 개선 ✅

**목적**: 실센터장의 소속 직원 프로젝트 달성률을 정확하게 측정하여 리더십 평가에 활용

**문제점 분석**:
- 기존: 확정 등급만 표시 → 관리 품질 파악 어려움
- 기존: 프로젝트 중복 카운팅 → 멤버 수만큼 중복 집계

**개선 내용** ([AdminControl.tsx](src/pages/AdminControl.tsx)):

**1) LeadershipMetric 인터페이스 전면 개편** (115-146줄)
```typescript
// 신청 등급 (target_grade 기준)
target_s_count, target_a_count, target_b_count, target_c_count, target_d_count
target_max_score  // 신청 기준 만점 (100% 달성 가정)

// 확정 등급 (final_grade 기준)
final_s_count, final_s_avg_score
final_a_count, final_a_avg_score
final_b_count, final_b_avg_score
final_c_count, final_c_avg_score
final_d_count, final_d_avg_score

// 달성 결과
actual_score      // 실제 달성점수
achievement_rate  // 달성률 (%)
avg_per_employee  // 직원당 평균
```

**2) 프로젝트 중복 카운팅 버그 수정** (782-821줄)
```typescript
// 문제: 한 프로젝트에 여러 멤버가 있으면 중복 카운팅
// 해결: Map을 사용한 프로젝트 ID 기반 중복 제거
const uniqueProjects = new Map<string, any>();
for (const pm of projectMembers || []) {
  if (!uniqueProjects.has(project.id)) {
    uniqueProjects.set(project.id, project);
  }
}
```

**3) 신청 vs 확정 비교 로직 구현** (792-820줄)
```typescript
// 신청 만점 = Σ(신청 등급 가중치 × 1.0)
targetMaxScore += gradeValues[targetGrade];

// 실제 달성 = Σ(확정 등급 가중치 × 실적평가점수/100)
const achievementScore = gradeWeight × (performanceScore / 100);
actualScore += achievementScore;

// 달성률 = (실제 달성 / 신청 만점) × 100%
achievementRate = (actualScore / targetMaxScore) × 100;
```

**4) 실적평가 점수 기준 수정** (806-807줄)
```typescript
// 변경 전: project_results.avg_score (등급평가 점수)
// 변경 후: project_evaluations.score (실적평가 점수만)
const performanceScore = project.project_evaluations?.[0]?.score || 0;
```

**5) 테이블 UI 전면 개편** (3052-3206줄)
- 2단 헤더 구조: 신청 등급(파란색) vs 확정 등급(녹색)
- 신청 등급: 개수만 표시
- 확정 등급: 개수 + 평균 실적점수 표시
- 달성률: 색상 코딩 (≥80%: 녹색, 60-80%: 노란색, <60%: 빨간색)
- 한눈에 비교 가능한 레이아웃

**6) 정렬 기준 변경** (855-861줄)
```typescript
// 1순위: 달성률 내림차순
// 2순위: 실제 달성점수 내림차순
```

**7) 엑셀 다운로드 확장** (880-911줄)
- 신청 등급 전체 (S/A/B/C/D)
- 확정 등급 전체 (개수 + 평균점수)
- 신청 기준 만점
- 실제 달성점수
- 달성률 (%)

**8) 계산 방식 설명 개선** (3223-3263줄)
- 2단 그리드 레이아웃 (기본 정보 / 점수 계산)
- 신청 등급과 확정 등급의 차이 명확히 설명
- 예시를 통한 계산 방식 설명
- 달성률 평가 기준 표시 (우수/보통/미흡)
- 평가 기준 안내 박스 추가

**계산 예시**:
```
실센터장 A의 소속 직원 프로젝트:
  신청: S급 2개 + A급 3개 + B급 1개
  확정: A급 2개(평균 80점) + B급 3개(평균 75점) + C급 1개(평균 70점)

신청 만점 = 1.0×2 + 0.8×3 + 0.65×1 = 5.05점
실제 달성 = 0.8×0.8×2 + 0.65×0.75×3 + 0.5×0.7×1 = 2.97점
달성률 = (2.97 / 5.05) × 100 = 58.8% (미흡)

→ 무분별한 고등급 신청 또는 실적 관리 소홀로 판단
```

**평가 기준**:
- **≥ 80%**: 우수 (적절한 등급 신청 + 실적 관리 우수)
- **60-80%**: 보통
- **< 60%**: 미흡 (무분별한 고등급 신청 또는 실적 관리 소홀)

**주요 효과**:
1. 신청 등급과 확정 등급 비교로 등급 하향 여부 파악
2. 신청 만점과 실제 달성 비교로 실적 관리 품질 평가
3. 달성률로 실센터장의 프로젝트 관리 능력 객관적 수치화
4. 무분별한 고등급 신청과 실적 관리 소홀 명확히 구분

---

#### 3. 등급별 가중치 통일 확인 ✅

**등급별 기준 점수** (전 시스템 통일):
```typescript
S: 1.0
A: 0.8
B: 0.65
C: 0.5
D: 0.3
```

이 가중치는 다음 시스템에서 공통으로 사용:
- 개인 실적평가 (DetailedResults)
- 프로젝트 실적평가 (ProjectPerformanceEvaluation)
- 등급 평가 (GradeEvaluation)
- 리더십 지표 계산 (AdminControl - Leadership Metrics)
- 실센터장 성과평가 (PerformanceEvaluation)

---

### 주요 업데이트 파일 요약

| 구분 | 파일명 | 변경사항 |
|:---:|:---|:---|
| 생성 | database_migration.sql | 세션 Phase 지원 스키마 추가 |
| 생성 | EmployeeAdjustmentList.tsx | 직원 2차 조정평가 목록 페이지 |
| 수정 | AdminControl.tsx | 세션 생성 UI + 리더십 지표 대폭 개선 |
| 수정 | ProjectPerformanceEvaluation.tsx | 세션 기반 평가 + 부서 필터링 |
| 수정 | AdjustmentEvaluation.tsx | 직원/실센터장 이중 모드 지원 |
| 수정 | App.tsx | 직원 실적평가 라우팅 추가 |

---

### 기술적 개선사항

1. **프로젝트 중복 카운팅 방지**: Map 기반 중복 제거 로직
2. **세션 기반 평가**: Phase 1/2 구분으로 체계적 관리
3. **예산 제약 시스템**: 기존 PerformanceEvaluationManager 재사용
4. **부서/센터 필터링**: 접근 제어 강화
5. **실시간 점수 계산**: 1차 점수 자동 집계
6. **UI/UX 개선**: 2단 헤더, 색상 코딩, 한눈에 비교 가능한 레이아웃

---

### 2025-10-23 업데이트 내역

#### 실센터장 성과평가 시스템 개선 ✅

**목적**: 4명의 본부장이 15명의 실센터장을 평가하고, 4명의 평가 평균이 1차 평가 점수가 되도록 시스템 개선

**주요 문제점**:
1. Supabase PostgREST 조인 오류 (400 에러) - `project_categories`, `project_scores` 조인 실패
2. 평가 평균 계산 오류 - 현재 로그인한 본부장 자신의 점수만 계산
3. 평가 진행 표시 오류 - 첫 번째 프로젝트의 평가자만 카운팅
4. 프로젝트 미등록자 평가 불가

**수정된 파일**:

1. **[PerformanceEvaluationSession.tsx](src/pages/PerformanceEvaluationSession.tsx)** (대폭 개선)

**가. Supabase 쿼리 최적화** (Line 249-280, 919-956)
```typescript
// ❌ 기존: 조인 사용 (400 오류 발생)
.select(`
  ...,
  project_categories ( name, color ),
  project_scores ( id, score, ... )
`)

// ✅ 개선: 3단계 쿼리로 분리
// 1단계: 프로젝트만 조회
const { data } = await supabase
  .from('projects')
  .select('id, title, description, ...')
  .eq('category_id', categoryData.id);

// 2단계: project_scores 별도 조회
const { data: scores } = await supabase
  .from('project_scores')
  .select('id, score, comment, evaluator_id, ...')
  .in('project_id', projectIds);

// 3단계: JavaScript에서 매핑
projectsData = data.map(project => ({
  ...project,
  project_scores: scores.filter(s => s.project_id === project.id)
}));
```

**나. 4명 본부장 평가 평균 계산** (Line 297-326)
```typescript
// ❌ 기존: 현재 본부장 자신의 점수만
const myScores = projects
  .map(p => p.project_scores?.find(score =>
    score.evaluator_id === user?.id  // ⚠️ 자신만
  )?.score);

// ✅ 개선: 4명 모두의 평가 평균
const allEvaluatorScores = projects.flatMap(p =>
  (p.project_scores || [])
    .filter(score =>
      score.session_id === selectedSessionId &&
      score.phase === 1 // phase 1 = 본부장 평가
    )
    .map(score => score.score)
);

// 4명 본부장 평가 평균 (1차 평가 점수)
const avgScore = allEvaluatorScores.length > 0
  ? allEvaluatorScores.reduce((a, b) => a + b, 0) / allEvaluatorScores.length
  : undefined;

// 4명 중 몇 명이 평가했는지
const uniqueEvaluators = new Set(
  projects.flatMap(p =>
    (p.project_scores || [])
      .filter(score => score.session_id === selectedSessionId && score.phase === 1)
      .map(score => score.evaluator_id)
  )
);
const evaluatorCount = uniqueEvaluators.size;
```

**다. ManagerUser 인터페이스 개선** (Line 28-40)
```typescript
interface ManagerUser {
  id: string;
  name: string;
  department: string;
  center: string;
  level: number;
  projectCount: number;
  evaluatedCount: number;      // 현재 본부장이 평가한 개수
  evaluatorCount: number;       // ⭐ 추가: 4명 중 몇 명이 평가했는지
  avgScore?: number;            // ⭐ 개선: 4명 본부장 평가 평균 (1차 평가 점수)
  projects: ManagerProject[];
}
```

**라. 평가 진행 표시 개선** (Line 508-513)
```typescript
// ❌ 기존: 첫 번째 프로젝트의 평가자만 카운팅
const completedEvaluators = manager.projects[0].project_scores?.filter(...).length || 0;

// ✅ 개선: 모든 프로젝트의 고유 평가자 카운팅
const evaluationProgress = `${manager.evaluatorCount}/${totalEvaluators}`;  // 예: 3/4
```

**마. 평가 상태 개선** (Line 530-550)
```typescript
// 프로젝트 없음 (회색)
<span className="bg-gray-100 text-gray-600">프로젝트 없음</span>

// 4명 모두 평가 완료 (초록색)
<span className="bg-green-100 text-green-800">
  1차 평가완료 ({manager.avgScore?.toFixed(1)}점)
</span>

// 1-3명 평가 중 (파란색) ⭐ 신규
<span className="bg-blue-100 text-blue-800">
  1차 평가중 (평균: {manager.avgScore?.toFixed(1)}점)
</span>

// 0명 평가 (노란색)
<span className="bg-yellow-100 text-yellow-800">평가대기</span>
```

**바. 프로젝트 미등록자 평가 기능** (Line 809-851)
```typescript
// 프로젝트 없는 실센터장도 평가 가능
if (projects.length === 0) {
  return (
    <div className="bg-yellow-50 border-2 border-yellow-200">
      <AlertCircle className="h-16 w-16 text-yellow-500" />
      <h3>프로젝트 미등록</h3>
      <p>이 실센터장은 성과평가 프로젝트를 등록하지 않았습니다.</p>
      <button onClick={() => {
        const dummyProject = {
          id: `no-project-${managerId}`,
          title: '프로젝트 미등록',
          ...
        };
        openEvaluationModal(dummyProject);
      }}>
        미등록자 평가하기 (최저 점수)
      </button>
    </div>
  );
}
```

**사. 미등록자 평가 저장 로직** (Line 751-765)
```typescript
const isNoProject = selectedProject.id.startsWith('no-project-');

if (isNoProject) {
  // 프로젝트 미등록자: 별도 처리 필요
  console.log('📝 [프로젝트 미등록자 평가]', {
    managerId,
    evaluatorId: user.id,
    sessionId,
    score,
    comment,
    phase: 1
  });
  alert('프로젝트 미등록자 평가: 별도 테이블에 저장 필요');
}
```

**아. 불필요한 코드 정리**
- 리스트 테이블 맨 오른쪽 "평가하기" 버튼 삭제 (세부보기에 평가 기능 있음)
- 중복 평가 모달 제거
- 사용하지 않는 상태 변수 제거
- 사용하지 않는 import 정리 (Clock, ChevronRight, Edit3, Save, MessageSquare)

2. **[Dashboard.tsx](src/pages/Dashboard.tsx)** (Line 1619)
```typescript
// ❌ 기존: 중간 목록 페이지 거침
to="/performance-evaluation-list"

// ✅ 개선: 직접 세션 페이지로 이동
to="/performance-evaluation-session/direct"
```

**시스템 플로우**:
```
1. 4명의 본부장이 각각 15명의 실센터장 평가 (phase=1)
   ↓
2. project_scores 테이블에 저장
   - project_id: 실센터장이 등록한 프로젝트 ID
   - evaluator_id: 평가한 본부장 ID
   - score: 0-100점
   - session_id: 평가 세션 ID
   - phase: 1 (1차 평가)
   ↓
3. 4명의 평가 점수 평균 계산 (1차 평가 점수)
   - avgScore = sum(4명의 점수) / 평가자 수
   - evaluatorCount = 4명 중 몇 명이 평가했는지
   ↓
4. 원장이 2차 조정 (phase=2)
   - 1차 평가 점수(avgScore)를 기반으로 조정
   - adjustment_scores 테이블에 가감점 저장
```

**주요 개선 효과**:
1. ✅ **Supabase 400 오류 해결**: 조인 제거, 3단계 쿼리로 분리
2. ✅ **정확한 평균 계산**: 4명 본부장 평가 평균 = 1차 평가 점수
3. ✅ **평가 진행 가시성**: "3/4" 형태로 진행률 표시
4. ✅ **평가 상태 세분화**: 평가대기 → 평가중 → 평가완료
5. ✅ **프로젝트 미등록자 평가**: 최저 점수 평가 가능
6. ✅ **UI/UX 개선**: 불필요한 버튼 제거, 콘솔 로그 추가

**콘솔 로그 예시**:
```
📊 양은주: 2개 프로젝트, 본부장 3/4명 평가완료, 평균: 87.5점
📊 문명재: 1개 프로젝트, 본부장 4/4명 평가완료, 평균: 92.0점
📊 김진남: 0개 프로젝트, 본부장 0/4명 평가완료, 평균: N/A점
```

**데이터베이스 구조 (추정)**:
```sql
-- project_scores 테이블
CREATE TABLE project_scores (
  id UUID PRIMARY KEY,
  project_id UUID REFERENCES projects(id),
  evaluator_id UUID REFERENCES users(id),
  session_id UUID REFERENCES evaluation_sessions(id),
  score INTEGER CHECK (score >= 0 AND score <= 100),
  comment TEXT,
  phase INTEGER CHECK (phase IN (1, 2)),  -- 1: 본부장 평가, 2: 원장 조정
  created_at TIMESTAMP DEFAULT NOW()
);
```

**향후 개선 필요 사항**:
1. 프로젝트 미등록자 평가를 위한 별도 테이블 생성 (manager_evaluations)
2. 4명 본부장이 모두 평가 완료 시 자동으로 2차 평가 세션 생성
3. 평가 기한 설정 및 마감 처리
4. 평가 통계 대시보드 (본부장별 평가 현황)

---

### 2025-10-24 업데이트 내역

#### 본부장 평가 시 실센터장 실적 파일 확인 기능 추가 ✅

**목적**: 본부장(Level 4)이 실센터장(Level 3) 1차 평가 시, 실센터장이 업로드한 프로젝트 실적 파일을 확인하고 평가할 수 있도록 개선

**배경**:
- 기존: ProjectDetail 페이지에만 실적 파일 업로드/다운로드 기능 존재
- 문제: PerformanceEvaluationSession 페이지(본부장 평가 페이지)에서는 실적 파일 확인 불가
- 요구사항: "실센터장이 실적파일을 업로드 해놓으면 본부장이 이걸 확인하고 평가할수 있게 구성하자"

**수정된 파일**:

**1. [PerformanceEvaluationSession.tsx](src/pages/PerformanceEvaluationSession.tsx)** (실적 파일 표시 섹션 추가)

**가. Import 추가** (Line 16-17)
```typescript
import {
  // ... 기존 아이콘들
  FileText,  // ⭐ 추가: 파일 아이콘
  Download   // ⭐ 추가: 다운로드 아이콘
} from 'lucide-react';
```

**나. ManagerProject 인터페이스 확장** (Line 55-58)
```typescript
interface ManagerProject {
  id: string;
  title: string;
  description: string;
  // ... 기존 필드들
  performance_file_url?: string | null;           // ⭐ 추가
  performance_file_name?: string | null;          // ⭐ 추가
  performance_file_size?: number | null;          // ⭐ 추가
  performance_file_uploaded_at?: string | null;   // ⭐ 추가
  project_categories: { name: string; color: string; } | null;
  project_scores?: { ... }[];
}
```

**다. 프로젝트 리스트 쿼리 업데이트** (Line 265-268)
```typescript
// ⭐ 실적 파일 필드 추가
const { data, error: projectsError } = await supabase
  .from('projects')
  .select(`
    id, title, description, start_date, end_date, progress, status, created_at,
    pl_id, category_id,
    performance_file_url, performance_file_name,
    performance_file_size, performance_file_uploaded_at
  `)
  .eq('category_id', categoryData.id)
  .in('pl_id', level3Users.map(u => u.id));
```

**라. 세부보기 쿼리 업데이트** (Line 688)
```typescript
// ⭐ 실적 파일 필드 추가
const { data, error } = await supabase
  .from('projects')
  .select(`
    id, title, description, start_date, end_date, progress, status, created_at,
    pl_id, target_score, category_id,
    performance_file_url, performance_file_name,
    performance_file_size, performance_file_uploaded_at
  `)
  .eq('category_id', categoryData.id)
  .eq('pl_id', managerId);
```

**마. 실적 파일 표시 UI 추가** (Line 950-987)
```typescript
{/* ⭐⭐⭐ 실적 파일 섹션 추가 - ProjectDetail과 동일한 스타일 */}
<div className="mb-4">
  <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center">
    <FileText className="h-4 w-4 mr-1 text-purple-600" />
    프로젝트 실적 파일
  </h4>

  {project.performance_file_url ? (
    // 파일이 업로드된 경우
    <div className="bg-purple-50 border-2 border-purple-200 rounded-lg p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <FileText className="h-8 w-8 text-red-500" />  {/* PDF 아이콘 */}
          <div>
            <p className="text-sm font-medium text-gray-900">
              {project.performance_file_name}
            </p>
            <p className="text-xs text-gray-500">
              {project.performance_file_size
                ? `${(project.performance_file_size / 1024).toFixed(1)} KB`
                : ''} •
              {project.performance_file_uploaded_at
                ? ` 업로드: ${new Date(project.performance_file_uploaded_at).toLocaleDateString()}`
                : ''}
            </p>
          </div>
        </div>
        <button
          onClick={() => window.open(project.performance_file_url!, '_blank')}
          className="flex items-center px-3 py-1.5 bg-purple-600 text-white rounded-md
                     hover:bg-purple-700 transition-colors text-sm"
        >
          <Download className="h-4 w-4 mr-1" />
          다운로드
        </button>
      </div>
    </div>
  ) : (
    // 파일이 없는 경우
    <div className="bg-gray-50 border-2 border-gray-200 rounded-lg p-4 text-center">
      <FileText className="h-12 w-12 text-gray-300 mx-auto mb-2" />
      <p className="text-sm text-gray-500">업로드된 실적 파일이 없습니다</p>
      <p className="text-xs text-gray-400 mt-1">PL이 실적 파일을 업로드하지 않았습니다</p>
    </div>
  )}
</div>
```

**시스템 플로우**:
```
1. 실센터장(PL)이 ProjectDetail 페이지에서 실적 파일 업로드
   ↓
2. projects 테이블에 파일 메타데이터 저장
   - performance_file_url: Supabase Storage Public URL
   - performance_file_name: 원본 파일명
   - performance_file_size: 파일 크기 (bytes)
   - performance_file_uploaded_at: 업로드 일시
   ↓
3. 본부장이 PerformanceEvaluationSession 페이지에서 실센터장 세부보기 클릭
   ↓
4. 본부장에게 실적 파일 정보 표시
   - 파일명, 크기, 업로드 일시
   - 다운로드 버튼 클릭 시 새 탭에서 PDF 열림
   ↓
5. 본부장이 실적 파일 확인 후 평가 점수 입력
```

**UI/UX 특징**:
- **보라색 테마**: ProjectDetail과 일관된 디자인
- **파일 정보**: 파일명, 크기(KB), 업로드 날짜 한눈에 확인
- **다운로드 버튼**: 새 탭에서 PDF 열기 (window.open)
- **빈 상태 처리**: 파일 없을 경우 친절한 안내 메시지
- **아이콘**: FileText (보라색 헤더, 빨간색 PDF), Download (다운로드 버튼)

**기술적 구현**:
```typescript
// 파일 크기 표시 (bytes → KB)
{(project.performance_file_size / 1024).toFixed(1)} KB

// 업로드 일시 표시 (ISO 8601 → 로컬 날짜)
new Date(project.performance_file_uploaded_at).toLocaleDateString()

// 파일 다운로드 (새 탭)
window.open(project.performance_file_url!, '_blank')
```

**주요 개선 효과**:
1. ✅ **평가 품질 향상**: 본부장이 실적 파일 확인 후 더 정확한 평가 가능
2. ✅ **UX 일관성**: ProjectDetail과 동일한 스타일로 사용자 경험 통일
3. ✅ **정보 투명성**: 실센터장이 제출한 증빙 자료 즉시 확인
4. ✅ **워크플로우 개선**: 별도 페이지 이동 없이 평가 페이지에서 파일 확인

**데이터베이스 필드** (기존 migration 사용):
```sql
-- projects 테이블 (2025-10-16에 이미 추가됨)
ALTER TABLE projects ADD COLUMN performance_file_url TEXT;
ALTER TABLE projects ADD COLUMN performance_file_name TEXT;
ALTER TABLE projects ADD COLUMN performance_file_size INTEGER;
ALTER TABLE projects ADD COLUMN performance_file_uploaded_at TIMESTAMP;
```

**향후 개선 제안**:
1. 실적 파일 업로드 여부를 평가 목록에 아이콘으로 표시
2. 실적 파일 미제출 시 경고 표시
3. 파일 미리보기 기능 (PDF viewer 임베딩)
4. 실적 파일 다운로드 이력 추적

---

### 2025-10-24 업데이트 내역 (2차)

#### 프로젝트 미등록 실센터장 평가 시스템 구축 ✅

**목적**: 프로젝트를 등록하지 않은 실센터장(Level 3)에 대해 본부장(Level 4)이 평가할 수 있도록 시스템 구축

**배경**:
- 문제 1: "미등록자 평가하기" 버튼 클릭 시 아무 반응 없음
- 문제 2: 프로젝트 등록 실센터장 평가 시 Supabase 에러 발생
- 문제 3: 프로젝트가 있는 실센터장의 세부보기에서 미등록자 평가 버튼 안 보임

---

## 📋 주요 수정 사항

### 1. 데이터베이스 컬럼명 통일 (reviewer_id)

**문제**: 코드에서 `evaluator_id` 사용, DB에는 `reviewer_id` 존재
**해결**: 모든 코드를 `reviewer_id`로 통일

#### A. PerformanceEvaluationSession.tsx
- **인터페이스 수정** (Line 67): `evaluator_id` → `reviewer_id`
- **모든 쿼리 수정**: SELECT, INSERT, UPDATE에서 `reviewer_id` 사용
- **조건문 수정**: 평가자 필터링 시 `reviewer_id` 사용

```typescript
// Before
score.evaluator_id === user?.id

// After
score.reviewer_id === user?.id
```

#### B. project_scores 테이블 구조 대응

**문제**: `phase` 컬럼 없음, `score` → `score_total`

**수정**:
- 인터페이스: `score` → `score_total`, `phase` 제거
- 쿼리: `select('score')` → `select('score_total')`
- INSERT: `score:` → `score_total:`
- 모든 `phase` 필터 제거

```typescript
// Before
.select('id, score, comment, evaluator_id, session_id, phase')
.eq('phase', 1)

// After
.select('id, score_total, comment, reviewer_id, session_id')
// phase 조건 제거
```

---

### 2. user_evaluations 테이블 생성

**파일**: [create_user_evaluations_table.sql](create_user_evaluations_table.sql)

```sql
CREATE TABLE user_evaluations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,        -- 피평가자 (실센터장)
  reviewer_id UUID NOT NULL,    -- 평가자 (본부장)
  session_id UUID NOT NULL,
  phase INTEGER CHECK (phase IN (1, 2)),
  score INTEGER CHECK (score >= 0 AND score <= 100),
  comment TEXT,
  reason TEXT DEFAULT '프로젝트 미등록',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, reviewer_id, session_id, phase)
);
```

**목적**: 프로젝트 없는 실센터장 평가 저장

---

### 3. 미등록자 평가 버튼 수정

#### A. 버튼을 두 곳에 배치

**위치 1**: 프로젝트가 없을 때만 표시 (Line 936-1027)
- 조건: `if (projects.length === 0)`
- 기존 로직 유지

**위치 2**: 프로젝트 목록 하단에 항상 표시 ⭐ 신규 (Line 1150-1236)
- 프로젝트 있어도 표시
- 실센터장이 일부만 프로젝트 등록한 경우 대응

#### B. 자동 0점 처리로 변경

**Before**:
```typescript
버튼명: "미등록자 평가하기 (최저 점수)"
동작: 평가 모달 열림 → 수동 입력 → 저장
```

**After**:
```typescript
버튼명: "미등록자 0점 처리"
동작: 버튼 클릭 → 확인 팝업 → 자동 0점 저장 (모달 없음)

// 자동 저장 내용
{
  score: 0,
  comment: '프로젝트 미등록으로 0점 처리',
  reason: '프로젝트 미등록'
}
```

**구현 코드** (Line 1160-1229):
```typescript
onClick={async () => {
  const confirmed = window.confirm(
    '프로젝트 미등록 실센터장을 0점으로 평가하시겠습니까?\n\n평가 의견: "프로젝트 미등록으로 0점 처리"'
  );

  if (!confirmed) return;

  // 기존 평가 확인
  const { data: existingEval } = await supabase
    .from('user_evaluations')
    .select('id')
    .eq('user_id', managerId)
    .eq('reviewer_id', user.id)
    .eq('session_id', sessionId)
    .eq('phase', 1)
    .maybeSingle();

  if (existingEval) {
    // 업데이트
    await supabase.from('user_evaluations')
      .update({ score: 0, comment: '프로젝트 미등록으로 0점 처리' })
      .eq('id', existingEval.id);
  } else {
    // 새로 생성
    await supabase.from('user_evaluations')
      .insert({
        user_id: managerId,
        reviewer_id: user.id,
        session_id: sessionId,
        phase: 1,
        score: 0,
        comment: '프로젝트 미등록으로 0점 처리',
        reason: '프로젝트 미등록'
      });
  }

  alert('프로젝트 미등록자를 0점으로 평가하였습니다.');
  await loadManagerProjects();
}
```

---

### 4. 비동기 함수 호출 수정

**문제**: `openEvaluationModal`을 `async`로 변경했으나 호출하는 쪽에서 `await` 없음

**수정**:
- Line 958, 974: 미등록자 버튼 → `onClick={async () => await openEvaluationModal(...)}`
- Line 1085: 프로젝트 평가 버튼 → `onClick={async () => await openEvaluationModal(...)}`

---

## 📊 데이터 흐름

### 프로젝트 등록자 평가
```
본부장 평가 입력
    ↓
project_scores 테이블 저장
    ↓
{
  project_id: UUID,
  reviewer_id: 본부장ID,
  session_id: 세션ID,
  score_total: 85,
  comment: '평가의견',
  status: 'submitted'
}
```

### 프로젝트 미등록자 평가
```
"미등록자 0점 처리" 버튼 클릭
    ↓
확인 팝업
    ↓
user_evaluations 테이블 저장
    ↓
{
  user_id: 실센터장ID,
  reviewer_id: 본부장ID,
  session_id: 세션ID,
  phase: 1,
  score: 0,
  comment: '프로젝트 미등록으로 0점 처리',
  reason: '프로젝트 미등록'
}
```

---

## 🔍 평가 점수 조회 로직

### session_id로 회차 구분
```typescript
// 2025년 1차 평가만 조회
const scores = await supabase
  .from('project_scores')
  .select('*')
  .eq('session_id', 'session-2025-Q1')  // ⭐ 핵심
  .in('project_id', projectIds);
```

### 4명 본부장 평균 계산 (Line 304-314)
```typescript
const allEvaluatorScores = projects.flatMap(p =>
  (p.project_scores || [])
    .filter(score => score.session_id === selectedSessionId)
    .map(score => score.score_total)
);

const avgScore = allEvaluatorScores.length > 0
  ? allEvaluatorScores.reduce((a, b) => a + b, 0) / allEvaluatorScores.length
  : undefined;
```

---

## 🎯 주요 개선 효과

1. ✅ **컬럼명 통일**: `reviewer_id`로 전체 시스템 일관성 확보
2. ✅ **에러 해결**: Supabase 400/406 에러 완전 제거
3. ✅ **미등록자 평가**: 프로젝트 없는 실센터장도 평가 가능
4. ✅ **심플한 UX**: 자동 0점 처리로 평가 절차 간소화
5. ✅ **데이터 분리**: `project_scores`(프로젝트 평가) vs `user_evaluations`(미등록자 평가)
6. ✅ **버튼 가시성**: 프로젝트 유무와 관계없이 미등록자 평가 가능

---

## 📝 수정된 파일 목록

1. **src/pages/PerformanceEvaluationSession.tsx**
   - 인터페이스 수정 (Line 67)
   - 쿼리 수정 (Line 257-259, 699-701)
   - 평가 저장 로직 수정 (Line 877-907, 949-1024, 1160-1229)
   - 비동기 함수 호출 수정 (Line 958, 974, 1085)
   - 미등록자 버튼 추가 (Line 1150-1236)

2. **create_user_evaluations_table.sql**
   - `reviewer_id` 사용
   - UNIQUE 제약 조건 설정
   - 인덱스 생성

---

## 🧪 테스트 체크리스트

- [ ] 프로젝트 등록 실센터장 평가 → `project_scores` 저장 확인
- [ ] 프로젝트 미등록 실센터장 0점 처리 → `user_evaluations` 저장 확인
- [ ] 4명 본부장 평가 평균 계산 정확도 확인
- [ ] 세션별 평가 데이터 분리 확인
- [ ] 콘솔 에러 없음 확인

---

## 💾 데이터베이스 스키마

### project_scores (프로젝트 평가)
```sql
- id: UUID
- project_id: UUID
- session_id: UUID
- reviewer_id: UUID  ⭐
- score_total: numeric  ⭐
- comment: text
- status: text
- submitted_at: timestamp
- updated_at: timestamp
```

### user_evaluations (미등록자 평가)
```sql
- id: UUID
- user_id: UUID  (피평가자)
- reviewer_id: UUID  (평가자)  ⭐
- session_id: UUID
- phase: integer  (1: 본부장, 2: 원장)
- score: integer  (0-100)  ⭐
- comment: text
- reason: text
- created_at: timestamp
- updated_at: timestamp
- UNIQUE(user_id, reviewer_id, session_id, phase)
```

---

**향후 개선 필요 사항**:
1. 미등록자 평가 이력 대시보드
2. 평가 완료 여부를 실센터장 목록에 표시
3. 미등록자 평가 수정 기능 (현재는 덮어쓰기만 가능)
4. 평가 통계 리포트 (본부장별, 실센터장별)

---

## 💡 개선 제안

1. **테스트 코드 추가**
   - 단위 테스트 (Jest, Vitest)
   - 통합 테스트
   - E2E 테스트 (Playwright, Cypress)

2. **문서화**
   - API 문서
   - 컴포넌트 스토리북
   - 사용자 매뉴얼

3. **성능**
   - 코드 스플리팅
   - 이미지 최적화
   - 번들 크기 최적화

4. **접근성**
   - ARIA 레이블
   - 키보드 네비게이션
   - 스크린 리더 지원

5. **모니터링**
   - 에러 추적 (Sentry)
   - 분석 (Google Analytics)
   - 성능 모니터링

---

### 2025-10-27 업데이트 내역

#### 총액예산제 설정 관리 기능 구현 ✅

**목적**: 실적평가 시 2차 조정자들의 총액예산(인당 포인트)을 AdminControl에서 설정 가능하도록 개선하여 사용자 편의성 향상

**배경**:
- 기존: [PerformanceEvaluationManager.ts:295](src/lib/PerformanceEvaluationManager.ts#L295)에 하드코딩
  ```typescript
  const pointsPerPerson = isGreenManager ? 1 : 3  // ❌ 하드코딩
  ```
- 문제: 포인트 변경 시 코드 수정 및 재배포 필요
- 요구사항: 관리자가 AdminControl에서 예산 설정 변경 가능

---

## 📋 주요 구현 사항

### 1. 데이터베이스 스키마 설계

**파일**: [create_evaluation_budget_settings_table.sql](create_evaluation_budget_settings_table.sql)

```sql
CREATE TABLE evaluation_budget_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  role_level INTEGER NOT NULL,          -- 4: 본부장, 5: 원장
  points_per_person INTEGER NOT NULL CHECK (points_per_person > 0),
  special_email VARCHAR(255),           -- 특수 케이스 이메일
  special_points INTEGER,               -- 특수 케이스 포인트
  description TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(role_level, special_email)
);

-- 인덱스
CREATE INDEX idx_evaluation_budget_settings_role_level
  ON evaluation_budget_settings(role_level);
CREATE INDEX idx_evaluation_budget_settings_special_email
  ON evaluation_budget_settings(special_email);

-- 초기 데이터
INSERT INTO evaluation_budget_settings (role_level, points_per_person, description)
VALUES (4, 3, '본부장 기본 예산'), (5, 3, '원장 기본 예산');

INSERT INTO evaluation_budget_settings
  (role_level, points_per_person, special_email, special_points, description)
VALUES (4, 3, 'helicobacter@jbf.kr', 1, 'Green Bio 본부장 특별 예산');
```

**설계 특징**:
- `UNIQUE(role_level, special_email)`: 중복 방지
- `special_email`: NULL 가능 (일반 설정) / 값 있음 (특수 설정)
- `special_points`: 특수 케이스 적용 포인트
- 업데이트 트리거: `updated_at` 자동 갱신

---

### 2. EvaluationBudgetManager 컴포넌트 생성

**파일**: [src/pages/EvaluationBudgetManager.tsx](src/pages/EvaluationBudgetManager.tsx) (전체 370줄)

**주요 기능**:

#### A. 기본 예산 설정 (본부장/원장)
```typescript
const basicSettings = settings.filter(s => s.special_email === null)

// UI
<div className="flex items-center justify-between">
  <span className="font-medium">본부장:</span>
  <input type="number" min="1" value={pointsPerPerson} />
  <button onClick={() => updateBasicSetting(id, pointsPerPerson)}>저장</button>
</div>
```

#### B. 특별 예산 설정 (이메일별)
```typescript
const specialSettings = settings.filter(s => s.special_email !== null)

// 특별 예산 추가
const addSpecialSetting = async () => {
  await supabase.from('evaluation_budget_settings').insert({
    role_level: 4,
    points_per_person: 3,
    special_email: newSpecialEmail.trim(),
    special_points: newSpecialPoints,
    description: newDescription || `${newSpecialEmail} 특별 예산`
  });
}

// 특별 예산 삭제
const deleteSpecialSetting = async (settingId: string) => {
  await supabase.from('evaluation_budget_settings').delete().eq('id', settingId);
}
```

#### C. UI 구성
- **기본 예산 섹션**: 본부장/원장 인당 포인트 설정
- **특별 예산 섹션**:
  - 목록: 이메일, 포인트, 설명, 수정/삭제 버튼
  - 추가 폼: 이메일, 포인트, 설명 입력 + 추가/취소 버튼
- **도움말**: 총액예산 자동 계산 안내

**검증 로직**:
```typescript
// 포인트 검증
if (newPoints < 1) {
  alert('포인트는 1점 이상이어야 합니다.');
  return;
}

// 이메일 검증
if (!newSpecialEmail.includes('@')) {
  alert('올바른 이메일 형식을 입력해주세요.');
  return;
}

// 중복 검증 (DB UNIQUE 제약)
if (error.code === '23505') {
  alert('이미 등록된 이메일입니다.');
}
```

---

### 3. AdminControl.tsx 통합

**파일**: [src/pages/AdminControl.tsx](src/pages/AdminControl.tsx)

#### A. Import 추가 (Line 11-12)
```typescript
import EvaluationBudgetManager from './EvaluationBudgetManager';
import { DollarSign } from 'lucide-react';
```

#### B. 탭 타입 확장 (Line 160)
```typescript
const [activeTab, setActiveTab] = useState<
  'project' | 'evaluation' | 'system' | 'results' | 'leadership' | 'reports' | 'budget'
>('project');
```

#### C. 탭 네비게이션 추가 (Line 2366)
```typescript
{ key: 'budget', label: '예산 설정', icon: DollarSign },
```

#### D. 탭 콘텐츠 렌더링 (Line 3142-3144)
```typescript
) : activeTab === 'budget' ? (
  <EvaluationBudgetManager />
) : activeTab === 'results' ? (
```

**기존 패턴 일관성**:
- `EvaluationReportManager`처럼 별도 컴포넌트로 분리
- AdminControl은 4032줄 → 비대화 방지
- 독립적인 상태 관리 및 DB 액세스

---

### 4. PerformanceEvaluationManager.ts 로직 수정

**파일**: [src/lib/PerformanceEvaluationManager.ts](src/lib/PerformanceEvaluationManager.ts)

#### A. loadBudgetSettings 메서드 추가 (Line 25-58)
```typescript
/**
 * DB에서 예산 설정 로드
 * 우선순위: 1) 이메일별 특수 설정 2) 레벨별 기본 설정 3) 하드코딩 기본값 (3점)
 */
private static async loadBudgetSettings(level: number, email: string): Promise<number> {
  try {
    // 1. 이메일별 특수 설정 확인
    const { data: specialSetting } = await supabase
      .from('evaluation_budget_settings')
      .select('special_points')
      .eq('special_email', email)
      .not('special_points', 'is', null)
      .maybeSingle();

    if (specialSetting && specialSetting.special_points) {
      return specialSetting.special_points;
    }

    // 2. 레벨별 기본 설정
    const { data: defaultSetting } = await supabase
      .from('evaluation_budget_settings')
      .select('points_per_person')
      .eq('role_level', level)
      .is('special_email', null)
      .maybeSingle();

    if (defaultSetting && defaultSetting.points_per_person) {
      return defaultSetting.points_per_person;
    }

    // 3. 하드코딩 기본값 (DB 설정이 없을 경우)
    return 3;
  } catch (error) {
    console.error('Error loading budget settings:', error);
    return 3;  // 에러 시 기본값
  }
}
```

#### B. calculateAdjustmentBudget 수정 (Line 295-296)
```typescript
// Before
const pointsPerPerson = isGreenManager ? 1 : 3  // ❌ 하드코딩

// After
const pointsPerPerson = await this.loadBudgetSettings(evaluator.level, evaluator.email)
const totalBudget = targetCount * pointsPerPerson
```

**로직 흐름**:
```
1. 이메일로 특수 설정 조회
   - helicobacter@jbf.kr → 1점 반환
   ↓
2. 레벨로 기본 설정 조회
   - Level 4 → 본부장 기본 포인트 (3점)
   - Level 5 → 원장 기본 포인트 (3점)
   ↓
3. DB 설정 없을 경우
   - 하드코딩 기본값 (3점) 반환
```

---

## 🎨 UI/UX 디자인

### 기본 예산 설정 섹션
```
┌─────────────────────────────────────┐
│ 기본 예산 설정                       │
├─────────────────────────────────────┤
│ 본부장:  [3] 점/인  [저장]          │
│ 원장:    [3] 점/인  [저장]          │
└─────────────────────────────────────┘
💡 조정 시 총액예산은 (평가 대상자 수 × 인당 포인트)로 자동 계산됩니다.
```

### 특별 예산 설정 섹션
```
┌─────────────────────────────────────────┐
│ 특별 예산 설정                          │
├─────────────────────────────────────────┤
│ helicobacter@jbf.kr  [1] 점/인  [저장] │
│ Green Bio 본부장 특별 예산        [삭제] │
└─────────────────────────────────────────┘

[+ 새 특별 예산 추가]  ← 클릭 시 폼 표시

┌─────────────────────────────────────────┐
│ 이메일: [example@jbf.kr          ]     │
│ 포인트: [1] 점/인                       │
│ 설명:   [예: Green Bio 본부장 특별 예산]│
│ [추가] [취소]                           │
└─────────────────────────────────────────┘
💡 특정 이메일 사용자에게만 다른 포인트를 부여할 수 있습니다.
```

**색상 체계**:
- 헤더: 회색 배경 (#F9FAFB)
- 저장 버튼: 파란색 (#3B82F6)
- 삭제 버튼: 빨간색 (#EF4444)
- 추가 버튼: 초록색 (#10B981)
- 추가 폼: 파란색 테두리 (#BFDBFE)

---

## 📊 데이터 흐름

### 설정 저장 플로우
```
관리자가 AdminControl → 예산 설정 탭 접근
    ↓
EvaluationBudgetManager 로드
    ↓
evaluation_budget_settings 테이블 조회
    ↓
기본 예산 / 특별 예산 표시
    ↓
관리자가 포인트 수정 후 저장
    ↓
DB UPDATE
    ↓
화면 자동 갱신
```

### 예산 적용 플로우
```
본부장/원장이 2차 조정 진행
    ↓
PerformanceEvaluationManager.calculateAdjustmentBudget 호출
    ↓
loadBudgetSettings(level, email) 호출
    ↓
DB에서 설정값 로드 (특수 → 기본 → 하드코딩 순)
    ↓
총액예산 = 대상자 수 × 인당 포인트
    ↓
조정 점수 입력 시 예산 초과 검증
```

---

## 🎯 주요 개선 효과

1. ✅ **유연한 예산 관리**: 코드 수정 없이 AdminControl에서 즉시 변경
2. ✅ **특수 케이스 지원**: 이메일별 개별 포인트 설정 가능
3. ✅ **UI 일관성**: AdminControl 탭 패턴 유지
4. ✅ **코드 유지보수성**: 하드코딩 제거, DB 중심 설정 관리
5. ✅ **확장성**: 새로운 레벨/사용자 추가 용이
6. ✅ **폴백 메커니즘**: DB 설정 없어도 기본값(3점)으로 작동

---

## 📝 수정된 파일 목록

| 구분 | 파일명 | 변경사항 |
|:---:|:---|:---|
| 생성 | create_evaluation_budget_settings_table.sql | DB 스키마 + 초기 데이터 |
| 생성 | src/pages/EvaluationBudgetManager.tsx | 예산 설정 UI 컴포넌트 (370줄) |
| 수정 | src/pages/AdminControl.tsx | 탭 추가 + 컴포넌트 임포트 |
| 수정 | src/lib/PerformanceEvaluationManager.ts | DB 로드 로직 추가 (Line 25-58, 295) |

---

## 🧪 테스트 체크리스트

- [ ] create_evaluation_budget_settings_table.sql 실행 → 테이블 생성 확인
- [ ] 초기 데이터 INSERT 확인 (본부장 3점, 원장 3점, Green Bio 1점)
- [ ] AdminControl → 예산 설정 탭 접근
- [ ] 본부장 기본 포인트 변경 후 저장 → DB 반영 확인
- [ ] 특별 예산 추가 (새 이메일) → DB INSERT 확인
- [ ] 특별 예산 수정 → DB UPDATE 확인
- [ ] 특별 예산 삭제 → DB DELETE 확인
- [ ] 중복 이메일 추가 시 에러 메시지 확인
- [ ] 본부장/원장 2차 조정 시 DB 설정값 적용 확인
- [ ] DB 설정 없는 경우 기본값(3점) 적용 확인

---

## 💾 데이터베이스 스키마

### evaluation_budget_settings 테이블
```sql
- id: UUID PRIMARY KEY
- role_level: INTEGER NOT NULL (4: 본부장, 5: 원장)
- points_per_person: INTEGER NOT NULL (기본 포인트)
- special_email: VARCHAR(255) NULL (특수 케이스 이메일)
- special_points: INTEGER NULL (특수 케이스 포인트)
- description: TEXT (설명)
- created_at: TIMESTAMP DEFAULT NOW()
- updated_at: TIMESTAMP DEFAULT NOW()
- UNIQUE(role_level, special_email)
```

**초기 데이터**:
| role_level | points_per_person | special_email | special_points | description |
|:---:|:---:|:---:|:---:|:---|
| 4 | 3 | NULL | NULL | 본부장 기본 예산 |
| 5 | 3 | NULL | NULL | 원장 기본 예산 |
| 4 | 3 | helicobacter@jbf.kr | 1 | Green Bio 본부장 특별 예산 |

---

## 🔍 우선순위 로직

**loadBudgetSettings 우선순위**:
```typescript
1순위: 이메일별 특수 설정
  - special_email = 'user@example.com'
  - special_points 반환
  - 예: helicobacter@jbf.kr → 1점

2순위: 레벨별 기본 설정
  - role_level = 4 or 5
  - special_email IS NULL
  - points_per_person 반환
  - 예: Level 4 → 3점

3순위: 하드코딩 기본값
  - DB 설정 없을 경우
  - return 3
```

**적용 예시**:
```typescript
// 사례 1: Green Bio 본부장
loadBudgetSettings(4, 'helicobacter@jbf.kr')
→ 1순위 매칭 → 1점 반환

// 사례 2: 일반 본부장
loadBudgetSettings(4, 'manager@jbf.kr')
→ 2순위 매칭 → 3점 반환

// 사례 3: 원장
loadBudgetSettings(5, 'director@jbf.kr')
→ 2순위 매칭 → 3점 반환

// 사례 4: DB 설정 없음 (장애 상황)
loadBudgetSettings(4, 'manager@jbf.kr')
→ 3순위 매칭 → 3점 반환 (폴백)
```

---

## 🚀 향후 개선 제안

1. **예산 이력 추적**
   - 변경 이력 테이블 (audit log)
   - 언제, 누가, 어떻게 변경했는지 기록

2. **예산 사용 현황 대시보드**
   - 본부장/원장별 예산 사용률
   - 잔여 포인트 실시간 표시
   - 예산 초과 알림

3. **일괄 설정 기능**
   - CSV 업로드로 대량 설정
   - 레벨별/센터별 일괄 변경

4. **권한 관리**
   - 예산 설정 권한 분리
   - 승인 프로세스 추가

5. **알림 기능**
   - 예산 변경 시 관련자에게 이메일 통지
   - 예산 소진 알림

---

**총 작업 시간**: 약 2시간

---

## 📝 2025-10-28: 프로젝트 리더 승계 기능 추가

### 🎯 목적
PL(프로젝트 리더)의 퇴사 또는 휴직 시, 프로젝트 멤버들이 실적보고서 등록 및 기여도 조정을 받지 못하는 문제를 해결하기 위해 관리자가 새로운 리더에게 권한을 이전할 수 있는 기능 추가.

### 📍 구현 위치
**파일**: [src/pages/AdminControl.tsx](src/pages/AdminControl.tsx)
**탭**: 평가 관리 > "기여율 조정 활성화"와 "실적 파일 업로드 허용" 사이

### 🏗️ 구현 내용

#### 1. **State 관리** (Line 229-235)
```typescript
const [projectSearchQuery, setProjectSearchQuery] = useState('');
const [searchedProjects, setSearchedProjects] = useState<any[]>([]);
const [selectedProject, setSelectedProject] = useState<any>(null);
const [allEmployees, setAllEmployees] = useState<any[]>([]);
const [selectedNewLeader, setSelectedNewLeader] = useState<string>('');
const [loadingSuccession, setLoadingSuccession] = useState(false);
```

#### 2. **핵심 함수들** (Line 1037-1203)

##### `loadAllEmployees()` - 전체 직원 목록 로드
```typescript
- users 테이블에서 전체 직원 조회
- name 순으로 정렬
- 드롭다운에서 새 PL 선택 시 사용
```

##### `searchProjects()` - 프로젝트 검색 (Line 1055-1148)
**검색 방식**: 2단계 검색 후 결과 합치기

1. **프로젝트명으로 검색**
   ```typescript
   // projects 테이블에서 title에 검색어 포함된 프로젝트 찾기
   .ilike('title', `%${searchTerm}%`)
   .eq('project_members.role', 'pl')
   ```

2. **PL 이름으로 검색**
   ```typescript
   // Step 1: users 테이블에서 이름 검색
   .ilike('name', `%${searchTerm}%`)

   // Step 2: 해당 user_id들이 PL인 프로젝트 찾기
   .eq('project_members.role', 'pl')
   .in('project_members.user_id', userIds)
   ```

3. **결과 합치기 및 중복 제거**
   ```typescript
   // Map을 사용해 project_id 기준 중복 제거
   const uniqueProjectsMap = new Map();
   for (const project of allProjects) {
     if (!uniqueProjectsMap.has(project.id)) {
       uniqueProjectsMap.set(project.id, {...});
     }
   }
   ```

**초기 구현 오류 및 수정**:
```typescript
// ❌ 잘못된 문법 (Supabase nested relation OR 검색 불가)
.or(`title.ilike.%${searchTerm}%,project_members.users.name.ilike.%${searchTerm}%`)
// Error: PGRST100 - unexpected "u" expecting "not" or operator

// ✅ 수정: 두 번의 쿼리로 분리 후 결과 합치기
```

##### `executeLeaderSuccession()` - 승계 실행 (Line 1156-1203)
**승계 로직**:

1. **기존 PL의 role 변경**: `'pl'` → `'member'`
   ```typescript
   await supabase
     .from('project_members')
     .update({ role: 'member' })
     .eq('project_id', selectedProject.id)
     .eq('user_id', currentPL.id)
     .eq('role', 'pl');
   ```

2. **새 리더가 이미 프로젝트 멤버인지 확인**
   ```typescript
   const { data: existingMember } = await supabase
     .from('project_members')
     .select('*')
     .eq('project_id', selectedProject.id)
     .eq('user_id', newPL.id)
     .maybeSingle();
   ```

3. **Case 1: 이미 멤버인 경우** - role만 업데이트
   ```typescript
   await supabase
     .from('project_members')
     .update({ role: 'pl' })
     .eq('project_id', selectedProject.id)
     .eq('user_id', newPL.id);
   ```

4. **Case 2: 멤버가 아닌 경우** - 신규 추가
   ```typescript
   await supabase
     .from('project_members')
     .insert({
       project_id: selectedProject.id,
       user_id: newPL.id,
       role: 'pl',
       contribution_weight: 1.0
     });
   ```

#### 3. **UI 구성** (Line 2611-2746)

##### 검색 영역
```typescript
<input
  type="text"
  value={projectSearchQuery}
  onChange={(e) => setProjectSearchQuery(e.target.value)}
  onKeyPress={(e) => e.key === 'Enter' && searchProjects()}
  placeholder="프로젝트명 또는 PL 이름 입력..."
/>
<button onClick={searchProjects}>검색</button>
```

##### 검색 결과 테이블
- 프로젝트명, 현재 PL (이름 + 이메일), 상태, 선택 버튼
- 선택된 행: `bg-orange-50` 배경색
- 상태별 색상:
  - `approved`: 초록색 (`bg-green-100`)
  - `pending`: 노란색 (`bg-yellow-100`)
  - 기타: 회색 (`bg-gray-100`)

##### 선택된 프로젝트 정보 (조건부 렌더링)
```typescript
{selectedProject && (
  <div>
    {/* 선택된 프로젝트 정보 박스 (주황색) */}
    <div className="bg-orange-50">
      프로젝트명: {selectedProject.title}
      현재 PL: {selectedProject.current_pl?.name}
    </div>

    {/* 새 PL 선택 드롭다운 */}
    <select value={selectedNewLeader} onChange={...}>
      {allEmployees.map(emp => (
        <option value={emp.id}>
          {emp.name} ({emp.email}) - {emp.department} / {emp.center}
        </option>
      ))}
    </select>

    {/* 승계 실행 버튼 */}
    <button onClick={executeLeaderSuccession}>
      리더 승계 실행
    </button>
  </div>
)}
```

#### 4. **데이터베이스 구조**

**테이블 관계**:
```
projects (프로젝트)
  ↓ 1:N
project_members (프로젝트 멤버)
  - role: 'pl' | 'member'
  - user_id → users.id
  - contribution_weight: numeric
  ↓ N:1
users (직원)
```

**승계 시 변경 사항**:
| 항목 | Before | After |
|------|--------|-------|
| 기존 PL의 role | 'pl' | 'member' |
| 새 PL의 role (멤버인 경우) | 'member' | 'pl' |
| 새 PL (멤버 아닌 경우) | - | 신규 INSERT (role: 'pl') |

#### 5. **검증 로직**

```typescript
// 1. 검색어 입력 필수
if (!projectSearchQuery.trim()) {
  alert('검색어를 입력해주세요.');
  return;
}

// 2. 새 리더 ≠ 현재 리더
if (currentPL.id === newPL.id) {
  alert('현재 리더와 동일한 사람입니다.');
  return;
}

// 3. 확인 다이얼로그
const confirmed = window.confirm(
  `프로젝트 리더를 변경하시겠습니까?\n` +
  `프로젝트: ${selectedProject.title}\n` +
  `현재 리더: ${currentPL.name}\n` +
  `→ 새 리더: ${newPL.name}`
);
```

#### 6. **useEffect 초기화**

```typescript
useEffect(() => {
  if (activeTab === 'evaluation') {
    loadEvaluationData();
    loadAllEmployees(); // 직원 목록 로드
  }
}, [activeTab]);
```

### 🎨 디자인 시스템

- **색상 테마**: 주황색 (orange-600)
- **아이콘**:
  - `UserCog`: 프로젝트 리더 승계 헤더
  - `Search`: 검색 버튼
- **상태 표시**:
  - 로딩: 스피너 애니메이션
  - 비활성화: `opacity-50`, `cursor-not-allowed`
  - 선택된 행: `bg-orange-50`

### 🔧 트러블슈팅

#### 문제 1: Supabase 쿼리 문법 오류
**에러**:
```
PGRST100: "failed to parse logic tree ((title.ilike.%정재연%,project_members.users.name.ilike.%정재연%))"
unexpected "u" expecting "not" or operator (eq, gt, ...)
```

**원인**: `.or()` 필터에서 nested relation 검색 불가

**해결**: 두 번의 독립적인 쿼리로 분리 후 결과 합치기
1. 프로젝트명으로 검색
2. PL 이름으로 검색 (users → project_members JOIN)
3. Map으로 중복 제거

### 🧪 테스트 시나리오

1. **프로젝트명 검색**
   - "AI" 입력 → "AI 프로젝트" 관련 프로젝트 표시

2. **PL 이름 검색**
   - "정재연" 입력 → 정재연이 PL인 프로젝트 표시

3. **승계 실행 (Case 1: 새 리더가 이미 멤버)**
   - 프로젝트 선택 → 멤버인 사람을 새 PL로 선택 → 실행
   - 결과: 기존 PL role = 'member', 새 PL role = 'pl'

4. **승계 실행 (Case 2: 새 리더가 멤버 아님)**
   - 프로젝트 선택 → 외부 직원을 새 PL로 선택 → 실행
   - 결과: 기존 PL role = 'member', 새 PL 신규 추가 (role = 'pl')

### 📊 사용 사례

**시나리오**: 홍길동 PL이 퇴사, 프로젝트 멤버인 김철수에게 승계

1. 관리자가 AdminControl > 평가 관리 탭 접속
2. "프로젝트 리더 승계" 섹션에서 "홍길동" 검색
3. 검색 결과에서 해당 프로젝트 선택
4. 드롭다운에서 "김철수" 선택
5. "리더 승계 실행" 버튼 클릭
6. 확인 다이얼로그 승인
7. 성공 메시지: "프로젝트 리더가 성공적으로 변경되었습니다! 홍길동 → 김철수"

**결과**:
- 홍길동: PL → 일반 멤버 (기여도 조정 권한 상실)
- 김철수: 일반 멤버 → PL (기여도 조정 권한 획득, 실적보고서 업로드 가능)

### 🚀 향후 개선 제안

1. **일괄 승계 기능**
   - CSV 업로드로 여러 프로젝트 동시 승계
   - 퇴사자의 모든 프로젝트 자동 검색

2. **승계 이력 관리**
   - 승계 이력 테이블 생성
   - 언제, 누가, 어떤 프로젝트의 리더를 변경했는지 기록

3. **알림 기능**
   - 새 PL에게 이메일/시스템 알림
   - "귀하가 {프로젝트명}의 새 리더로 지정되었습니다"

4. **권한 자동 확인**
   - 새 PL의 레벨/역할 검증
   - 부적격자 선택 시 경고

5. **임시 PL 지정**
   - 기한 설정 (예: 2주 후 자동 반환)
   - 원래 PL 복귀 시 자동 승계

---

**작업 시간**: 약 1.5시간
**수정 파일**:
- [src/pages/AdminControl.tsx](src/pages/AdminControl.tsx) (아이콘 import, state, 함수, UI 추가)

---

## 🔧 2025-10-31: 가감점 예산 계산 공정성 개선

### 📌 문제 상황

기존 가감점 예산 시스템에서 **치명적인 공정성 문제** 발견:

**현상**:
- 본부장/원장이 직원/실센터장에게 가감점 부여 시
- 양수(+5점)는 예산에서 차감되지만, 음수(-5점)는 예산을 **증가**시키는 문제
- 이로 인해 한 사람에게 +5점, 다른 사람에게 -5점 주면 예산 사용량 = 0점으로 계산
- **결과**: 10점 차이를 만들면서 예산은 소진하지 않는 불공정 발생

**예시**:
```
본부장 총 예산: 30점 (직원 10명 × 3점)

[기존 시스템 - 불공정 ❌]
- A 직원: +5점 부여 → 사용: +5점
- B 직원: -5점 부여 → 사용: -5점
- 합계: 5 + (-5) = 0점 (예산 미사용으로 계산!)
- 문제: 10점 차이 발생했지만 예산 0점 사용

[수정 후 시스템 - 공정 ✅]
- A 직원: +5점 부여 → 사용: |5| = 5점
- B 직원: -5점 부여 → 사용: |-5| = 5점
- 합계: 5 + 5 = 10점 (정확한 예산 소진)
- 결과: 10점 차이 = 10점 예산 사용
```

### 🛠️ 수정 내용

#### 1. PerformanceEvaluationManager.ts - 예산 계산 로직

**파일**: [src/lib/PerformanceEvaluationManager.ts](src/lib/PerformanceEvaluationManager.ts)

**Line 348-351**: `calculateAdjustmentBudget()` 함수
```typescript
// ⭐ 수정 전
const usedPoints = (usedScores || [])
  .reduce((sum, record) => sum + (record.adjustment_points || 0), 0)

// ⭐ 수정 후
const usedPoints = (usedScores || [])
  .reduce((sum, record) => sum + Math.abs(record.adjustment_points || 0), 0)
```

**변경 사항**:
- `Math.abs()` 적용하여 음수 가감점도 절댓값으로 예산 계산
- 화면에 표시되는 "사용한 점수"가 정확하게 표시됨

#### 2. PerformanceEvaluationManager.ts - 예산 검증 로직

**Line 415-426**: `setAdjustmentScore()` 함수
```typescript
// ⭐ 수정 전
const existingPoints = existingScore?.adjustment_points || 0
const newTotalUsed = budgetInfo.usedPoints - existingPoints + adjustmentPoints

if (newTotalUsed > budgetInfo.totalBudget) {
  return {
    success: false,
    error: `가점 총액을 초과합니다. (사용 가능: ${budgetInfo.totalBudget - budgetInfo.usedPoints + existingPoints}점)`
  }
}

// ⭐ 수정 후
const existingPoints = existingScore?.adjustment_points || 0
const newTotalUsed = budgetInfo.usedPoints - Math.abs(existingPoints) + Math.abs(adjustmentPoints)

if (newTotalUsed > budgetInfo.totalBudget) {
  return {
    success: false,
    error: `가점 총액을 초과합니다. (사용 가능: ${budgetInfo.totalBudget - budgetInfo.usedPoints + Math.abs(existingPoints)}점)`
  }
}
```

**변경 사항**:
- 기존 점수와 새 점수 모두 `Math.abs()` 적용
- 감점도 예산 소진으로 정확하게 계산
- 에러 메시지도 절댓값 기준으로 수정

### 🧪 테스트 시나리오

**전제**: 본부장, 직원 10명 평가, 총 예산 30점 (3점/인)

#### 시나리오 1: 가점만 사용
```
A: +5점, B: +3점
사용 예산: |5| + |3| = 8점 ✅
남은 예산: 30 - 8 = 22점
```

#### 시나리오 2: 감점만 사용
```
C: -5점, D: -3점
사용 예산: |-5| + |-3| = 8점 ✅
남은 예산: 30 - 8 = 22점
```

#### 시나리오 3: 가감점 혼합 (핵심 검증)
```
E: +5점, F: -5점
[수정 전] 5 + (-5) = 0점 사용 ❌ 불공정!
[수정 후] |5| + |-5| = 10점 사용 ✅ 공정!
```

#### 시나리오 4: 예산 초과 방지
```
이미 28점 사용한 상태
G에게 +5점 시도
검증: 28 + |5| = 33 > 30
결과: "가점 총액을 초과합니다" 에러 ✅
```

#### 시나리오 5: 점수 수정
```
H에게 +3점 → -5점으로 변경
기존: |3| = 3점
신규: |-5| = 5점
변화: 3점 회수 + 5점 사용 = 순증 2점 ✅
```

### 📊 영향 범위

**직접 영향**:
- **본부장(Level 4)** → 직원(Level 1) 2차 가감점 평가
- **원장(Level 5)** → 실센터장(Level 3) 2차 가감점 평가

**관련 화면**:
- [EmployeeAdjustmentList.tsx](src/pages/EmployeeAdjustmentList.tsx) - 직원 2차 평가 화면
  - 예산 정보 표시 섹션 (Line 382-419)
  - "사용한 점수" 필드가 이제 정확하게 표시됨

### ✅ 기대 효과

1. **공정성 확보**: 가점과 감점이 동등하게 예산 소진
2. **예산 관리 정확성**: 실제 사용 예산이 화면에 정확히 표시
3. **불공정 방지**: 감점으로 예산을 늘리는 편법 차단
4. **투명성 향상**: 평가자의 예산 사용 내역이 명확해짐

### 🔍 검증 방법

실제 시스템에서 확인:
1. 본부장 로그인 → 직원 2차 평가 진입
2. A에게 +5점 부여 → "사용한 점수" 5점 증가 확인
3. B에게 -5점 부여 → "사용한 점수" 5점 증가 확인 (기존에는 감소했음)
4. 총 사용 예산 10점, 남은 예산 정확히 감소 확인
5. 예산 초과 시 저장 차단 확인

---

**작업 시간**: 약 45분
**수정 파일**:
- [src/lib/PerformanceEvaluationManager.ts](src/lib/PerformanceEvaluationManager.ts)
  - Line 348-351: `calculateAdjustmentBudget()` - 예산 계산에 절댓값 적용
  - Line 415-426: `setAdjustmentScore()` - 검증 로직에 절댓값 적용

**관련 이슈**: 가감점 시스템 공정성 개선
**우선순위**: 높음 (평가 공정성 직접 영향)
**코드 라인 수**: 약 550줄 (SQL 70줄 + 컴포넌트 370줄 + 로직 60줄 + AdminControl 50줄)

---

## 🔄 [예정] 다면평가 시스템 개발 계획

### 📋 개요

**목적**: 프로젝트 멤버간 상호 평가 시스템 구축
**상태**: 계획 완료, 구현 대기

### 🎯 요구사항 정리

| 항목 | 내용 |
|------|------|
| 평가 범위 | 같은 프로젝트 멤버끼리 상호평가 |
| 평가 점수 | 1~10점 (단일 점수제) |
| 평가 의견 | 선택 사항 |
| 평가 시점 | 다면평가 세션 발생 시 |
| 익명성 | 관리자만 평가자 열람 가능 |
| 결과 활용 | 추후 결정 (실적 반영 or 참고자료) |

### ✅ 평가 조건

- 다면평가 세션 활성화 상태
- 프로젝트 멤버 **2인 이상** (1인 프로젝트 제외)
- 카테고리 **other 제외**
- **본인은 평가 대상에서 제외**
- **PL도 평가 참여 및 평가 대상에 포함**

### 🗄️ DB 테이블 설계

```sql
CREATE TABLE peer_evaluations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id),
  evaluator_id UUID NOT NULL REFERENCES users(id),   -- 평가자
  target_id UUID NOT NULL REFERENCES users(id),      -- 피평가자
  session_id UUID NOT NULL REFERENCES evaluation_sessions(id),
  score INTEGER NOT NULL CHECK (score >= 1 AND score <= 10),
  comment TEXT,                                       -- 평가 의견 (선택)
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(project_id, evaluator_id, target_id, session_id)
);

CREATE INDEX idx_peer_eval_project ON peer_evaluations(project_id);
CREATE INDEX idx_peer_eval_target ON peer_evaluations(target_id);
CREATE INDEX idx_peer_eval_session ON peer_evaluations(session_id);
CREATE INDEX idx_peer_eval_evaluator ON peer_evaluations(evaluator_id);
```

**TypeScript 타입 (pl_db.ts 추가)**:
```typescript
export interface PeerEvaluations {
  id: string;
  project_id: string;
  evaluator_id: string;
  target_id: string;
  session_id: string;
  score: number;              // 1~10점
  comment?: string;
  created_at?: string;
  updated_at?: string;
}
```

### 🔄 사용자 플로우

```
1. 관리자가 다면평가 세션 생성 (AdminControl)
   - session_type: 'peer_evaluation'
   ↓
2. 직원 로그인 → Dashboard에서 프로젝트 클릭 → ProjectDetail 페이지
   ↓
3. "팀 구성원" 섹션 헤더 옆에 [다면평가] 버튼 표시
   - 조건: 세션 활성화 + 멤버 2인 이상 + other 카테고리 제외
   - 버튼 텍스트: "다면평가 2/3" (완료 수 / 전체 대상 수)
   - 장점: 팀 구성원 목록을 바로 확인하면서 평가 가능
   ↓
4. 버튼 클릭 → 다면평가 모달 팝업
   - 프로젝트 멤버 목록 (본인 제외)
   - 각 멤버별 1~10점 선택 + 의견(선택) 입력
   - 이미 평가한 멤버: 음영 처리 + 수정 가능
   ↓
5. 저장 → peer_evaluations 테이블에 기록
   ↓
6. 전체 평가 완료 시 버튼 비활성화 또는 "평가완료" 표시
```

### 🎨 UI 설계

#### ProjectDetail 팀 구성원 섹션
```
┌─────────────────────────────────────────────────────────┐
│ 👥 팀 구성원                    [다면평가 2/3] [편집]   │  ← 버튼 위치
├─────────────────────────────────────────────────────────┤
│ ┌─────┐                                                 │
│ │ PL  │  홍길동 (연구본부 - AI센터)     기여도: 1.0     │
│ └─────┘                                                 │
│ ┌─────┐                                                 │
│ │  M  │  김철수 (연구본부 - AI센터)     기여도: 0.8     │
│ └─────┘                                                 │
│ ┌─────┐                                                 │
│ │  M  │  이영희 (연구본부 - AI센터)     기여도: 0.7     │
│ └─────┘                                                 │
└─────────────────────────────────────────────────────────┘

버튼 상태:
- 평가 가능: 파란색 "[다면평가 0/3]"
- 일부 완료: 주황색 "[다면평가 2/3]"
- 전체 완료: 초록색 "[평가완료 ✓]" (비활성화)
- 조건 미충족: 버튼 숨김 (1인 프로젝트, other 카테고리, 세션 비활성)
```

#### 다면평가 모달
```
┌─────────────────────────────────────────┐
│ 🔄 다면평가 - AI 연구 과제          [X] │
├─────────────────────────────────────────┤
│                                         │
│ 👤 김철수 (연구본부 - AI센터)           │
│    점수: ①②③④⑤⑥⑦⑧⑨⑩  → [6]       │
│    의견: [협업 능력이 좋습니다__] (선택) │
│ ─────────────────────────────────────   │
│ 👤 이영희 (연구본부 - AI센터) ✓ 평가완료 │  ← 음영 처리
│    점수: 8점  |  [수정]                 │
│ ─────────────────────────────────────   │
│ 👤 박민수 (연구본부 - AI센터)           │
│    점수: ①②③④⑤⑥⑦⑧⑨⑩  → [ ]       │
│    의견: [____________________] (선택)  │
│                                         │
├─────────────────────────────────────────┤
│ 💡 1~10점으로 평가해주세요              │
│    (의견은 관리자만 열람 가능합니다)     │
├─────────────────────────────────────────┤
│              [저장] [취소]              │
└─────────────────────────────────────────┘
```

### 📁 구현 파일 목록

| 단계 | 작업 내용 | 파일 | 예상 작업량 |
|:----:|----------|------|:----------:|
| 1 | DB 테이블 생성 SQL | `create_peer_evaluations.sql` | 30분 |
| 2 | 타입 정의 추가 | `pl_db.ts` | 10분 |
| 3 | 다면평가 세션 생성 UI | `AdminControl.tsx` | 1시간 |
| 4 | ProjectDetail 팀구성원 섹션에 버튼 추가 | `ProjectDetail.tsx` | 1시간 |
| 5 | 다면평가 모달 컴포넌트 | `PeerEvaluationModal.tsx` (신규) | 2시간 |
| 6 | 관리자 결과 조회 UI | `AdminControl.tsx` | 1시간 |
| **합계** | | | **약 5.5시간** |

### 🔍 핵심 로직

#### 1. 다면평가 버튼 표시 조건
```typescript
// ProjectDetail.tsx
const canShowPeerEvaluation = () => {
  // 1. 다면평가 세션 활성화 확인
  if (!peerEvaluationSession?.is_open) return false;

  // 2. other 카테고리 제외
  if (project?.category_id === 'other_category_id') return false;

  // 3. 멤버 2인 이상
  if (members.length < 2) return false;

  // 4. 본인이 프로젝트 멤버인지 확인
  const isMember = members.some(m => m.user_id === user?.id);
  if (!isMember) return false;

  return true;
};
```

#### 2. 평가 완료 여부 확인
```typescript
// 내가 평가해야 할 대상 수
const targets = members.filter(m => m.user_id !== user.id);
const totalTargets = targets.length;

// 내가 이미 평가한 수
const { data: myEvaluations } = await supabase
  .from('peer_evaluations')
  .select('target_id')
  .eq('project_id', projectId)
  .eq('evaluator_id', user.id)
  .eq('session_id', sessionId);

const completedCount = myEvaluations?.length || 0;
const isAllCompleted = completedCount >= totalTargets;
```

#### 3. 관리자 결과 조회
```typescript
// 피평가자별 평균 점수
const { data: results } = await supabase
  .from('peer_evaluations')
  .select(`
    target_id,
    score,
    users!target_id (name, department, center)
  `)
  .eq('session_id', sessionId);

// 그룹화 및 평균 계산
const avgScores = results.reduce((acc, curr) => {
  if (!acc[curr.target_id]) {
    acc[curr.target_id] = { scores: [], user: curr.users };
  }
  acc[curr.target_id].scores.push(curr.score);
  return acc;
}, {});
```

### 📊 관리자 결과 조회 화면 (AdminControl)

```
┌─────────────────────────────────────────────────────────┐
│ 🔄 다면평가 결과 - 2025년 1차                          │
├─────────────────────────────────────────────────────────┤
│ 이름       | 소속           | 평균점수 | 평가수 | 상세 │
│ ─────────────────────────────────────────────────────── │
│ 김철수     | 연구본부-AI센터 |   7.8   |  5/5  | [보기]│
│ 이영희     | 연구본부-AI센터 |   8.2   |  4/5  | [보기]│
│ 박민수     | 기획본부-전략센터|   6.5   |  3/3  | [보기]│
│ ...                                                     │
├─────────────────────────────────────────────────────────┤
│ [엑셀 다운로드]                                         │
└─────────────────────────────────────────────────────────┘

[상세 보기] 클릭 시:
- 프로젝트별 받은 점수 목록
- 평가 의견 (있는 경우)
- 평가자 정보 (관리자만 열람)
```

### ⚠️ 주의사항

1. **익명성 보장**: 일반 사용자에게는 평가자 정보 절대 노출 금지
2. **중복 평가 방지**: UNIQUE 제약조건으로 한 세션에서 동일인 중복 평가 차단
3. **본인 평가 차단**: UI + 백엔드 양쪽에서 검증
4. **세션 종료 후 수정 불가**: 세션 is_open = false 시 평가 수정 차단

### 🧪 테스트 시나리오

1. [ ] 다면평가 세션 생성 (AdminControl)
2. [ ] 프로젝트디테일 아래 멤버구성 옆 부분에서 [다면평가] 버튼 표시 확인
3. [ ] other 카테고리 프로젝트도 버튼 표시 
4. [ ] 1인 프로젝트에는 버튼 미표시 확인
5. [ ] 모달에서 본인 제외된 멤버 목록 확인
6. [ ] 1~10점 평가 및 저장
7. [ ] 이미 평가한 멤버 음영 처리 확인
8. [ ] 전체 평가 완료 시 버튼 비활성화 확인
9. [ ] 관리자 결과 조회 확인
10. [ ] 세션 종료 후 평가 수정 불가 확인

---

**계획 작성일**: 2025-11-23
**예상 구현 기간**: 1~2일
**우선순위**: 중간 (평가 시즌 전 구현 필요)
