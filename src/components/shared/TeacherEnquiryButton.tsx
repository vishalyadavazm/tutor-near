"use client";

import type { ButtonHTMLAttributes } from "react";
import clsx from "clsx";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  isAvailable: boolean;
}

export default function TeacherEnquiryButton({ isAvailable, disabled, onClick, className, children, ...props }: Props) {
  return (
    <button
      {...props}
      disabled={disabled || !isAvailable}
      onClick={(event) => {
        if (isAvailable && !disabled) onClick?.(event);
      }}
      className={clsx(className, "disabled:cursor-not-allowed disabled:opacity-50")}
    >
      {isAvailable ? children : "Currently unavailable"}
    </button>
  );
}
