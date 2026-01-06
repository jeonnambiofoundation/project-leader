import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './App.css'

// 환경 변수 확인
const hasEnvVars = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY;

const root = ReactDOM.createRoot(document.getElementById('root')!);

if (!hasEnvVars) {
  // 환경 변수가 없는 경우
  root.render(
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full text-center p-8">
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h1 className="text-xl font-bold text-gray-900 mb-2">
            환경 설정이 필요합니다
          </h1>
          <p className="text-gray-600 mb-4">
            .env 파일을 생성하고 Supabase 정보를 입력해주세요.
          </p>
        </div>
      </div>
    </div>
  );
} else {
  // 정상적인 앱 렌더링
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}