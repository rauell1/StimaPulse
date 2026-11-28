import Link from "next/link";
import type { SiteListItem } from "@/features/workspace/queries";
import type { nextStepFor } from "@/features/workspace/next-step";
import { journeyPosition } from "@/features/workspace/journey";
import { JourneyMini } from "./journey-mini";
import { enabledSystemIds, hasEnergySystems, systemById, WATER_PUMPING_AVAILABLE } from "@/features/workspace/systems";
import { SiteSystemsForm } from "./site-systems-form";
import { SiteDeleteButton } from "./site-delete-button";
import { ProjectCustomerForm } from "@/features/customers/components/project-customer-form";
import styles from "./project-card.module.css";

type NextStepScenario = Parameters<typeof nextStepFor>[0];

/**
 * One project as a quiet row: its name and one line of details, where it
 * stands, and the single next step. Everything else (systems, customer,
 * delete) waits behind "Project settings", which opens full width below.
 */
export function ProjectCard({
  site,
  latest,
  marketLabel,
  canEdit,
  canDelete,
  customers,
  showCustomer = true,
}: {
  site: SiteListItem;
  latest: NextStepScenario | undefined;
  marketLabel: string;
  canEdit: boolean;
  canDelete: boolean;
  customers: readonly { id: string; name: string }[];
  showCustomer?: boolean;
}) {
  // The same five stages and next action as Home and the project pages.
  const position = latest ? journeyPosition(latest) : null;
  const stageTone = position
    ? latest?.hasInFlightRun
      ? "calculating"
      : position.current
    : "new";
  const systems = enabledSystemIds(site).map((id) => systemById(id).shortLabel).join(", ");
  const options = site.scenarioCount === 0
    ? "Not assessed"
    : `${site.scenarioCount} saved ${site.scenarioCount === 1 ? "option" : "options"}`;
  return (
    <li className={styles.row} data-stage={stageTone}>
      <div className={styles.main}>
        <h3 className={styles.name}>
          {latest ? <Link href={`/workspace/projects/${latest.id}`}>{site.name}</Link> : site.name}
        </h3>
        <p className={styles.meta}>
          {showCustomer && site.customerId && site.customerName ? (
            <>
              <Link href={`/workspace/customers/${site.customerId}`}>{site.customerName}</Link>
              {" · "}
            </>
          ) : null}
          {marketLabel}
          {systems ? ` · ${systems}` : ""}
          {` · ${options}`}
        </p>
      </div>

      {position && latest && (
        <div className={styles.progress}>
          <JourneyMini states={position.states} />
          <span className={styles.status} data-stage={stageTone} role="status">{position.status}</span>
        </div>
      )}

      <div className={styles.actions}>
        {position && latest ? (
          position.next && <Link className="primary-button" href={position.next.href}>{position.next.label}</Link>
        ) : hasEnergySystems(site) ? (
          <Link className="primary-button" href={`/workspace/studio?site=${site.id}`}>Design this site</Link>
        ) : site.waterPumpingEnabled && !WATER_PUMPING_AVAILABLE ? (
          <span className="ws-muted">Water planning is paused for now. Add solar in Project settings to assess this site.</span>
        ) : null}
        {site.waterPumpingEnabled && WATER_PUMPING_AVAILABLE && <Link className="text-link" href={`/workspace/water?site=${site.id}`}>Open water plan</Link>}
      </div>

      {canEdit && (
        <details className={styles.settings}>
          <summary>Project settings</summary>
          <div className={styles.settingsBody}>
            <ProjectCustomerForm siteId={site.id} customerId={site.customerId} customers={customers} />
            <SiteSystemsForm site={site} />
            {canDelete && <SiteDeleteButton siteId={site.id} />}
          </div>
        </details>
      )}
    </li>
  );
}
