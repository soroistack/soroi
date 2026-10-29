import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AuthPanel } from "~/features/accounts/components/AuthPanel";
import { CheckEmailNotice } from "~/features/accounts/components/CheckEmailNotice";
import { SignUpForm } from "~/features/accounts/components/SignUpForm";
import { SocialSignInButtons } from "~/features/accounts/components/SocialSignInButtons";

interface SignUpPanelProps {
  methods: { github: boolean; google: boolean };
}

export function SignUpPanel({ methods }: SignUpPanelProps) {
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (sentTo) {
    return (
      <AuthPanel title="Check your email">
        <CheckEmailNotice email={sentTo} />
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
          <Link to="/sign-in" className="text-fg hover:text-ion">
            Sign in
          </Link>
        </p>
      }
    >
      <SocialSignInButtons methods={methods} redirect="/" />
      <SignUpForm onSignedUp={setSentTo} />
    </AuthPanel>
  );
}
