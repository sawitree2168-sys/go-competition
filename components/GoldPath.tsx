import css from "./GoldPath.module.css";

/** `|` in the text marks where a long line may break, so a Thai word is never cut. */
export type PathStep = { when: string; text: string; note?: string };

/** A person's or Thai Go's milestones: black and white stones joined by a gold line, the latest one in gold. */
export default function GoldPath({ id, title, steps, end }: { id: string; title: string; steps: PathStep[]; end?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={css.frame}>
      <div className={css.board}>
        <div aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} className={css.corner} />)}</div>
        <h2 id={`${id}-title`} className={css.title}>{title}</h2>
        <ol className={css.steps}>
          {steps.map((s, i) => (
            <li key={`${s.when}${s.text}`} className={css.step}>
              <span aria-hidden="true" className={css.stone}>{i === steps.length - 1 ? "★" : ""}</span>
              <div className={css.plaque}><b className={/^\d/.test(s.when) ? undefined : css.word}>{s.when}</b><span>{s.text.split("|").map((t) => <span key={t} className={css.phrase}>{t}</span>)}{s.note && <small>{s.note}</small>}</span></div>
            </li>
          ))}
        </ol>
        {end && <p className={css.end}>{end}</p>}
      </div>
    </section>
  );
}
