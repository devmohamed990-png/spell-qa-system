import type { CollectionName } from '@/domain/schemas';

export const qk = {
  platform: ['platform'] as const,
  me: ['auth', 'me'] as const,
  license: ['license'] as const,
  demo: ['demo'] as const,
  adminUsers: ['admin', 'users'] as const,
  userDirectory: ['admin', 'directory'] as const,
  company: (id: string) => ['company', id] as const,
  collection: (id: string, name: CollectionName) => ['company', id, name] as const,
};
