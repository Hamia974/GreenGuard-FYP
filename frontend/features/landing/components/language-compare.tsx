"use client";

import Image from "next/image";
import { useState } from "react";

import styles from "../landing.module.css";

interface LanguageCompareProps {
  label: string;
  englishAlt: string;
  urduAlt: string;
}

/** The home screen on a phone, in English and Urdu, split by a draggable handle. */
export function LanguageCompare({ label, englishAlt, urduAlt }: LanguageCompareProps) {
  const [split, setSplit] = useState(50);

  return (
    <div className={styles.phone} dir="ltr">
      <div className={styles.phoneScreen}>
        <Image src="/images/landing/phone-home-en.jpg" alt={englishAlt} width={780} height={1688} sizes="320px" />
        <Image
          className={styles.compareTop}
          style={{ clipPath: `inset(0 0 0 ${split}%)` }}
          src="/images/landing/phone-home-ur.jpg"
          alt={urduAlt}
          width={780}
          height={1688}
          sizes="320px"
        />
        <input
          type="range"
          min={0}
          max={100}
          value={split}
          aria-label={label}
          onChange={(e) => setSplit(Number(e.target.value))}
        />
        <span className={styles.compareHandle} style={{ left: `${split}%` }} aria-hidden="true">
          <span>
            EN <b lang="ur">اردو</b>
          </span>
        </span>
      </div>
    </div>
  );
}
