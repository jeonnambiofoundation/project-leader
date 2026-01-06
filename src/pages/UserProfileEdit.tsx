import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { 
  User, 
  Mail, 
  Building, 
  MapPin, 
  Lock, 
  Save, 
  X, 
  Eye, 
  EyeOff,
  AlertCircle,
  CheckCircle
} from 'lucide-react';

interface UserProfileEditProps {
  isOpen: boolean;
  onClose: () => void;
}

const UserProfileEdit: React.FC<UserProfileEditProps> = ({ isOpen, onClose }) => {
  const { user, updateProfile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'password'>('profile');
  
  // 프로필 수정 상태
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    department: user?.department || '',
    center: user?.center || ''
  });

  // 비밀번호 변경 상태
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false
  });

  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // 프로필 업데이트
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setLoading(true);
    setMessage(null);

    try {
      // 이메일이 변경되었는지 확인
      const emailChanged = profileForm.email !== user.email;

      if (emailChanged) {
        console.log('Email changed, updating auth email...');
        // Supabase Auth에서 이메일 변경
        const { error: emailError } = await supabase.auth.updateUser({
          email: profileForm.email
        });

        if (emailError) {
          throw new Error(`이메일 변경 실패: ${emailError.message}`);
        }
      }

      // 사용자 프로필 업데이트 (이메일이 변경되지 않았으면 email 필드 제외)
      // 부서와 본부는 관리자만 변경 가능하므로 제외
      const profileUpdates: any = {
        name: profileForm.name
      };

      // 이메일이 변경된 경우에만 email 필드 포함
      if (emailChanged) {
        profileUpdates.email = profileForm.email;
      }

      console.log('Updating profile with:', profileUpdates);
      const { error } = await updateProfile(profileUpdates);

      if (error) {
        console.error('Profile update failed:', error);
        throw new Error(`프로필 업데이트 실패: ${error.message || JSON.stringify(error)}`);
      }

      console.log('Profile updated successfully');
      setMessage({
        type: 'success',
        text: emailChanged
          ? '프로필이 업데이트되었습니다. 새 이메일로 확인 메일이 발송되었습니다.'
          : '프로필이 성공적으로 업데이트되었습니다.'
      });

      // 3초 후 모달 닫기
      setTimeout(() => {
        onClose();
      }, 3000);

    } catch (error: any) {
      console.error('Profile update error:', error);
      setMessage({
        type: 'error',
        text: error.message || '프로필 업데이트 중 오류가 발생했습니다.'
      });
    } finally {
      setLoading(false);
    }
  };

  // 비밀번호 변경
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setMessage({
        type: 'error',
        text: '새 비밀번호와 비밀번호 확인이 일치하지 않습니다.'
      });
      return;
    }

    if (passwordForm.newPassword.length < 6) {
      setMessage({
        type: 'error',
        text: '새 비밀번호는 6자 이상이어야 합니다.'
      });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      // 현재 비밀번호로 재인증
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user!.email,
        password: passwordForm.currentPassword
      });

      if (signInError) {
        throw new Error('현재 비밀번호가 올바르지 않습니다.');
      }

      // 새 비밀번호로 업데이트
      const { error: updateError } = await supabase.auth.updateUser({
        password: passwordForm.newPassword
      });

      if (updateError) {
        throw new Error(`비밀번호 변경 실패: ${updateError.message}`);
      }

      setMessage({
        type: 'success',
        text: '비밀번호가 성공적으로 변경되었습니다.'
      });

      // 폼 초기화
      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });

      // 3초 후 모달 닫기
      setTimeout(() => {
        onClose();
      }, 3000);

    } catch (error: any) {
      console.error('Password update error:', error);
      setMessage({
        type: 'error',
        text: error.message || '비밀번호 변경 중 오류가 발생했습니다.'
      });
    } finally {
      setLoading(false);
    }
  };

  const togglePasswordVisibility = (field: 'current' | 'new' | 'confirm') => {
    setShowPasswords(prev => ({
      ...prev,
      [field]: !prev[field]
    }));
  };

  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-lg w-full max-w-md mx-2 sm:mx-4 max-h-[95vh] sm:max-h-[90vh] overflow-hidden">
        {/* 헤더 */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200">
          <h2 className="text-base sm:text-lg font-semibold text-gray-900">회원정보 수정</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1"
            disabled={loading}
          >
            <X className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
        </div>

        {/* 탭 네비게이션 */}
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab('profile')}
            className={`flex-1 py-2 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm font-medium ${
              activeTab === 'profile'
                ? 'border-b-2 border-blue-500 text-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <div className="flex items-center justify-center space-x-1 sm:space-x-2">
              <User className="h-3 w-3 sm:h-4 sm:w-4" />
              <span>프로필 정보</span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('password')}
            className={`flex-1 py-2 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm font-medium ${
              activeTab === 'password'
                ? 'border-b-2 border-blue-500 text-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <div className="flex items-center justify-center space-x-1 sm:space-x-2">
              <Lock className="h-3 w-3 sm:h-4 sm:w-4" />
              <span>비밀번호 변경</span>
            </div>
          </button>
        </div>

        {/* 메시지 표시 */}
        {message && (
          <div className={`p-3 sm:p-4 m-3 sm:m-4 rounded-lg flex items-start space-x-2 ${
            message.type === 'success' 
              ? 'bg-green-50 border border-green-200 text-green-800'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}>
            {message.type === 'success' ? (
              <CheckCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
            )}
            <span className="text-xs sm:text-sm leading-relaxed">{message.text}</span>
          </div>
        )}

        {/* 컨텐츠 */}
        <div className="p-4 sm:p-6 overflow-y-auto max-h-[60vh] sm:max-h-[60vh]">
          {activeTab === 'profile' ? (
            /* 프로필 수정 폼 */
            <form onSubmit={handleProfileSubmit} className="space-y-3 sm:space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                  <div className="flex items-center space-x-2">
                    <User className="h-3 w-3 sm:h-4 sm:w-4" />
                    <span>이름</span>
                  </div>
                </label>
                <input
                  type="text"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                  <div className="flex items-center space-x-2">
                    <Mail className="h-3 w-3 sm:h-4 sm:w-4" />
                    <span>이메일</span>
                  </div>
                </label>
                <input
                  type="email"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
                {profileForm.email !== user.email && (
                  <p className="mt-1 text-xs text-blue-600">
                    ⚠️ 이메일 변경 시 새 이메일로 확인 메일이 발송됩니다.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                  <div className="flex items-center space-x-2">
                    <Building className="h-3 w-3 sm:h-4 sm:w-4" />
                    <span>부서</span>
                  </div>
                </label>
                <input
                  type="text"
                  value={profileForm.department}
                  readOnly
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md bg-gray-100 text-gray-600 cursor-not-allowed"
                  required
                />
                <p className="mt-1 text-xs text-gray-500">부서 정보는 관리자만 변경할 수 있습니다.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                  <div className="flex items-center space-x-2">
                    <MapPin className="h-3 w-3 sm:h-4 sm:w-4" />
                    <span>본부</span>
                  </div>
                </label>
                <input
                  type="text"
                  value={profileForm.center}
                  readOnly
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md bg-gray-100 text-gray-600 cursor-not-allowed"
                  required
                />
                <p className="mt-1 text-xs text-gray-500">본부 정보는 관리자만 변경할 수 있습니다.</p>
              </div>

              <div className="pt-3 sm:pt-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center space-x-2 bg-blue-600 text-white py-2.5 sm:py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
                >
                  {loading ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>프로필 저장</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* 비밀번호 변경 폼 */
            <form onSubmit={handlePasswordSubmit} className="space-y-3 sm:space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                  현재 비밀번호
                </label>
                <div className="relative">
                  <input
                    type={showPasswords.current ? 'text' : 'password'}
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                    className="w-full px-3 py-2 pr-10 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => togglePasswordVisibility('current')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                  >
                    {showPasswords.current ? (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    ) : (
                      <Eye className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                  새 비밀번호
                </label>
                <div className="relative">
                  <input
                    type={showPasswords.new ? 'text' : 'password'}
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    className="w-full px-3 py-2 pr-10 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    minLength={6}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => togglePasswordVisibility('new')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                  >
                    {showPasswords.new ? (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    ) : (
                      <Eye className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                </div>
                <p className="mt-1 text-xs text-gray-500">최소 6자 이상 입력해주세요.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                  새 비밀번호 확인
                </label>
                <div className="relative">
                  <input
                    type={showPasswords.confirm ? 'text' : 'password'}
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    className="w-full px-3 py-2 pr-10 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => togglePasswordVisibility('confirm')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                  >
                    {showPasswords.confirm ? (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    ) : (
                      <Eye className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                </div>
                {passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword && (
                  <p className="mt-1 text-xs text-red-600">비밀번호가 일치하지 않습니다.</p>
                )}
              </div>

              <div className="pt-3 sm:pt-4">
                <button
                  type="submit"
                  disabled={loading || passwordForm.newPassword !== passwordForm.confirmPassword}
                  className="w-full flex items-center justify-center space-x-2 bg-blue-600 text-white py-2.5 sm:py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
                >
                  {loading ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      <span>비밀번호 변경</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default UserProfileEdit;
