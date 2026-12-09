import type { PublicPageKey, WorkspaceTabKey } from '../types/domain';

export const PUBLIC_PAGES: PublicPageKey[] = ['platform', 'solutions', 'security', 'pricing', 'contact', 'docs', 'auth'];

export const WORKSPACE_TABS: WorkspaceTabKey[] = [
  'chat',
  'departments',
  'documents',
  'approvals',
  'audit',
  'analytics',
  'developers',
  'observability',
  'platform'
];

export interface RouteTarget {
  viewMode: 'public' | 'workspace';
  publicPage: PublicPageKey;
  publicSubSection: string | null;
  activeTab: WorkspaceTabKey;
  normalizedWorkspaceUrl?: string;
  normalizedPublicUrl?: string;
}

export function resolveLocationState(
  location: { pathname: string; hash: string; search: string },
  hasToken: boolean,
  currentTab: WorkspaceTabKey = 'chat'
): RouteTarget {
  const pathParts = location.pathname.replace(/^\//, '').split('/').filter(Boolean);
  const firstSegment = (pathParts[0] || '').toLowerCase();
  const rawHash = location.hash.replace(/^#\/?/, '');
  const hashParts = rawHash.split('/');
  const firstHash = (hashParts[0] || '').toLowerCase();
  const params = new URLSearchParams(location.search);
  const queryPage = (params.get('page') || '').toLowerCase() as PublicPageKey;
  const queryTab = (params.get('tab') || '').toLowerCase() as WorkspaceTabKey;
  const queryMode = params.get('mode');

  // Explicit workspace hashes (#tab-*, #workspace, #app) take priority over stale public pathnames (e.g. /auth)
  if (rawHash.startsWith('tab-') || firstHash === 'workspace' || firstHash === 'app') {
    const requestedTab = rawHash.startsWith('tab-')
      ? (rawHash.slice(4) as WorkspaceTabKey)
      : WORKSPACE_TABS.includes(queryTab)
      ? queryTab
      : currentTab;
    const resolvedTab = WORKSPACE_TABS.includes(requestedTab) ? requestedTab : currentTab;
    if (hasToken) {
      return {
        viewMode: 'workspace',
        publicPage: 'platform',
        publicSubSection: null,
        activeTab: resolvedTab,
        normalizedWorkspaceUrl: PUBLIC_PAGES.includes(firstSegment as PublicPageKey) ? `/#tab-${resolvedTab}` : undefined
      };
    }
    return {
      viewMode: 'public',
      publicPage: 'auth',
      publicSubSection: null,
      activeTab: currentTab,
      normalizedPublicUrl: location.pathname === '/auth' && !location.hash && !location.search ? undefined : '/auth'
    };
  }

  if (firstSegment === 'workspace' || firstSegment === 'app' || queryMode === 'workspace') {
    const resolvedTab = WORKSPACE_TABS.includes(queryTab) ? queryTab : currentTab;
    if (hasToken) {
      return {
        viewMode: 'workspace',
        publicPage: 'platform',
        publicSubSection: null,
        activeTab: resolvedTab
      };
    }
    return {
      viewMode: 'public',
      publicPage: 'auth',
      publicSubSection: null,
      activeTab: currentTab,
      normalizedPublicUrl: location.pathname === '/auth' && !location.hash && !location.search ? undefined : '/auth'
    };
  }

  if (PUBLIC_PAGES.includes(firstSegment as PublicPageKey)) {
    return {
      viewMode: 'public',
      publicPage: firstSegment as PublicPageKey,
      publicSubSection: pathParts[1] || null,
      activeTab: WORKSPACE_TABS.includes(queryTab) ? queryTab : currentTab
    };
  }

  if (PUBLIC_PAGES.includes(firstHash as PublicPageKey)) {
    return {
      viewMode: 'public',
      publicPage: firstHash as PublicPageKey,
      publicSubSection: hashParts[1] || null,
      activeTab: WORKSPACE_TABS.includes(queryTab) ? queryTab : currentTab
    };
  }

  return {
    viewMode: 'public',
    publicPage: PUBLIC_PAGES.includes(queryPage) ? queryPage : 'platform',
    publicSubSection: null,
    activeTab: WORKSPACE_TABS.includes(queryTab) ? queryTab : currentTab
  };
}

export function syncBrowserUrl(url: string, replace = false): void {
  try {
    if (typeof window === 'undefined' || !window.history) return;
    if (replace && window.history.replaceState) {
      window.history.replaceState(null, '', url);
    } else if (window.history.pushState) {
      window.history.pushState(null, '', url);
    }
  } catch {}
}
