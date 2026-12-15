import Image from 'next/image';
import styles from '@/components/draw-results.module.css';

export default function ZodiacIcon({ sign }) {
  return (
    <Image src={`/results-assets/zodiac/${encodeURIComponent(sign.sinhala)}.webp`} alt=""
      width={32} height={32} className={styles.zodiacIcon} unoptimized />
  );
}
