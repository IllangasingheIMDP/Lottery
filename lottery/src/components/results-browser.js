import Link from 'next/link';
import Image from 'next/image';
import { BOARDS, LOTTERIES, formatDrawDate } from '@/lib/draw-results.mjs';
import { sinhalaLotteries, sinhalaResults } from '@/lib/public-results-si';
import { getZodiacSign } from '@/lib/zodiac-signs.mjs';
import DrawResultForm from '@/components/draw-result-form';
import SinhalaDateInput from '@/components/sinhala-date-input';
import ZodiacIcon from '@/components/zodiac-icon';
import styles from '@/components/draw-results.module.css';

const englishResults = {
  boards: BOARDS,
  date: 'Draw date',
  number: 'Draw number',
  search: 'Show results',
  clear: 'Clear filters',
  searchHint: 'Leave the date blank to search all dates by draw number.',
  invalidFilters: 'Enter a valid draw date or draw number.',
  unavailable: 'Results are temporarily unavailable. Try again in a moment.',
  noMatch: 'No published results match this search.',
  unpublished: 'No result published',
  draw: (value) => `Draw #${value}`,
  drawDateSeparator: ' on ',
  letter: 'Letter',
  zodiac: 'Zodiac',
  numberGroups: 'Number groups',
  winningNumbers: 'Winning numbers',
  winningDigits: 'Winning digits',
  superNumber: 'Super Number',
  specialLetter: 'Special letter',
  specialDraw: 'Special 2nd Chance',
  specialNumbers: 'Numbers',
  expandImage: 'View second-chance result image',
  newTab: '(opens in a new tab)',
  promotion: (name) => name,
};

function ResultValues({ label, values, accent = false, icon }) {
  if (!values?.length) return null;
  return (
    <div className={styles.resultValues}>
      <dt>{label}</dt>
      <dd className={accent ? styles.accentValues : undefined}>
        {values.map((value, index) => (
          <span key={index}>{icon}{value}</span>
        ))}
      </dd>
    </div>
  );
}

