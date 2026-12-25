import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Dashboard } from "@/dashboard/Dashboard";

export const metadata: Metadata = {
  title: "Your films",
  robots: { index: false },
};

/** The dashboard lives in the layout, so moving between films never reloads it. */
export default function FilmsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Dashboard />
      {children}
    </>
  );
}
