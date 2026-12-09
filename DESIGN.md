# TeamFlow design system

## Product

TeamFlow is a permission-based project workspace for administrators, project managers, and developers. It supports projects, tasks, team chat, calendar, workload, and a read-only AI assistant. The visual system keeps those workflows and role-based access intact.

## Visual direction

The interface is an operations workbench: navigation and page structure stay predictable while project and task information remains easy to scan. A dark blue-gray navigation rail anchors a cool neutral canvas, white data surfaces, and cobalt primary actions. System sans-serif typography, compact headings, tabular metrics, crisp borders, and restrained corners replace gradient-heavy decoration and oversized cards. Icons use familiar Lucide symbols tied to the feature they represent, including BrainCircuit for the AI assistant.

## Components and states

- Buttons, fields, status pills, empty states, error banners, and modals share consistent sizing, focus, and color treatment.
- Status colors communicate workflow state; they do not replace text labels.
- The workspace supports light and dark themes. Navigation remains dark in both, with theme-aware content surfaces and text.
- At narrow widths, the navigation collapses behind a menu while page actions and content remain available.
- Existing permissions and route workflows are preserved.

## Implementation

Design tokens and Tailwind utilities live in `frontend/src/index.css` and `frontend/tailwind.config.js`. Shared controls are in `frontend/src/components/ui.tsx`; the authenticated shell is in `frontend/src/layouts/AppLayout.tsx`. Route-level layouts retain their existing data and interaction behavior while using the shared visual language.

## Review status

The production build completed successfully with TypeScript and Vite. The generated stylesheet includes the configured navy rail and cobalt action colors. The bundle reports one JavaScript chunk slightly above Vite's 500 kB advisory threshold. No test suite was run.
