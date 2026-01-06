// 테슬라 스타일 디자인 토큰
export const designTokens = {
  // 색상 시스템
  colors: {
    // 배경
    background: {
      primary: '#F6F7F9',
      secondary: '#FFFFFF',
      tertiary: '#EBEEF2',
    },
    // 텍스트
    text: {
      primary: '#1A1D1F',
      secondary: '#6F767E',
      tertiary: '#9A9FA5',
      inverse: '#FFFFFF',
    },
    // 보더
    border: {
      light: 'rgba(0, 0, 0, 0.08)',
      medium: 'rgba(0, 0, 0, 0.12)',
      dark: 'rgba(0, 0, 0, 0.16)',
    },
    // 액센트 (최소한으로 사용)
    accent: {
      primary: '#00B4D8',    // 청록
      secondary: '#0096C7',  // 하늘
      success: '#10B981',
      warning: '#F59E0B',
      error: '#EF4444',
      info: '#3B82F6',
    },
    // 다크 모드
    dark: {
      background: {
        primary: '#111111',
        secondary: '#1A1A1A',
        tertiary: '#242424',
      },
      text: {
        primary: '#FFFFFF',
        secondary: '#A0A0A0',
        tertiary: '#6B6B6B',
      },
      border: {
        light: 'rgba(255, 255, 255, 0.08)',
        medium: 'rgba(255, 255, 255, 0.12)',
        dark: 'rgba(255, 255, 255, 0.16)',
      },
    },
  },

  // 타이포그래피
  typography: {
    fontFamily: {
      sans: ['Inter', 'SF Pro Display', '-apple-system', 'system-ui', 'sans-serif'],
      mono: ['SF Mono', 'Monaco', 'Courier New', 'monospace'],
    },
    fontSize: {
      xs: '0.75rem',    // 12px
      sm: '0.875rem',   // 14px
      base: '1rem',     // 16px
      lg: '1.125rem',   // 18px
      xl: '1.25rem',    // 20px
      '2xl': '1.5rem',  // 24px
      '3xl': '1.875rem',// 30px
      '4xl': '2.25rem', // 36px
      '5xl': '3rem',    // 48px
    },
    fontWeight: {
      light: '300',
      normal: '400',
      medium: '500',
      semibold: '600',
      bold: '700',
    },
    lineHeight: {
      tight: '1.25',
      normal: '1.5',
      relaxed: '1.75',
    },
  },

  // 간격
  spacing: {
    xs: '0.25rem',   // 4px
    sm: '0.5rem',    // 8px
    md: '1rem',      // 16px
    lg: '1.5rem',    // 24px
    xl: '2rem',      // 32px
    '2xl': '3rem',   // 48px
    '3xl': '4rem',   // 64px
  },

  // 섀도우
  shadows: {
    sm: '0 1px 2px 0 rgba(0, 0, 0, 0.04)',
    md: '0 4px 12px 0 rgba(0, 0, 0, 0.06)',
    lg: '0 8px 20px 0 rgba(0, 0, 0, 0.08)',
    xl: '0 12px 28px 0 rgba(0, 0, 0, 0.10)',
  },

  // 보더 라디우스
  borderRadius: {
    none: '0',
    sm: '0.25rem',   // 4px
    md: '0.5rem',    // 8px
    lg: '0.75rem',   // 12px
    xl: '1rem',      // 16px
    '2xl': '1.5rem', // 24px
    full: '9999px',
  },

  // 애니메이션
  animation: {
    duration: {
      fast: '150ms',
      normal: '200ms',
      slow: '300ms',
    },
    easing: {
      default: 'cubic-bezier(0.4, 0, 0.2, 1)',
      in: 'cubic-bezier(0.4, 0, 1, 1)',
      out: 'cubic-bezier(0, 0, 0.2, 1)',
      inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
    },
  },

  // 터치 타깃
  touchTarget: {
    minimum: '44px',
    comfortable: '48px',
    spacious: '56px',
  },
};
