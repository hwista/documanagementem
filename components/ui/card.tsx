import React from "react";

export function Card({ children, className = "" }: React.PropsWithChildren<{ className?: string }>) {
  return <div className={`border rounded-xl shadow-sm ${className}`}>{children}</div>;
}
