import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, Navigate, useNavigate, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ClientPortal from './pages/ClientPortal';
import ClientLogin from './pages/ClientLogin';
import Login from './pages/Login';
import ClientInventory from './pages/ClientInventory';
import ClientVehicle from './pages/ClientVehicle';
import InventoryVehicle from './pages/InventoryVehicle';
import ClientRegister from './pages/ClientRegister';
import ClientTradeIn from './pages/ClientTradeIn';
import ClientCarRequest from './pages/ClientCarRequest';
import ClientPrivacy from './pages/ClientPrivacy';
import ClientTerms from './pages/ClientTerms';
import StaffLanding from './pages/StaffLanding';
import MyLeads from './pages/MyLeads';
import LeadDetail from './pages/LeadDetail';
import AdminPerformance from './pages/AdminPerformance';
import SalesPortal from './pages/SalesPortal';
import CallCentrePortal from './pages/CallCentrePortal';
import CCLanding from './pages/CCLanding';
import Adverts from './pages/Adverts';
import AutoTrader from './pages/AutoTrader';
import InsuranceCallFlow from './pages/InsuranceCallFlow';
import ThemeToggle from '@/components/ThemeToggle';

import { useEffect } from 'react';

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

const ADMIN_PATHS = [...Object.keys(Pages).map((p) => `/${p}`), '/Adverts', '/AdminPerformance', '/SalesPortal', '/AutoTrader'];

// The client portal renders its own app bar (with the theme switch in it)
const CLIENT_PATHS = ['/', '/ClientPortal', '/ClientInventory', '/ClientRegister', '/ClientTradeIn', '/ClientCarRequest', '/ClientPrivacy', '/ClientTerms', '/ClientLogin'];

// Standalone portals get a floating theme switch; admin pages use the top bar one
const PortalThemeToggle = () => {
  const location = useLocation();
  const isAdmin = ADMIN_PATHS.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));
  const isClient = CLIENT_PATHS.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));
  return isAdmin || isClient ? null : <ThemeToggle floating />;
};

// Redirects authenticated users to the right portal based on role
const RoleBasedRedirect = () => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated && user) {
      if (user.role === 'admin') {
        navigate('/WhatsApp', { replace: true });
      } else {
        navigate('/MyLeads', { replace: true });
      }
    }
  }, [isAuthenticated, user, navigate]);

  return (
    <div className="fixed inset-0 flex items-center justify-center" style={{ background: "var(--app-canvas)" }}>
      <div className="w-8 h-8 border-4 border-amber-800 border-t-amber-400 rounded-full animate-spin"></div>
    </div>
  );
};

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, user, isAuthenticated } = useAuth();
  const location = useLocation();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center" style={{ background: "var(--app-canvas)" }}>
        <div className="w-8 h-8 border-4 border-amber-800 border-t-amber-400 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Admin pages require a signed-in user; the public portals stay open
  // Staff pages that run their own password login (/staff, /CCLanding → /CallCentrePortal, /MyLeads) stay reachable;
  // the admin CRM and sales portal do not.
  const publicPaths = ['/Login', '/staff', '/MyLeads', '/ClientPortal', '/ClientLogin', '/ClientInventory', '/ClientRegister', '/ClientTradeIn', '/ClientCarRequest', '/ClientPrivacy', '/ClientTerms', '/CallCentrePortal', '/CCLanding'];
  // Visitors who aren't signed in only ever see the client portal — no portal selector, no staff portal
  if (!isAuthenticated && location.pathname !== '/' && !publicPaths.some((p) => location.pathname.startsWith(p))) {
    // Protected admin/staff URLs send you to the sign-in page and bring you
    // back to the page you asked for once you are signed in.
    return <Navigate to={`/Login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  // Render the main app
  return (
    <Routes>
      {/* Root — the public site is the client portal; signed-in staff go to their portal */}
      <Route path="/" element={
        isAuthenticated && user ? <RoleBasedRedirect /> : <ClientPortal />
      } />

      {/* Admin / Sales pages — wrapped in layout */}
      {Object.entries(Pages).map(([path, Page]) => (
        <Route
          key={path}
          path={`/${path}`}
          element={
            <LayoutWrapper currentPageName={path}>
              <Page />
            </LayoutWrapper>
          }
        />
      ))}

      {/* Client Portal — no admin layout */}
      <Route path="/Login" element={<Login />} />
      <Route path="/ClientLogin" element={<ClientLogin />} />
      <Route path="/ClientPortal" element={<ClientPortal />} />
      <Route path="/ClientInventory" element={<ClientInventory />} />
      <Route path="/ClientInventory/:id" element={<ClientVehicle />} />
      <Route path="/ClientRegister" element={<ClientRegister />} />
      <Route path="/ClientTradeIn" element={<ClientTradeIn />} />
      <Route path="/ClientCarRequest" element={<ClientCarRequest />} />
      <Route path="/ClientPrivacy" element={<ClientPrivacy />} />
      <Route path="/ClientTerms" element={<ClientTerms />} />

      <Route path="/Inventory/:id" element={<LayoutWrapper currentPageName="InventoryVehicle"><InventoryVehicle /></LayoutWrapper>} />
      <Route path="/Leads/:id" element={<LayoutWrapper currentPageName="Leads"><LeadDetail /></LayoutWrapper>} />
      <Route path="/Adverts" element={<LayoutWrapper currentPageName="Adverts"><Adverts /></LayoutWrapper>} />
      <Route path="/AutoTrader" element={<LayoutWrapper currentPageName="AutoTrader"><AutoTrader /></LayoutWrapper>} />
      <Route path="/staff" element={<StaffLanding />} />
      <Route path="/MyLeads" element={<MyLeads />} />
      <Route path="/AdminPerformance" element={<LayoutWrapper currentPageName="AdminPerformance"><AdminPerformance /></LayoutWrapper>} />
      <Route path="/SalesPortal" element={<LayoutWrapper currentPageName="SalesPortal"><SalesPortal /></LayoutWrapper>} />
      <Route path="/CallCentrePortal" element={<CallCentrePortal />} />
      <Route path="/CCLanding" element={<CCLanding />} />
      <Route path="/InsuranceCallFlow" element={<InsuranceCallFlow />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <AuthenticatedApp />
          <PortalThemeToggle />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App