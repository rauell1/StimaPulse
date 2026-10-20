import Link from "next/link";
import type { SiteListItem } from "@/features/workspace/queries";
import { nextStepFor, presentNextStep } from "@/features/workspace/next-step";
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
  const next = latest ? presentNextStep(nextStepFor(latest)) : null;
  return (
    <li className="project-card">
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
        <div className="site-system-badges">
          {enabledSystemIds(site).map((id) => (
            <span className="ws-badge" key={id}>{systemById(id).shortLabel}</span>
          ))}
        </div>
      </div>
      <div className="project-card-actions">
        {next ? (
          <>
            {next.primary ? (
              <Link className="primary-button" href={next.primary.href}>{next.primary.label}</Link>
            ) : (
              <span className="ws-badge" role="status">{next.status}</span>
            )}
            {next.secondary && (
              <Link className="text-link" href={next.secondary.href}>{next.secondary.label}</Link>
            )}
          </>
        ) : hasEnergySystems(site) ? (
          <Link className="primary-button" href={`/workspace/plan?site=${site.id}`}>Start assessment</Link>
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
