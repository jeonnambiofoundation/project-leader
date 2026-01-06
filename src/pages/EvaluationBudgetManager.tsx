import React, { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'

interface BudgetSetting {
  id: string
  role_level: number
  points_per_person: number
  special_email: string | null
  special_points: number | null
  description: string | null
  created_at: string
  updated_at: string
}

export default function EvaluationBudgetManager() {
  const [settings, setSettings] = useState<BudgetSetting[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)

  // 폼 상태
  const [newSpecialEmail, setNewSpecialEmail] = useState('')
  const [newSpecialPoints, setNewSpecialPoints] = useState(1)
  const [newDescription, setNewDescription] = useState('')

  useEffect(() => {
    loadSettings()
  }, [])

  const loadSettings = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('evaluation_budget_settings')
        .select('*')
        .order('role_level', { ascending: true })
        .order('special_email', { ascending: true })

      if (error) throw error
      setSettings(data || [])
    } catch (error) {
      console.error('예산 설정 로드 실패:', error)
      alert('예산 설정을 불러오는데 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const updateBasicSetting = async (settingId: string, newPoints: number) => {
    if (newPoints < 1) {
      alert('포인트는 1점 이상이어야 합니다.')
      return
    }

    try {
      setSaving(true)
      const { error } = await supabase
        .from('evaluation_budget_settings')
        .update({ points_per_person: newPoints })
        .eq('id', settingId)

      if (error) throw error

      alert('저장되었습니다.')
      await loadSettings()
    } catch (error) {
      console.error('저장 실패:', error)
      alert('저장에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const updateSpecialSetting = async (settingId: string, newSpecialPoints: number) => {
    if (newSpecialPoints < 1) {
      alert('포인트는 1점 이상이어야 합니다.')
      return
    }

    try {
      setSaving(true)
      const { error } = await supabase
        .from('evaluation_budget_settings')
        .update({ special_points: newSpecialPoints })
        .eq('id', settingId)

      if (error) throw error

      alert('저장되었습니다.')
      await loadSettings()
    } catch (error) {
      console.error('저장 실패:', error)
      alert('저장에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const addSpecialSetting = async () => {
    if (!newSpecialEmail.trim()) {
      alert('이메일을 입력해주세요.')
      return
    }

    if (newSpecialPoints < 1) {
      alert('포인트는 1점 이상이어야 합니다.')
      return
    }

    // 이메일 형식 간단 검증
    if (!newSpecialEmail.includes('@')) {
      alert('올바른 이메일 형식을 입력해주세요.')
      return
    }

    try {
      setSaving(true)
      const { error } = await supabase
        .from('evaluation_budget_settings')
        .insert({
          role_level: 4, // 본부장만 특별 설정 가능
          points_per_person: 3, // 기본값
          special_email: newSpecialEmail.trim(),
          special_points: newSpecialPoints,
          description: newDescription.trim() || `${newSpecialEmail} 특별 예산`
        })

      if (error) {
        if (error.code === '23505') { // UNIQUE constraint violation
          alert('이미 등록된 이메일입니다.')
        } else {
          throw error
        }
        return
      }

      alert('추가되었습니다.')
      setNewSpecialEmail('')
      setNewSpecialPoints(1)
      setNewDescription('')
      setShowAddForm(false)
      await loadSettings()
    } catch (error) {
      console.error('추가 실패:', error)
      alert('추가에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const deleteSpecialSetting = async (settingId: string, email: string) => {
    if (!confirm(`${email}의 특별 예산 설정을 삭제하시겠습니까?`)) {
      return
    }

    try {
      setSaving(true)
      const { error } = await supabase
        .from('evaluation_budget_settings')
        .delete()
        .eq('id', settingId)

      if (error) throw error

      alert('삭제되었습니다.')
      await loadSettings()
    } catch (error) {
      console.error('삭제 실패:', error)
      alert('삭제에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const basicSettings = settings.filter(s => s.special_email === null)
  const specialSettings = settings.filter(s => s.special_email !== null)

  const getRoleName = (level: number) => {
    switch (level) {
      case 4: return '본부장'
      case 5: return '원장'
      default: return `Level ${level}`
    }
  }

  if (loading) {
    return (
      <div className="text-center text-gray-500 py-8">로딩 중...</div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 헤더 섹션 */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6">
          <h3 className="text-lg font-medium text-gray-900 flex items-center gap-2">
            <span>📊</span>
            <span>평가점수 총액 설정</span>
          </h3>
          <p className="text-sm text-gray-500 mt-1">
            본부장/원장의 2차 조정 예산(인당 포인트)을 설정합니다.
          </p>
        </div>
      </div>

      {/* 기본 예산 설정 */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6">
          <h3 className="text-lg font-semibold mb-4 text-gray-700">기본 예산 설정</h3>
          <div className="bg-gray-50 rounded-lg p-4 space-y-4">
            {basicSettings.map(setting => (
              <div key={setting.id} className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <span className="font-medium text-gray-700 w-24">
                    {getRoleName(setting.role_level)}:
                  </span>
                  <input
                    type="number"
                    min="1"
                    value={setting.points_per_person}
                    onChange={(e) => {
                      const newValue = parseInt(e.target.value) || 1
                      setSettings(prev => prev.map(s =>
                        s.id === setting.id ? { ...s, points_per_person: newValue } : s
                      ))
                    }}
                    className="w-20 px-3 py-2 border rounded-md text-center"
                    disabled={saving}
                  />
                  <span className="text-gray-600">점/인</span>
                </div>
                <button
                  onClick={() => updateBasicSetting(setting.id, setting.points_per_person)}
                  disabled={saving}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? '저장 중...' : '저장'}
                </button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-gray-500">
            💡 조정 시 총액예산은 (평가 대상자 수 × 인당 포인트)로 자동 계산됩니다.
          </p>
        </div>
      </div>

      {/* 특별 예산 설정 */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6">
          <h3 className="text-lg font-semibold mb-4 text-gray-700">특별 예산 설정</h3>

          {specialSettings.length > 0 ? (
            <div className="bg-gray-50 rounded-lg p-4 mb-4">
              <div className="space-y-3">
                {specialSettings.map(setting => (
                  <div key={setting.id} className="flex items-center justify-between bg-white p-3 rounded-md">
                    <div className="flex items-center gap-4 flex-1">
                      <span className="text-sm text-gray-600 w-32 truncate" title={setting.special_email || ''}>
                        {setting.special_email}
                      </span>
                      <input
                        type="number"
                        min="1"
                        value={setting.special_points || 1}
                        onChange={(e) => {
                          const newValue = parseInt(e.target.value) || 1
                          setSettings(prev => prev.map(s =>
                            s.id === setting.id ? { ...s, special_points: newValue } : s
                          ))
                        }}
                        className="w-20 px-3 py-2 border rounded-md text-center"
                        disabled={saving}
                      />
                      <span className="text-gray-600">점/인</span>
                      <span className="text-xs text-gray-400 flex-1 truncate" title={setting.description || ''}>
                        {setting.description}
                      </span>
                    </div>
                    <div className="flex gap-2 ml-4">
                      <button
                        onClick={() => updateSpecialSetting(setting.id, setting.special_points || 1)}
                        disabled={saving}
                        className="px-3 py-1 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                      >
                        저장
                      </button>
                      <button
                        onClick={() => deleteSpecialSetting(setting.id, setting.special_email || '')}
                        disabled={saving}
                        className="px-3 py-1 text-sm bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-gray-50 rounded-lg p-4 mb-4 text-center text-gray-500">
              특별 예산 설정이 없습니다.
            </div>
          )}

          {/* 추가 폼 */}
          {showAddForm ? (
            <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    이메일 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={newSpecialEmail}
                    onChange={(e) => setNewSpecialEmail(e.target.value)}
                    placeholder="example@jbf.kr"
                    className="w-full px-3 py-2 border rounded-md"
                    disabled={saving}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    포인트 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newSpecialPoints}
                    onChange={(e) => setNewSpecialPoints(parseInt(e.target.value) || 1)}
                    className="w-32 px-3 py-2 border rounded-md"
                    disabled={saving}
                  />
                  <span className="ml-2 text-gray-600">점/인</span>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    설명 (선택)
                  </label>
                  <input
                    type="text"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="예: Green Bio 본부장 특별 예산"
                    className="w-full px-3 py-2 border rounded-md"
                    disabled={saving}
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={addSpecialSetting}
                    disabled={saving}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                  >
                    {saving ? '추가 중...' : '추가'}
                  </button>
                  <button
                    onClick={() => {
                      setShowAddForm(false)
                      setNewSpecialEmail('')
                      setNewSpecialPoints(1)
                      setNewDescription('')
                    }}
                    disabled={saving}
                    className="px-4 py-2 bg-gray-400 text-white rounded-md hover:bg-gray-500 disabled:opacity-50"
                  >
                    취소
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowAddForm(true)}
              className="w-full px-4 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 font-medium"
            >
              + 새 특별 예산 추가
            </button>
          )}

          <p className="mt-4 text-sm text-gray-500">
            💡 특정 이메일 사용자에게만 다른 포인트를 부여할 수 있습니다. (예: Green Bio 본부장 1점/인)
          </p>
        </div>
      </div>
    </div>
  )
}
