import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import StoreProtectedRoute from './components/auth/StoreProtectedRoute';
import StoreLayout from './components/layout/StoreLayout';
import LoginPage from './pages/LoginPage';
import StoreDashboardPage from './pages/StoreDashboardPage';
import ProductsPage from './pages/ProductsPage';
import PosBillingPage from './pages/PosBillingPage';
import InventoryPage from './pages/InventoryPage';
import PurchasesPage from './pages/PurchasesPage';
import SuppliersPage from './pages/SuppliersPage';
import ReturnsPage from './pages/ReturnsPage';
import WastagePage from './pages/WastagePage';
import NotificationsPage from './pages/NotificationsPage';
import ReportsPage from './pages/ReportsPage';
import EmployeesPage from './pages/EmployeesPage';
import StoreSettingsPage from './pages/StoreSettingsPage';

const MANAGEMENT_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];
const ADMIN_ROLES = ['OWNER', 'ADMIN'];

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            element={
              <StoreProtectedRoute>
                <StoreLayout />
              </StoreProtectedRoute>
            }
          >
            <Route path="/" element={<StoreDashboardPage />} />
            <Route path="/pos" element={<PosBillingPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route
              path="/inventory"
              element={
                <StoreProtectedRoute allowedRoles={MANAGEMENT_ROLES}>
                  <InventoryPage />
                </StoreProtectedRoute>
              }
            />
            <Route
              path="/purchases"
              element={
                <StoreProtectedRoute allowedRoles={MANAGEMENT_ROLES}>
                  <PurchasesPage />
                </StoreProtectedRoute>
              }
            />
            <Route
              path="/suppliers"
              element={
                <StoreProtectedRoute allowedRoles={MANAGEMENT_ROLES}>
                  <SuppliersPage />
                </StoreProtectedRoute>
              }
            />
            <Route path="/returns" element={<ReturnsPage />} />
            <Route
              path="/wastage"
              element={
                <StoreProtectedRoute allowedRoles={MANAGEMENT_ROLES}>
                  <WastagePage />
                </StoreProtectedRoute>
              }
            />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route
              path="/reports"
              element={
                <StoreProtectedRoute allowedRoles={MANAGEMENT_ROLES}>
                  <ReportsPage />
                </StoreProtectedRoute>
              }
            />
            <Route
              path="/employees"
              element={
                <StoreProtectedRoute allowedRoles={ADMIN_ROLES}>
                  <EmployeesPage />
                </StoreProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <StoreProtectedRoute allowedRoles={ADMIN_ROLES}>
                  <StoreSettingsPage />
                </StoreProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
