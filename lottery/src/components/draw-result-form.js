'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCanWrite } from '@/components/session-provider';
import { useOfficialSuggestions } from '@/components/official-results-panel';
import { MAX_PROMOTIONS, validateDrawResult } from '@/lib/draw-results.mjs';
import { ZODIAC_SIGNS, getZodiacSign } from '@/lib/zodiac-signs.mjs';
import ZodiacIcon from '@/components/zodiac-icon';
import styles from '@/components/draw-results.module.css';

function LetterField({ label, value, onChange, required }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input value={value ?? ''} onChange={(event) => onChange(event.target.value.toUpperCase())}
        autoComplete="off" required={required} maxLength={1} pattern="[A-Za-z]" />
    </label>
  );
}

function NumberFields({ label, fields, values = [], onChange }) {
  return (
    <fieldset className={styles.numberFields}>
      <legend>{label}</legend>
      {fields.map(({ name, min, max }, index) => (
        <label className={styles.field} key={name}>
          <span>{name}</span>
          <input inputMode="numeric" maxLength={max} pattern={`[0-9]{${min},${max}}`} required
            value={values[index] ?? ''} onChange={(event) => {
              const next = [...values];
              next[index] = event.target.value;
              onChange(next);
            }} />
        </label>
      ))}
    </fieldset>
  );
}

function PromotionalFields({ draws, onChange, hintId }) {
  function update(index, field, value) {
    onChange(draws.map((draw, position) => position === index ? { ...draw, [field]: value } : draw));
  }

  return (
    <fieldset className={styles.extraFields}>
      <legend>Promotional results (optional)</legend>
      {draws.length > 0 && (
        <div className={styles.promotionRows}>
          <p id={hintId} className={styles.promotionHint}>Separate values with spaces or commas.</p>
          {draws.map((draw, index) => (
            <div className={styles.promotion} key={index}>
              <label className={styles.field}>
                <span>Result {index + 1} name</span>
                <input value={draw.name} onChange={(event) => update(index, 'name', event.target.value)}
                  maxLength={80} placeholder={`Promotional No. ${index + 1}`} />
              </label>
              <label className={styles.field}>
                <span>Result {index + 1} values</span>
                <input value={draw.values} onChange={(event) => update(index, 'values', event.target.value)}
                  maxLength={320} aria-describedby={hintId} required />
              </label>
              <button type="button" className={styles.secondary} aria-label={`Remove promotional result ${index + 1}`}
                onClick={() => onChange(draws.filter((_, position) => position !== index))}>Remove</button>
            </div>
          ))}
        </div>
      )}
      <button type="button" className={styles.secondary} disabled={draws.length >= MAX_PROMOTIONS}
        onClick={() => onChange([...draws, { name: '', values: '' }])}>Add promotional result</button>
    </fieldset>
  );
}

function SecondChanceFields({ draw, onChange }) {
  function update(field, value) {
    onChange({ ...draw, [field]: value });
  }

  return (
    <fieldset className={styles.extraFields}>
      <legend>Special 2nd Chance (optional)</legend>
      <LetterField label="Second-chance letter" value={draw.letter} onChange={(value) => update('letter', value)} />
      <label className={styles.field}>
        <span>Second-chance numbers</span>
        <input value={draw.values ?? ''} maxLength={320} onChange={(event) => update('values', event.target.value)} />
        <small>Separate values with spaces or commas.</small>
      </label>
      <label className={styles.field}>
        <span>Second-chance details</span>
        <textarea value={draw.note ?? ''} rows={2} maxLength={500} onChange={(event) => update('note', event.target.value)} />
      </label>
      <label className={styles.field}>
        <span>Result image URL</span>
        <input type="url" value={draw.image_url ?? ''} maxLength={2048}
          onChange={(event) => update('image_url', event.target.value)} />
      </label>
    </fieldset>
  );
}

function splitNumbers(value = '') {
  return value.split(/[\s,]+/).filter(Boolean);
}

