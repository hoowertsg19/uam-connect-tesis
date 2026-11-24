"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { resumeRegistrationReview } from "@/features/auth/api/registration-api";
import { useSession } from "@/features/auth/context/session-provider";
import { mapRegistrationApiErrorMessage } from "@/features/auth/utils/validation";
import type { AuthPortalTrack } from "@/types/api";

interface LoginChallengeActionProps {
  track: AuthPortalTrack;
}

export function LoginChallengeAction({ track }: LoginChallengeActionProps) {
  const router = useRouter();
  const { pendingAuthChallenge, setPendingReviewToken } = useSession();
  const [resuming, setResuming] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  if (
    !pendingAuthChallenge ||
    pendingAuthChallenge.kind === "registration_review_ready" ||
    pendingAuthChallenge.track !== track
  ) {
    return null;
  }

  if (pendingAuthChallenge.kind === "password_change_required") {
    return (
      <div className="mt-2">
        <Button asChild variant="secondary" size="sm">
          <Link href="/force-password-change">
            Actualizar contraseña temporal
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    );
  }

  if (pendingAuthChallenge.kind === "email_verification_required") {
    return (
      <div className="mt-2">
        <Button asChild variant="secondary" size="sm">
          <Link
            href={`/verify-email?requestId=${encodeURIComponent(pendingAuthChallenge.requestId)}`}
          >
            Verificar mi correo ahora
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    );
  }

  if (pendingAuthChallenge.kind === "registration_review_required") {
    const handleResumeReview = async () => {
      setResumeError(null);
      setResuming(true);
      try {
        const { reviewToken } = await resumeRegistrationReview(
          pendingAuthChallenge.transientToken,
        );
        setPendingReviewToken(reviewToken, pendingAuthChallenge.email);
        router.push("/register?resume=review");
      } catch (error) {
        setResumeError(
          mapRegistrationApiErrorMessage(
            error,
            "No fue posible abrir la revisión de registro. Intenta iniciar sesión nuevamente.",
          ),
        );
      } finally {
        setResuming(false);
      }
    };

    return (
      <div className="mt-2 space-y-1.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={resuming}
          onClick={() => void handleResumeReview()}
        >
          Completar revisión de registro
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
        {resumeError ? (
          <p role="alert" className="text-xs font-medium text-[#B33232]">
            {resumeError}
          </p>
        ) : null}
      </div>
    );
  }

  return null;
}
