/*
From Uiverse.io by Nawsome - https://uiverse.io/Nawsome/light-husky-91
MIT License, Copyright (c) Nawsome
*/
import styles from "./run-loader.module.css";

export function RunLoader({ label }: { label: string }) {
  return (
    <div className={styles.loader} role="status" aria-label={label}>
      <div className={styles.wrapper} aria-hidden="true">
        <div className={styles.circle} />
        <div className={styles.line1} />
        <div className={styles.line2} />
        <div className={styles.line3} />
        <div className={styles.line4} />
      </div>
    </div>
  );
}
