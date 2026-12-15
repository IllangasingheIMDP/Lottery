'use client';

import { useState } from 'react';
import styles from '@/components/draw-results.module.css';

export default function SinhalaDateInput({ id, initialDate }) {
  const [date, setDate] = useState(initialDate ?? '');
  return (
    <div className={styles.dateInput}>
      <input id={id} name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      {!date && <span className={styles.datePlaceholder} aria-hidden="true">දිනය තෝරන්න</span>}
    </div>
  );
}
