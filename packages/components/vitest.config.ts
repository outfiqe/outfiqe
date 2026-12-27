import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const COVERAGE_THRESHOLD = 80;

export default defineConfig({
  plugins: [react()],
  test: {
    coverage: {
      provider: "v8",
      include: [
        "src/brand-dashboard/*.{ts,tsx}",
        "src/record-list/*.{ts,tsx}",
        "src/header/HeaderBar.tsx",
        "src/header/useHeaderHeightVar.ts",
        "src/notifications/NotificationBell.tsx",
        "src/kanban/KanbanBoard.tsx",
        "src/sidebar/Sidebar.tsx",
        "src/sidebar/useExpandedGroups.ts",
        "src/sidebar/SidebarNavItemView.tsx",
        "src/sidebar/LockIcon.tsx",
        "src/size-chart/*.{ts,tsx}",
        "src/pickup-slip/*.{ts,tsx}",
        "src/qr-code/*.{ts,tsx}",
        "src/qr-scanner/*.{ts,tsx}",
        "src/photo-upload/*.{ts,tsx}",
      ],
      exclude: ["src/**/*.test.{ts,tsx}", "src/testing/**"],
      thresholds: {
        lines: COVERAGE_THRESHOLD,
        functions: COVERAGE_THRESHOLD,
        branches: COVERAGE_THRESHOLD,
        statements: COVERAGE_THRESHOLD,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          setupFiles: ["./src/testing/setup.tsx"],
        },
      },
    ],
  },
});
