import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import ProjectWeightManager from '../lib/ProjectWeightManager';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  ArrowLeft, 
  Plus, 
  X, 
  Users, 
  Calendar, 
  AlertCircle,
  Tag,
  Award
} from 'lucide-react';

interface User {
  id: string;
  name: string;
  department: string;
  center: string;
}

interface ProjectMember {
  user_id: string;
  name: string;
  department: string;
  role: 'pl' | 'member';
  contribution_weight: number;
}

interface ProjectCategory {
  id: string;
  name: string;
  description: string;
  color: string;
  min_level?: number; // ✅ 새로 추가: 최소 레벨 제한
}

const ProjectForm: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [categories, setCategories] = useState<ProjectCategory[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showUserSearch, setShowUserSearch] = useState(false);

  // ✅ 수정: target_score 제거, target_grade만 유지
  const [formData, setFormData] = useState({
    category_id: '',
    title: '',
    description: '',
    start_date: '',
    end_date: '',
    target_grade: 'A', // 프로젝트 등급 (중요도/난이도)
    personal_weight: 0,
  });

  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    fetchUsers();
    fetchCategories();
    if (user) {
      setMembers([{
        user_id: user.id,
        name: user.name,
        department: user.department,
        role: 'pl',
        contribution_weight: 1.0
      }]);
    }
  }, [user]);

  // ✅ 새로 추가: URL 파라미터에서 카테고리 자동 선택
  useEffect(() => {
    const categoryParam = searchParams.get('category');
    if (categoryParam && categories.length > 0) {
      const targetCategory = categories.find(cat => cat.name === categoryParam);
      if (targetCategory) {
        setFormData(prev => ({ 
          ...prev, 
          category_id: targetCategory.id,
          target_grade: targetCategory.name === '실센터장성과평가' ? 'S' : prev.target_grade
        }));
      }
    }
  }, [categories, searchParams]);

  const fetchUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, department, center')
        .neq('id', user?.id)
        .order('name');

      if (error) throw error;
      setUsers(data || []);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const fetchCategories = async () => {
    try {
      // ✅ 수정: 레벨에 따른 카테고리 필터링
      const { data, error } = await supabase
        .from('project_categories')
        .select('id, name, description, color, min_level')
        .eq('is_active', true)
        .lte('min_level', user?.level || 1) // 사용자 레벨 이하의 카테고리만
        .order('sort_order');

      if (error) throw error;
      setCategories(data || []);
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  // ✅ 새로 추가: textarea 자동 크기 조정 함수
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const textarea = e.target;
    
    // 높이 초기화 후 스크롤 높이에 맞춰 조정
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.max(200, textarea.scrollHeight)}px`;
    
    // 일반 input 처리
    handleInputChange(e);
  };

  // ✅ 수정: 단순한 입력 처리 + Other 카테고리 처리
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    
    // Other 카테고리 선택 시 target_grade를 B로 고정
    if (name === 'category_id') {
      const selectedCategory = categories.find(cat => cat.id === value);
      if (selectedCategory?.name === 'Other') {
        setFormData(prev => ({
          ...prev,
          [name]: value,
          target_grade: 'B' // Other 선택 시 B등급 고정
        }));
        return;
      }
    }
    
    setFormData(prev => ({
      ...prev,
      [name]: name === 'personal_weight' ? parseFloat(value) || 0 : value
    }));
  };

  const addMember = (selectedUser: User) => {
    if (members.find(m => m.user_id === selectedUser.id)) {
      return;
    }

    const newMember: ProjectMember = {
      user_id: selectedUser.id,
      name: selectedUser.name,
      department: selectedUser.department,
      role: 'member',
      contribution_weight: 0.8
    };

    setMembers(prev => [...prev, newMember]);
    setSearchTerm('');
    setShowUserSearch(false);
  };

  const removeMember = (userId: string) => {
    if (userId === user?.id) return;
    setMembers(prev => prev.filter(m => m.user_id !== userId));
  };

  const updateMemberWeight = (userId: string, weight: number) => {
    setMembers(prev => prev.map(m => 
      m.user_id === userId 
        ? { ...m, contribution_weight: weight }
        : m
    ));
  };

  const validateForm = (): string[] => {
    const newErrors: string[] = [];

    if (!formData.category_id) {
      newErrors.push('프로젝트 카테고리를 선택해주세요.');
    }

    if (!formData.title.trim()) {
      newErrors.push('프로젝트 제목을 입력해주세요.');
    }

    if (!formData.description.trim()) {
      newErrors.push('프로젝트 설명을 입력해주세요.');
    }

    if (!formData.start_date) {
      newErrors.push('시작일을 선택해주세요.');
    }

    if (!formData.end_date) {
      newErrors.push('종료일을 선택해주세요.');
    }

    if (formData.start_date && formData.end_date && formData.start_date >= formData.end_date) {
      newErrors.push('종료일은 시작일보다 늦어야 합니다.');
    }

    if (formData.personal_weight < 0 || formData.personal_weight > 100) {
      newErrors.push('프로젝트 비율은 0-100 사이여야 합니다.');
    }

    if (members.length === 0) {
      newErrors.push('최소 1명의 참여자가 필요합니다.');
    }

    return newErrors;
  };

  const checkWeightAvailability = async (): Promise<boolean> => {
    if (!user?.id || formData.personal_weight === 0) return true;
    
    try {
      const validation = await ProjectWeightManager.canSetWeight(user.id, 'new', formData.personal_weight);
      if (!validation.canSet) {
        setErrors([validation.error || '비율 설정이 불가능합니다.']);
        return false;
      }
      return true;
    } catch (error) {
      setErrors(['비율 확인 중 오류가 발생했습니다.']);
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    const weightValid = await checkWeightAvailability();
    if (!weightValid) return;

    setLoading(true);
    setErrors([]);

    try {
      // ✅ 수정: target_score는 100점 고정, target_grade는 사용자 선택
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .insert({
          category_id: formData.category_id,
          title: formData.title,
          description: formData.description,
          pl_id: user?.id,
          start_date: formData.start_date,
          end_date: formData.end_date,
          target_score: 100, // 항상 100점 고정
          target_grade: formData.target_grade, // 사용자가 선택한 프로젝트 등급
          progress: 0,
          status: 'pending',
          actual_score: 0,
          admin_evaluation: 0
        })
        .select()
        .single();

      if (projectError) throw projectError;

      const memberInserts = members.map(member => ({
        project_id: project.id,
        user_id: member.user_id,
        role: member.role,
        contribution_weight: member.contribution_weight,
        personal_weight: member.user_id === user?.id ? formData.personal_weight : 0
      }));

      const { error: membersError } = await supabase
        .from('project_members')
        .insert(memberInserts);

      if (membersError) throw membersError;

      navigate('/dashboard');
    } catch (error) {
      console.error('Error creating project:', error);
      setErrors(['프로젝트 생성 중 오류가 발생했습니다.']);
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(user =>
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.department.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const selectedCategory = categories.find(cat => cat.id === formData.category_id);

  // 등급별 색상 스타일
  const getGradeStyle = (grade: string) => {
    switch (grade) {
      case 'S': return 'bg-purple-100 text-purple-800 border-purple-300';
      case 'A': return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'B': return 'bg-green-100 text-green-800 border-green-300';
      case 'C': return 'bg-gray-100 text-gray-800 border-gray-300';
      default: return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center py-4">
            <button
              onClick={() => navigate('/dashboard')}
              className="flex items-center text-gray-600 hover:text-gray-900 mr-4"
            >
              <ArrowLeft className="h-5 w-5 mr-1" />
              <span className="text-sm">대시보드로 돌아가기</span>
            </button>
            <h1 className="text-2xl font-bold text-gray-900">새 프로젝트 등록</h1>
          </div>
        </div>
      </div>


      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <form onSubmit={handleSubmit} className="space-y-8">
          {errors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-md p-4">
              <div className="flex">
                <AlertCircle className="h-5 w-5 text-red-400" />
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-red-800">
                    다음 항목을 확인해주세요:
                  </h3>
                  <ul className="mt-2 text-sm text-red-700 list-disc list-inside">
                    {errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white shadow rounded-lg p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">프로젝트 기본 정보</h2>
            
            <div className="grid grid-cols-1 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Tag className="inline h-4 w-4 mr-1" />
                  프로젝트 카테고리 *
                </label>
                <select
                  name="category_id"
                  value={formData.category_id}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                >
                  <option value="">카테고리를 선택하세요</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name} 
                      {category.min_level && category.min_level >= 3 ? ' (실장센터장 전용)' : ''}
                    </option>
                  ))}
                </select>
                
                {selectedCategory && (
                  <div className="mt-2 space-y-2">
                    <div className="flex items-center space-x-2">
                      <div 
                        className="w-4 h-4 rounded"
                        style={{ backgroundColor: selectedCategory.color }}
                      ></div>
                      <span className="text-sm text-gray-600">{selectedCategory.description}</span>
                    </div>
                    
                    {/* ✅ 새로 추가: 레벨 3 전용 카테고리 안내 */}
                    {selectedCategory.min_level && selectedCategory.min_level >= 3 && (
                      <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                        <div className="flex items-start">
                          <AlertCircle className="h-5 w-5 text-purple-600 mt-0.5 mr-2" />
                          <div>
                            <h4 className="text-sm font-medium text-purple-800">실장센터장 전용 카테고리</h4>
                            <p className="text-sm text-purple-700 mt-1">
                              이 카테고리는 실장센터장 레벨(Level 3) 사용자만 사용할 수 있습니다. 
                              별도의 평가 방식이 적용됩니다.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  프로젝트 제목 *
                </label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="프로젝트 제목을 입력하세요"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  프로젝트 설명 *
                </label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleTextareaChange}
                  rows={8}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none min-h-[200px] overflow-hidden"
                  placeholder="프로젝트의 목표, 내용, 기대효과 등을 상세히 설명해주세요"
                  style={{ height: '200px' }}
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Calendar className="inline h-4 w-4 mr-1" />
                    시작일 *
                  </label>
                  <input
                    type="date"
                    name="start_date"
                    value={formData.start_date}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Calendar className="inline h-4 w-4 mr-1" />
                    종료일 *
                  </label>
                  <input
                    type="date"
                    name="end_date"
                    value={formData.end_date}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
              </div>

              {/* ✅ 수정: 실센터장성과평가 카테고리가 아닌 경우에만 프로젝트 등급 선택 표시 */}
              {selectedCategory?.name !== '실센터장성과평가' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Award className="inline h-4 w-4 mr-1" />
                    프로젝트 등급 (중요도/난이도) *
                  </label>
                  <select
                    name="target_grade"
                    value={formData.target_grade}
                    onChange={handleInputChange}
                    disabled={selectedCategory?.name === 'Other'}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                      selectedCategory?.name === 'Other' ? 'bg-gray-100 cursor-not-allowed' : ''
                    }`}
                    required
                  >
                    <option value="S">S등급 (최고 중요도/난이도)</option>
                    <option value="A">A등급 (높은 중요도/난이도)</option>
                    <option value="B">B등급 (보통 중요도/난이도)</option>
                  </select>
                  
                  <div className="mt-2 flex items-center space-x-2">
                    <span className={`inline-flex px-3 py-1 text-sm font-semibold rounded border ${getGradeStyle(formData.target_grade)}`}>
                      {formData.target_grade}등급 프로젝트
                    </span>
                    <span className="text-sm text-gray-600">
                      목표: 100점 만점 (평가자가 실제 점수 입력)
                    </span>
                  </div>
                  
                  {selectedCategory?.name === 'Other' ? (
                    <p className="text-xs text-amber-600 mt-2">
                      Other 카테고리는 B등급으로 고정됩니다.
                    </p>
                  ) : (
                    <p className="text-xs text-gray-500 mt-2">
                      프로젝트의 중요도와 난이도에 따라 등급을 선택하세요. 모든 프로젝트는 100점 만점을 목표로 합니다.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  프로젝트 비율 (%)
                </label>
                <input
                  type="number"
                  name="personal_weight"
                  value={formData.personal_weight}
                  onChange={handleInputChange}
                  min="0"
                  max="100"
                  step="0.1"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="이 프로젝트가 내 업무에서 차지할 비율"
                />
                <p className="text-xs text-gray-500 mt-1">
                  내 전체 업무에서 이 프로젝트가 차지하는 비율을 입력하세요. (0% = 나중에 설정)
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white shadow rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-medium text-gray-900">팀 구성</h2>
              <button
                type="button"
                onClick={() => setShowUserSearch(!showUserSearch)}
                className="inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
              >
                <Plus className="h-4 w-4 mr-1" />
                팀원 추가
              </button>
            </div>

            {showUserSearch && (
              <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="이름 또는 부서로 검색..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent mb-2"
                />
                <div className="max-h-40 overflow-y-auto">
                  {filteredUsers.map((user) => (
                    <div
                      key={user.id}
                      onClick={() => addMember(user)}
                      className="flex items-center justify-between p-2 hover:bg-white rounded cursor-pointer"
                    >
                      <div>
                        <span className="font-medium">{user.name}</span>
                        <span className="text-sm text-gray-500 ml-2">
                          {user.center} {user.department}
                        </span>
                      </div>
                      <Plus className="h-4 w-4 text-blue-600" />
                    </div>
                  ))}
                  {filteredUsers.length === 0 && searchTerm && (
                    <p className="text-sm text-gray-500 text-center py-2">
                      검색 결과가 없습니다.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {members.map((member) => (
                <div key={member.user_id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <Users className="h-5 w-5 text-gray-400" />
                    <div>
                      <span className="font-medium">{member.name}</span>
                      <span className="text-sm text-gray-500 ml-2">
                        {member.department}
                      </span>
                      {member.role === 'pl' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 ml-2">
                          PL
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <div className="flex items-center space-x-2">
                      <label className="text-sm text-gray-600">기여도:</label>
                      <input
                        type="number"
                        value={member.contribution_weight}
                        onChange={(e) => updateMemberWeight(member.user_id, parseFloat(e.target.value) || 0)}
                        step="0.1"
                        min="0"
                        max="2"
                        className="w-16 px-2 py-1 text-sm border border-gray-300 rounded"
                        disabled={member.role === 'pl'}
                      />
                    </div>
                    {member.role !== 'pl' && (
                      <button
                        type="button"
                        onClick={() => removeMember(member.user_id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 text-sm text-gray-600">
              <p>• PL의 기여도는 자동으로 1.0으로 설정됩니다.</p>
              <p>• 현재 평균 기여도: {members.length > 0 ? (members.reduce((sum, m) => sum + m.contribution_weight, 0) / members.length).toFixed(2) : '0.00'}</p>
            </div>
          </div>

          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <div className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  등록 중...
                </div>
              ) : (
                '프로젝트 등록'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProjectForm;
