import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { SignInScreen } from './components/SignInScreen';
import { ToastProvider } from './components/Toast';
import { useSession } from './lib/auth';
import { ContactsPage } from './pages/ContactsPage';
import { ContactDetailPage } from './pages/ContactDetailPage';
import { DashboardPage } from './pages/DashboardPage';
import { DealDetailPage } from './pages/DealDetailPage';
import { DealsPage } from './pages/DealsPage';
import { ExchangeRatesPage } from './pages/ExchangeRatesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrganizationDetailPage } from './pages/OrganizationDetailPage';
import { OrganizationsPage } from './pages/OrganizationsPage';
import { PipelinePage } from './pages/PipelinePage';
import { RecycleBinPage } from './pages/RecycleBinPage';

// Routing shell. Signed out, the whole app is the sign-in screen; signed in,
// the session's Bearer token rides on every API request (lib/api.ts) and the
// routes below render as before.
export default function App() {
    const session = useSession();
    if (session === null) {
        return <SignInScreen />;
    }
    return (
        <BrowserRouter>
            <ToastProvider>
                <Layout>
                    <Routes>
                        <Route path="/" element={<DashboardPage />} />
                        <Route
                            path="/organizations"
                            element={<OrganizationsPage />}
                        />
                        <Route
                            path="/organizations/:id"
                            element={<OrganizationDetailPage />}
                        />
                        <Route path="/contacts" element={<ContactsPage />} />
                        <Route
                            path="/contacts/:id"
                            element={<ContactDetailPage />}
                        />
                        <Route path="/deals" element={<DealsPage />} />
                        <Route path="/deals/:id" element={<DealDetailPage />} />
                        <Route path="/pipeline" element={<PipelinePage />} />
                        <Route
                            path="/exchange-rates"
                            element={<ExchangeRatesPage />}
                        />
                        <Route
                            path="/recycle-bin"
                            element={<RecycleBinPage />}
                        />
                        <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                </Layout>
            </ToastProvider>
        </BrowserRouter>
    );
}
