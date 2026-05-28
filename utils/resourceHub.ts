export const SHARED_RESOURCES_COLLECTION = 'sharedResources';
export const LEGACY_RESOURCES_COLLECTION = 'resources';

export type ResourceKind = 'manual' | 'video' | 'waiver' | 'other';

export type ResourceItem = {
  id: string;
  title: string;
  description: string;
  type: ResourceKind;
  fileUrl?: string | null;
  externalLink?: string | null;
  organizationId: string;
  organizationName: string;
  createdAt: any;
  sourceCollection: string;
  createdBy?: string;
  createdByName?: string;
  url?: string;
};

export const getResourceCreatedAtMs = (createdAt: any) => {
  if (!createdAt) return 0;
  if (typeof createdAt.toMillis === 'function') return createdAt.toMillis();
  if (typeof createdAt.toDate === 'function') return createdAt.toDate().getTime();
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'number') return createdAt;
  return 0;
};

export const normalizeResourceDoc = (
  id: string,
  data: Record<string, any>,
  sourceCollection: string
): ResourceItem => {
  const link = data.externalLink || data.fileUrl || data.url || null;
  const organizationName =
    data.organizationName || data.createdByName || data.authorName || 'Organization';
  const organizationId = data.organizationId || data.createdBy || 'unknown';

  return {
    id,
    title: data.title || 'Untitled Resource',
    description: data.description || '',
    type: data.type || 'manual',
    fileUrl: data.fileUrl || null,
    externalLink: data.externalLink || data.url || link,
    organizationId,
    organizationName,
    createdAt: data.createdAt,
    sourceCollection,
    createdBy: data.createdBy || organizationId,
    createdByName: data.createdByName || organizationName,
    url: data.url || link,
  };
};
