import Link from "next/link";
import { peekToken } from "@/lib/services/tokens";
import { LogoMark } from "@/components/Logo";
import { ResetPasswordForm } from "./ResetPasswordForm";

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const valid = await peekToken(token);

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-stone-100 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center">
            <LogoMark size={64} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-700">
            {valid?.purpose === "INVITE" ? "Welcome — set your password" : "Choose a new password"}
          </h1>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
          {valid ? (
            <ResetPasswordForm token={token} />
          ) : (
            <div className="text-center">
              <p className="text-sm text-red-600">
                This link is invalid or has expired.
              </p>
              <p className="mt-4 text-sm text-stone-500">
                <Link href="/forgot-password" className="font-medium text-brand-600 hover:underline">
                  Request a new link
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
