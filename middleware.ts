import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

// Without Clerk keys the site still works; only sign-in is off.
const configured = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);

export default configured ? clerkMiddleware() : () => NextResponse.next();

export const config = {
  // Skips static files and /api/v1, which authenticates with bwb_live_ keys rather than Clerk.
  matcher: ['/((?!_next|api/v1|.*\\..*).*)', '/__clerk/(.*)'],
};
