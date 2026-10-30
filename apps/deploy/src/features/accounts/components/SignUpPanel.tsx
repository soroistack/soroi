import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { verifyEmailCallback } from "~/features/accounts/accounts";
import { AuthPanel } from "~/features/accounts/components/AuthPanel";
import { CheckEmailNotice } from "~/features/accounts/components/CheckEmailNotice";
import { SignUpForm } from "~/features/accounts/components/SignUpForm";
import { SocialSignInButtons } from "~/features/accounts/components/SocialSignInButtons";

interface SignUpPanelProps {
  methods: { github: boolean; google: boolean };
  // A safe same-site path to open after sign-up, e.g. "/?prompt=…" from the landing page.
  redirect: string;
}

export function SignUpPanel({ methods, redirect }: SignUpPanelProps) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const callbackURL = verifyEmailCallback(redirect);

  if (sentTo) {
    return (
      <AuthPanel title="Check your email">
        <CheckEmailNotice email={sentTo} callbackURL={callbackURL} />
      </AuthPanel>
    );
  }

  return (
    <AuthPanel
      title="Create your account"
      description="Launch servers and databases on Hetzner from one console."
      footer={
        <p>
          Already have an account?{" "}
          <Link
            to="/sign-in"
            search={{ redirect: redirect === "/" ? undefined : redirect }}
            className="text-fg hover:text-ion"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <SocialSignInButtons methods={methods} redirect={redirect} />
      <SignUpForm callbackURL={callbackURL} onSignedUp={setSentTo} />
    </AuthPanel>
  );
}
