import ResultsBrowser from '@/components/results-browser';
import { getResultsView } from '@/lib/published-results';
import { sinhalaResults } from '@/lib/public-results-si';
import styles from '@/components/draw-results.module.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: sinhalaResults.title,
  description: sinhalaResults.description,
  robots: { index: false },
};

export default async function ResultsPage({ searchParams }) {
  const view = await getResultsView(await searchParams);
  return (
    <main className={`${styles.surface} ${styles.sinhala}`} lang="si-LK">
      <header className={styles.masthead}>
        <div className={styles.container}>
          <h1>{sinhalaResults.title}</h1>
          <p>{sinhalaResults.description}</p>
        </div>
      </header>
      <div className={styles.container}>
        <ResultsBrowser view={view} />
      </div>
    </main>
  );
}
