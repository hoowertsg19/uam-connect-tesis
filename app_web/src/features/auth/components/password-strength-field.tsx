"use client";

import { useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";

import { Input } from "@/components/ui/input";
import { evaluatePasswordStrength } from "@/features/auth/utils/validation";
import { cn } from "@/lib/utils";

interface PasswordStrengthFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string | null;
  showStrengthMeter?: boolean;
  disabled?: boolean;
  required?: boolean;
}

export function PasswordStrengthField({
  id,
  label,
  value,
  onChange,
  placeholder = "Mínimo 8 caracteres",
  autoComplete = "new-password",
  error,
  showStrengthMeter = false,
  disabled = false,
  required = true,
}: PasswordStrengthFieldProps) {
  const [visible, setVisible] = useState(false);
  const strength = evaluatePasswordStrength(value);
  const errorId = error ? `${id}-error` : undefined;
  const meterId = showStrengthMeter ? `${id}-strength` : undefined;

  const describedBy = [meterId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-[#142E38]"
      >
        {label}
      </label>

      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={cn(
            "min-h-11 pr-12",
            error ? "border-[#B33232] focus-visible:ring-[#B33232]" : undefined,
          )}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={
            visible
              ? `Ocultar ${label.toLowerCase()}`
              : `Mostrar ${label.toLowerCase()}`
          }
          aria-pressed={visible}
          disabled={disabled}
          className="absolute inset-y-0 right-1 flex min-w-10 items-center justify-center rounded-lg text-[#566D77] hover:text-[#073F4B] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0099A8]"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {showStrengthMeter ? (
        <div
          id={meterId}
          className="space-y-2 rounded-2xl border border-[#D8E3E6] bg-[#FBFDFD] p-3"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#566D77]">
              Seguridad de la contraseña
            </span>
            <span
              className={cn(
                "font-bold",
                strength.score <= 1
                  ? "text-[#B33232]"
                  : strength.score <= 3
                    ? "text-[#825500]"
                    : "text-[#17694A]",
              )}
            >
              {value.length === 0 ? "Sin definir" : strength.label}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((segment) => {
              const active = strength.score >= segment;
              const barColor =
                strength.score <= 1
                  ? "bg-[#B33232]"
                  : strength.score <= 3
                    ? "bg-[#D9822B]"
                    : "bg-[#17694A]";
              return (
                <div
                  key={segment}
                  className={cn(
                    "h-1.5 rounded-full transition-colors",
                    active ? barColor : "bg-[#D8E3E6]",
                  )}
                />
              );
            })}
          </div>

          <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
            {[
              { ok: strength.checks.minLength, label: "Entre 8 y 128 caracteres" },
              { ok: strength.checks.uppercase, label: "Al menos 1 mayúscula (A–Z)" },
              { ok: strength.checks.number, label: "Al menos 1 número (0–9)" },
              { ok: strength.checks.symbol, label: "Al menos 1 símbolo (!@#$%)" },
            ].map((rule) => (
              <li
                key={rule.label}
                className={cn(
                  "flex items-center gap-1.5",
                  rule.ok ? "font-medium text-[#17694A]" : "text-[#566D77]",
                )}
              >
                <Check
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    rule.ok ? "text-[#17694A]" : "text-[#9AB0B8]",
                  )}
                  aria-hidden="true"
                />
                <span>{rule.label}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-[#B33232]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
