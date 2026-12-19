import React, { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bot,
  Building2,
  CheckCircle2,
  Cpu,
  FileText,
  Globe,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  Terminal,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { CommandPalette, type CommandPaletteItem } from './components/CommandPalette';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { AuthView } from './features/auth/AuthView';
import { AnalyticsTab } from './features/analytics/AnalyticsTab';
import { EditUserModal } from './features/approvals/EditUserModal';
import { TeamRbacTab } from './features/approvals/TeamRbacTab';
import { AuditTab } from './features/audit/AuditTab';
import { ChatTab } from './features/chat/ChatTab';
import { QuickToolsModal } from './features/chat/QuickToolsModal';
import { DepartmentsTab } from './features/departments/DepartmentsTab';
import { DeveloperTab } from './features/developers/DeveloperTab';
import { BriefingModal } from './features/documents/BriefingModal';
import { DocumentsTab } from './features/documents/DocumentsTab';
import { ReferencesModal } from './features/documents/ReferencesModal';
import { ObservabilityTab } from './features/observability/ObservabilityTab';
import { PlatformTab } from './features/platform/PlatformTab';
import {
  API_BASE,
  apiRequest,
  disableExplicitSandbox,
  downloadDocumentRequest,
  isExplicitSandboxActive,
  uploadDocumentRequest
} from './lib/api';
import {
  buildAnswerMarkdown,
  buildAuditCsv,
  buildBenchmarkReportMarkdown,
  buildChatTranscriptMarkdown,
  toSlug,
  triggerFileDownload
} from './lib/export';
import { getDefaultTab, isTabAllowed } from './lib/rbac';
import { resolveLocationState, syncBrowserUrl, WORKSPACE_TABS } from './lib/routing';
import {
  ContactPage,
  DocsPage,
  LegalModal,
  PlatformPage,
  PricingPage,
  PublicFooter,
  PublicHeader,
  SecurityPage,
  SolutionsPage
} from './public-pages';
import type {
  AgentMode,
  ApiKeyItem,
  AuditEvent,
  AuditVerifyResult,
  ChatMessage,
  CompanyUser,
  ContactInquiry,
  Department,
  DepartmentCatalogItem,
  DiagnosticStep,
  DocumentItem,
  PendingDepartment,
  PendingUser,
  PlatformCompany,
  ProbeResult,
  PublicPageKey,
  RagBenchmarkResult,
  Role,
  SearchMode,
  UserProfile,
  WebhookItem,
  WorkspaceTabKey
} from './types/domain';

export function App() {
  const [token, setToken] = useState(localStorage.getItem('raghub-token') || '');
  const [me, setMe] = useState<UserProfile>();
  const [sandboxMode, setSandboxMode] = useState(() => isExplicitSandboxActive() || token.startsWith('sandbox_'));

  const [viewMode, setViewMode] = useState<'public' | 'workspace'>(
    () => resolveLocationState(window.location, Boolean(localStorage.getItem('raghub-token'))).viewMode
  );
  const [publicPage, setPublicPage] = useState<PublicPageKey>(
    () => resolveLocationState(window.location, Boolean(localStorage.getItem('raghub-token'))).publicPage
  );
  const [publicSubSection, setPublicSubSection] = useState<string | null>(
    () => resolveLocationState(window.location, Boolean(localStorage.getItem('raghub-token'))).publicSubSection
  );

  const [legalModalOpen, setLegalModalOpen] = useState<'privacy' | 'terms' | 'sovereignty' | null>(null);
  const [authNotice, setAuthNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const t = params.get('theme');
      if (t === 'light' || t === 'dark') return t;
    } catch {}
    return (localStorage.getItem('raghub-theme') as 'dark' | 'light') || 'dark';
  });

  const [activeTab, setActiveTab] = useState<WorkspaceTabKey>(
    () => resolveLocationState(window.location, Boolean(localStorage.getItem('raghub-token'))).activeTab
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  // Domain State
  const [departments, setDepartments] = useState<Department[]>([]);
  const [uploadDepartments, setUploadDepartments] = useState<Department[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [uploadDeptId, setUploadDeptId] = useState('');
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [docSearch, setDocSearch] = useState('');
  const [docClassificationFilter, setDocClassificationFilter] = useState<'all' | 'internal' | 'confidential' | 'restricted' | 'public'>('all');
  const [dashboard, setDashboard] = useState<any>();
  const [analyticsData, setAnalyticsData] = useState<any>(null);

  // Audit & Probe
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [auditVerifying, setAuditVerifying] = useState(false);
  const [auditVerifyResult, setAuditVerifyResult] = useState<AuditVerifyResult | null>(null);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);
  const [probeRunning, setProbeRunning] = useState(false);

  // Modals & Notifications
  const [selectedDocRefs, setSelectedDocRefs] = useState<{ title: string; chunks: { chunk: number; text: string; tokenCount: number }[] } | null>(null);
  const [briefingDoc, setBriefingDoc] = useState<DocumentItem | null>(null);
  const [isBriefingGenerating, setIsBriefingGenerating] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'error' | 'success'; message: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', onConfirm: () => {} });

  // Developer Center
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [newKeyModal, setNewKeyModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopes, setNewKeyScopes] = useState<string[]>(['rag:query', 'documents:read']);
  const [newKeyExpires, setNewKeyExpires] = useState<number>(90);
  const [newKeyLoading, setNewKeyLoading] = useState(false);
  const [newKeySecretModal, setNewKeySecretModal] = useState<{ name: string; keySecret: string; keyPrefix: string } | null>(null);
  const [newWebhookModal, setNewWebhookModal] = useState(false);
  const [newWebhookName, setNewWebhookName] = useState('');
  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [newWebhookEvents, setNewWebhookEvents] = useState<string[]>(['document.indexed', 'copilot.query']);
  const [newWebhookLoading, setNewWebhookLoading] = useState(false);
  const [webhookTestingId, setWebhookTestingId] = useState<string | null>(null);
  const [webhookTestMessage, setWebhookTestMessage] = useState<string | null>(null);
  const [codeSnippetLang, setCodeSnippetLang] = useState<'curl' | 'python' | 'node' | 'go'>('curl');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [playgroundQuery, setPlaygroundQuery] = useState('What are the enterprise compliance and data isolation protocols?');
  const [playgroundDeptId, setPlaygroundDeptId] = useState('');
  const [playgroundMode, setPlaygroundMode] = useState<SearchMode>('auto');
  const [playgroundLoading, setPlaygroundLoading] = useState(false);
  const [playgroundResult, setPlaygroundResult] = useState<any | null>(null);
  const [playgroundLatency, setPlaygroundLatency] = useState<number | null>(null);

  // Observability
  const [telemetry, setTelemetry] = useState<any | null>(null);
  const [diagnosticsRunning, setDiagnosticsRunning] = useState(false);
  const [diagnosticsResults, setDiagnosticsResults] = useState<DiagnosticStep[] | null>(null);
  const [diagnosticsTimestamp, setDiagnosticsTimestamp] = useState<string | null>(null);

  // Chat & Quick Tools
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isQuerying, setIsQuerying] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchMode, setSearchMode] = useState<SearchMode>('auto');
  const [agentMode, setAgentMode] = useState<AgentMode>('auto');
  const [quickToolsOpen, setQuickToolsOpen] = useState(false);
  const [quickToolMode, setQuickToolMode] = useState<'summarize' | 'checklist' | 'compare' | 'adhoc'>('summarize');
  const [selectedToolDocId, setSelectedToolDocId] = useState('');
  const [selectedToolDocId2, setSelectedToolDocId2] = useState('');
  const [summaryStyle, setSummaryStyle] = useState<'executive' | 'checklist' | 'risks' | 'takeaways'>('executive');
  const [adHocText, setAdHocText] = useState('');
  const [quickResult, setQuickResult] = useState<{ title: string; subtitle?: string; content: string } | null>(null);
  const [isGeneratingTool, setIsGeneratingTool] = useState(false);
  const [copiedResult, setCopiedResult] = useState(false);

  // Admin & Platform
  const [pendingUsers, setPendingUsers] = useState<PendingUser[]>([]);
  const [pendingDepartments, setPendingDepartments] = useState<PendingDepartment[]>([]);
  const [companyUsers, setCompanyUsers] = useState<CompanyUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | Role>('ALL');
  const [departmentCatalog, setDepartmentCatalog] = useState<DepartmentCatalogItem[]>([]);
  const [editingUser, setEditingUser] = useState<CompanyUser | null>(null);
  const [editUserRole, setEditUserRole] = useState<Role>('member');
  const [editUserDepts, setEditUserDepts] = useState<string[]>([]);
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [platformCompanies, setPlatformCompanies] = useState<PlatformCompany[]>([]);
  const [platformInquiries, setPlatformInquiries] = useState<ContactInquiry[]>([]);
  const [inquiryFilter, setInquiryFilter] = useState<'all' | 'new' | 'in_review' | 'contacted' | 'archived'>('all');
  const [inquirySearch, setInquirySearch] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadClassification, setUploadClassification] = useState<'public' | 'internal' | 'confidential' | 'restricted'>('internal');
  const [uploadDlpMode, setUploadDlpMode] = useState<'redact' | 'audit' | 'strict'>('redact');
  const [isUploading, setIsUploading] = useState(false);
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkResult, setBenchmarkResult] = useState<RagBenchmarkResult | null>(null);

  const isPlatformAdmin = Boolean(me?.platformAdmin);
  const isCompanyAdmin = me?.role === 'tenant_admin' && !isPlatformAdmin;

  const currentDept = useMemo(() => departments.find(d => d.id === selectedDeptId) || departments[0], [departments, selectedDeptId]);

  const filteredDocs = useMemo(
    () =>
      documents.filter(doc => {
        const matchSearch =
          doc.title.toLowerCase().includes(docSearch.toLowerCase()) ||
          (doc.summary && doc.summary.toLowerCase().includes(docSearch.toLowerCase()));
        const matchDept = !selectedDeptId || doc.departmentId === selectedDeptId;
        const matchClass = docClassificationFilter === 'all' || doc.classification.toLowerCase() === docClassificationFilter;
        return matchSearch && matchDept && matchClass;
      }),
    [documents, docSearch, selectedDeptId, docClassificationFilter]
  );

  const filteredAuditLogs = useMemo(
    () =>
      auditLogs.filter(log => {
        const q = auditSearch.toLowerCase();
        const matchSearch =
          !q ||
          log.action.toLowerCase().includes(q) ||
          log.entityType.toLowerCase().includes(q) ||
          JSON.stringify(log.metadata || {}).toLowerCase().includes(q);
        const matchAction = auditActionFilter === 'ALL' || log.action === auditActionFilter;
        return matchSearch && matchAction;
      }),
    [auditLogs, auditSearch, auditActionFilter]
  );

  const filteredInquiries = useMemo(
    () =>
      platformInquiries.filter(inq => {
        const q = inquirySearch.toLowerCase();
        const matchSearch =
          !q ||
          inq.name.toLowerCase().includes(q) ||
          inq.email.toLowerCase().includes(q) ||
          inq.company.toLowerCase().includes(q) ||
          (inq.department && inq.department.toLowerCase().includes(q)) ||
          inq.message.toLowerCase().includes(q);
        const matchFilter = inquiryFilter === 'all' || inq.status === inquiryFilter;
        return matchSearch && matchFilter;
      }),
    [platformInquiries, inquirySearch, inquiryFilter]
  );

  const filteredCompanyUsers = useMemo(
    () =>
      companyUsers.filter(u => {
        const q = userSearch.toLowerCase();
        const matchSearch =
          !q ||
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q) ||
          u.departments.some(d => d.name.toLowerCase().includes(q));
        const matchRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
        return matchSearch && matchRole;
      }),
    [companyUsers, userSearch, userRoleFilter]
  );

  const newInquiriesCount = useMemo(() => platformInquiries.filter(inq => inq.status === 'new').length, [platformInquiries]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('raghub-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0a0f14' : '#ffffff');
    }
  }, [theme]);

  useEffect(() => {
    if (viewMode !== 'workspace' || !token) return;
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(open => !open);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [viewMode, token]);

  useEffect(() => {
    const handleUrlChange = () => {
      try {
        const next = resolveLocationState(window.location, Boolean(localStorage.getItem('raghub-token')));
        setViewMode(next.viewMode);
        setPublicPage(next.publicPage);
        setPublicSubSection(next.publicSubSection);
        if (next.viewMode === 'workspace') {
          setActiveTab(next.activeTab);
          if (next.normalizedWorkspaceUrl) {
            syncBrowserUrl(next.normalizedWorkspaceUrl, true);
          }
        } else if (next.normalizedPublicUrl) {
          syncBrowserUrl(next.normalizedPublicUrl, true);
        }
      } catch {}
    };
    handleUrlChange();
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, []);

  const handleSetPublicPage = useCallback((page: PublicPageKey, subSection?: string) => {
    setAuthNotice(null);
    setViewMode('public');
    setPublicPage(page);
    setPublicSubSection(subSection || null);
    syncBrowserUrl(`/${page}${subSection ? `/${subSection}` : ''}`);
    try {
      if (!subSection && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {}
  }, []);

  const switchTab = useCallback((tab: WorkspaceTabKey, replace = false) => {
    setViewMode('workspace');
    setActiveTab(tab);
    setMobileMenuOpen(false);
    syncBrowserUrl(`/#tab-${tab}`, replace);
  }, []);

  const handleLoginSuccess = (newToken: string) => {
    setAuthNotice(null);
    localStorage.setItem('raghub-token', newToken);
    setToken(newToken);
    setSandboxMode(newToken.startsWith('sandbox_') || isExplicitSandboxActive());
    const hash = window.location.hash.replace('#', '');
    let targetTab: WorkspaceTabKey = 'chat';
    if (hash.startsWith('tab-')) {
      const req = hash.replace('tab-', '') as WorkspaceTabKey;
      if (WORKSPACE_TABS.includes(req)) targetTab = req;
    }
    switchTab(targetTab);
  };

  const signOut = useCallback((reasonNotice?: { type: 'error' | 'success'; text: string }) => {
    const resolvedNotice =
      reasonNotice && typeof reasonNotice === 'object' && 'text' in reasonNotice && typeof reasonNotice.text === 'string' && !('nativeEvent' in reasonNotice)
        ? reasonNotice
        : { type: 'success' as const, text: 'You have been signed out safely.' };
    localStorage.removeItem('raghub-token');
    disableExplicitSandbox();
    setSandboxMode(false);
    setToken('');
    setMe(undefined);
    setDepartments([]);
    setUploadDepartments([]);
    setSelectedDeptId('');
    setUploadDeptId('');
    setDocuments([]);
    setDocSearch('');
    setDocClassificationFilter('all');
    setDashboard(undefined);
    setAnalyticsData(null);
    setAuditLogs([]);
    setAuditSearch('');
    setAuditActionFilter('ALL');
    setAuditVerifyResult(null);
    setProbeResult(null);
    setSelectedDocRefs(null);
    setBriefingDoc(null);
    setNotice(null);
    setConfirmState({ open: false, title: '', message: '', onConfirm: () => {} });
    setApiKeys([]);
    setWebhooks([]);
    setNewKeyModal(false);
    setNewKeyName('');
    setNewKeySecretModal(null);
    setNewWebhookModal(false);
    setNewWebhookName('');
    setNewWebhookUrl('');
    setWebhookTestMessage(null);
    setPlaygroundResult(null);
    setPlaygroundLatency(null);
    setTelemetry(null);
    setDiagnosticsResults(null);
    setDiagnosticsTimestamp(null);
    setQuestion('');
    setChatHistory([]);
    setSearchMode('auto');
    setAgentMode('auto');
    setPlaygroundMode('auto');
    setQuickToolsOpen(false);
    setAccountModalOpen(false);
    setCommandPaletteOpen(false);
    setSelectedToolDocId('');
    setSelectedToolDocId2('');
    setAdHocText('');
    setQuickResult(null);
    setPendingUsers([]);
    setPendingDepartments([]);
    setCompanyUsers([]);
    setUserSearch('');
    setUserRoleFilter('ALL');
    setDepartmentCatalog([]);
    setEditingUser(null);
    setEditUserDepts([]);
    setPlatformCompanies([]);
    setPlatformInquiries([]);
    setInquiryFilter('all');
    setInquirySearch('');
    setNewDeptName('');
    setUploadFile(null);
    setUploadDlpMode('redact');
    setBenchmarkResult(null);
    setBenchmarkRunning(false);
    setMobileMenuOpen(false);
    setLegalModalOpen(null);
    setActiveTab('chat');
    setViewMode('public');
    setPublicPage('auth');
    setPublicSubSection(null);
    setAuthNotice(resolvedNotice);
    const alreadyOnAuth =
      typeof window !== 'undefined' && window.location.pathname === '/auth' && !window.location.hash && !window.location.search;
    syncBrowserUrl('/auth', alreadyOnAuth);
    try {
      if (typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {}
  }, []);

  useEffect(() => {
    const handleUnauthorized = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      signOut({
        type: 'error',
        text: detail?.message || 'Your session has expired or is invalid. Please sign in again.'
      });
    };
    window.addEventListener('raghub:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('raghub:unauthorized', handleUnauthorized);
  }, [signOut]);

  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== null && event.key !== 'raghub-token') return;
      const nextToken = localStorage.getItem('raghub-token') || '';
      if (!nextToken) {
        signOut({ type: 'error', text: 'Your session was signed out from another tab. Please sign in again.' });
      } else if (nextToken !== token) {
        setAuthNotice(null);
        setToken(nextToken);
        setSandboxMode(nextToken.startsWith('sandbox_') || isExplicitSandboxActive());
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [signOut, token]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const openConfirm = (title: string, message: string, onConfirm: () => void, confirmLabel = 'Confirm') => {
    setConfirmState({ open: true, title, message, confirmLabel, onConfirm });
  };

  const refreshData = useCallback(async () => {
    if (!token) return;
    try {
      const profile = await apiRequest<UserProfile>('/me', token);
      setMe(profile);

      if (profile.platformAdmin) {
        switchTab('platform', true);
        const [companies, stats, inquiries] = await Promise.all([
          apiRequest<PlatformCompany[]>('/platform/companies', token),
          apiRequest('/dashboard', token),
          apiRequest<ContactInquiry[]>('/platform/inquiries', token).catch(inqErr => {
            setNotice({ type: 'error', message: `Unable to load sales inquiries: ${(inqErr as Error).message}` });
            return [] as ContactInquiry[];
          })
        ]);
        setPlatformCompanies(companies);
        setDashboard(stats);
        setPlatformInquiries(inquiries);
        return;
      }

      setActiveTab(curr => {
        const hash = window.location.hash.replace('#', '');
        if (hash.startsWith('tab-')) {
          const req = hash.replace('tab-', '') as WorkspaceTabKey;
          if (WORKSPACE_TABS.includes(req) && isTabAllowed(req, profile.role, false)) return req;
        }
        if (isTabAllowed(curr, profile.role, false)) return curr;
        const fallback = getDefaultTab(profile.role, false);
        syncBrowserUrl(`/#tab-${fallback}`, true);
        return fallback;
      });

      const [visibleDepts, catalogDepts] = await Promise.all([
        apiRequest<Department[]>('/departments', token),
        apiRequest<DepartmentCatalogItem[]>('/departments/catalog', token).catch(() => [])
      ]);
      setDepartments(visibleDepts);
      setDepartmentCatalog(catalogDepts.length > 0 ? catalogDepts : visibleDepts.map(d => ({ ...d, authorized: true })));

      const targetDepts =
        profile.role === 'tenant_admin' ? await apiRequest<Department[]>('/admin/upload-departments', token) : visibleDepts;
      setUploadDepartments(targetDepts);

      setSelectedDeptId(prev => (prev && visibleDepts.some(d => d.id === prev) ? prev : visibleDepts[0]?.id || ''));
      setUploadDeptId(prev => (prev && targetDepts.some(d => d.id === prev) ? prev : targetDepts[0]?.id || ''));

      const [stats, analytics] = await Promise.all([
        apiRequest('/dashboard', token),
        apiRequest('/analytics', token).catch(() => null)
      ]);
      setDashboard(stats);
      setAnalyticsData(analytics);

      if (profile.role === 'tenant_admin') {
        const [users, depts, allUsers] = await Promise.all([
          apiRequest<PendingUser[]>('/admin/pending-users', token),
          apiRequest<PendingDepartment[]>('/admin/pending-departments', token),
          apiRequest<CompanyUser[]>('/admin/users', token).catch(() => [])
        ]);
        setPendingUsers(users);
        setPendingDepartments(depts);
        setCompanyUsers(allUsers);
      }

      if (profile.role === 'tenant_admin' || profile.role === 'auditor') {
        const audits = await apiRequest<AuditEvent[]>('/audit', token).catch(() => []);
        setAuditLogs(audits);
      }
    } catch (err) {
      console.error('Refresh error:', err);
      const status = (err as Error & { status?: number }).status;
      if (status === 401) {
        signOut({ type: 'error', text: 'Your session has expired or is invalid. Please sign in again.' });
      } else {
        setNotice({ type: 'error', message: (err as Error).message || 'Failed to synchronize workspace data.' });
      }
    }
  }, [token, signOut, switchTab]);

  const loadDepartmentDocuments = useCallback(
    async (deptId = selectedDeptId) => {
      if (!token || !deptId || isPlatformAdmin) return;
      try {
        const docs = await apiRequest<DocumentItem[]>(`/documents?department=${deptId}`, token);
        setDocuments(docs);
      } catch (err) {
        console.error('Failed to load documents:', err);
      }
    },
    [token, selectedDeptId, isPlatformAdmin]
  );

  useEffect(() => {
    if (token) void refreshData();
  }, [token, refreshData]);

  useEffect(() => {
    if (token && selectedDeptId && !isPlatformAdmin) void loadDepartmentDocuments(selectedDeptId);
  }, [token, selectedDeptId, isPlatformAdmin, loadDepartmentDocuments]);

  useEffect(() => {
    if (!token || !me) return;
    if (!isTabAllowed(activeTab, me.role, isPlatformAdmin)) {
      switchTab(getDefaultTab(me.role, isPlatformAdmin), true);
    }
  }, [token, me, isPlatformAdmin, activeTab, switchTab]);

  const loadDeveloperData = useCallback(async () => {
    if (!token) return;
    const [keys, whs] = await Promise.all([
      apiRequest<ApiKeyItem[]>('/developer/keys', token).catch(() => []),
      apiRequest<WebhookItem[]>('/developer/webhooks', token).catch(() => [])
    ]);
    setApiKeys(keys || []);
    setWebhooks(whs || []);
  }, [token]);

  const loadObservabilityData = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiRequest('/system/health-telemetry', token);
      setTelemetry(data);
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message || 'Failed to load live system telemetry.' });
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    if (activeTab === 'developers') void loadDeveloperData();
    else if (activeTab === 'observability') void loadObservabilityData();
  }, [token, activeTab, loadDeveloperData, loadObservabilityData]);

  // Action handlers
  async function handleAskQuestion(e?: FormEvent, customPrompt?: string) {
    if (e) e.preventDefault();
    const queryText = (customPrompt || question).trim();
    if (!queryText || !selectedDeptId) return;

    const now = new Date();
    setChatHistory(prev => [
      ...prev,
      {
        id: now.getTime().toString(),
        sender: 'user',
        text: queryText,
        departmentName: currentDept?.name,
        timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtIso: now.toISOString()
      }
    ]);
    setQuestion('');
    setIsQuerying(true);

    try {
      const res = await apiRequest<any>('/rag/query', token, {
        method: 'POST',
        body: JSON.stringify({ question: queryText, departmentId: selectedDeptId, searchMode, agentMode })
      });
      const respTime = new Date();
      setChatHistory(prev => [
        ...prev,
        {
          id: (respTime.getTime() + 1).toString(),
          sender: 'assistant',
          text: res.answer,
          citations: res.citations || [],
          generation: res.generation,
          retrieval: res.retrieval,
          searchMode: res.searchMode || searchMode,
          routing: res.routing,
          agent: res.agent,
          verification: res.verification,
          dlpNotice: res.dlpNotice || null,
          departmentName: currentDept?.name,
          timestamp: respTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          createdAtIso: respTime.toISOString()
        }
      ]);
    } catch (err) {
      const errTime = new Date();
      setChatHistory(prev => [
        ...prev,
        {
          id: (errTime.getTime() + 1).toString(),
          sender: 'assistant',
          text: `Error during query: ${(err as Error).message}`,
          timestamp: errTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          createdAtIso: errTime.toISOString()
        }
      ]);
    } finally {
      setIsQuerying(false);
    }
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!uploadFile || !uploadDeptId) {
      setNotice({ type: 'error', message: 'Please select a document file and target department.' });
      return;
    }
    setIsUploading(true);
    setNotice(null);
    try {
      const data = await uploadDocumentRequest(token, uploadFile, uploadDeptId, uploadClassification, uploadDlpMode);
      setNotice({ type: 'success', message: data.message || 'Document uploaded and indexed successfully.' });
      setUploadFile(null);
      await refreshData();
      if (uploadDeptId === selectedDeptId) await loadDepartmentDocuments(selectedDeptId);
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    } finally {
      setIsUploading(false);
    }
  }

  async function handleRunBenchmark() {
    if (!selectedDeptId) {
      setNotice({ type: 'error', message: 'Select an active department to benchmark.' });
      return;
    }
    setBenchmarkRunning(true);
    setNotice(null);
    try {
      const res = await apiRequest<RagBenchmarkResult>('/rag/evaluate', token, {
        method: 'POST',
        body: JSON.stringify({ departmentId: selectedDeptId })
      });
      setBenchmarkResult(res);
      setNotice({
        type: 'success',
        message: `Benchmark complete: ${res.hitRateAt5Pct}% Hit@5, ${res.avgGroundednessPct}% Groundedness across ${res.casesTested} probe(s).`
      });
      await refreshData();
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message || 'Benchmark execution failed.' });
    } finally {
      setBenchmarkRunning(false);
    }
  }

  function handleDeleteDocument(docId: string, title: string) {
    openConfirm(
      'Delete Knowledge Document',
      `Are you sure you want to delete "${title}"? This permanently removes all vector chunks from pgvector.`,
      async () => {
        setConfirmState(s => ({ ...s, open: false }));
        try {
          await apiRequest(`/documents/${docId}`, token, { method: 'DELETE' });
          setNotice({ type: 'info', message: `Deleted document: ${title}` });
          setDocuments(prev => prev.filter(d => d.id !== docId));
          await refreshData();
        } catch (err) {
          setNotice({ type: 'error', message: (err as Error).message });
        }
      },
      'Delete Document'
    );
  }

  async function handleUpdateDocumentClassification(
    docId: string,
    classification: 'public' | 'internal' | 'confidential' | 'restricted'
  ) {
    try {
      const res = await apiRequest<{ classification: 'public' | 'internal' | 'confidential' | 'restricted'; updatedAt: string; message?: string }>(
        `/documents/${docId}`,
        token,
        {
          method: 'PATCH',
          body: JSON.stringify({ classification })
        }
      );
      setDocuments(prev =>
        prev.map(d => (d.id === docId ? { ...d, classification: res.classification, updatedAt: res.updatedAt } : d))
      );
      setNotice({ type: 'success', message: res.message || `Classification updated to ${classification.toUpperCase()}.` });
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    }
  }

  async function handleDownloadDocument(doc: DocumentItem) {
    try {
      const { filename, content } = await downloadDocumentRequest(doc.id, token, doc.title);
      triggerFileDownload(filename, content, 'text/plain;charset=utf-8');
      setNotice({ type: 'success', message: `Downloaded sanitized copy: ${filename}` });
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    }
  }

  async function handleChangePassword(currentPassword: string, newPassword: string): Promise<string> {
    const res = await apiRequest<{ message?: string }>('/auth/change-password', token, {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    return res.message || 'Password updated successfully.';
  }

  async function handleExportPersonalData(): Promise<void> {
    const data = await apiRequest<Record<string, unknown>>('/me/export', token);
    triggerFileDownload(
      `gdpr-personal-data-${toSlug(me?.email || 'user')}-${Date.now()}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
  }

  async function handleInspectReferences(doc: DocumentItem) {
    try {
      const data = await apiRequest<{ title: string; chunks: { chunk: number; text: string; tokenCount: number }[] }>(
        `/documents/${doc.id}/references`,
        token
      );
      setSelectedDocRefs(data);
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    }
  }

  async function handleGenerateSummary(doc: DocumentItem) {
    try {
      setNotice({ type: 'info', message: `Generating AI abstract for ${doc.title}...` });
      const res = await apiRequest<{ summary: string }>(`/documents/${doc.id}/summary`, token, { method: 'POST' });
      setDocuments(prev => prev.map(d => (d.id === doc.id ? { ...d, summary: res.summary } : d)));
      setNotice({ type: 'success', message: `Summary generated for ${doc.title}` });
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    }
  }

  async function handleGenerateDeepBriefing(doc: DocumentItem) {
    setIsBriefingGenerating(true);
    try {
      const res = await apiRequest<{ summary: string }>(`/documents/${doc.id}/deep-summary`, token, { method: 'POST' });
      setDocuments(prev => prev.map(d => (d.id === doc.id ? { ...d, summary: res.summary } : d)));
      setBriefingDoc(prev => (prev?.id === doc.id ? { ...prev, summary: res.summary } : prev));
      setNotice({ type: 'success', message: `Executive Intelligence briefing compiled for ${doc.title}` });
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    } finally {
      setIsBriefingGenerating(false);
    }
  }

  async function handleRunQuickSummarize(docId?: string, style?: 'executive' | 'checklist' | 'risks' | 'takeaways') {
    const targetDocId = docId || selectedToolDocId || documents[0]?.id;
    const targetStyle = style || summaryStyle;
    if (!targetDocId && !adHocText.trim()) {
      setNotice({ type: 'error', message: 'Select a document or provide text to summarize.' });
      return;
    }
    setIsGeneratingTool(true);
    try {
      if (adHocText.trim() && !docId) {
        const res = await apiRequest<{ summary: string }>('/documents/summarize-text', token, {
          method: 'POST',
          body: JSON.stringify({ text: adHocText.trim(), style: targetStyle })
        });
        setQuickResult({
          title: 'Digest: Ad-Hoc Knowledge Resource',
          subtitle: `Style: ${targetStyle.toUpperCase()} · Mode: Enterprise Analysis`,
          content: res.summary
        });
      } else {
        const doc = documents.find(d => d.id === targetDocId);
        const res = await apiRequest<{ title: string; summary: string }>(`/documents/${targetDocId}/summarize-custom`, token, {
          method: 'POST',
          body: JSON.stringify({ style: targetStyle })
        });
        setQuickResult({
          title: `Digest: ${doc?.title || res.title}`,
          subtitle: `Style: ${targetStyle.toUpperCase()} · Scope: ${currentDept?.name}`,
          content: res.summary
        });
      }
    } catch (err) {
      setNotice({ type: 'error', message: `Summarization failed: ${(err as Error).message}` });
    } finally {
      setIsGeneratingTool(false);
    }
  }

  async function handleRunCompare() {
    if (!selectedToolDocId || !selectedToolDocId2 || selectedToolDocId === selectedToolDocId2) {
      setNotice({ type: 'error', message: 'Please select two distinct documents to compare.' });
      return;
    }
    setIsGeneratingTool(true);
    try {
      const res = await apiRequest<{ doc1: { title: string }; doc2: { title: string }; synthesis: string }>('/documents/compare', token, {
        method: 'POST',
        body: JSON.stringify({ documentId1: selectedToolDocId, documentId2: selectedToolDocId2 })
      });
      setQuickResult({
        title: `Cross-Policy Synthesis: ${res.doc1.title} ↔ ${res.doc2.title}`,
        subtitle: 'Harmonized Enterprise Alignment Analysis',
        content: res.synthesis
      });
    } catch (err) {
      setNotice({ type: 'error', message: `Comparison failed: ${(err as Error).message}` });
    } finally {
      setIsGeneratingTool(false);
    }
  }

  async function handleRunBoundaryProbe(targetDept: { id?: string; name: string }) {
    setProbeRunning(true);
    setProbeResult(null);
    try {
      const result = await apiRequest<ProbeResult>('/simulator/probe', token, {
        method: 'POST',
        body: JSON.stringify({
          sourceDepartmentId: currentDept?.id,
          targetDepartmentId: targetDept.id,
          targetDeptName: targetDept.name
        })
      });
      setProbeResult(result);
    } catch (err) {
      setNotice({ type: 'error', message: `Boundary probe failed: ${(err as Error).message}` });
    } finally {
      setProbeRunning(false);
    }
  }

  async function handleCreateDepartment(e: FormEvent) {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    try {
      if (isCompanyAdmin) {
        const res = await apiRequest<{ message: string }>('/admin/departments', token, {
          method: 'POST',
          body: JSON.stringify({ name: newDeptName.trim() })
        });
        setNotice({ type: 'success', message: res.message });
      } else {
        const res = await apiRequest<{ message: string }>('/departments/requests', token, {
          method: 'POST',
          body: JSON.stringify({ name: newDeptName.trim() })
        });
        setNotice({ type: 'info', message: res.message });
      }
      setNewDeptName('');
      await refreshData();
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    }
  }

  async function handleApproveAction(endpoint: string, successMsg: string) {
    try {
      await apiRequest(endpoint, token, { method: 'POST' });
      setNotice({ type: 'success', message: successMsg });
      await refreshData();
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    }
  }

  async function handleSaveUserAccess() {
    if (!editingUser) return;
    setIsSavingUser(true);
    try {
      await apiRequest(`/admin/users/${editingUser.id}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ role: editUserRole, departmentIds: editUserDepts })
      });
      setNotice({ type: 'success', message: `Permissions and department scopes updated for ${editingUser.displayName}.` });
      setEditingUser(null);
      await refreshData();
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message });
    } finally {
      setIsSavingUser(false);
    }
  }

  function handleDeleteUser(userId: string, userName: string) {
    openConfirm(
      'Remove Team Member',
      `Are you sure you want to remove ${userName} from the company workspace? All active department access will be revoked.`,
      async () => {
        setConfirmState(s => ({ ...s, open: false }));
        try {
          await apiRequest(`/admin/users/${userId}`, token, { method: 'DELETE' });
          setNotice({ type: 'success', message: `${userName} removed from company workspace.` });
          await refreshData();
        } catch (err) {
          setNotice({ type: 'error', message: (err as Error).message });
        }
      },
      'Remove User'
    );
  }

  async function handleCreateApiKey(e: FormEvent) {
    e.preventDefault();
    if (!token || !newKeyName.trim()) return;
    setNewKeyLoading(true);
    try {
      const res = await apiRequest<{ name: string; keySecret: string; keyPrefix: string }>('/developer/keys', token, {
        method: 'POST',
        body: JSON.stringify({ name: newKeyName.trim(), scopes: newKeyScopes, expiresInDays: newKeyExpires })
      });
      setNewKeySecretModal({ name: res.name, keySecret: res.keySecret, keyPrefix: res.keyPrefix });
      setNewKeyModal(false);
      setNewKeyName('');
      setNewKeyScopes(['rag:query', 'documents:read']);
      void loadDeveloperData();
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message || 'Failed to generate API key.' });
    } finally {
      setNewKeyLoading(false);
    }
  }

  function handleRevokeApiKey(keyId: string) {
    openConfirm(
      'Revoke API Key',
      'Programmatic services using this key will immediately lose access. Continue?',
      async () => {
        setConfirmState(s => ({ ...s, open: false }));
        try {
          await apiRequest(`/developer/keys/${keyId}`, token, { method: 'DELETE' });
          setNotice({ type: 'success', message: 'API key revoked immediately.' });
          void loadDeveloperData();
        } catch (err) {
          setNotice({ type: 'error', message: (err as Error).message || 'Failed to revoke API key.' });
        }
      },
      'Revoke Key'
    );
  }

  async function handleCreateWebhook(e: FormEvent) {
    e.preventDefault();
    if (!token || !newWebhookName.trim() || !newWebhookUrl.trim()) return;
    setNewWebhookLoading(true);
    try {
      await apiRequest('/developer/webhooks', token, {
        method: 'POST',
        body: JSON.stringify({ name: newWebhookName.trim(), url: newWebhookUrl.trim(), events: newWebhookEvents })
      });
      setNewWebhookModal(false);
      setNewWebhookName('');
      setNewWebhookUrl('');
      setNewWebhookEvents(['document.indexed', 'copilot.query']);
      setNotice({ type: 'success', message: 'HTTPS webhook endpoint registered.' });
      void loadDeveloperData();
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message || 'Failed to register webhook.' });
    } finally {
      setNewWebhookLoading(false);
    }
  }

  function handleDeleteWebhook(webhookId: string) {
    openConfirm(
      'Delete Webhook Subscription',
      'Are you sure you want to delete this webhook subscription?',
      async () => {
        setConfirmState(s => ({ ...s, open: false }));
        try {
          await apiRequest(`/developer/webhooks/${webhookId}`, token, { method: 'DELETE' });
          setNotice({ type: 'info', message: 'Webhook subscription removed.' });
          void loadDeveloperData();
        } catch (err) {
          setNotice({ type: 'error', message: (err as Error).message || 'Failed to delete webhook.' });
        }
      },
      'Delete Webhook'
    );
  }

  async function handleTestWebhook(webhookId: string) {
    setWebhookTestingId(webhookId);
    setWebhookTestMessage(null);
    try {
      const res = await apiRequest<{ message?: string; statusCode?: number }>(`/developer/webhooks/${webhookId}/test`, token, {
        method: 'POST'
      });
      setWebhookTestMessage(res.message || `Webhook probe returned HTTP ${res.statusCode}`);
      void loadDeveloperData();
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message || 'Webhook test ping failed.' });
    } finally {
      setWebhookTestingId(null);
    }
  }

  async function handleRunPlaygroundQuery() {
    if (!playgroundQuery.trim()) return;
    const targetDept = playgroundDeptId || selectedDeptId || departments[0]?.id || '';
    if (!targetDept) {
      setNotice({ type: 'error', message: 'Please select a department scope.' });
      return;
    }
    setPlaygroundLoading(true);
    setPlaygroundResult(null);
    const t0 = performance.now();
    try {
      const res = await apiRequest('/rag/query', token, {
        method: 'POST',
        body: JSON.stringify({
          question: playgroundQuery.trim(),
          departmentId: targetDept,
          searchMode: playgroundMode,
          agentMode: 'auto'
        })
      });
      setPlaygroundLatency(Math.round(performance.now() - t0));
      setPlaygroundResult(res);
    } catch (err) {
      setPlaygroundLatency(Math.round(performance.now() - t0));
      setPlaygroundResult({ error: (err as Error).message || 'Query failed' });
    } finally {
      setPlaygroundLoading(false);
    }
  }

  async function handleDownloadOpenApiSpec() {
    try {
      const res = await fetch(`${API_BASE}/openapi.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const spec = await res.json();
      triggerFileDownload('raghub-openapi-spec.json', JSON.stringify(spec, null, 2), 'application/json');
      setNotice({ type: 'success', message: 'OpenAPI 3.0.3 specification downloaded.' });
    } catch (err) {
      setNotice({ type: 'error', message: `Could not fetch OpenAPI specification: ${(err as Error).message}` });
    }
  }

  async function handleVerifyAuditChain() {
    setAuditVerifying(true);
    try {
      const res = await apiRequest<AuditVerifyResult>('/audit/verify', token, { method: 'POST' });
      setAuditVerifyResult(res);
      const updatedLogs = await apiRequest<AuditEvent[]>('/audit', token).catch(() => []);
      setAuditLogs(updatedLogs);
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message || 'Audit verification failed.' });
    } finally {
      setAuditVerifying(false);
    }
  }

  async function handleRunDiagnostics() {
    setDiagnosticsRunning(true);
    try {
      const res = await apiRequest<{ diagnostics: DiagnosticStep[]; timestamp: string }>('/system/diagnostics/run', token, {
        method: 'POST'
      });
      setDiagnosticsResults(res.diagnostics);
      setDiagnosticsTimestamp(res.timestamp);
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message || 'Diagnostics execution failed.' });
    } finally {
      setDiagnosticsRunning(false);
    }
  }

  async function handleUpdateInquiryStatus(id: string, status: ContactInquiry['status'], adminNotes?: string) {
    try {
      const res = await apiRequest<{ success: boolean; inquiry?: ContactInquiry }>(`/platform/inquiries/${id}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(adminNotes !== undefined ? { adminNotes } : {}) })
      });
      setPlatformInquiries(prev =>
        prev.map(inq =>
          inq.id === id
            ? res?.inquiry
              ? res.inquiry
              : { ...inq, status, ...(adminNotes !== undefined ? { adminNotes } : {}), updatedAt: new Date().toISOString() }
            : inq
        )
      );
      setNotice({
        type: 'success',
        message: adminNotes !== undefined ? 'Architect note and inquiry record saved.' : `Inquiry status updated to ${status.replace('_', ' ')}.`
      });
    } catch (err) {
      setNotice({ type: 'error', message: (err as Error).message || 'Failed to update inquiry.' });
    }
  }

  function handleDeleteInquiry(id: string) {
    openConfirm(
      'Delete Sales Inquiry',
      'Are you sure you want to delete this inquiry record?',
      async () => {
        setConfirmState(s => ({ ...s, open: false }));
        try {
          await apiRequest(`/platform/inquiries/${id}`, token, { method: 'DELETE' });
          setPlatformInquiries(prev => prev.filter(inq => inq.id !== id));
          setNotice({ type: 'success', message: 'Inquiry record removed.' });
        } catch (err) {
          setNotice({ type: 'error', message: (err as Error).message || 'Failed to delete inquiry.' });
        }
      },
      'Delete'
    );
  }

  const toggleTheme = () => setTheme(curr => (curr === 'dark' ? 'light' : 'dark'));

  const commandItems = useMemo<CommandPaletteItem[]>(() => {
    const list: CommandPaletteItem[] = [];
    const navEntries: Array<{ tab: WorkspaceTabKey; label: string; icon: React.ReactNode; keywords: string }> = [
      { tab: 'chat', label: 'Knowledge Copilot', icon: <Bot size={15} />, keywords: 'rag chat query agent' },
      { tab: 'documents', label: 'Document Library', icon: <FileText size={15} />, keywords: 'upload dlp files chunks' },
      { tab: 'departments', label: 'Departments & RLS Probe', icon: <Building2 size={15} />, keywords: 'boundary isolation tenant' },
      { tab: 'analytics', label: 'Analytics & PoC Benchmark', icon: <BarChart3 size={15} />, keywords: 'evaluate scorecard metrics' },
      { tab: 'approvals', label: 'Team & RBAC Access', icon: <Users size={15} />, keywords: 'roles permissions users' },
      { tab: 'audit', label: 'Immutable Audit Trail', icon: <ShieldCheck size={15} />, keywords: 'hash chain merkle compliance' },
      { tab: 'developers', label: 'Developer Center & API', icon: <Terminal size={15} />, keywords: 'keys webhooks openapi' },
      { tab: 'observability', label: 'SRE Observability', icon: <Activity size={15} />, keywords: 'health telemetry diagnostics' },
      { tab: 'platform', label: 'Central Platform Console', icon: <Layers size={15} />, keywords: 'tenants inquiries companies' }
    ];
    navEntries.forEach(entry => {
      if (me && isTabAllowed(entry.tab, me.role, isPlatformAdmin)) {
        list.push({
          id: `nav-${entry.tab}`,
          group: 'Navigation',
          label: entry.label,
          meta: activeTab === entry.tab ? 'Current' : 'Open',
          icon: entry.icon,
          keywords: entry.keywords,
          onSelect: () => switchTab(entry.tab)
        });
      }
    });

    if (!isPlatformAdmin) {
      departments.forEach(dept => {
        list.push({
          id: `dept-${dept.id}`,
          group: 'Departments',
          label: `Switch to ${dept.name}`,
          meta: dept.id === selectedDeptId ? 'Active' : 'Scope',
          icon: <Layers size={15} />,
          keywords: 'department switch boundary',
          onSelect: () => setSelectedDeptId(dept.id)
        });
      });
    }

    list.push({
      id: 'act-theme',
      group: 'Quick Actions',
      label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      meta: 'Theme',
      icon: theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
      keywords: 'color appearance dark light',
      onSelect: toggleTheme
    });
    list.push({
      id: 'act-account',
      group: 'Quick Actions',
      label: 'Account Security & GDPR Export',
      meta: 'Profile',
      icon: <KeyRound size={15} />,
      keywords: 'password privacy export gdpr',
      onSelect: () => setAccountModalOpen(true)
    });
    list.push({
      id: 'act-refresh',
      group: 'Quick Actions',
      label: 'Sync Workspace Data',
      meta: 'Refresh',
      icon: <RefreshCw size={15} />,
      keywords: 'reload sync database',
      onSelect: () => void refreshData()
    });
    if (me && (isCompanyAdmin || me.role === 'auditor')) {
      list.push({
        id: 'act-audit-verify',
        group: 'Quick Actions',
        label: 'Verify Audit SHA-256 Hash Chain',
        meta: 'Compliance',
        icon: <ShieldCheck size={15} />,
        keywords: 'merkle tamper verify integrity',
        onSelect: () => {
          switchTab('audit');
          void handleVerifyAuditChain();
        }
      });
    }
    if (me && !isPlatformAdmin && me.role !== 'auditor') {
      list.push({
        id: 'act-benchmark',
        group: 'Quick Actions',
        label: 'Run PoC Accuracy & Trust Benchmark',
        meta: 'Eval',
        icon: <BarChart3 size={15} />,
        keywords: 'benchmark accuracy groundedness evaluate',
        onSelect: () => {
          switchTab('analytics');
          void handleRunBenchmark();
        }
      });
    }
    list.push({
      id: 'act-public',
      group: 'Session',
      label: 'Open Public Website & Docs',
      icon: <Globe size={15} />,
      keywords: 'marketing docs pricing security',
      onSelect: () => handleSetPublicPage('platform')
    });
    list.push({
      id: 'act-signout',
      group: 'Session',
      label: 'Sign Out to Login Page',
      icon: <LogOut size={15} />,
      keywords: 'logout exit session',
      onSelect: () => signOut()
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, isPlatformAdmin, isCompanyAdmin, activeTab, departments, selectedDeptId, theme]);

  if (viewMode === 'public' || (!token && publicPage !== 'auth')) {
    return (
      <div id="main-content" className="public-page-wrapper">
        <PublicHeader
          activePage={publicPage}
          setActivePage={handleSetPublicPage}
          onOpenAuth={() => handleSetPublicPage('auth')}
          onOpenWorkspace={() => {
            if (token) {
              const target = me
                ? isTabAllowed(activeTab, me.role, isPlatformAdmin)
                  ? activeTab
                  : getDefaultTab(me.role, isPlatformAdmin)
                : activeTab;
              switchTab(target);
            } else {
              handleSetPublicPage('auth');
            }
          }}
          isAuthenticated={!!token}
          userEmail={me?.email}
          onSignOut={() => signOut()}
          theme={theme}
          toggleTheme={toggleTheme}
        />
        <main>
          {publicPage === 'platform' && (
            <PlatformPage setActivePage={handleSetPublicPage} onOpenAuth={() => handleSetPublicPage('auth')} subSection={publicSubSection} />
          )}
          {publicPage === 'solutions' && (
            <SolutionsPage setActivePage={handleSetPublicPage} onOpenAuth={() => handleSetPublicPage('auth')} subSection={publicSubSection} />
          )}
          {publicPage === 'security' && (
            <SecurityPage setActivePage={handleSetPublicPage} onOpenAuth={() => handleSetPublicPage('auth')} subSection={publicSubSection} />
          )}
          {publicPage === 'pricing' && (
            <PricingPage setActivePage={handleSetPublicPage} onOpenAuth={() => handleSetPublicPage('auth')} subSection={publicSubSection} />
          )}
          {publicPage === 'docs' && (
            <DocsPage onOpenAuth={() => handleSetPublicPage('auth')} subSection={publicSubSection} setActivePage={handleSetPublicPage} />
          )}
          {publicPage === 'contact' && <ContactPage onOpenAuth={() => handleSetPublicPage('auth')} />}
          {publicPage === 'auth' && (
            <div className="auth-public-container">
              <AuthView
                onLogin={handleLoginSuccess}
                onCancel={() => handleSetPublicPage('platform')}
                initialNotice={authNotice}
                theme={theme}
                toggleTheme={toggleTheme}
              />
            </div>
          )}
        </main>
        <PublicFooter setActivePage={handleSetPublicPage} onOpenLegalModal={type => setLegalModalOpen(type)} />
        <LegalModal activeModal={legalModalOpen} onClose={() => setLegalModalOpen(null)} onSelectModal={t => setLegalModalOpen(t)} />
      </div>
    );
  }

  if (!token) {
    return (
      <div id="main-content" className="public-page-wrapper">
        <PublicHeader
          activePage="auth"
          setActivePage={handleSetPublicPage}
          onOpenAuth={() => handleSetPublicPage('auth')}
          onOpenWorkspace={() => handleSetPublicPage('auth')}
          isAuthenticated={false}
          theme={theme}
          toggleTheme={toggleTheme}
        />
        <main className="auth-public-container">
          <AuthView
            onLogin={handleLoginSuccess}
            onCancel={() => handleSetPublicPage('platform')}
            initialNotice={authNotice}
            theme={theme}
            toggleTheme={toggleTheme}
          />
        </main>
        <PublicFooter setActivePage={handleSetPublicPage} onOpenLegalModal={type => setLegalModalOpen(type)} />
        <LegalModal activeModal={legalModalOpen} onClose={() => setLegalModalOpen(null)} onSelectModal={t => setLegalModalOpen(t)} />
      </div>
    );
  }

  return (
    <div id="main-content" className="app-layout">
      <div className="mobile-top-bar">
        <button type="button" className="btn-icon" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Toggle navigation">
          <Menu size={20} />
        </button>
        <span className="brand-name">RAG Hub Enterprise</span>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button type="button" className="btn-icon" onClick={toggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => handleSetPublicPage('platform')}
            title="Public Site & Docs"
            aria-label="Public Site & Docs"
          >
            <Globe size={18} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => signOut()}
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>

      <aside className={`app-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="logo-gem">
            <ShieldCheck size={20} />
          </div>
          <div className="brand-text">
            <span className="brand-name">RAG Hub Enterprise</span>
            <span className="tenant-slug">{me?.companyName || me?.tenantId}</span>
          </div>
        </div>

        <nav className="nav-menu">
          {!isPlatformAdmin && (
            <>
              <button id="nav-tab-chat" type="button" className={`nav-item ${activeTab === 'chat' ? 'active' : ''}`} onClick={() => switchTab('chat')}>
                <Bot size={18} />
                <span>Knowledge Chat</span>
              </button>

              <button
                id="nav-tab-documents"
                type="button"
                className={`nav-item ${activeTab === 'documents' ? 'active' : ''}`}
                onClick={() => switchTab('documents')}
              >
                <FileText size={18} />
                <span>Document Library</span>
                <span className="nav-badge">{dashboard?.documentCount ?? documents.length}</span>
              </button>

              <button
                id="nav-tab-departments"
                type="button"
                className={`nav-item ${activeTab === 'departments' ? 'active' : ''}`}
                onClick={() => switchTab('departments')}
              >
                <Layers size={18} />
                <span>Department Isolation</span>
                <span className="nav-badge">{departments.length}</span>
              </button>

              <button
                id="nav-tab-analytics"
                type="button"
                className={`nav-item ${activeTab === 'analytics' ? 'active' : ''}`}
                onClick={() => switchTab('analytics')}
              >
                <BarChart3 size={18} />
                <span>Analytics & Posture</span>
              </button>
            </>
          )}

          {isCompanyAdmin && (
            <button
              id="nav-tab-approvals"
              type="button"
              className={`nav-item ${activeTab === 'approvals' ? 'active' : ''}`}
              onClick={() => switchTab('approvals')}
            >
              <Users size={18} />
              <span>Team & RBAC</span>
              {pendingUsers.length + pendingDepartments.length > 0 ? (
                <span className="nav-badge alert">{pendingUsers.length + pendingDepartments.length}</span>
              ) : companyUsers.length > 0 ? (
                <span className="nav-badge">{companyUsers.length}</span>
              ) : null}
            </button>
          )}

          {!isPlatformAdmin && (isCompanyAdmin || me?.role === 'auditor') && (
            <button
              id="nav-tab-audit"
              type="button"
              className={`nav-item ${activeTab === 'audit' ? 'active' : ''}`}
              onClick={() => {
                switchTab('audit');
                apiRequest<AuditEvent[]>('/audit', token).then(setAuditLogs).catch(() => {});
              }}
            >
              <Activity size={18} />
              <span>Audit Trail</span>
            </button>
          )}

          {!isPlatformAdmin && isCompanyAdmin && (
            <button
              id="nav-tab-developers"
              type="button"
              className={`nav-item ${activeTab === 'developers' ? 'active' : ''}`}
              onClick={() => switchTab('developers')}
            >
              <Terminal size={18} />
              <span>Developer & API Keys</span>
              <span className="nav-badge" style={{ background: 'rgba(20, 184, 166, 0.18)', color: '#5eead4' }}>
                SDLC
              </span>
            </button>
          )}

          {!isPlatformAdmin && (isCompanyAdmin || me?.role === 'auditor') && (
            <button
              id="nav-tab-observability"
              type="button"
              className={`nav-item ${activeTab === 'observability' ? 'active' : ''}`}
              onClick={() => switchTab('observability')}
            >
              <Cpu size={18} />
              <span>System & Observability</span>
              <span className="nav-badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#34d399' }}>
                Live
              </span>
            </button>
          )}

          {isPlatformAdmin && (
            <button
              id="nav-tab-platform"
              type="button"
              className={`nav-item ${activeTab === 'platform' ? 'active' : ''}`}
              onClick={() => switchTab('platform')}
            >
              <Building2 size={18} />
              <span>Platform Tenants</span>
              <span className="nav-badge">{platformCompanies.length}</span>
            </button>
          )}
        </nav>

        <div className="sidebar-security-card">
          <div className="posture-header">
            <Lock size={14} className="accent-icon" />
            <span>Boundary Posture</span>
          </div>
          <div className="posture-item">
            <span className="label">Mode:</span>
            <span className={sandboxMode ? 'val-accent' : 'val-good'}>{sandboxMode ? 'Offline Sandbox' : 'Live PostgreSQL RLS'}</span>
          </div>
          <div className="posture-item">
            <span className="label">Dept Scope:</span>
            <span className="val-good">{isPlatformAdmin ? 'Global Multi-Tenant' : `${departments.length} Verified`}</span>
          </div>
        </div>

        <div className="sidebar-profile">
          <button
            type="button"
            className="sidebar-profile-trigger"
            onClick={() => setAccountModalOpen(true)}
            title="Account Security, Change Password & GDPR Export"
            aria-label="Open Account and Security Settings"
          >
            <div className="user-avatar">{me?.email?.slice(0, 2).toUpperCase()}</div>
            <div className="user-info">
              <span className="user-email" title={me?.email}>
                {me?.displayName ? `${me.displayName} (${me.email})` : me?.email}
              </span>
              <span className="user-role">
                {isPlatformAdmin
                  ? 'Platform Central Admin'
                  : isCompanyAdmin
                  ? 'Company Administrator'
                  : me?.role === 'department_admin'
                  ? `Dept Admin · ${currentDept?.name || 'Assigned'}`
                  : me?.role === 'auditor'
                  ? 'Compliance Auditor'
                  : `Member · ${currentDept?.name || 'Isolated'}`}
              </span>
            </div>
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setAccountModalOpen(true)}
            title="Account & Security"
            aria-label="Account and Security"
          >
            <UserCheck size={15} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => signOut()}
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <main className="app-main">
        {sandboxMode && (
          <div className="notification-bar info" style={{ marginBottom: '16px', justifyContent: 'space-between' }}>
            <span>
              <strong>Offline Demo Sandbox Active:</strong> Using local browser simulation data. Actions do not persist to PostgreSQL.
            </span>
            <button type="button" className="btn-outline sm" onClick={() => signOut()}>
              Exit Sandbox
            </button>
          </div>
        )}

        <header className="main-header">
          <div>
            <h1 className="header-title">
              {activeTab === 'chat' && 'Department Knowledge Copilot'}
              {activeTab === 'documents' && 'Enterprise Knowledge Base'}
              {activeTab === 'departments' && 'Department Boundaries & Access Matrix'}
              {activeTab === 'analytics' && 'Intelligence Analytics & Security Posture'}
              {activeTab === 'approvals' && 'Team & Role-Based Access Control (RBAC)'}
              {activeTab === 'audit' && 'Cryptographic Compliance Audit Trail'}
              {activeTab === 'developers' && 'Developer Center & API Integrations'}
              {activeTab === 'observability' && 'System Health & SRE Observability'}
              {activeTab === 'platform' && 'Central Multi-Tenant Platform Portal'}
            </h1>
            <p className="header-subtitle">
              {isPlatformAdmin
                ? 'Central tenant provisioning, security isolation, and compliance monitoring.'
                : `Active boundary context: ${currentDept?.name || 'All Departments'} · Organization: ${me?.companyName || 'RAG Hub'}`}
            </p>
          </div>

          <div className="header-actions">
            {!isPlatformAdmin && departments.length === 1 && (
              <span className="scope-pill-isolated" title="PostgreSQL Row-Level Security restricts your access strictly to this department.">
                <Lock size={12} />
                <span>Isolated Scope: {departments[0].name}</span>
              </span>
            )}

            {!isPlatformAdmin && departments.length > 1 && (
              <div className="dept-select-wrap">
                <Layers size={15} />
                <select value={selectedDeptId} onChange={e => setSelectedDeptId(e.target.value)} className="dept-select">
                  {departments.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              className="btn-cmd-trigger"
              onClick={() => setCommandPaletteOpen(true)}
              title="Open Quick Command Palette (Cmd/Ctrl+K)"
              aria-label="Open Quick Command Palette"
            >
              <Search size={14} />
              <span className="cmd-label-text">Quick Jump</span>
              <span className="cmd-kbd-hint">⌘K</span>
            </button>

            <button type="button" className="btn-outline" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              className="btn-outline"
              onClick={() => handleSetPublicPage('platform')}
              title="Explore Public Enterprise Website"
            >
              <Globe size={15} />
              <span>Public Site</span>
            </button>

            <button type="button" className="btn-outline" onClick={refreshData} title="Synchronize Data">
              <RefreshCw size={15} />
              <span>Sync</span>
            </button>

            <button type="button" className="btn-outline" onClick={() => signOut()} title="Sign Out to Login Page">
              <LogOut size={15} />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {notice && (
          <div className={`notification-bar ${notice.type}`} role="status">
            {notice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
            <span>{notice.message}</span>
            <button type="button" className="btn-close" onClick={() => setNotice(null)} aria-label="Dismiss notification">
              <X size={14} />
            </button>
          </div>
        )}

        {!me ? (
          <div className="workspace-tab-loading">
            <RefreshCw size={26} className="spin-icon" style={{ color: 'var(--brand-primary)', marginBottom: '14px' }} />
            <h3>Initializing Sovereign Enterprise Workspace</h3>
            <p>Verifying PostgreSQL Row-Level Security session and department boundaries...</p>
          </div>
        ) : (
          <>
            {activeTab === 'chat' && (
              <ChatTab
                role={me.role}
                currentDept={currentDept}
                documents={documents}
                chatHistory={chatHistory}
                question={question}
                setQuestion={setQuestion}
                searchMode={searchMode}
                setSearchMode={setSearchMode}
                agentMode={agentMode}
                setAgentMode={setAgentMode}
                isQuerying={isQuerying}
                copiedId={copiedId}
                onAskQuestion={handleAskQuestion}
                onClearChat={() => setChatHistory([])}
                onExportChat={() =>
                  triggerFileDownload(
                    `rag-chat-${toSlug(currentDept?.name || 'department')}-${Date.now()}.md`,
                    buildChatTranscriptMarkdown(chatHistory, me.companyName || 'RAG Hub', currentDept?.name || 'Department'),
                    'text/markdown'
                  )
                }
                onCopyAnswer={(text, msgId) => {
                  navigator.clipboard.writeText(text);
                  setCopiedId(msgId);
                  setTimeout(() => setCopiedId(null), 2000);
                }}
                onExportAnswerMarkdown={msg => {
                  triggerFileDownload(
                    `intelligence-briefing-${Date.now()}.md`,
                    buildAnswerMarkdown(msg, me.companyName || 'RAG Hub Enterprise', currentDept?.name || 'Department'),
                    'text/markdown;charset=utf-8'
                  );
                  setNotice({ type: 'success', message: 'Intelligence response exported as Markdown.' });
                }}
                onFeedback={async (msgId, rating, questionText) => {
                  try {
                    await apiRequest('/rag/feedback', token, {
                      method: 'POST',
                      body: JSON.stringify({ question: questionText, rating, departmentId: selectedDeptId })
                    });
                    setChatHistory(prev => prev.map(m => (m.id === msgId ? { ...m, feedback: rating } : m)));
                    setNotice({ type: 'success', message: 'Evaluation feedback recorded for RAG benchmark.' });
                  } catch (err) {
                    setNotice({ type: 'error', message: (err as Error).message || 'Could not record evaluation feedback.' });
                  }
                }}
                onOpenBriefing={doc => {
                  setBriefingDoc(doc);
                  if (!doc.summary || doc.summary.length < 150) void handleGenerateDeepBriefing(doc);
                }}
                onSwitchTab={switchTab}
                onOpenQuickTool={mode => {
                  setQuickToolMode(mode);
                  if (mode === 'summarize') setSummaryStyle('executive');
                  if (mode === 'checklist') {
                    setSummaryStyle('checklist');
                    if (documents[0]) {
                      setSelectedToolDocId(documents[0].id);
                      void handleRunQuickSummarize(documents[0].id, 'checklist');
                    }
                  }
                  if (mode === 'compare' && documents.length >= 2) {
                    setSelectedToolDocId(documents[0].id);
                    setSelectedToolDocId2(documents[1].id);
                  }
                  setQuickToolsOpen(true);
                }}
              />
            )}

            {activeTab === 'documents' && (
              <DocumentsTab
                role={me.role}
                isCompanyAdmin={isCompanyAdmin}
                departments={departments}
                uploadDepartments={uploadDepartments}
                uploadDeptId={uploadDeptId}
                setUploadDeptId={setUploadDeptId}
                uploadClassification={uploadClassification}
                setUploadClassification={setUploadClassification}
                uploadDlpMode={uploadDlpMode}
                setUploadDlpMode={setUploadDlpMode}
                uploadFile={uploadFile}
                setUploadFile={setUploadFile}
                isUploading={isUploading}
                onUpload={handleUpload}
                documents={documents}
                filteredDocs={filteredDocs}
                docSearch={docSearch}
                setDocSearch={setDocSearch}
                docClassificationFilter={docClassificationFilter}
                setDocClassificationFilter={setDocClassificationFilter}
                onOpenBriefing={doc => {
                  setBriefingDoc(doc);
                  if (!doc.summary || doc.summary.length < 150) void handleGenerateDeepBriefing(doc);
                }}
                onGenerateSummary={handleGenerateSummary}
                onOpenToolForDoc={(doc, mode) => {
                  setSelectedToolDocId(doc.id);
                  setQuickToolMode(mode === 'checklist' ? 'checklist' : 'summarize');
                  setSummaryStyle(mode === 'checklist' ? 'checklist' : 'executive');
                  setQuickToolsOpen(true);
                  void handleRunQuickSummarize(doc.id, mode === 'checklist' ? 'checklist' : 'executive');
                }}
                onAskDocInChat={doc => {
                  if (doc.departmentId !== selectedDeptId) setSelectedDeptId(doc.departmentId);
                  switchTab('chat');
                  setQuestion(`Provide a comprehensive analysis of the obligations, thresholds, and procedures defined in "${doc.title}".`);
                }}
                onInspectReferences={handleInspectReferences}
                onDeleteDocument={handleDeleteDocument}
                onUpdateClassification={handleUpdateDocumentClassification}
                onDownloadDocument={handleDownloadDocument}
              />
            )}

            {activeTab === 'departments' && (
              <DepartmentsTab
                role={me.role}
                isCompanyAdmin={isCompanyAdmin}
                departments={departments}
                departmentCatalog={departmentCatalog}
                currentDept={currentDept}
                probeRunning={probeRunning}
                probeResult={probeResult}
                newDeptName={newDeptName}
                setNewDeptName={setNewDeptName}
                onOpenDeptChat={deptId => {
                  setSelectedDeptId(deptId);
                  switchTab('chat');
                }}
                onRunProbe={handleRunBoundaryProbe}
                onCreateDepartment={handleCreateDepartment}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsTab
                analyticsData={analyticsData}
                documentCountFallback={documents.length}
                role={me.role}
                currentDeptName={currentDept?.name}
                benchmarkRunning={benchmarkRunning}
                benchmarkResult={benchmarkResult}
                onRunBenchmark={handleRunBenchmark}
                onExportBenchmark={() => {
                  if (!benchmarkResult) return;
                  triggerFileDownload(
                    `poc-trust-scorecard-${toSlug(benchmarkResult.departmentName)}-${Date.now()}.md`,
                    buildBenchmarkReportMarkdown(benchmarkResult, me.companyName || 'RAG Hub Enterprise'),
                    'text/markdown;charset=utf-8'
                  );
                  setNotice({ type: 'success', message: 'PoC Accuracy & Trust Scorecard exported as Markdown.' });
                }}
              />
            )}

            {activeTab === 'approvals' && isCompanyAdmin && (
              <TeamRbacTab
                companyName={me.companyName}
                currentUserId={me.userId}
                departments={departments}
                pendingUsers={pendingUsers}
                pendingDepartments={pendingDepartments}
                companyUsers={companyUsers}
                filteredCompanyUsers={filteredCompanyUsers}
                userSearch={userSearch}
                setUserSearch={setUserSearch}
                userRoleFilter={userRoleFilter}
                setUserRoleFilter={setUserRoleFilter}
                onApproveAction={handleApproveAction}
                onEditUser={user => {
                  setEditingUser(user);
                  setEditUserRole(user.role);
                  setEditUserDepts(user.departments.map(d => d.id));
                }}
                onDeleteUser={handleDeleteUser}
              />
            )}

            {activeTab === 'audit' && (isCompanyAdmin || me.role === 'auditor') && (
              <AuditTab
                auditLogs={auditLogs}
                filteredAuditLogs={filteredAuditLogs}
                auditSearch={auditSearch}
                setAuditSearch={setAuditSearch}
                auditActionFilter={auditActionFilter}
                setAuditActionFilter={setAuditActionFilter}
                auditVerifying={auditVerifying}
                auditVerifyResult={auditVerifyResult}
                onVerifyAuditChain={handleVerifyAuditChain}
                onDownloadCsv={() => {
                  if (!auditLogs.length) return;
                  triggerFileDownload(
                    `audit-trail-${toSlug(me.companyName || 'tenant')}-${Date.now()}.csv`,
                    buildAuditCsv(filteredAuditLogs),
                    'text/csv;charset=utf-8;'
                  );
                  setNotice({ type: 'success', message: 'Audit trail exported as CSV.' });
                }}
                onDownloadJson={async () => {
                  try {
                    const data = await apiRequest('/audit/export', token);
                    triggerFileDownload(
                      `audit-trail-${toSlug(me.companyName || 'tenant')}-${Date.now()}.json`,
                      JSON.stringify(data, null, 2),
                      'application/json'
                    );
                  } catch (err) {
                    setNotice({ type: 'error', message: (err as Error).message });
                  }
                }}
                onRefresh={() => apiRequest<AuditEvent[]>('/audit', token).then(setAuditLogs).catch(() => {})}
              />
            )}

            {activeTab === 'developers' && isCompanyAdmin && (
              <DeveloperTab
                apiKeys={apiKeys}
                webhooks={webhooks}
                departments={departments}
                selectedDeptId={selectedDeptId}
                playgroundQuery={playgroundQuery}
                setPlaygroundQuery={setPlaygroundQuery}
                playgroundDeptId={playgroundDeptId}
                setPlaygroundDeptId={setPlaygroundDeptId}
                playgroundMode={playgroundMode}
                setPlaygroundMode={setPlaygroundMode}
                playgroundLoading={playgroundLoading}
                playgroundResult={playgroundResult}
                playgroundLatency={playgroundLatency}
                codeSnippetLang={codeSnippetLang}
                setCodeSnippetLang={setCodeSnippetLang}
                copiedSnippet={copiedSnippet}
                webhookTestingId={webhookTestingId}
                webhookTestMessage={webhookTestMessage}
                newKeyModal={newKeyModal}
                setNewKeyModal={setNewKeyModal}
                newKeyName={newKeyName}
                setNewKeyName={setNewKeyName}
                newKeyScopes={newKeyScopes}
                setNewKeyScopes={setNewKeyScopes}
                newKeyExpires={newKeyExpires}
                setNewKeyExpires={setNewKeyExpires}
                newKeyLoading={newKeyLoading}
                newKeySecretModal={newKeySecretModal}
                setNewKeySecretModal={setNewKeySecretModal}
                newWebhookModal={newWebhookModal}
                setNewWebhookModal={setNewWebhookModal}
                newWebhookName={newWebhookName}
                setNewWebhookName={setNewWebhookName}
                newWebhookUrl={newWebhookUrl}
                setNewWebhookUrl={setNewWebhookUrl}
                newWebhookEvents={newWebhookEvents}
                setNewWebhookEvents={setNewWebhookEvents}
                newWebhookLoading={newWebhookLoading}
                onRefresh={() => void loadDeveloperData()}
                onCreateApiKey={handleCreateApiKey}
                onRevokeApiKey={handleRevokeApiKey}
                onCreateWebhook={handleCreateWebhook}
                onDeleteWebhook={handleDeleteWebhook}
                onTestWebhook={handleTestWebhook}
                onRunPlaygroundQuery={handleRunPlaygroundQuery}
                onDownloadOpenApiSpec={handleDownloadOpenApiSpec}
                onCopyText={(text, label) => {
                  navigator.clipboard.writeText(text);
                  if (label) setNotice({ type: 'success', message: label });
                }}
                onCopySnippet={snippet => {
                  navigator.clipboard.writeText(snippet);
                  setCopiedSnippet(true);
                  setTimeout(() => setCopiedSnippet(false), 2000);
                }}
              />
            )}

            {activeTab === 'observability' && (isCompanyAdmin || me.role === 'auditor') && (
              <ObservabilityTab
                telemetry={telemetry}
                analyticsData={analyticsData}
                diagnosticsRunning={diagnosticsRunning}
                diagnosticsResults={diagnosticsResults}
                diagnosticsTimestamp={diagnosticsTimestamp}
                onRunDiagnostics={handleRunDiagnostics}
                onRefresh={() => void loadObservabilityData()}
              />
            )}

            {activeTab === 'platform' && isPlatformAdmin && (
              <PlatformTab
                dashboard={dashboard}
                platformCompanies={platformCompanies}
                platformInquiries={platformInquiries}
                filteredInquiries={filteredInquiries}
                newInquiriesCount={newInquiriesCount}
                inquirySearch={inquirySearch}
                setInquirySearch={setInquirySearch}
                inquiryFilter={inquiryFilter}
                setInquiryFilter={setInquiryFilter}
                onApproveAction={handleApproveAction}
                onUpdateInquiryStatus={handleUpdateInquiryStatus}
                onDeleteInquiry={handleDeleteInquiry}
                onRefresh={() => void refreshData()}
              />
            )}
          </>
        )}
      </main>

      <BriefingModal
        doc={briefingDoc}
        role={me?.role}
        isGenerating={isBriefingGenerating}
        onClose={() => setBriefingDoc(null)}
        onRegenerate={handleGenerateDeepBriefing}
        onInspectReferences={handleInspectReferences}
      />

      <ReferencesModal refs={selectedDocRefs} onClose={() => setSelectedDocRefs(null)} />

      <QuickToolsModal
        open={quickToolsOpen}
        onClose={() => setQuickToolsOpen(false)}
        documents={documents}
        quickToolMode={quickToolMode}
        setQuickToolMode={setQuickToolMode}
        selectedToolDocId={selectedToolDocId}
        setSelectedToolDocId={setSelectedToolDocId}
        selectedToolDocId2={selectedToolDocId2}
        setSelectedToolDocId2={setSelectedToolDocId2}
        summaryStyle={summaryStyle}
        setSummaryStyle={setSummaryStyle}
        adHocText={adHocText}
        setAdHocText={setAdHocText}
        quickResult={quickResult}
        setQuickResult={setQuickResult}
        isGeneratingTool={isGeneratingTool}
        copiedResult={copiedResult}
        onCopyResult={content => {
          navigator.clipboard.writeText(content);
          setCopiedResult(true);
          setTimeout(() => setCopiedResult(false), 2000);
        }}
        onRunSummarize={handleRunQuickSummarize}
        onRunCompare={handleRunCompare}
        onAskInChat={prompt => {
          setQuickToolsOpen(false);
    setAccountModalOpen(false);
    setCommandPaletteOpen(false);
          switchTab('chat');
          setQuestion(prompt);
        }}
      />

      <EditUserModal
        user={editingUser}
        role={editUserRole}
        setRole={setEditUserRole}
        deptIds={editUserDepts}
        setDeptIds={setEditUserDepts}
        availableDepartments={uploadDepartments.length > 0 ? uploadDepartments : departments}
        isSaving={isSavingUser}
        onClose={() => setEditingUser(null)}
        onSave={handleSaveUserAccess}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState(s => ({ ...s, open: false }))}
      />

      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        user={me}
        departments={departments}
        isPlatformAdmin={isPlatformAdmin}
        onChangePassword={handleChangePassword}
        onExportPersonalData={handleExportPersonalData}
      />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        items={commandItems}
      />
    </div>
  );
}
