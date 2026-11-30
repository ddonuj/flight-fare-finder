import { SiteHeader, SiteFooter } from '@/components/SiteHeader';
import { PlanCards } from '@/components/PlanCards';
import { useProtectedUser } from '@/components/ProtectedRoute';
import { usePageMeta } from '@/hooks/use-page-meta';

export function DashboardPage() {
  usePageMeta({ title: '我的儀表板｜Flight Price Notifier', description: '你的 Flight Price Notifier 航線追蹤儀表板。', noindex: true });
  const user = useProtectedUser();
  return <div className="site-page"><SiteHeader /><main className="dashboard page-width"><span className="section-eyebrow">YOUR TRAVEL SPACE</span><h1>Hi {user.email}</h1><p className="dashboard-lede">選一條航線、設定你的目標價，票價一達標就寄信通知你。<br />Pick a route and a target price. We'll email you when the fare drops.</p>{user.email ? <PlanCards email={user.email} /> : <p className="form-error">這個帳號沒有 email，無法設定通知。</p>}</main><SiteFooter /></div>;
}
