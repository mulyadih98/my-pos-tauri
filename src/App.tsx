import React, { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import SetupServer from '@/components/SetupServer';
import { LoginForm } from '@/components/auth/login-form';
import { AppSidebar } from '@/components/app-sidebar';
import { SiteHeader } from '@/components/site-header';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { getServerUrl, getStoredUser, getToken } from '@/lib/storage';
import type { UserSession } from '@/lib/auth';
import DashboardHomePage from '@/pages/DashboardHomePage';
import PosPage from '@/pages/PosPage';
import RiwayatPage from '@/pages/RiwayatPage';
import KasbonPage from '@/pages/KasbonPage';
import PengaturanPage from '@/pages/PengaturanPage';
import LabaRugiPage from '@/pages/LabaRugiPage';
import {
  BarangPage,
  KategoriPage,
  MemberPage,
  OperasionalPage,
  PembelianPage,
  PromoPage,
  SatuanPage,
  StokOpnamePage,
  SupplierPage,
  UserPage,
} from '@/pages/MasterPages';

function DashboardShell({ children }: { children: React.ReactNode }) {
  const user = getStoredUser() as UserSession | null;
  return (
    <SidebarProvider
      style={
        {
          '--sidebar-width': 'calc(var(--spacing) * 72)',
          '--header-height': 'calc(var(--spacing) * 12)',
        } as React.CSSProperties
      }
    >
      <AppSidebar variant="inset" currentUser={user} />
      <SidebarInset>
        <SiteHeader />
        <div className="flex flex-1 flex-col min-w-0 pb-[env(safe-area-inset-bottom)]">
          <div className="@container/main flex flex-1 flex-col min-w-0">{children}</div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function App() {
  const [hasServer, setHasServer] = useState(() => Boolean(getServerUrl()));
  const [isAuthed] = useState(() => Boolean(getToken()));

  if (!hasServer) {
    return (
      <>
        <SetupServer onConnected={() => setHasServer(true)} />
        <Toaster richColors position="top-right" />
      </>
    );
  }

  const protect = (node: React.ReactNode) =>
    isAuthed ? <DashboardShell>{node}</DashboardShell> : <Navigate to="/login" replace />;

  return (
    <TooltipProvider>
      <Routes>
        <Route
          path="/login"
          element={
            isAuthed ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <div className="min-h-screen flex items-center justify-center p-4 bg-muted/40">
                <div className="w-full max-w-md space-y-3">
                  <LoginForm />
                  <button
                    onClick={() => setHasServer(false)}
                    className="w-full text-xs text-muted-foreground hover:text-foreground"
                  >
                    Ganti alamat server ({getServerUrl()})
                  </button>
                </div>
              </div>
            )
          }
        />
        <Route path="/dashboard" element={protect(<DashboardHomePage />)} />
        <Route path="/dashboard/transaksi" element={protect(<PosPage />)} />
        <Route path="/dashboard/riwayat" element={protect(<RiwayatPage />)} />
        <Route path="/dashboard/kasbon" element={protect(<KasbonPage />)} />
        <Route path="/dashboard/laba-rugi" element={protect(<LabaRugiPage />)} />
        <Route path="/dashboard/pengaturan" element={protect(<PengaturanPage />)} />
        <Route path="/dashboard/barang" element={protect(<BarangPage />)} />
        <Route path="/dashboard/kategori" element={protect(<KategoriPage />)} />
        <Route path="/dashboard/satuan" element={protect(<SatuanPage />)} />
        <Route path="/dashboard/supplier" element={protect(<SupplierPage />)} />
        <Route path="/dashboard/member" element={protect(<MemberPage />)} />
        <Route path="/dashboard/promo" element={protect(<PromoPage />)} />
        <Route path="/dashboard/pembelian" element={protect(<PembelianPage />)} />
        <Route path="/dashboard/stok-opname" element={protect(<StokOpnamePage />)} />
        <Route path="/dashboard/operasional" element={protect(<OperasionalPage />)} />
        <Route path="/dashboard/user" element={protect(<UserPage />)} />
        <Route path="*" element={<Navigate to={isAuthed ? '/dashboard' : '/login'} replace />} />
      </Routes>
      <Toaster richColors position="top-right" />
    </TooltipProvider>
  );
}
