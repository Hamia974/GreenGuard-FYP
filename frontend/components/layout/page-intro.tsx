import s from "./page-intro.module.css";

/**
 * A page's name and one line about it, at the top of its content (the app
 * header carries no title), so it lines up with the page's own cards.
 */
export function PageIntro({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className={s.intro} data-page-intro="">
      <h1 className={s.title}>{title}</h1>
      {subtitle && <p className={s.subtitle}>{subtitle}</p>}
    </header>
  );
}
