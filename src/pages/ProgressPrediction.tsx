import React from 'react';
import { TrendingUp, TrendingDown, Minus, Zap } from 'lucide-react';

interface Project {
  start_date: string;
  end_date: string;
  progress: number;
}

interface ProgressPredictionProps {
  project: Project;
  className?: string;
}

interface PredictionResult {
  predictedProgress: number;
  status: 'excellent' | 'good' | 'warning' | 'danger';
  trend: 'up' | 'down' | 'steady';
  daysLeft: number;
  speedNeeded: number;
}

const ProgressPrediction: React.FC<ProgressPredictionProps> = ({ project, className = '' }) => {
  const calculatePrediction = (): PredictionResult => {
    const today = new Date();
    const startDate = new Date(project.start_date);
    const endDate = new Date(project.end_date);
    
    const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    const elapsedDays = Math.ceil((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    const daysLeft = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    
    // 현재까지의 진행 속도 (일일 진행률)
    const currentSpeed = elapsedDays > 0 ? project.progress / elapsedDays : 0;
    
    // 이 속도로 계속 갈 때 예상 최종 진행률
    const predictedProgress = Math.min(100, project.progress + (currentSpeed * Math.max(0, daysLeft)));
    
    // 100% 달성을 위해 필요한 일일 속도
    const speedNeeded = daysLeft > 0 ? (100 - project.progress) / daysLeft : 0;
    
    // 상태 판단
    let status: 'excellent' | 'good' | 'warning' | 'danger';
    let trend: 'up' | 'down' | 'steady';
    
    if (predictedProgress >= 98) {
      status = 'excellent';
      trend = 'up';
    } else if (predictedProgress >= 90) {
      status = 'good';
      trend = 'up';
    } else if (predictedProgress >= 75) {
      status = 'warning';
      trend = 'steady';
    } else {
      status = 'danger';
      trend = 'down';
    }
    
    return {
      predictedProgress,
      status,
      trend,
      daysLeft: Math.max(0, daysLeft),
      speedNeeded
    };
  };

  const prediction = calculatePrediction();

  const getStatusColor = () => {
    switch (prediction.status) {
      case 'excellent': return 'text-emerald-600 bg-emerald-50 border-emerald-200';
      case 'good': return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'warning': return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'danger': return 'text-red-600 bg-red-50 border-red-200';
    }
  };

  const getTrendIcon = () => {
    switch (prediction.trend) {
      case 'up': return <TrendingUp className="h-3 w-3" />;
      case 'down': return <TrendingDown className="h-3 w-3" />;
      case 'steady': return <Minus className="h-3 w-3" />;
    }
  };

  const getStatusText = () => {
    switch (prediction.status) {
      case 'excellent': return '완벽';
      case 'good': return '양호';
      case 'warning': return '주의';
      case 'danger': return '위험';
    }
  };

  const getMessage = () => {
    if (prediction.daysLeft <= 0) return '프로젝트 완료';
    
    switch (prediction.status) {
      case 'excellent':
        return '예정보다 빠른 진행';
      case 'good':
        return '순조로운 진행';
      case 'warning':
        return `일일 ${prediction.speedNeeded.toFixed(1)}% 필요`;
      case 'danger':
        return `속도 향상 필요`;
    }
  };

  // 프로젝트가 아직 시작되지 않았거나 이미 완료된 경우
  if (prediction.daysLeft <= 0 || project.progress >= 100) {
    return null;
  }

  return (
    <div className={`inline-flex items-center space-x-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium ${getStatusColor()} ${className}`}>
      <div className="flex items-center space-x-1">
        {getTrendIcon()}
        <span className="font-semibold">{prediction.predictedProgress.toFixed(0)}%</span>
      </div>
      
      <div className="h-3 w-px bg-current opacity-30"></div>
      
      <div className="flex items-center space-x-1">
        <Zap className="h-3 w-3" />
        <span className="hidden sm:inline">{getStatusText()}</span>
        <span className="sm:hidden">{getStatusText().slice(0, 2)}</span>
      </div>
      
      <div className="hidden md:block text-xs opacity-75">
        {getMessage()}
      </div>
    </div>
  );
};

export default ProgressPrediction;
