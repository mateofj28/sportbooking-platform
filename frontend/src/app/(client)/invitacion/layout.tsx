import type { Metadata } from "next";
import type { ReactNode } from "react";

// El token viaja en la URL: no se filtra por Referer ni se indexa.
export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function InvitacionLayout({ children }: { children: ReactNode }) {
  return children;
}
