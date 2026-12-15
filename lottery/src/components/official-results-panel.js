'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCanWrite } from '@/components/session-provider';
import { defaultPublishingDate, formatDrawDate, millisecondsUntilPublishingClockChange, todayInColombo } from '@/lib/draw-results.mjs';
import styles from '@/components/draw-results.module.css';

const SuggestionsContext = createContext([]);

export function useOfficialSuggestions() {
  return useContext(SuggestionsContext);
}

export default function OfficialResultsPanel({ initialTime, viewDate, children }) {
  const canWrite = useCanWrite();
  const router = useRouter();
  const [time, setTime] = useState(initialTime);
  const [chosenDate, setChosenDate] = useState(null);
  const [fetched, setFetched] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const now = new Date(time);
  const date = chosenDate ?? defaultPublishingDate(now);
  const today = todayInColombo(now);

  useEffect(() => {
    if (!canWrite) return;
    let timer;
    function updateClock() {
      window.clearTimeout(timer);
      const current = new Date();
      setTime(current.getTime());
      timer = window.setTimeout(updateClock, millisecondsUntilPublishingClockChange(current));
    }
    updateClock();
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, [canWrite]);

  async function fetchSuggestions(event) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const response = await fetch('/api/results/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setFetched({ ...data, date });
      if (date !== viewDate) router.push(`/manage-results?date=${encodeURIComponent(date)}`, { scroll: false });
    } catch {
      setError('Official results could not be loaded. Try again or enter them manually.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SuggestionsContext.Provider value={canWrite && fetched && fetched.date === viewDate ? fetched.suggestions : []}>
      {canWrite && (
        <section className={styles.officialPanel} aria-label="Official results">
          <form className={styles.officialActions} onSubmit={fetchSuggestions}>
            <label className={styles.field}>
              <span>Date to fetch</span>
              <input type="date" value={date} max={today} required disabled={loading}
                onChange={(event) => setChosenDate(event.target.value || null)} />
            </label>
            <button className={styles.secondary} type="submit" disabled={loading}>
              {loading ? 'Fetching official results…' : 'Fetch official results'}
            </button>
            {chosenDate && (
              <button className={styles.textLink} type="button" disabled={loading} onClick={() => setChosenDate(null)}>
                Use default date
              </button>
            )}
          </form>
          <p className={styles.officialDate}>For <time dateTime={date}>{formatDrawDate(date)}</time></p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {fetched && (
            <div className={styles.officialStatus} aria-live="polite">
              {fetched.date !== date && <p>Last fetched for <time dateTime={fetched.date}>{formatDrawDate(fetched.date)}</time></p>}
              <ul>
                {Object.entries(fetched.boards).map(([board, { count, needsReview, error }]) => (
                  <li key={board}>
                    <strong>{board}</strong>{' '}
                    {error ?? (count ? `${count} official ${count === 1 ? 'draw' : 'draws'} found.` : 'No matching draws found for this date.')}
                    {needsReview?.length > 0 && <> Check the official site for {needsReview.join(', ')}.</>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      {children}
    </SuggestionsContext.Provider>
  );
}
