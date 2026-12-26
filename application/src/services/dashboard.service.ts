import * as repo from '../repository/dashboard.repository.ts';

export async function overview() {
    const [kpis, revenue, pipeline, sources, tasks] = await Promise.all([
        repo.kpis(), repo.revenueByMonth(), repo.pipelineCounts(), repo.leadSources(), repo.dueTasks(),
    ]);
    return { kpis, revenueByMonth: revenue, pipeline, sources, tasks };
}
