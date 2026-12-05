"use client";

import { useRef } from "react";

const codeLength = 6;

export default function OneTimeCodeInput({
  autoComplete = "one-time-code",
  autoFocus = false,
  disabled = false,
  id,
  label,
  masked = false,
  onChange,
  value,
}) {
  const inputRefs = useRef([]);

  function updateDigits(startIndex, input) {
    const digits = input.replace(/\D/g, "").slice(0, codeLength);
    if (!digits) return;

    const next = Array.from({ length: codeLength }, (_, index) => value[index] || "");
    const start = digits.length === codeLength ? 0 : startIndex;
    digits.split("").forEach((digit, offset) => {
      if (start + offset < codeLength) next[start + offset] = digit;
    });
    onChange(next.join(""));

    const focusIndex = Math.min(start + digits.length, codeLength - 1);
    inputRefs.current[focusIndex]?.focus();
  }

  function handleChange(index, input) {
    const next = Array.from({ length: codeLength }, (_, digitIndex) => value[digitIndex] || "");
    const digits = input.replace(/\D/g, "");
    if (!digits) {
      next[index] = "";
      onChange(next.join(""));
      return;
    }

    if (digits.length > 1) {
      updateDigits(index, digits);
      return;
    }

    next[index] = digits;
    onChange(next.join(""));
    if (index < codeLength - 1) inputRefs.current[index + 1]?.focus();
  }

  function handleKeyDown(index, event) {
    if (event.key === "Backspace" && !value[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < codeLength - 1) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event) {
    const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, codeLength);
    if (!digits) return;
    event.preventDefault();
    updateDigits(0, digits);
  }

  return (
    <div aria-label={label} className="totp-code-inputs" role="group">
      {Array.from({ length: codeLength }, (_, index) => (
        <input
          aria-label={`${label} digit ${index + 1}`}
          autoComplete={index === 0 ? autoComplete : "off"}
          autoFocus={autoFocus && index === 0}
          disabled={disabled}
          id={`${id}-${index + 1}`}
          inputMode="numeric"
          key={index}
          maxLength={index === 0 ? codeLength : 1}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          pattern="[0-9]"
          ref={(input) => {
            inputRefs.current[index] = input;
          }}
          required
          type={masked ? "password" : "text"}
          value={value[index] || ""}
        />
      ))}
    </div>
  );
}