function DrawResult({ result, lottery, showDate, locale, copy }) {
  const { draw_number, draw_date, details } = result;
  const special = details.special_draw;
  const zodiac = getZodiacSign(details.zodiac_sign);
  const zodiacName = (locale ? zodiac?.sinhala : zodiac?.name) ?? details.zodiac_sign;

  return (
    <div className={styles.drawDetails}>
      <p className={styles.drawNumber}>
        {copy.draw(draw_number)}
        {showDate && <> · <time dateTime={draw_date}>{formatDrawDate(draw_date, locale)}</time></>}
      </p>
      <dl className={styles.resultParts}>
        <ResultValues label={copy.numberGroups} values={details.number_groups} />
        <ResultValues label={copy.letter} values={details.letter && [details.letter]} accent />
        <ResultValues label={copy.zodiac} values={zodiacName && [zodiacName]}
          icon={zodiac && <ZodiacIcon sign={zodiac} />} accent />
        <ResultValues label={lottery.digits ? copy.winningDigits : copy.winningNumbers} values={details.winning_numbers} />
        <ResultValues label={copy.superNumber} values={details.super_number && [details.super_number]} accent />
        <ResultValues label={copy.specialLetter} values={details.special_letter && [details.special_letter]} accent />
      </dl>
      {details.note && <p className={styles.resultNote}>{details.note}</p>}
      {Boolean(details.promotional_draws?.length) && (
        <dl className={`${styles.resultParts} ${styles.extraResult}`}>
          {details.promotional_draws.map((draw, index) => (
            <ResultValues key={index} label={copy.promotion(draw.name)} values={draw.numbers} />
          ))}
        </dl>
      )}
      {special && (
        <div className={styles.extraResult}>
          <h5>{copy.specialDraw}</h5>
          <dl className={styles.resultParts}>
            <ResultValues label={copy.letter} values={special.letter && [special.letter]} accent />
            <ResultValues label={copy.specialNumbers} values={special.numbers} />
          </dl>
          {special.note && <p className={styles.resultNote}>{special.note}</p>}
          {special.image_url && (
            <>
              {locale && (
                <Image className={styles.specialImage} src={special.image_url} alt={copy.specialImage}
                  width={640} height={360} unoptimized />
              )}
              <a className={styles.textLink} href={special.image_url} target="_blank" rel="noreferrer noopener">
                {copy.expandImage} <span className="sr-only">{copy.newTab}</span>
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function ResultsBrowser({ view, publishing = false }) {
  const { date, filterDate, drawNumber, results, error } = view;
  const path = publishing ? '/manage-results' : '/results';
  const locale = publishing ? undefined : 'si-LK';
  const copy = publishing ? englishResults : sinhalaResults;
  return (
    <>
      <form action={path} className={styles.filters} key={`${filterDate ?? ''}:${drawNumber ?? ''}`}>
        <div className={styles.field}>
          <label htmlFor="results-date">{copy.date}</label>
          {publishing
            ? <input id="results-date" name="date" type="date" defaultValue={filterDate ?? ''} />
            : <SinhalaDateInput id="results-date" initialDate={filterDate} />}
        </div>
        {publishing && (
          <label className={styles.field}>
            <span>{copy.number}</span>
            <input name="draw" inputMode="numeric" pattern="[0-9]{1,10}" maxLength={10}
              defaultValue={drawNumber ?? ''} aria-describedby="draw-search-hint" />
          </label>
        )}
        <button className={styles.primary} type="submit">{copy.search}</button>
        {(filterDate || drawNumber || error) && <Link className={styles.textLink} href={path}>{copy.clear}</Link>}
        {publishing && <p id="draw-search-hint" className={styles.filterHint}>{copy.searchHint}</p>}
      </form>

      {error ? (
        <p className={styles.message}>{copy[error]}</p>
      ) : (
        <>
          <div className={styles.dateBar}>
            <h2>
              {drawNumber && <>{copy.draw(drawNumber)}{date && copy.drawDateSeparator}</>}
              {date && <time dateTime={date}>{formatDrawDate(date, locale)}</time>}
            </h2>
          </div>
          {drawNumber && !results.length ? (
            <p className={styles.message}>{copy.noMatch}</p>
          ) : (
            <div className={styles.boards} key={date}>
              {Object.entries(copy.boards).map(([board, name]) => {
                const lotteries = LOTTERIES.filter((lottery) => lottery.board === board)
                  .sort((first, second) => first.name.localeCompare(second.name));
                const boardResults = results.filter((result) => result.board === board);
                if (drawNumber && !boardResults.length) return null;
                return (
                  <section key={board} className={styles.board} data-board={board} aria-label={name}>
                    <h3 className={styles.boardHeading}>{publishing && <span>{board}</span>}{name}</h3>
                    <ul className={styles.drawList}>
                      {lotteries.map((lottery) => {
                        const draws = boardResults.filter((result) => result.lottery_key === lottery.key);
                        if (drawNumber && !draws.length) return null;
                        const localized = !publishing && sinhalaLotteries[lottery.key];
                        return (
                          <li key={lottery.key} className={styles.result}>
                            {localized ? (
                              <div className={styles.lotteryHeading}>
                                <Image src={`/results-assets/${lottery.key}.${localized[1]}`} alt=""
                                  width={64} height={52} className={styles.lotteryLogo} unoptimized />
                                <h4>{localized[0]}</h4>
                              </div>
                            ) : <h4>{lottery.name}</h4>}
                            {draws.length ? draws.map((result) => (
                              <DrawResult key={result.draw_number} result={result} lottery={lottery} showDate={!date}
                                locale={locale} copy={copy} />
                            )) : <p className={styles.drawNumber}>{copy.unpublished}</p>}
                            {publishing && !drawNumber && (
                              <DrawResultForm lottery={lottery} date={date} publishedDraws={draws.map((draw) => draw.draw_number)} />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
