import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, AlertCircle, Eye, EyeOff } from 'lucide-react';

interface OrganizationData {
  [key: string]: string[];
}

const organizationStructure: OrganizationData = {
  '경영기획본부': ['경영기획본부장', '전략기획실', '경영혁신실'],
  '바이오의약본부': [
    '바이오의약본부장',
    '첨단바이오연구실',
    '스마트품질관리실', 
    '바이오의약생산센터',
    '세포치료생산센터',
    '바이오의약본부지원실'
  ],
  '그린바이오본부': [
    '그린바이오본부장',
    '천연자원연구실',
    'AI융합지원실',
    '천연센터',
    '식품센터',
    '친환경센터',
    '나노센터'
  ],
  '해양바이오본부': [
    '해양바이오본부장',
    '해양융합연구실',
    '해양테크센터',
    '해양바이오본부지원실'
  ],
  '감사실': ['감사실장','감사실']
};

const Register: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const [formData, setFormData] = useState({
    center: '', // 소속1
    department: '', // 소속2
    userId: '', // @jbf.kr 앞부분
    name: '',
    password: '',
    confirmPassword: ''
  });

  const handleCenterChange = (center: string) => {
    setFormData(prev => ({
      ...prev,
      center,
      department: '' // 소속1 변경시 소속2 초기화
    }));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const validateForm = (): string[] => {
    const newErrors: string[] = [];

    if (!formData.center.trim()) {
      newErrors.push('소속1을 선택해주세요.');
    }

    if (!formData.department.trim()) {
      newErrors.push('소속2를 선택해주세요.');
    }

    if (!formData.userId.trim()) {
      newErrors.push('아이디를 입력해주세요.');
    } else if (!/^[a-zA-Z0-9._-]+$/.test(formData.userId)) {
      newErrors.push('아이디는 영문, 숫자, ., _, - 만 사용 가능합니다.');
    }

    if (!formData.name.trim()) {
      newErrors.push('이름을 입력해주세요.');
    }

    if (!formData.password) {
      newErrors.push('비밀번호를 입력해주세요.');
    } else if (formData.password.length < 6) {
      newErrors.push('비밀번호는 최소 6자 이상이어야 합니다.');
    }

    if (formData.password !== formData.confirmPassword) {
      newErrors.push('비밀번호가 일치하지 않습니다.');
    }

    return newErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);
    setErrors([]);

    const email = `${formData.userId}@jbf.kr`;

    try {
      // 1. Supabase Auth에 사용자 생성 (이메일 인증 비활성화)
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: email,
        password: formData.password,
        options: {
          emailRedirectTo: undefined, // 이메일 인증 비활성화
          data: {
            name: formData.name,
            center: formData.center,
            department: formData.department
          }
        }
      });

      if (authError) {
        if (authError.message.includes('already registered')) {
          setErrors(['이미 등록된 이메일입니다.']);
        } else {
          setErrors([`인증 오류: ${authError.message}`]);
        }
        return;
      }

      if (!authData.user) {
        setErrors(['사용자 생성에 실패했습니다.']);
        return;
      }

      // 2. 즉시 users 테이블에 정보 저장 (이메일 인증 없이)
      const { error: profileError } = await supabase
        .from('users')
        .insert({
          id: authData.user.id,
          email: email,
          name: formData.name,
          role: 'user',
          department: formData.department,
          center: formData.center
        });

      if (profileError) {
        console.error('Profile creation error:', profileError);
        setErrors([`사용자 정보 저장 오류: ${profileError.message}`]);
        return;
      }

      // 3. 성공
      alert('회원가입이 완료되었습니다! 바로 로그인하세요.');
      navigate('/login');

    } catch (error: any) {
      console.error('Registration error:', error);
      setErrors([`회원가입 오류: ${error.message || '알 수 없는 오류'}`]);
    } finally {
      setLoading(false);
    }
  };

  const availableDepartments = formData.center ? organizationStructure[formData.center] || [] : [];

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-2xl shadow-xl">
        <div className="text-center">
          <div className="mx-auto h-16 w-16 bg-green-600 rounded-full flex items-center justify-center mb-4">
            <UserPlus className="h-8 w-8 text-white" />
          </div>
          <h2 className="text-3xl font-bold text-gray-900">회원가입</h2>
          <p className="mt-2 text-sm text-gray-600">
            PL 시스템에 가입하여 프로젝트를 시작하세요
          </p>
        </div>
        
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {errors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-md p-4">
              <div className="flex">
                <AlertCircle className="h-5 w-5 text-red-400" />
                <div className="ml-3">
                  <ul className="text-sm text-red-700 list-disc list-inside">
                    {errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
          
          <div className="space-y-4">
            {/* 소속1 (본부) */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                소속1 (본부/실) *
              </label>
              <select
                name="center"
                value={formData.center}
                onChange={(e) => handleCenterChange(e.target.value)}
                className="w-full px-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              >
                <option value="">소속1을 선택하세요</option>
                {Object.keys(organizationStructure).map(center => (
                  <option key={center} value={center}>{center}</option>
                ))}
              </select>
            </div>

            {/* 소속2 (부서) */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                소속2 (부서/센터) *
              </label>
              <select
                name="department"
                value={formData.department}
                onChange={handleInputChange}
                className="w-full px-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                disabled={!formData.center}
                required
              >
                <option value="">소속2를 선택하세요</option>
                {availableDepartments.map(dept => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>
            </div>

            {/* 아이디 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                아이디 *
              </label>
              <div className="flex">
                <input
                  type="text"
                  name="userId"
                  value={formData.userId}
                  onChange={handleInputChange}
                  className="flex-1 px-3 py-3 border border-gray-300 rounded-l-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  placeholder="아이디"
                  required
                />
                <span className="inline-flex items-center px-3 py-3 border border-l-0 border-gray-300 bg-gray-50 text-gray-500 rounded-r-lg">
                  @jbf.kr
                </span>
              </div>
            </div>

            {/* 이름 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                이름 *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                className="w-full px-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="홍길동"
                required
              />
            </div>

            {/* 비밀번호 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                비밀번호 *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  className="w-full px-3 py-3 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  placeholder="최소 6자 이상"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5 text-gray-400" />
                  ) : (
                    <Eye className="h-5 w-5 text-gray-400" />
                  )}
                </button>
              </div>
            </div>

            {/* 비밀번호 확인 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                비밀번호 확인 *
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleInputChange}
                  className="w-full px-3 py-3 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  placeholder="비밀번호를 다시 입력하세요"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-5 w-5 text-gray-400" />
                  ) : (
                    <Eye className="h-5 w-5 text-gray-400" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-medium rounded-lg text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? (
              <div className="flex items-center">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                가입 중...
              </div>
            ) : (
              '회원가입'
            )}
          </button>
          
          <div className="text-center">
            <p className="text-sm text-gray-600">
              이미 계정이 있으신가요?{' '}
              <Link to="/login" className="font-medium text-green-600 hover:text-green-500">
                로그인하기
              </Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Register;
