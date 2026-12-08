import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import OwnerProtectedRoute from './components/auth/OwnerProtectedRoute';
import OwnerLayout from './components/layout/OwnerLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import SalesAnalyticsPage from './pages/SalesAnalyticsPage';
import ProfitAnalyticsPage from './pages/ProfitAnalyticsPage';
import ProductInsightsPage from './pages/ProductInsightsPage';
import InventoryOverviewPage from './pages/InventoryOverviewPage';
import ExpiryWastagePage from './pages/ExpiryWastagePage';
import PurchaseAnalyticsPage from './pages/PurchaseAnalyticsPage';
import EmployeePerformancePage from './pages/EmployeePerformancePage';
import NotificationsPage from './pages/NotificationsPage';
import ReportsPage from './pages/ReportsPage';
import AIAssistantPage from './pages/AIAssistantPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            element={
              <OwnerProtectedRoute>
                <OwnerLayout />
              </OwnerProtectedRoute>
            }
          >
            <Route path="/" element={<DashboardPage />} />
            <Route path="/sales-analytics" element={<SalesAnalyticsPage />} />
            <Route path="/profit-analytics" element={<ProfitAnalyticsPage />} />
            <Route path="/product-insights" element={<ProductInsightsPage />} />
            <Route path="/inventory-overview" element={<InventoryOverviewPage />} />
            <Route path="/expiry-wastage" element={<ExpiryWastagePage />} />
            <Route path="/purchase-analytics" element={<PurchaseAnalyticsPage />} />
            <Route path="/employee-performance" element={<EmployeePerformancePage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/ai-assistant" element={<AIAssistantPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
