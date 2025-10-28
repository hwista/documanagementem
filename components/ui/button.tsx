import React from "react";

export function Button({
  children,
  variant = "default",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string }) {
  const base = "rounded-lg px-3 py-1.5 text-sm font-medium transition hover:opacity-80";
  const styles: Record<string, string> = {
    default: `${base} bg-blue-600 text-white`,
    outline: `${base} border border-gray-300`,
    secondary: `${base} bg-gray-200`,
    destructive: `${base} bg-red-500 text-white`,
    ghost: `${base} bg-transparent hover:bg-gray-100`,
  };
  return (
    <button className={`${styles[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}
