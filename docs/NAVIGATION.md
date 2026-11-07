# Navigation system

StimaPulse navigation is organized around user tasks rather than internal
features. Public visitors learn what the platform does; signed-in users move
through projects and delivery work without needing to know the underlying
route structure.

## Public navigation

The public header uses five plain-language destinations:

- **Solutions** explains who StimaPulse helps and includes the dedicated
  schools and campuses workflow.
- **What you receive** describes reviewable outputs.
- **How it works** explains the evidence and calculation process.
- **Trust and security** covers governance, privacy, and limitations.
- **About** explains the company and mission.

The current section uses `aria-current="page"` and a visible active treatment.
At narrow widths, the same destinations appear in a native disclosure menu so
they remain available without custom keyboard behavior.

## Workspace navigation

The workspace follows the Prosili studio layout: a full-height dark rail on
the left and one light working area. The rail holds, from top to bottom:

- **Brand and organization:** the StimaPulse mark ("Planning workspace") and
  the active organization (a switcher when the person belongs to several).
- **The main places:** Home, **New design** (the Design studio,
  `/workspace/studio`, see [DESIGN_STUDIO.md](DESIGN_STUDIO.md); highlighted
  as the one way to start), Projects, Customers, Equipment, and Ask
  StimaPulse AI (opens the assistant over Home; it is never shown as the
  current page).
- **Water and pumping**, when that feature is switched on.
- **One way to design.** Quick quote, a new Full assessment and Try an idea
  were merged into the Design studio. Their old addresses redirect there:
  `/workspace/quick-sizing` (carrying backup hours and the electricity price),
  `/workspace/plan` (a `?scenario=` still opens that project's Details stage)
  and `/workspace/simulate` (a `?scenario=` opens that project's design, where
  nothing is saved until the planner chooses). The full assessment lives on
  as the optional Details stage of a saved project.
- **No floating buttons.** StimaPulse AI opens from the side menu, the phone
  menu and the Studio's own menu.
- **The person's card** (name and plan): Account settings, Plan and usage,
  Support, Your team and Organization settings (owners and administrators),
  the Admin hub, Invitations and Plan & payments (platform operators), the
  public website and Sign out.

A slim top bar over the working area shows where you are
("StimaPulse / Projects") and the help guide.

**Design studio** is immersive: on `/workspace/studio` the workspace rail and
top bar step aside and the Studio's own rail shows its seven steps (ticked
once passed), with Projects and Exit studio at the bottom. Progress, the live
system summary and Back / Next sit in one bar fixed to the bottom.

**Equipment** is one place with a shared tab bar on three routes: "Your
equipment" (`/workspace/equipment`), "Catalog and prices"
(`/workspace/admin/catalog`, shown only to owners, administrators and catalog
operators) and "Microinverter calculator" (`/workspace/microinverters`). The
sidebar item is active on all three.

**Quotes and costs** (`/workspace/decisions`) has no sidebar item. It belongs
to one option and is reached from that option: journey step "5. Quotes and
costs", the proposal toolbar and "Request supplier quotes" on the option page.
Without a valid `?scenario=` the page asks which option to use. Like the
project page it opens with the journey and the option's name, then a
Prosili style sub-menu beside one task at a time: **Supplier quotes** and
**Project costs** first, then "More tools" (Compare system sizes, Equipment
monitoring, Vehicles and chargers, Prices and sources). Supplier requests and
cost checks for this option are listed first; the organization's others are
folded under "Other options". Its "Prices
and sources" task links to **Electricity prices we use**
(`/workspace/electricity-prices`), which lists the base prices suggested for
new assessments. The price tracker's operational status lives on the admin
health page.

