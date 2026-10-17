import Link from "next/link";
import styles from "@/features/marketing/public.module.css";

/**
 * The closing call to action on public pages. The free calculator is the main
 * next step for a business; talking to us is the alternative. Pages that
 * already contain the calculator pass `onCalculator` so the button does not
 * point back at the same page.
 */
export function NextStep({
  title = "Start with your electricity bill.",
  text = "The free calculator shows the solar size, backup, savings and payback for your business in about a minute. No account needed.",
  onCalculator = false,
}: { title?: string; text?: string; onCalculator?: boolean }) {
  return <section className={`${styles.callout} shell`}>
    <div><h2>{title}</h2><p>{text}</p></div>
    <div className={styles.calloutActions}>
      {onCalculator
        ? <Link className="primary-button" href="/how-it-works">Plan it properly <span aria-hidden="true">→</span></Link>
        : <Link className="primary-button" href="/tools/solar-calculator">Try the free calculator <span aria-hidden="true">→</span></Link>}
      <Link className={styles.calloutLink} href="/contact">Talk to us</Link>
    </div>
  </section>;
}
