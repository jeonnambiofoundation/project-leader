// src/hooks/useSystemSettings.ts
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

interface SystemSetting {
  id: number;
  setting_key: string;
  setting_value: string;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface UseSystemSettingsReturn {
  settings: Record<string, string>;
  loading: boolean;
  error: string | null;
  refetch: () => void;
  isProjectRegistrationAllowed: () => boolean;
  isEvaluationPeriodActive: () => boolean;
  isMaintenanceMode: () => boolean;
  getSystemNotice: () => string;
  getAnnouncementInfo: () => {
    enabled: boolean;
    title: string;
    content: string;
    type: 'info' | 'warning' | 'error';
  };
  // ✅ 새로 추가: 기여율 조정 활성화 여부 확인
  isContributionAdjustmentEnabled: () => boolean;
  // ✅ 새로 추가: 실적 파일 업로드 활성화 여부 확인
  isPerformanceUploadEnabled: () => boolean;
  // ✅ 새로 추가: 이의신청 기능 관련
  isAppealsEnabled: () => boolean;
  isAppealsActive: () => boolean;
}

export const useSystemSettings = (): UseSystemSettingsReturn => {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // UTC 문자열을 Date 객체로 변환 (브라우저가 자동으로 로컬 시간대로 변환)
  const convertUTCToLocal = (utcString: string): Date => {
    // ISO 8601 형식의 UTC 시간을 Date 객체로 변환
    // Date 생성자가 자동으로 로컬 시간대로 변환
    return new Date(utcString);
  };

  const getCurrentTime = (): Date => {
    return new Date();
  };

  const fetchSettings = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const { data, error: fetchError } = await supabase
        .from('system_settings')
        .select('*');

      if (fetchError) throw fetchError;

      // 설정을 key-value 형태로 변환
      const settingsMap: Record<string, string> = {};
      (data || []).forEach((setting: SystemSetting) => {
        settingsMap[setting.setting_key] = setting.setting_value;
      });

      setSettings(settingsMap);
    } catch (err) {
      console.error('Error fetching system settings:', err);
      setError(err instanceof Error ? err.message : '설정을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();

    // ✅ 새로 추가: system_settings 테이블 실시간 구독
    const channel = supabase
      .channel('system_settings_changes')
      .on(
        'postgres_changes',
        {
          event: '*', // INSERT, UPDATE, DELETE 모두 감지
          schema: 'public',
          table: 'system_settings'
        },
        (payload) => {
          console.log('System settings changed:', payload);
          // 설정이 변경되면 다시 가져오기
          fetchSettings();
        }
      )
      .subscribe();

    // 클린업: 컴포넌트 언마운트 시 구독 해제
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // 프로젝트 등록 허용 여부 확인
  const isProjectRegistrationAllowed = (): boolean => {
    // project_creation_enabled 키 우선, 없으면 기존 키 사용
    const enabled = (settings.project_creation_enabled || settings.project_registration_enabled) !== 'false';

    if (!enabled) return false; // 명시적으로 차단된 경우만 제한

    const now = getCurrentTime();

    // DB에 저장된 UTC 시간을 로컬 시간으로 변환
    const startDate = settings.project_registration_start
      ? convertUTCToLocal(settings.project_registration_start)
      : null;
    const endDate = settings.project_registration_end
      ? convertUTCToLocal(settings.project_registration_end)
      : null;

    // 디버깅용 로그
    console.log('프로젝트 등록 허용 확인:', {
      enabled,
      now: now.toLocaleString('ko-KR'),
      startDate: startDate?.toLocaleString('ko-KR'),
      endDate: endDate?.toLocaleString('ko-KR'),
      nowTime: now.getTime(),
      startTime: startDate?.getTime(),
      endTime: endDate?.getTime(),
      rawStart: settings.project_registration_start,
      rawEnd: settings.project_registration_end
    });

    // 시작일이 설정되어 있고 아직 시작 전이면 제한
    if (startDate && now < startDate) {
      console.log('아직 등록 시작 시간 전입니다.');
      return false;
    }

    // 종료일이 설정되어 있고 이미 종료되었으면 제한
    if (endDate && now > endDate) {
      console.log('등록 종료 시간이 지났습니다.');
      return false;
    }

    console.log('프로젝트 등록이 허용됩니다.');
    return true;
  };

  // 평가 기간 활성화 여부 확인
  const isEvaluationPeriodActive = (): boolean => {
    const enabled = settings.evaluation_period_enabled === 'true';

    if (!enabled) return false;

    const now = getCurrentTime();

    // DB에 저장된 UTC 시간을 로컬 시간으로 변환
    const startDate = settings.evaluation_period_start
      ? convertUTCToLocal(settings.evaluation_period_start)
      : null;
    const endDate = settings.evaluation_period_end
      ? convertUTCToLocal(settings.evaluation_period_end)
      : null;

    if (startDate && now < startDate) return false;
    if (endDate && now > endDate) return false;

    return true;
  };

  // 시스템 점검 모드 여부 확인
  const isMaintenanceMode = (): boolean => {
    return settings.maintenance_mode === 'true';
  };

  // 시스템 공지사항 가져오기 (기존 호환성을 위해 유지)
  const getSystemNotice = (): string => {
    // ✅ 새로운 announcement 설정 우선, 없으면 기존 system_notice 사용
    const announcementEnabled = settings.announcement_enabled === 'true';
    if (announcementEnabled && settings.announcement_content) {
      return settings.announcement_content;
    }
    return settings.system_notice || '';
  };

  // ✅ 새로 추가: 완전한 공지사항 정보 가져오기
  const getAnnouncementInfo = () => {
    return {
      enabled: settings.announcement_enabled === 'true',
      title: settings.announcement_title || '공지사항',
      content: settings.announcement_content || '',
      type: (settings.announcement_type || 'info') as 'info' | 'warning' | 'error'
    };
  };

  // ✅ 새로 추가: 기여율 조정 활성화 여부 확인
  const isContributionAdjustmentEnabled = (): boolean => {
    return settings.contribution_adjustment_enabled === 'true';
  };

  // ✅ 새로 추가: 실적 파일 업로드 활성화 여부 확인
  const isPerformanceUploadEnabled = (): boolean => {
    return settings.performance_upload_enabled === 'true';
  };

  // ✅ 새로 추가: 이의신청 기능 활성화 여부 확인 (관리자가 켜놓았는지)
  const isAppealsEnabled = (): boolean => {
    return settings.appeals_enabled === 'true';
  };

  // 이의신청 기간 활성화 여부 확인 (기간 내인지)
  const isAppealsActive = (): boolean => {
    const enabled = settings.appeals_enabled === 'true';

    if (!enabled) return false;

    const now = getCurrentTime();

    // DB에 저장된 UTC 시간을 로컬 시간으로 변환
    const startDate = settings.appeals_start_date
      ? convertUTCToLocal(settings.appeals_start_date)
      : null;
    const endDate = settings.appeals_end_date
      ? convertUTCToLocal(settings.appeals_end_date)
      : null;

    if (startDate && now < startDate) return false;
    if (endDate && now > endDate) return false;

    return true;
  };

  return {
    settings,
    loading,
    error,
    refetch: fetchSettings,
    isProjectRegistrationAllowed,
    isEvaluationPeriodActive,
    isMaintenanceMode,
    getSystemNotice,
    getAnnouncementInfo,
    isContributionAdjustmentEnabled,
    isPerformanceUploadEnabled,
    isAppealsEnabled,
    isAppealsActive
  };
};