export default function DrawResultForm({ lottery, date, publishedDraws }) {
  const canWrite = useCanWrite();
  const router = useRouter();
  const formDisclosure = useRef(null);
  const [draft, setDraft] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState(null);
  const [reviewSource, setReviewSource] = useState(null);
  const zodiac = getZodiacSign(draft.zodiac_sign);
  const suggestions = useOfficialSuggestions().filter((suggestion) =>
    suggestion.lottery_key === lottery.key && suggestion.draw_date === date && !publishedDraws.includes(suggestion.draw_number));

  function update(field, value) {
    setDraft((previous) => ({ ...previous, [field]: value }));
  }

  function reviewSuggestion({ draw_number, details, sourceUrl }) {
    if (Object.keys(draft).length && !window.confirm('Replace the values in this draft with the official result?')) return;
    setDraft({
      ...details,
      draw_number: String(draw_number),
      promotional_draws: details.promotional_draws?.map(({ name, numbers }) => ({ name, values: numbers.join(' ') })),
      special_draw: details.special_draw && { ...details.special_draw, values: details.special_draw.numbers.join(' ') },
    });
    setReviewSource(sourceUrl);
    setStatus(null);
    formDisclosure.current.open = true;
    formDisclosure.current.querySelector('input')?.focus();
  }

  async function publish(event) {
    event.preventDefault();
    if (submitting) return;
    setStatus(null);

    const special = draft.special_draw;
    const input = {
      ...draft,
      lottery_key: lottery.key,
      draw_date: date,
      promotional_draws: draft.promotional_draws?.map(({ name, values }) => ({ name, numbers: splitNumbers(values) })),
      special_draw: special && {
        letter: special.letter,
        numbers: splitNumbers(special.values),
        note: special.note,
        image_url: special.image_url,
      },
    };
    const { error } = validateDrawResult(input);
    if (error) {
      setStatus({ error });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await response.json();
      if (!response.ok) {
        setStatus({ error: data.error || 'Results could not be published. Try again.' });
        return;
      }
      setStatus({ drawNumber: data.draw_number });
      setDraft({});
      setReviewSource(null);
      router.refresh();
    } catch {
      setStatus({ error: 'Results could not be published. Try again.' });
    } finally {
      setSubmitting(false);
    }
  }

  if (!canWrite) return null;

  return (
    <>
      {suggestions.length > 0 && (
        <ul className={styles.officialSuggestions} aria-label={`Official suggestions for ${lottery.name}`}>
          {suggestions.map((suggestion) => {
            const sign = getZodiacSign(suggestion.details.zodiac_sign);
            return (
              <li key={suggestion.draw_number} className={styles.officialSuggestion}>
                {sign && <span className={styles.zodiacPreview}><ZodiacIcon sign={sign} />{sign.name}</span>}
                <button type="button" className={styles.secondary} onClick={() => reviewSuggestion(suggestion)} disabled={submitting}>
                  Review official draw #{suggestion.draw_number}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <details className={styles.entryDisclosure} ref={formDisclosure}>
        <summary>Add result<span className="sr-only"> for {lottery.name}</span></summary>
        <form className={styles.entryForm} onSubmit={publish}>
          <fieldset className={styles.entryFields} disabled={submitting}>
            {reviewSource && (
              <p className={styles.reviewNote}>
                Check these values before publishing.{' '}
                <a className={styles.textLink} href={reviewSource} target="_blank" rel="noreferrer noopener">
                  {lottery.board === 'DLB' ? 'Open official results' : 'Open official result'}
                </a>
              </p>
            )}
            <label className={`${styles.field} ${styles.drawNumberField}`}>
              <span>Draw number</span>
              <input required inputMode="numeric" pattern="[0-9]{1,10}" maxLength={10}
                value={draft.draw_number ?? ''} onChange={(event) => update('draw_number', event.target.value)} />
            </label>
            <div className={styles.mainFields}>
              {lottery.numberGroups && (
                <NumberFields label="Number groups" fields={lottery.numberGroups.map((length) => ({
                  name: `${length} digits`, min: length, max: length,
                }))} values={draft.number_groups} onChange={(values) => update('number_groups', values)} />
              )}
              {lottery.letter && (
                <LetterField label="Winning letter" value={draft.letter} onChange={(value) => update('letter', value)} required />
              )}
              {lottery.zodiac && (
                <div className={`${styles.field} ${styles.zodiacField}`}>
                  <label htmlFor={`zodiac-${lottery.key}`}>Zodiac sign</label>
                  <div className={styles.zodiacSelect}>
                    <select id={`zodiac-${lottery.key}`} value={zodiac?.name ?? ''}
                      onChange={(event) => update('zodiac_sign', event.target.value)} required>
                      <option value="">Choose a sign</option>
                      {ZODIAC_SIGNS.map(({ name, sinhala }) => (
                        <option key={name} value={name}>{name} · {sinhala}</option>
                      ))}
                    </select>
                    {zodiac && <ZodiacIcon sign={zodiac} />}
                  </div>
                </div>
              )}
              {lottery.numbers && (
                <NumberFields label={lottery.digits ? 'Winning digits' : 'Winning numbers'}
                  fields={Array.from({ length: lottery.numbers }, (_, index) => ({
                    name: `${lottery.digits ? 'Digit' : 'Number'} ${index + 1}`, min: 1, max: lottery.digits ? 1 : 2,
                  }))}
                  values={draft.winning_numbers} onChange={(values) => update('winning_numbers', values)} />
              )}
              {lottery.superNumber && (
                <label className={styles.field}>
                  <span>Super Number</span>
                  <input required inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2}
                    value={draft.super_number ?? ''} onChange={(event) => update('super_number', event.target.value)} />
                </label>
              )}
              {lottery.specialLetter && (
                <LetterField label="Special letter (optional)" value={draft.special_letter} onChange={(value) => update('special_letter', value)} />
              )}
            </div>
            {lottery.promotions && (
              <PromotionalFields draws={draft.promotional_draws ?? []} hintId={`promotion-hint-${lottery.key}`}
                onChange={(draws) => update('promotional_draws', draws)} />
            )}
            {lottery.specialDraw && (
              <SecondChanceFields draw={draft.special_draw ?? {}} onChange={(draw) => update('special_draw', draw)} />
            )}
            <div className={styles.entryActions}>
              <button className={styles.primary} disabled={submitting} type="submit">
                {submitting ? 'Publishing…' : 'Publish result'}
              </button>
            </div>
          </fieldset>
          {status?.error && <p className={styles.error} role="alert">{status.error}</p>}
          {status?.drawNumber && (
            <p className={styles.success} role="status">
              {lottery.name} draw #{status.drawNumber} is published.
            </p>
          )}
        </form>
      </details>
    </>
  );
}
