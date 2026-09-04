# Navigation system

SafariCharge navigation is organized around user tasks rather than internal
features. Public visitors learn what the platform does; signed-in users move
through projects and delivery work without needing to know the underlying
route structure.

## Public navigation

The public header uses five plain-language destinations:

- **Solutions** explains who SafariCharge helps and includes the dedicated
  schools and campuses workflow.
- **What you receive** describes reviewable outputs.
- **How it works** explains the evidence and calculation process.
- **Trust and security** covers governance, privacy, and limitations.
- **About** explains the company and mission.

The current section uses `aria-current="page"` and a visible active treatment.
At narrow widths, the same destinations appear in a native disclosure menu so
they remain available without custom keyboard behavior.

## Workspace navigation

The desktop workspace uses a persistent sidebar with three groups:

- **Work:** Overview, Projects, New assessment, and Delivery.
- **Tools:** Energy simulator, Water and pumping, and SafariCharge AI.
- **Administration:** Equipment catalog, visible only to organization owners
  and administrators.

On smaller screens, the sidebar becomes a native disclosure menu that displays
the current destination. Selecting a link closes the menu. Organization and
account controls remain in the persistent top bar.

The catalog route and its write actions repeat the owner or administrator
authorization check on the server. Hiding the link is presentation, not the
security boundary.

## Project journey

Project pages use a breadcrumb and a five-stage journey:

1. Overview
2. Site inputs
3. Recommendation
4. Proposal
5. Delivery

The active stage uses `aria-current="step"`. Recommendation and proposal can
target sections on the project overview until dedicated records are available.
The journey scrolls horizontally when necessary rather than compressing labels
below a readable size.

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
