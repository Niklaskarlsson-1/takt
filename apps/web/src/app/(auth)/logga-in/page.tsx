import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthLayout } from '@/components/account/AuthLayout';
import { LoginForm } from '@/components/account/AuthForms';
import { safeRedirect } from '@/lib/account';

export const metadata: Metadata = { title: 'Logga in' };

export default function LoginPage({ searchParams }: PageProps<'/logga-in'>) {
  return (
    <AuthLayout title="Logga in" intro="Fortsätt där du slutade, eller gå med i en låt du blivit inbjuden till.">
      <Suspense fallback={<div className="skeleton h-72" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<'/logga-in'>['searchParams'] }) {
  const { till } = await searchParams;
  return <LoginForm next={typeof till === 'string' ? safeRedirect(till) : undefined} />;
}
