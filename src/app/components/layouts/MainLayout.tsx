import { Outlet } from 'react-router';
import { TopNavigation } from '../navigation/TopNavigation';
import { LeftSidebar } from '../navigation/LeftSidebar';

export function MainLayout() {
  return (
    <div className="min-h-screen bg-background">
      <TopNavigation />
      <div className="flex">
        <LeftSidebar />
        <main className="flex-1 ml-64 pt-16">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
