import React from 'react';
import VerifySegmentedNav from '@/components/VerifySegmentedNav';

export default function VerifyLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="space-y-6">
      <div>
        <VerifySegmentedNav />
      </div>
      {children}
    </div>
  );
}
