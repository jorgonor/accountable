import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { ToastProvider } from './components/Toast';
import { ContactsPage } from './pages/ContactsPage';
import { ContactDetailPage } from './pages/ContactDetailPage';
import { DashboardPage } from './pages/DashboardPage';
import { DealDetailPage } from './pages/DealDetailPage';
import { DealsPage } from './pages/DealsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrganizationDetailPage } from './pages/OrganizationDetailPage';
import { OrganizationsPage } from './pages/OrganizationsPage';
import { PipelinePage } from './pages/PipelinePage';
import { RecycleBinPage } from './pages/RecycleBinPage';

// Routing shell. The dashboard, pipeline board and recycle bin are filled in
// by T4/T5; this ticket wires the routes and the record pages.
export default function App() {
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
