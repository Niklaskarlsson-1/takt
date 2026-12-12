import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthLayout } from '@/components/account/AuthLayout';
import { SignupForm } from '@/components/account/AuthForms';
import { safeRedirect } from '@/lib/account';

export const metadata: Metadata = { title: 'Skapa konto' };

export default function SignupPage({ searchParams }: PageProps<'/skapa-konto'>) {
  return (
    <AuthLayout title="Skapa konto" intro="Gratis. Gör egna låtar, bjud in andra och publicera det du gjort.">
      <Suspense fallback={<div className="skeleton h-72" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<'/skapa-konto'>['searchParams'] }) {
  const { till } = await searchParams;
  return <SignupForm next={typeof till === 'string' ? safeRedirect(till) : undefined} />;
}
