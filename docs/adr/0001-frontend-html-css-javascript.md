# ADR 0001: Frontend architecture with HTML, CSS, and JavaScript

- Status: Accepted
- Date: 2026-12-18

## Context

The Lesson Notify frontend is delivered as browser-facing pages and assets in
`lesson-notify-backend/public/`. It currently consists of multiple HTML pages,
page-specific inline styles and scripts, a shared stylesheet, and a small set
of standalone JavaScript files. The browser code uses standard DOM APIs,
browser storage, and `fetch` where needed.

This decision covers only the frontend HTML, CSS, and JavaScript. It does not
define or evaluate server-side code, APIs, data storage, or backend deployment.
The current frontend is already organized as independently addressable pages;
introducing a framework or build pipeline would change that structure and add
tooling that the frontend does not currently require.

## Decision

Continue using browser-native HTML, CSS, and JavaScript for the frontend:

- HTML defines page structure and accessible, semantic controls.
- CSS provides layout, responsive behavior, and visual styling. Keep shared
  styling in shared CSS assets where appropriate and page-specific styling
  with the page that needs it.
- JavaScript handles page interactions and browser capabilities. Keep
  page-specific behavior with its page and use standalone scripts for behavior
  shared across pages.
- Keep pages independently addressable and do not introduce a frontend
  framework, component runtime, or bundler as part of this decision.

This records the frontend direction; it does not require a refactor of existing
pages or inline code.

## Alternatives considered

1. **Adopt a component-based frontend framework and bundler.** This could
   provide reusable components and a more structured application, but adds a
   runtime and build process and would require migrating the existing pages.
2. **Adopt a CSS framework.** This could standardize common UI patterns, but
   would add a dependency and does not address the current page-specific
   JavaScript and styling organization.
3. **Continue with browser-native technologies.** This fits the existing
   multi-page frontend and requires no new frontend toolchain.

## Consequences

### Positive

- Pages remain simple to serve and use browser-native capabilities.
- No framework or frontend build dependency is introduced.
- Individual pages can be changed without requiring a full application
  migration.

### Negative

- Similar markup, styles, and behavior can be duplicated across pages.
- Inline styles and scripts are harder to share, test, and maintain than
  separated, consistently organized assets.
- As the frontend grows, shared conventions and careful reuse will be needed
  to keep page behavior consistent.

## Scope

This ADR applies only to `.html`, `.css`, and browser-side `.js` files in
`lesson-notify-backend/public/`. Backend source, tests, and server-side
configuration are explicitly out of scope.
