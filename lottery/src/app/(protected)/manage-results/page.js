import Header from '@/components/navbar';
import OfficialResultsPanel from '@/components/official-results-panel';
import ResultsBrowser from '@/components/results-browser';
import { getResultsView } from '@/lib/published-results';
import styles from '@/components/draw-results.module.css';

export const metadata = { title: 'Publish Lottery Results | Lottery Management' };

export default async function ManageResultsPage({ searchParams }) {
  const now = new Date();
  const view = await getResultsView(await searchParams, { publishing: true, now });
  return (
    <div className={styles.surface}>
      <Header />
      <main className={`${styles.container} ${styles.entry}`}>
        <h1>Publish draw results</h1>
        <p>Published results will be visible to everyone.</p>
        <OfficialResultsPanel initialTime={now.getTime()} viewDate={view.drawNumber || view.error ? null : view.date}>
          <ResultsBrowser view={view} publishing />
        </OfficialResultsPanel>
      </main>
    </div>
  );
}
