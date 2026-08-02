## UI conventions

- **Web-first** (founder reversal, 2026-07-01): desktop is the primary layout
  target; mobile must still work (responsive, stacked). The old "mobile-first"
  language in docs predates this.
- **Use shadcn/ui — do not hand-roll components or component CSS.** Primitives
  live in `src/components/ui/` (button, card, badge, input, skeleton, alert,
  collapsible). Need another one? `npx shadcn@latest add <component>`. Style
  with Tailwind utility classes; `src/ui/styles.css` holds only the theme
  tokens and base styles, never per-component classes.
- Icons come from `lucide-react`, not emoji or inline SVG.