**Compare** (`/workspace/projects/compare`) is linked from Projects ("compare
two options side by side"). Without `?a=` and `?b=` it asks for two options
instead of redirecting.

**Account:** `/account` sends organization members to `/workspace/account`.
People without an organization keep the standalone page so privacy and
deletion controls stay available before onboarding. Active sessions show a
readable device ("Chrome on Windows, last used 17 Oct 2026").

Below 900 px the rail is replaced by a native disclosure "Menu" in the top bar
that names the current destination and lists the same places, the other ways
to plan and the account links. Selecting a link closes the menu. In the
Studio, the steps become a horizontal strip with Projects and Exit studio
under it.

The catalog route and its write actions repeat the owner or administrator
authorization check on the server. Hiding the tab is presentation, not the
security boundary.

## Project journey

Project pages use a breadcrumb (`Projects / Site / Option / Stage`) and a
five-stage journey:

1. Project
2. Assessment
3. Results
4. Proposal
5. Quotes and costs

The active stage uses `aria-current="step"`. Proposal is shown as unavailable
until the option has a calculated recommendation, rather than linking back to
site inputs. "3. Results" opens the latest completed final (authoritative)
report for the option's current inputs; before one exists it opens the
project page's results section. A finished calculation opens its report.

Calculation history lists final calculations first. Browser previews are
labelled "Quick estimate" and sit behind "Show quick estimates", so they are
never the first report opened. The price form for a new run appears only
after "Calculate again".
The journey scrolls horizontally when necessary rather than compressing labels
below a readable size.

## Full assessment

The full assessment keeps its three steps (Your power needs, Your system,
Review and calculate) in a list on the left, like the Design studio. Inside a
step, its sections sit behind a row of tabs (`section-tabs.tsx`) and show one
at a time instead of a stack of drop-downs; nothing moves in the tree, so
inputs keep their state, and without JavaScript the sections still open as
plain disclosures. Progress and Back / Next stay in a bar at the bottom. A
design that came from the Design studio opens with a note saying so.

## One journey

Every project follows the same five stages, named the same way everywhere
(`src/features/workspace/journey.ts`, drawn by `journey-mini.tsx`):

1. **Design** in the Design studio (`/workspace/studio?scenario=<id>`).
2. **Details**, optional: the full assessment.
3. **Results**: the final calculation, on the project page.
4. **Proposal**.
5. **Quotes** from suppliers.

Home shows "Start a new project" (the five stages, "Start a new design" and
typical sites) and "Continue where you left off", one row per project with
its stage strip and its one next action. Project cards, the project journey
bar and the Studio's "What next?" use the same stages and wording.

## Project page

An option's page reads top to bottom, after the Prosili results screens:

1. The breadcrumb and five-stage journey.
2. The name, one plain status line, and Edit inputs and More.
3. **What to do next**, one panel with its single action: confirm the
   electricity price and calculate (shown in place, never folded away), the
   calculation's progress, or, once results are ready, Open proposal with
   Request supplier quotes and the full report.
4. **At a glance**: cost, yearly saving and payback, then the equipment.
   Before a final calculation, the newest quick estimate (for example the one
   saved from the Design studio) is shown and labelled "Estimate, not final".
5. Energy and savings details, cautions, and **Calculations and reports**
   (the history, quick estimates and Calculate again), each folded away.

## Terminology

Use the same words everywhere a user can see them:

- **Project:** a site (location, market, included systems).
- **Option:** a saved scenario for a project. A project can have several.
- **Calculation:** one run of the engine for an option. Its status is shown in
  plain language (Waiting to start, Calculating, Completed, Failed, Cancelled).
- **Assessment:** the guided flow that produces an option.

## Shortcuts between pages

- Creating a project with an energy system opens the Design studio for it
  (`/workspace/studio?site=<id>`); a water-only project opens Water and
  pumping.
- "Design this site" on a project card passes the same `site` parameter.
- The public calculator's "Design your site" opens the Studio with its daily
  use, backup hours, essential load and price filled in
  (`/workspace/studio?daily=&backup=&essential=&tariff=`).
- "Open water plan" filters Water and pumping to that project's boreholes.
- A customer's page leads with "Start a new design" for them
  (`/workspace/studio?customer=<id>`); the Studio shows "For <customer>" and
  saves the project under that customer.
- Projects leads with "Start a new design" (the Design studio saves the
  project with its first design). "New empty project" and
  `/workspace/projects?new=1` open the form for a project without a design.

## Accessibility requirements

- Navigation landmarks have unique accessible names.
- Current destinations are identified by text semantics as well as color.
- Interactive controls have visible focus indicators and a minimum 44px target.
- Mobile navigation relies on native `details` and `summary` behavior.
- The workspace and public-site skip links continue to target focusable content.

## Verification expectations

Changes to navigation should keep the public desktop and mobile route tests,
the authenticated workspace navigation test, lint, TypeScript, unit tests, and
the production build passing.
