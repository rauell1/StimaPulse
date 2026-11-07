import Link from "next/link";
import type { SiteListItem } from "@/features/workspace/queries";
import type { nextStepFor } from "@/features/workspace/next-step";
import { journeyPosition } from "@/features/workspace/journey";
import { JourneyMini } from "./journey-mini";
import { enabledSystemIds, hasEnergySystems, systemById, WATER_PUMPING_AVAILABLE } from "@/features/workspace/systems";
import { SiteSystemsForm } from "./site-systems-form";
import { SiteDeleteButton } from "./site-delete-button";
import { ProjectCustomerForm } from "@/features/customers/components/project-customer-form";

type NextStepScenario = Parameters<typeof nextStepFor>[0];

/**
 * One project: its name, who it is for, where it stands and the single next
 * step. Everything else (systems, customer, delete) waits behind "Project
 * settings" so the card stays quiet.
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
  return (
    <li className="project-card" data-stage={stageTone}>
      <div className="project-card-main">
        <div className="project-card-heading">
          <div>
            <h3>{site.name}</h3>
            <p className="ws-muted">
              {showCustomer && site.customerId && site.customerName ? (
                <>
                  <Link className="text-link" href={`/workspace/customers/${site.customerId}`}>{site.customerName}</Link>
                  {" · "}
                </>
              ) : null}
              {marketLabel}
            </p>
          </div>
          <span className="project-count">
            {site.scenarioCount === 0
              ? "Not assessed"
              : `${site.scenarioCount} saved ${site.scenarioCount === 1 ? "option" : "options"}`}
          </span>
        </div>
        {position && <JourneyMini states={position.states} />}
        <div className="site-system-badges">
          {enabledSystemIds(site).map((id) => (
            <span className="ws-badge" key={id}>{systemById(id).shortLabel}</span>
          ))}
        </div>
      </div>
      <div className="project-card-actions">
        {position && latest ? (
          <>
            <span className="ws-muted project-card-status" data-stage={stageTone} role="status">{position.status}</span>
            {position.next && <Link className="primary-button" href={position.next.href}>{position.next.label}</Link>}
            <Link className="text-link" href={`/workspace/projects/${latest.id}`}>Open project</Link>
          </>
        ) : hasEnergySystems(site) ? (
          <Link className="primary-button" href={`/workspace/studio?site=${site.id}`}>Design this site</Link>
        ) : site.waterPumpingEnabled && !WATER_PUMPING_AVAILABLE ? (
          <span className="ws-muted">Water planning is paused for now. Add solar in Project settings to assess this site.</span>
        ) : null}
        {site.waterPumpingEnabled && WATER_PUMPING_AVAILABLE && <Link className="text-link" href={`/workspace/water?site=${site.id}`}>Open water plan</Link>}
        {canEdit && (
          <details className="project-settings">
            <summary>Project settings</summary>
            <div className="project-settings-body">
              <ProjectCustomerForm siteId={site.id} customerId={site.customerId} customers={customers} />
              <SiteSystemsForm site={site} />
              {canDelete && <SiteDeleteButton siteId={site.id} />}
            </div>
          </details>
        )}
      </div>
    </li>
  );
}
