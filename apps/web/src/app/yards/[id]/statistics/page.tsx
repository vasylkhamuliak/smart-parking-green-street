import { StatisticsPage } from '../../../../statistics/StatisticsPage';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <StatisticsPage yardId={(await params).id} />;
}
