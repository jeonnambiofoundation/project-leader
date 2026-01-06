import React from 'react';

interface TeslaStatCardProps {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  accentColor?: 'blue' | 'green' | 'yellow' | 'red' | 'purple' | 'cyan' | 'indigo' | 'amber';
  onClick?: () => void;
}

export const TeslaStatCard: React.FC<TeslaStatCardProps> = ({
  label,
  value,
  icon,
  trend,
  trendValue,
  accentColor = 'blue',
  onClick,
}) => {
  const colorClasses = {
    blue: 'border-l-blue-500',
    green: 'border-l-green-500',
    yellow: 'border-l-yellow-500',
    red: 'border-l-red-500',
    purple: 'border-l-purple-500',
    cyan: 'border-l-cyan-500',
    indigo: 'border-l-indigo-500',
    amber: 'border-l-amber-500',
  };

  const trendColors = {
    up: 'text-green-600',
    down: 'text-red-600',
    neutral: 'text-gray-500',
  };

  return (
    <div
      className={`
        bg-white
        border-l-4 ${colorClasses[accentColor]}
        border border-gray-100
        rounded-lg
        p-5
        transition-all duration-200
        hover:shadow-md hover:border-gray-200
        ${onClick ? 'cursor-pointer' : ''}
      `}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      } : undefined}
    >
      <div className="flex items-start justify-between mb-3">
        <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
          {label}
        </span>
        {icon && (
          <div className="text-gray-400">
            {icon}
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold text-gray-900 tabular-nums">
          {value}
        </span>
        {trend && trendValue && (
          <span className={`text-sm font-medium ${trendColors[trend]}`}>
            {trend === 'up' && '↑'}
            {trend === 'down' && '↓'}
            {trendValue}
          </span>
        )}
      </div>
    </div>
  );
};
