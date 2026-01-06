import { supabase } from '../lib/supabase';

class ProjectWeightManager {
  
  /**
   * 사용자의 현재 총 비중 조회
   */
  static async getUserTotalWeight(userId) {
    try {
      const { data, error } = await supabase
        .from('project_members')
        .select('personal_weight, project_id')
        .eq('user_id', userId);

      if (error) throw error;

      const totalWeight = data?.reduce((sum, item) => sum + (item.personal_weight || 0), 0) || 0;
      return {
        totalWeight: Math.round(totalWeight * 100) / 100,
        availableWeight: Math.round((100 - totalWeight) * 100) / 100,
        projects: data?.length || 0,
        projectIds: data?.map(item => item.project_id) || []
      };
    } catch (error) {
      console.error('Error getting user total weight:', error);
      throw error;
    }
  }

  /**
   * 사용자의 모든 프로젝트와 비중 조회
   */
  static async getUserProjectWeights(userId) {
    try {
      const { data, error } = await supabase
        .from('project_members')
        .select(`
          personal_weight,
          projects!inner (
            id, title, status,
            start_date, end_date, target_score
          )
        `)
        .eq('user_id', userId)
        .order('personal_weight', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error getting user project weights:', error);
      throw error;
    }
  }

  /**
   * 특정 프로젝트의 사용자 비중 조회
   */
  static async getProjectWeight(userId, projectId) {
    try {
      // 새 프로젝트인 경우 0 반환
      if (projectId === 'new') {
        return 0;
      }

      const { data, error } = await supabase
        .from('project_members')
        .select('personal_weight')
        .eq('user_id', userId)
        .eq('project_id', projectId)
        .single();

      if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows returned
      return data?.personal_weight || 0;
    } catch (error) {
      console.error('Error getting project weight:', error);
      return 0;
    }
  }

  /**
   * 프로젝트 비중 설정/수정
   */
  static async setProjectWeight(userId, projectId, weight) {
    try {
      // 입력값 검증
      this.validateWeight(weight);

      // 현재 총 비중 확인
      const currentWeights = await this.getUserTotalWeight(userId);
      const currentProjectWeight = await this.getProjectWeight(userId, projectId);
      
      const newTotalWeight = currentWeights.totalWeight - currentProjectWeight + weight;

      // 100% 초과 검증
      if (newTotalWeight > 100) {
        throw new Error(`프로젝트 비중 설정 실패: 총 비중이 100%를 초과합니다. (${newTotalWeight.toFixed(1)}%)`);
      }

      // 비중 업데이트
      const { error } = await supabase
        .from('project_members')
        .update({ personal_weight: weight })
        .eq('user_id', userId)
        .eq('project_id', projectId);

      if (error) throw error;

      return {
        success: true,
        newTotalWeight: Math.round(newTotalWeight * 100) / 100,
        availableWeight: Math.round((100 - newTotalWeight) * 100) / 100
      };

    } catch (error) {
      console.error('Error setting project weight:', error);
      throw error;
    }
  }

  /**
   * 개인 총 점수 계산
   */
  static async calculatePersonalTotalScore(userId) {
    try {
      // 사용자의 모든 프로젝트와 비중, 참여율 조회
      const { data: userProjects } = await supabase
        .from('project_members')
        .select(`
          personal_weight,
          contribution_weight,
          projects!inner (
            id, title, status, target_score
          )
        `)
        .eq('user_id', userId)
        .in('projects.status', ['approved', 'completed']);

      if (!userProjects || userProjects.length === 0) {
        return {
          totalScore: 0,
          maxPossibleScore: 100,
          completedWeight: 0,
          details: []
        };
      }

      let totalScore = 0;
      const details = [];

      // 각 프로젝트별 점수 계산
      for (const projectData of userProjects) {
        const project = projectData.projects;
        const projectWeight = projectData.personal_weight || 0; // 프로젝트 비율 (%)
        const participationRate = projectData.contribution_weight || 0; // 개인참여율 (0~1)
        
        let scoreToUse = 0;
        let scoreType = '';
        
        if (project.status === 'completed') {
          // 종료된 프로젝트: 관리자점수 사용
          scoreToUse = await this.getProjectFinalScore(project.id);
          scoreType = '관리자점수';
        } else {
          // 진행 중인 프로젝트 (pending, approved): 목표점수 사용
          scoreToUse = project.target_score;
          scoreType = '목표점수';
        }
        
        // 개인 점수 = 프로젝트 비율 × 점수 × 개인참여율
        const personalProjectScore = (projectWeight / 100) * scoreToUse * participationRate;
        
        totalScore += personalProjectScore;

        details.push({
          projectId: project.id,
          projectTitle: project.title,
          projectStatus: project.status,
          projectWeight: projectWeight,
          scoreUsed: scoreToUse,
          scoreType: scoreType,
          participationRate: participationRate,
          personalScore: Math.round(personalProjectScore * 10) / 10
        });
      }

      return {
        totalScore: Math.round(totalScore * 10) / 10,
        maxPossibleScore: 100,
        completedWeight: 0, // 이 값은 더 이상 사용되지 않음
        details
      };

    } catch (error) {
      console.error('Error calculating personal total score:', error);
      return {
        totalScore: 0,
        maxPossibleScore: 100,
        completedWeight: 0,
        details: []
      };
    }
  }

  /**
   * 프로젝트 최종 점수 획득 (기존 로직)
   */
  static async getProjectFinalScore(projectId) {
    try {
      // 1. 관리자 점수 확인
      const { data: adminEvaluation } = await supabase
        .from('project_evaluations')
        .select('score')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .limit(1);

      if (adminEvaluation && adminEvaluation.length > 0) {
        return adminEvaluation[0].score;
      }

      // 2. PL 평가 평균
      const { data: applications } = await supabase
        .from('applications')
        .select('id')
        .eq('project_id', projectId);

      if (applications && applications.length > 0) {
        const applicationIds = applications.map(app => app.id);
        
        const { data: evaluations } = await supabase
          .from('evaluations')
          .select('score')
          .in('application_id', applicationIds);

        if (evaluations && evaluations.length > 0) {
          const totalScore = evaluations.reduce((sum, evaluation) => sum + evaluation.score, 0);
          return Math.round((totalScore / evaluations.length) * 10) / 10;
        }
      }

      return 0;
    } catch (error) {
      console.error('Error getting project final score:', error);
      return 0;
    }
  }

  /**
   * 비중 유효성 검증
   */
  static validateWeight(weight) {
    if (typeof weight !== 'number' || weight < 0 || weight > 100) {
      throw new Error('비중은 0에서 100 사이의 숫자여야 합니다.');
    }
    
    // 소수점 2자리까지만 허용
    if (weight.toString().includes('.')) {
      const decimalPlaces = weight.toString().split('.')[1]?.length || 0;
      if (decimalPlaces > 2) {
        throw new Error('비중은 소수점 2자리까지만 입력 가능합니다.');
      }
    }
    
    return true;
  }

  /**
   * 비중 설정 가능 여부 확인
   */
  static async canSetWeight(userId, projectId, weight) {
    try {
      const currentWeights = await this.getUserTotalWeight(userId);
      const currentProjectWeight = await this.getProjectWeight(userId, projectId);
      const newTotalWeight = currentWeights.totalWeight - currentProjectWeight + weight;
      
      return {
        canSet: newTotalWeight <= 100,
        newTotalWeight,
        availableWeight: 100 - (currentWeights.totalWeight - currentProjectWeight),
        error: newTotalWeight > 100 ? `총 비중이 100%를 초과합니다 (${newTotalWeight.toFixed(1)}%)` : null
      };
    } catch (error) {
      return {
        canSet: false,
        error: error.message
      };
    }
  }

  /**
   * 프로젝트 삭제 시 비중 정리
   */
  static async handleProjectDeletion(userId, projectId) {
    try {
      const { error } = await supabase
        .from('project_members')
        .delete()
        .eq('user_id', userId)
        .eq('project_id', projectId);

      if (error) throw error;

      // 새로운 총 비중 반환
      return await this.getUserTotalWeight(userId);
    } catch (error) {
      console.error('Error handling project deletion:', error);
      throw error;
    }
  }

  /**
   * 간단한 점수 요약 정보 (Dashboard용)
   */
  static async getScoreSummary(userId) {
    try {
      const [weights, score] = await Promise.all([
        this.getUserTotalWeight(userId),
        this.calculatePersonalTotalScore(userId)
      ]);

      return {
        totalWeight: weights.totalWeight,
        availableWeight: weights.availableWeight,
        totalScore: score.totalScore,
        completedWeight: score.completedWeight,
        projectCount: weights.projects
      };
    } catch (error) {
      console.error('Error getting score summary:', error);
      return {
        totalWeight: 0,
        availableWeight: 100,
        totalScore: 0,
        completedWeight: 0,
        projectCount: 0
      };
    }
  }
}

export default ProjectWeightManager;
