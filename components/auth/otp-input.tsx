"use client";

import * as React from "react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

interface OTPInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: boolean;
}

export function OTPInput({ value, onChange, disabled, error }: OTPInputProps) {
  return (
    <InputOTP
      maxLength={6}
      value={value}
      onChange={onChange}
      disabled={disabled}
    >
      <InputOTPGroup>
        <InputOTPSlot index={0} aria-invalid={error} />
        <InputOTPSlot index={1} aria-invalid={error} />
        <InputOTPSlot index={2} aria-invalid={error} />
        <InputOTPSlot index={3} aria-invalid={error} />
        <InputOTPSlot index={4} aria-invalid={error} />
        <InputOTPSlot index={5} aria-invalid={error} />
      </InputOTPGroup>
    </InputOTP>
  );
}
