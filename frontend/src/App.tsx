import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SolagentWalletProvider } from './context/WalletContext';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { ConnectWalletPage } from './pages/ConnectWalletPage';
import { DashboardPage } from './pages/DashboardPage';
import { CreateAgentPage } from './pages/CreateAgentPage';
import { AgentManagementPage } from './pages/AgentManagementPage';
import { AgentDetailsPage } from './pages/AgentDetailsPage';
import { PermissionsPage } from './pages/PermissionsPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { ActivityExplorerPage } from './pages/ActivityExplorerPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <SolagentWalletProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/*"
            element={
              <Layout>
                <Routes>
                  <Route path="/connect" element={<ConnectWalletPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/agents/new" element={<CreateAgentPage />} />
                  <Route path="/agents" element={<AgentManagementPage />} />
                  <Route path="/agents/:id" element={<AgentDetailsPage />} />
                  <Route path="/agents/:id/permissions" element={<PermissionsPage />} />
                  <Route path="/permissions" element={<PermissionsPage />} />
                  <Route path="/approvals" element={<ApprovalsPage />} />
                  <Route path="/explorer" element={<ActivityExplorerPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Routes>
              </Layout>
            }
          />
        </Routes>
      </BrowserRouter>
    </SolagentWalletProvider>
  );
}

export default App;
